using System.Net.Http.Json;
using System.Text.Json;
using CelebrateMyDay.Data;
using CelebrateMyDay.Models;
using Microsoft.EntityFrameworkCore;

namespace CelebrateMyDay.Services;

public sealed class BusinessOperationsAgent(
    MandapDbContext database,
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<BusinessOperationsAgent> logger)
{
    private const string OllamaEndpoint = "http://127.0.0.1:11434/api/generate";
    private readonly string _modelName = configuration["Agent:OllamaModel"] ?? "qwen2.5:3b";

    public async Task<BusinessOverviewResponse> GetOverviewAsync(CancellationToken cancellationToken)
    {
        var snapshot = await GetSnapshotAsync(cancellationToken);
        var latestRun = await database.BusinessAgentRuns.AsNoTracking()
            .OrderByDescending(run => run.CreatedAtUtc)
            .Select(run => new AgentRunResponse(run.Id, run.CreatedAtUtc, run.Summary, run.ModelName))
            .FirstOrDefaultAsync(cancellationToken);
        var recentBookings = await database.Bookings.AsNoTracking()
            .OrderByDescending(booking => booking.CreatedAtUtc)
            .Take(8)
            .Select(booking => new RecentBookingResponse(
                booking.Id,
                booking.Listing.Title,
                booking.Client.DisplayName,
                booking.EventDate,
                booking.Status,
                booking.CreatedAtUtc))
            .ToListAsync(cancellationToken);

        return new BusinessOverviewResponse(
            snapshot.GeneratedAtUtc,
            snapshot.ActiveListings,
            snapshot.ProviderCount,
            snapshot.PendingBookings,
            snapshot.UpcomingEvents,
            snapshot.EventsToday,
            recentBookings,
            latestRun);
    }

    public async Task<IReadOnlyList<AgentRunResponse>> GetRecentRunsAsync(CancellationToken cancellationToken) =>
        await database.BusinessAgentRuns.AsNoTracking()
            .OrderByDescending(run => run.CreatedAtUtc)
            .Take(30)
            .Select(run => new AgentRunResponse(run.Id, run.CreatedAtUtc, run.Summary, run.ModelName))
            .ToListAsync(cancellationToken);

    public async Task<AgentRunResponse> RunAsync(CancellationToken cancellationToken)
    {
        var snapshot = await GetSnapshotAsync(cancellationToken);
        var (summary, modelName) = await GenerateSummaryAsync(snapshot, cancellationToken);
        var run = new BusinessAgentRun
        {
            CreatedAtUtc = DateTime.UtcNow,
            Summary = summary,
            ModelName = modelName
        };
        database.BusinessAgentRuns.Add(run);
        await database.SaveChangesAsync(cancellationToken);
        return new AgentRunResponse(run.Id, run.CreatedAtUtc, run.Summary, run.ModelName);
    }

    public async Task RunDailyIfDueAsync(CancellationToken cancellationToken)
    {
        var latestRunUtc = await database.BusinessAgentRuns.AsNoTracking()
            .OrderByDescending(run => run.CreatedAtUtc)
            .Select(run => (DateTime?)run.CreatedAtUtc)
            .FirstOrDefaultAsync(cancellationToken);
        if (latestRunUtc is not null && latestRunUtc.Value.ToLocalTime().Date == DateTime.Now.Date)
        {
            return;
        }

        await RunAsync(cancellationToken);
    }

    private async Task<OperationsSnapshot> GetSnapshotAsync(CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var providerRoleId = await database.Roles.AsNoTracking()
            .Where(role => role.Name == "Provider")
            .Select(role => role.Id)
            .FirstOrDefaultAsync(cancellationToken);
        var providerCount = string.IsNullOrEmpty(providerRoleId)
            ? 0
            : await database.UserRoles.CountAsync(role => role.RoleId == providerRoleId, cancellationToken);
        var activeListings = await database.Listings.CountAsync(listing => listing.IsActive, cancellationToken);
        var pendingBookings = await database.Bookings.CountAsync(booking => booking.Status == "Requested", cancellationToken);
        var upcomingEvents = await database.Bookings.CountAsync(
            booking => booking.Status == "Accepted" && booking.EventDate >= today,
            cancellationToken);
        var eventsToday = await database.Bookings.CountAsync(
            booking => booking.Status == "Accepted" && booking.EventDate == today,
            cancellationToken);

        return new OperationsSnapshot(
            DateTime.UtcNow,
            activeListings,
            providerCount,
            pendingBookings,
            upcomingEvents,
            eventsToday);
    }

    private async Task<(string Summary, string ModelName)> GenerateSummaryAsync(
        OperationsSnapshot snapshot,
        CancellationToken cancellationToken)
    {
        var fallback = BuildRulesBasedSummary(snapshot);
        try
        {
            var client = httpClientFactory.CreateClient("LocalOllama");
            using var response = await client.PostAsJsonAsync(
                OllamaEndpoint,
                new
                {
                    model = _modelName,
                    stream = false,
                    prompt = BuildPrompt(snapshot)
                },
                cancellationToken);
            response.EnsureSuccessStatusCode();

            await using var content = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var document = await JsonDocument.ParseAsync(content, cancellationToken: cancellationToken);
            if (document.RootElement.ValueKind != JsonValueKind.Object ||
                !document.RootElement.TryGetProperty("response", out var responseElement) ||
                responseElement.ValueKind != JsonValueKind.String ||
                string.IsNullOrWhiteSpace(responseElement.GetString()))
            {
                logger.LogWarning("Ollama returned an empty report; using the rules-based report.");
                return (fallback, "Rules-based local report (Ollama returned no summary)");
            }

            var summary = responseElement.GetString()!.Trim();
            return (summary[..Math.Min(summary.Length, 4000)], $"Ollama: {_modelName}");
        }
        catch (HttpRequestException exception)
        {
            logger.LogWarning(exception, "The local Ollama model is unavailable; using the rules-based report.");
            return (fallback, "Rules-based local report (Ollama unavailable)");
        }
        catch (OperationCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "The local Ollama model timed out; using the rules-based report.");
            return (fallback, "Rules-based local report (Ollama timed out)");
        }
        catch (JsonException exception)
        {
            logger.LogWarning(exception, "The local Ollama response was invalid; using the rules-based report.");
            return (fallback, "Rules-based local report (invalid Ollama response)");
        }
    }

    private static string BuildRulesBasedSummary(OperationsSnapshot snapshot) =>
        $"Daily operations check ({snapshot.GeneratedAtUtc.ToLocalTime():yyyy-MM-dd HH:mm}): " +
        $"{snapshot.ActiveListings} active listings across {snapshot.ProviderCount} registered providers; " +
        $"{snapshot.PendingBookings} booking requests await provider review; " +
        $"{snapshot.UpcomingEvents} accepted events are upcoming, including {snapshot.EventsToday} today. " +
        "No customer-facing messages or booking decisions were made.";

    private static string BuildPrompt(OperationsSnapshot snapshot) =>
        "Write a concise internal daily operations report for a local event-booking marketplace. " +
        "Use only these facts; do not infer revenue, availability, or customer sentiment. " +
        "List any pending booking requests as items for a human to review. " +
        "Do not send messages, accept or decline bookings, or claim any action was taken. " +
        "Keep the report under 150 words.\n" +
        $"Active listings: {snapshot.ActiveListings}\n" +
        $"Registered providers: {snapshot.ProviderCount}\n" +
        $"Booking requests awaiting provider review: {snapshot.PendingBookings}\n" +
        $"Accepted upcoming events: {snapshot.UpcomingEvents}\n" +
        $"Accepted events today: {snapshot.EventsToday}";

    private sealed record OperationsSnapshot(
        DateTime GeneratedAtUtc,
        int ActiveListings,
        int ProviderCount,
        int PendingBookings,
        int UpcomingEvents,
        int EventsToday);
}

public sealed record BusinessOverviewResponse(
    DateTime GeneratedAtUtc,
    int ActiveListings,
    int ProviderCount,
    int PendingBookings,
    int UpcomingEvents,
    int EventsToday,
    IReadOnlyList<RecentBookingResponse> RecentBookings,
    AgentRunResponse? LatestRun);

public sealed record RecentBookingResponse(
    int Id,
    string ListingTitle,
    string ClientName,
    DateOnly EventDate,
    string Status,
    DateTime CreatedAtUtc);

public sealed record AgentRunResponse(int Id, DateTime CreatedAtUtc, string Summary, string ModelName);
