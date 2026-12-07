using CelebrateMyDay.Data;
using CelebrateMyDay.Models;
using CelebrateMyDay.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.Net;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

var builder = WebApplication.CreateBuilder(args);
var dataDirectory = Path.Combine(builder.Environment.ContentRootPath, "runtime-data");
Directory.CreateDirectory(dataDirectory);
var connectionString = builder.Configuration.GetConnectionString("CelebrateMyDayDatabase")
    ?? builder.Configuration.GetConnectionString("MandapDatabase")
    ?? $"Data Source={Path.Combine(dataDirectory, "mandap.db")}";
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:8081", "http://127.0.0.1:8081"];
var jwtSigningSecret = builder.Configuration["Authentication:JwtSigningSecret"];
if (string.IsNullOrWhiteSpace(jwtSigningSecret))
{
    if (builder.Environment.IsProduction())
    {
        throw new InvalidOperationException("Set Authentication:JwtSigningSecret to a secret of at least 32 characters.");
    }

    jwtSigningSecret = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64));
}
if (Encoding.UTF8.GetByteCount(jwtSigningSecret) < 32)
{
    throw new InvalidOperationException("Authentication:JwtSigningSecret must contain at least 32 bytes.");
}
var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSigningSecret));
const string tokenIssuer = "CelebrateMyDay";
const string tokenAudience = "CelebrateMyDay.App";

var databaseProvider = builder.Configuration["Database:Provider"] ?? "Sqlite";
builder.Services.AddDbContext<MandapDbContext>(options =>
{
    if (databaseProvider.Equals("PostgreSql", StringComparison.OrdinalIgnoreCase))
    {
        options.UseNpgsql(connectionString);
    }
    else if (databaseProvider.Equals("Sqlite", StringComparison.OrdinalIgnoreCase))
    {
        options.UseSqlite(connectionString);
    }
    else
    {
        throw new InvalidOperationException($"Unsupported database provider '{databaseProvider}'.");
    }
});
builder.Services
    .AddIdentity<MandapUser, IdentityRole>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 8;
        options.Password.RequireDigit = true;
        options.Password.RequireUppercase = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireNonAlphanumeric = false;
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);
    })
    .AddEntityFrameworkStores<MandapDbContext>()
    .AddDefaultTokenProviders();
builder.Services.AddAuthorization();
builder.Services.AddCors(options => options.AddPolicy("ClientApps", policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));
builder.Services.AddSingleton(signingKey);
builder.Services.AddScoped<AccessTokenService>();
builder.Services.AddHttpClient("LocalOllama", client => client.Timeout = TimeSpan.FromSeconds(45));
builder.Services.AddScoped<BusinessOperationsAgent>();
builder.Services.AddHostedService<BusinessAgentScheduler>();
builder.Services
    .AddAuthentication(options =>
    {
        options.DefaultScheme = "ApiSmart";
        options.DefaultAuthenticateScheme = "ApiSmart";
        options.DefaultChallengeScheme = "ApiSmart";
    })
    .AddPolicyScheme("ApiSmart", "Cookie or bearer authentication", options =>
    {
        options.ForwardDefaultSelector = context =>
            context.Request.Headers.Authorization.ToString().StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
                ? JwtBearerDefaults.AuthenticationScheme
                : IdentityConstants.ApplicationScheme;
    })
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = tokenIssuer,
            ValidateAudience = true,
            ValidAudience = tokenAudience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,
            ValidateLifetime = true,
            NameClaimType = ClaimTypes.NameIdentifier,
            RoleClaimType = ClaimTypes.Role,
            ClockSkew = TimeSpan.FromMinutes(1)
        };
    });
builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "CelebrateMyDay.Auth";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    options.LoginPath = "/";
    options.AccessDeniedPath = "/";
    options.SlidingExpiration = true;
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    var database = services.GetRequiredService<MandapDbContext>();
    var roles = services.GetRequiredService<RoleManager<IdentityRole>>();
    await database.Database.EnsureCreatedAsync();
    await database.Database.ExecuteSqlRawAsync(
        "CREATE TABLE IF NOT EXISTS \"UserFavorites\" (" +
        "\"UserId\" TEXT NOT NULL, \"ListingId\" INTEGER NOT NULL, " +
        "PRIMARY KEY (\"UserId\", \"ListingId\"), " +
        "FOREIGN KEY (\"UserId\") REFERENCES \"AspNetUsers\" (\"Id\") ON DELETE CASCADE, " +
        "FOREIGN KEY (\"ListingId\") REFERENCES \"Listings\" (\"Id\") ON DELETE CASCADE)");
    var createAgentRunsTable = databaseProvider.Equals("PostgreSql", StringComparison.OrdinalIgnoreCase)
        ? "CREATE TABLE IF NOT EXISTS \"BusinessAgentRuns\" (" +
          "\"Id\" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, " +
          "\"CreatedAtUtc\" timestamp with time zone NOT NULL, " +
          "\"Summary\" text NOT NULL, \"ModelName\" character varying(120) NOT NULL)"
        : "CREATE TABLE IF NOT EXISTS \"BusinessAgentRuns\" (" +
          "\"Id\" INTEGER NOT NULL CONSTRAINT \"PK_BusinessAgentRuns\" PRIMARY KEY AUTOINCREMENT, " +
          "\"CreatedAtUtc\" TEXT NOT NULL, \"Summary\" TEXT NOT NULL, \"ModelName\" TEXT NOT NULL)";
    await database.Database.ExecuteSqlRawAsync(createAgentRunsTable);

    foreach (var roleName in new[] { "Client", "Provider" })
    {
        if (!await roles.RoleExistsAsync(roleName))
        {
            var result = await roles.CreateAsync(new IdentityRole(roleName));
            if (!result.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Could not create the {roleName} role: {string.Join("; ", result.Errors.Select(error => error.Description))}");
            }
        }
    }

    if (!await database.Listings.AnyAsync())
    {
        database.Listings.AddRange(MandapSeed.Listings);
        await database.SaveChangesAsync();
    }

    var demoListings = await database.Listings
        .Where(listing => listing.ProviderId == null &&
            (listing.Rating != 0 || listing.ReviewCount != 0 || listing.IsVerified))
        .ToListAsync();
    foreach (var listing in demoListings)
    {
        listing.Rating = 0;
        listing.ReviewCount = 0;
        listing.IsVerified = false;
    }
    if (demoListings.Count > 0)
    {
        await database.SaveChangesAsync();
    }
}

app.Use(async (context, next) =>
{
    var isOperationsRequest = context.Request.Path.StartsWithSegments("/ops", StringComparison.OrdinalIgnoreCase) ||
        context.Request.Path.StartsWithSegments("/api/ops", StringComparison.OrdinalIgnoreCase);
    if (isOperationsRequest)
    {
        var host = context.Request.Host.Host;
        var isLocalHost = host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
            host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase) ||
            host.Equals("::1", StringComparison.OrdinalIgnoreCase);
        if (context.Connection.RemoteIpAddress is not { } remoteAddress ||
            !IPAddress.IsLoopback(remoteAddress) ||
            !isLocalHost)
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        var originHeader = context.Request.Headers.Origin.ToString();
        if (HttpMethods.IsPost(context.Request.Method) &&
            !string.IsNullOrEmpty(originHeader) &&
            (!Uri.TryCreate(originHeader, UriKind.Absolute, out var origin) ||
             !origin.Scheme.Equals(context.Request.Scheme, StringComparison.OrdinalIgnoreCase) ||
             !origin.Host.Equals(host, StringComparison.OrdinalIgnoreCase) ||
             origin.Port != (context.Request.Host.Port ?? (context.Request.IsHttps ? 443 : 80))))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return;
        }
    }

    await next();
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseCors("ClientApps");
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { status = "ok", app = "CelebrateMyDay" }));
app.MapGet("/health/ready", async (MandapDbContext database) =>
    await database.Database.CanConnectAsync()
        ? Results.Ok(new { status = "ready", app = "CelebrateMyDay" })
        : Results.StatusCode(StatusCodes.Status503ServiceUnavailable));

app.MapGet("/api/ops/overview", async (BusinessOperationsAgent agent, CancellationToken cancellationToken) =>
    Results.Ok(await agent.GetOverviewAsync(cancellationToken)));
app.MapGet("/api/ops/runs", async (BusinessOperationsAgent agent, CancellationToken cancellationToken) =>
    Results.Ok(await agent.GetRecentRunsAsync(cancellationToken)));
app.MapPost("/api/ops/run", async (BusinessOperationsAgent agent, CancellationToken cancellationToken) =>
    Results.Ok(await agent.RunAsync(cancellationToken)));
app.MapGet("/ops", () => Results.Redirect("/ops/index.html"));

app.MapGet("/api/account", async (ClaimsPrincipal principal, UserManager<MandapUser> users) =>
{
    var user = await users.GetUserAsync(principal);
    if (user is null)
    {
        return Results.Ok(new { authenticated = false });
    }

    var roles = await users.GetRolesAsync(user);
    return Results.Ok(new AccountResponse(user.Id, user.DisplayName, user.Email ?? string.Empty, roles.FirstOrDefault() ?? "Client"));
}).AllowAnonymous();

app.MapPost("/api/account/register", async (
    RegisterRequest request,
    UserManager<MandapUser> users,
    SignInManager<MandapUser> signIn) =>
{
    var displayName = request.DisplayName?.Trim() ?? string.Empty;
    var email = request.Email?.Trim() ?? string.Empty;
    var role = request.AccountType?.Trim();
    if (displayName.Length is < 2 or > 80 || !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email))
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["profile"] = ["Enter a display name (2-80 characters) and a valid email address."]
        });
    }

    if (role is not ("Client" or "Provider"))
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["accountType"] = ["Choose a client or provider account."]
        });
    }

    var user = new MandapUser
    {
        UserName = email,
        Email = email,
        DisplayName = displayName,
        EmailConfirmed = true
    };
    var createResult = await users.CreateAsync(user, request.Password ?? string.Empty);
    if (!createResult.Succeeded)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["identity"] = createResult.Errors.Select(error => error.Description).ToArray()
        });
    }

    var roleResult = await users.AddToRoleAsync(user, role);
    if (!roleResult.Succeeded)
    {
        await users.DeleteAsync(user);
        return Results.Problem(
            "The account was created but could not be assigned its marketplace role.",
            statusCode: StatusCodes.Status500InternalServerError);
    }

    await signIn.SignInAsync(user, isPersistent: true);
    return Results.Ok(new AccountResponse(user.Id, user.DisplayName, user.Email!, role));
}).AllowAnonymous();

app.MapPost("/api/account/login", async (
    LoginRequest request,
    UserManager<MandapUser> users,
    SignInManager<MandapUser> signIn) =>
{
    var email = request.Email?.Trim() ?? string.Empty;
    var user = await users.FindByEmailAsync(email);
    if (user is null)
    {
        return Results.Problem("Email or password is incorrect.", statusCode: StatusCodes.Status401Unauthorized);
    }

    var result = await signIn.PasswordSignInAsync(user, request.Password ?? string.Empty, isPersistent: true, lockoutOnFailure: true);
    if (result.IsLockedOut)
    {
        return Results.Problem("Too many unsuccessful attempts. Try again in a few minutes.", statusCode: StatusCodes.Status423Locked);
    }

    if (!result.Succeeded)
    {
        return Results.Problem("Email or password is incorrect.", statusCode: StatusCodes.Status401Unauthorized);
    }

    var roles = await users.GetRolesAsync(user);
    return Results.Ok(new AccountResponse(user.Id, user.DisplayName, user.Email ?? string.Empty, roles.FirstOrDefault() ?? "Client"));
}).AllowAnonymous();

app.MapPost("/api/account/logout", async (SignInManager<MandapUser> signIn) =>
{
    await signIn.SignOutAsync();
    return Results.NoContent();
}).RequireAuthorization();

app.MapPost("/api/auth/register", async (
    RegisterRequest request,
    UserManager<MandapUser> users,
    AccessTokenService tokens) =>
{
    var displayName = request.DisplayName?.Trim() ?? string.Empty;
    var email = request.Email?.Trim() ?? string.Empty;
    var role = request.AccountType?.Trim();
    if (displayName.Length is < 2 or > 80 || !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email))
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["profile"] = ["Enter a display name (2-80 characters) and a valid email address."]
        });
    }
    if (role is not ("Client" or "Provider"))
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["accountType"] = ["Choose a client or provider account."]
        });
    }

    var user = new MandapUser
    {
        UserName = email,
        Email = email,
        DisplayName = displayName,
        EmailConfirmed = true
    };
    var createResult = await users.CreateAsync(user, request.Password ?? string.Empty);
    if (!createResult.Succeeded)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["identity"] = createResult.Errors.Select(error => error.Description).ToArray()
        });
    }

    var roleResult = await users.AddToRoleAsync(user, role);
    if (!roleResult.Succeeded)
    {
        await users.DeleteAsync(user);
        return Results.Problem(
            "The account was created but could not be assigned its marketplace role.",
            statusCode: StatusCodes.Status500InternalServerError);
    }

    var roles = await users.GetRolesAsync(user);
    return Results.Ok(CreateAuthResponse(user, roles, tokens));
}).AllowAnonymous();

app.MapPost("/api/auth/login", async (
    LoginRequest request,
    UserManager<MandapUser> users,
    SignInManager<MandapUser> signIn,
    AccessTokenService tokens) =>
{
    var user = await users.FindByEmailAsync(request.Email?.Trim() ?? string.Empty);
    if (user is null)
    {
        return Results.Problem("Email or password is incorrect.", statusCode: StatusCodes.Status401Unauthorized);
    }

    var result = await signIn.CheckPasswordSignInAsync(user, request.Password ?? string.Empty, lockoutOnFailure: true);
    if (result.IsLockedOut)
    {
        return Results.Problem("Too many unsuccessful attempts. Try again in a few minutes.", statusCode: StatusCodes.Status423Locked);
    }
    if (!result.Succeeded)
    {
        return Results.Problem("Email or password is incorrect.", statusCode: StatusCodes.Status401Unauthorized);
    }

    var roles = await users.GetRolesAsync(user);
    return Results.Ok(CreateAuthResponse(user, roles, tokens));
}).AllowAnonymous();

app.MapGet("/api/listings", async (
    string? category,
    string? subcategory,
    string? city,
    int? guests,
    decimal? maxPrice,
    bool? verifiedOnly,
    MandapDbContext database) =>
{
    var query = database.Listings.AsNoTracking().Where(listing => listing.IsActive);
    if (!string.IsNullOrWhiteSpace(category) && !category.Equals("All", StringComparison.OrdinalIgnoreCase))
    {
        query = query.Where(listing => listing.Category == category);
    }
    if (!string.IsNullOrWhiteSpace(subcategory))
    {
        query = query.Where(listing => listing.Subcategory == subcategory);
    }
    if (!string.IsNullOrWhiteSpace(city))
    {
        var normalizedCity = city.Trim().ToLowerInvariant();
        query = query.Where(listing => listing.City.ToLower().Contains(normalizedCity));
    }
    if (guests is > 0)
    {
        query = query.Where(listing => listing.Capacity == null || listing.Capacity >= guests);
    }
    if (maxPrice is > 0)
    {
        query = query.Where(listing => listing.Price <= maxPrice);
    }
    if (verifiedOnly == true)
    {
        query = query.Where(listing => listing.IsVerified);
    }

    var listings = await query.OrderByDescending(listing => listing.IsVerified)
        .ThenByDescending(listing => listing.CreatedAtUtc)
        .Take(100)
        .Select(listing => new ListingResponse(
            listing.Id,
            listing.Title,
            listing.Category,
            listing.Subcategory,
            listing.City,
            listing.Description,
            listing.Price,
            listing.PriceUnit,
            listing.Capacity,
            listing.ImageUrl,
            listing.ProviderName,
            listing.Rating,
            listing.ReviewCount,
            listing.IsVerified,
            listing.IsActive))
        .ToListAsync();
    return Results.Ok(listings);
}).AllowAnonymous();

app.MapGet("/api/favorites", async (ClaimsPrincipal principal, MandapDbContext database) =>
{
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var favorites = await database.Favorites.AsNoTracking()
        .Where(favorite => favorite.UserId == userId)
        .Select(favorite => favorite.ListingId)
        .ToListAsync();
    return Results.Ok(favorites);
}).RequireAuthorization();

app.MapPost("/api/favorites/{listingId:int}", async (
    int listingId,
    ClaimsPrincipal principal,
    MandapDbContext database) =>
{
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    if (!await database.Listings.AnyAsync(listing => listing.Id == listingId && listing.IsActive))
    {
        return Results.NotFound();
    }
    if (!await database.Favorites.AnyAsync(favorite => favorite.UserId == userId && favorite.ListingId == listingId))
    {
        database.Favorites.Add(new UserFavorite { UserId = userId!, ListingId = listingId });
        await database.SaveChangesAsync();
    }
    return Results.NoContent();
}).RequireAuthorization();

app.MapDelete("/api/favorites/{listingId:int}", async (
    int listingId,
    ClaimsPrincipal principal,
    MandapDbContext database) =>
{
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var favorite = await database.Favorites.FirstOrDefaultAsync(
        item => item.UserId == userId && item.ListingId == listingId);
    if (favorite is not null)
    {
        database.Favorites.Remove(favorite);
        await database.SaveChangesAsync();
    }
    return Results.NoContent();
}).RequireAuthorization();

app.MapGet("/api/provider/listings", async (ClaimsPrincipal principal, MandapDbContext database) =>
{
    var providerId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var listings = await database.Listings.AsNoTracking()
        .Where(listing => listing.ProviderId == providerId)
        .OrderByDescending(listing => listing.CreatedAtUtc)
        .Select(listing => new ListingResponse(
            listing.Id,
            listing.Title,
            listing.Category,
            listing.Subcategory,
            listing.City,
            listing.Description,
            listing.Price,
            listing.PriceUnit,
            listing.Capacity,
            listing.ImageUrl,
            listing.ProviderName,
            listing.Rating,
            listing.ReviewCount,
            listing.IsVerified,
            listing.IsActive))
        .ToListAsync();
    return Results.Ok(listings);
}).RequireAuthorization(policy => policy.RequireRole("Provider"));

app.MapPost("/api/listings", async (
    ListingRequest request,
    ClaimsPrincipal principal,
    UserManager<MandapUser> users,
    MandapDbContext database) =>
{
    var error = ValidateListing(request);
    if (error is not null)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["listing"] = [error] });
    }

    var provider = await users.GetUserAsync(principal);
    if (provider is null)
    {
        return Results.Unauthorized();
    }

    var listing = ApplyListingRequest(new MandapListing(), request);
    listing.ProviderId = provider.Id;
    listing.ProviderName = provider.DisplayName;
    database.Listings.Add(listing);
    await database.SaveChangesAsync();
    return Results.Created($"/api/listings/{listing.Id}", new { listing.Id });
}).RequireAuthorization(policy => policy.RequireRole("Provider"));

app.MapPut("/api/listings/{id:int}", async (
    int id,
    ListingRequest request,
    ClaimsPrincipal principal,
    MandapDbContext database) =>
{
    var error = ValidateListing(request);
    if (error is not null)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["listing"] = [error] });
    }

    var providerId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var listing = await database.Listings.FirstOrDefaultAsync(item => item.Id == id && item.ProviderId == providerId);
    if (listing is null)
    {
        return Results.NotFound();
    }

    ApplyListingRequest(listing, request);
    await database.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization(policy => policy.RequireRole("Provider"));

app.MapDelete("/api/listings/{id:int}", async (
    int id,
    ClaimsPrincipal principal,
    MandapDbContext database) =>
{
    var providerId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var listing = await database.Listings.FirstOrDefaultAsync(item => item.Id == id && item.ProviderId == providerId);
    if (listing is null)
    {
        return Results.NotFound();
    }

    listing.IsActive = false;
    await database.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization(policy => policy.RequireRole("Provider"));

app.MapPost("/api/listings/{id:int}/activate", async (
    int id,
    ClaimsPrincipal principal,
    MandapDbContext database) =>
{
    var providerId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var listing = await database.Listings.FirstOrDefaultAsync(item => item.Id == id && item.ProviderId == providerId);
    if (listing is null)
    {
        return Results.NotFound();
    }

    listing.IsActive = true;
    await database.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization(policy => policy.RequireRole("Provider"));

app.MapGet("/api/bookings", async (
    ClaimsPrincipal principal,
    UserManager<MandapUser> users,
    MandapDbContext database) =>
{
    var user = await users.GetUserAsync(principal);
    if (user is null)
    {
        return Results.Unauthorized();
    }

    var isProvider = await users.IsInRoleAsync(user, "Provider");
    var query = database.Bookings.AsNoTracking().AsQueryable();
    query = isProvider
        ? query.Where(booking => booking.Listing.ProviderId == user.Id)
        : query.Where(booking => booking.ClientId == user.Id);

    var bookings = await query.OrderByDescending(booking => booking.CreatedAtUtc)
        .Select(booking => new BookingResponse(
            booking.Id,
            booking.ListingId,
            booking.Listing.Title,
            booking.Listing.Category,
            booking.Listing.City,
            booking.Listing.Price,
            booking.Listing.PriceUnit,
            booking.Client.DisplayName,
            booking.Client.Email ?? string.Empty,
            booking.EventDate,
            booking.GuestCount,
            booking.Message,
            booking.Status,
            booking.CreatedAtUtc))
        .ToListAsync();
    return Results.Ok(bookings);
}).RequireAuthorization();

app.MapPost("/api/bookings", async (
    CreateBookingRequest request,
    ClaimsPrincipal principal,
    MandapDbContext database) =>
{
    var clientId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    if (request.EventDate < DateOnly.FromDateTime(DateTime.UtcNow) ||
        request.GuestCount is < 1 or > 10000 ||
        (request.Message?.Length ?? 0) > 1000)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["booking"] = ["Choose a future date, enter 1-10,000 guests, and keep your message under 1,000 characters."]
        });
    }

    var listing = await database.Listings.FirstOrDefaultAsync(item => item.Id == request.ListingId && item.IsActive);
    if (listing is null)
    {
        return Results.NotFound(new { message = "This listing is no longer available." });
    }
    if (listing.Capacity is not null && request.GuestCount > listing.Capacity)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["guestCount"] = [$"This provider lists a capacity of {listing.Capacity} guests."]
        });
    }
    if (listing.ProviderId == clientId)
    {
        return Results.Conflict(new { message = "You cannot book your own listing." });
    }
    if (await database.Bookings.AnyAsync(booking =>
            booking.ClientId == clientId &&
            booking.ListingId == listing.Id &&
            booking.EventDate == request.EventDate &&
            booking.Status == "Requested"))
    {
        return Results.Conflict(new { message = "You already have a pending request for this listing and date." });
    }

    var booking = new EventBooking
    {
        ListingId = listing.Id,
        ClientId = clientId!,
        EventDate = request.EventDate,
        GuestCount = request.GuestCount,
        Message = request.Message?.Trim() ?? string.Empty
    };
    database.Bookings.Add(booking);
    await database.SaveChangesAsync();
    return Results.Created($"/api/bookings/{booking.Id}", new { booking.Id, booking.Status });
}).RequireAuthorization(policy => policy.RequireRole("Client"));

app.MapPut("/api/bookings/{id:int}/status", async (
    int id,
    UpdateBookingStatusRequest request,
    ClaimsPrincipal principal,
    MandapDbContext database) =>
{
    if (request.Status is not ("Accepted" or "Declined"))
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["status"] = ["Choose accepted or declined."]
        });
    }

    var providerId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var booking = await database.Bookings
        .Include(item => item.Listing)
        .FirstOrDefaultAsync(item => item.Id == id && item.Listing.ProviderId == providerId);
    if (booking is null)
    {
        return Results.NotFound();
    }
    if (booking.Status != "Requested")
    {
        return Results.Conflict(new { message = "This request has already been decided." });
    }

    booking.Status = request.Status;
    booking.UpdatedAtUtc = DateTime.UtcNow;
    await database.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization(policy => policy.RequireRole("Provider"));

app.MapPost("/api/bookings/{id:int}/cancel", async (
    int id,
    ClaimsPrincipal principal,
    MandapDbContext database) =>
{
    var clientId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    var booking = await database.Bookings.FirstOrDefaultAsync(item => item.Id == id && item.ClientId == clientId);
    if (booking is null)
    {
        return Results.NotFound();
    }
    if (booking.Status is not ("Requested" or "Accepted"))
    {
        return Results.Conflict(new { message = "This booking can no longer be cancelled." });
    }

    booking.Status = "Cancelled";
    booking.UpdatedAtUtc = DateTime.UtcNow;
    await database.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization(policy => policy.RequireRole("Client"));

app.MapFallback("/api/{**path}", () => Results.NotFound());
app.MapFallbackToFile("index.html");

app.Run();

static AuthResponse CreateAuthResponse(
    MandapUser user,
    IList<string> roles,
    AccessTokenService tokens)
{
    var issued = tokens.Issue(user, roles);
    return new AuthResponse(
        new AccountResponse(user.Id, user.DisplayName, user.Email ?? string.Empty, roles.FirstOrDefault() ?? "Client"),
        issued.Token,
        issued.ExpiresAtUtc);
}

static string? ValidateListing(ListingRequest request)
{
    var categories = new[] { "Venues", "Catering", "Decoration", "Music", "Photography", "Planning" };
    if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 120 ||
        string.IsNullOrWhiteSpace(request.City) || request.City.Trim().Length > 100 ||
        string.IsNullOrWhiteSpace(request.Description) || request.Description.Trim().Length > 2000 ||
        string.IsNullOrWhiteSpace(request.Subcategory) || request.Subcategory.Trim().Length > 80)
    {
        return "Add a title, city, subcategory, and description within the displayed length limits.";
    }
    if (request.Category is null || !categories.Contains(request.Category, StringComparer.Ordinal))
    {
        return "Choose a supported service category.";
    }
    if (request.Price is <= 0 or > 100000000 || request.Capacity is < 1 or > 100000)
    {
        return "Enter a positive rate and a valid guest capacity.";
    }
    if (request.PriceUnit is not ("event onwards" or "per guest" or "package onwards" or "day onwards"))
    {
        return "Choose a supported rate unit.";
    }
    if (!string.IsNullOrWhiteSpace(request.ImageUrl) &&
        (!Uri.TryCreate(request.ImageUrl, UriKind.Absolute, out var imageUri) ||
         imageUri.Scheme is not ("http" or "https")))
    {
        return "The image URL must be an absolute HTTP or HTTPS address.";
    }
    return null;
}

static MandapListing ApplyListingRequest(MandapListing listing, ListingRequest request)
{
    listing.Title = request.Title!.Trim();
    listing.Category = request.Category!;
    listing.Subcategory = request.Subcategory!.Trim();
    listing.City = request.City!.Trim();
    listing.Description = request.Description!.Trim();
    listing.Price = request.Price;
    listing.PriceUnit = request.PriceUnit!;
    listing.Capacity = request.Capacity;
    listing.ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? null : request.ImageUrl.Trim();
    return listing;
}

public sealed record RegisterRequest(string? DisplayName, string? Email, string? Password, string? AccountType);
public sealed record LoginRequest(string? Email, string? Password);
public sealed record ListingRequest(
    string? Title,
    string? Category,
    string? Subcategory,
    string? City,
    string? Description,
    decimal Price,
    string? PriceUnit,
    int? Capacity,
    string? ImageUrl);
public sealed record CreateBookingRequest(int ListingId, DateOnly EventDate, int GuestCount, string? Message);
public sealed record UpdateBookingStatusRequest(string? Status);
public sealed record AccountResponse(string Id, string Name, string Email, string Role);
public sealed record AuthResponse(AccountResponse Account, string AccessToken, DateTime ExpiresAtUtc);
public sealed record ListingResponse(
    int Id,
    string Title,
    string Category,
    string Subcategory,
    string City,
    string Description,
    decimal Price,
    string PriceUnit,
    int? Capacity,
    string? ImageUrl,
    string ProviderName,
    decimal Rating,
    int ReviewCount,
    bool IsVerified,
    bool IsActive = true);
public sealed record BookingResponse(
    int Id,
    int ListingId,
    string ListingTitle,
    string Category,
    string City,
    decimal Price,
    string PriceUnit,
    string ClientName,
    string ClientEmail,
    DateOnly EventDate,
    int GuestCount,
    string Message,
    string Status,
    DateTime CreatedAtUtc);
