using CelebrateMyDay.Models;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace CelebrateMyDay.Data;

public sealed class MandapDbContext(DbContextOptions<MandapDbContext> options)
    : IdentityDbContext<MandapUser>(options)
{
    public DbSet<MandapListing> Listings => Set<MandapListing>();
    public DbSet<EventBooking> Bookings => Set<EventBooking>();
    public DbSet<UserFavorite> Favorites => Set<UserFavorite>();
    public DbSet<BusinessAgentRun> BusinessAgentRuns => Set<BusinessAgentRun>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<MandapListing>(entity =>
        {
            entity.Property(listing => listing.Price).HasPrecision(18, 2);
            entity.Property(listing => listing.Rating).HasPrecision(3, 2);
            entity.HasIndex(listing => new { listing.Category, listing.City, listing.IsActive });
            entity.HasOne(listing => listing.Provider)
                .WithMany(user => user.Listings)
                .HasForeignKey(listing => listing.ProviderId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<EventBooking>(entity =>
        {
            entity.HasIndex(booking => new { booking.ClientId, booking.EventDate });
            entity.HasOne(booking => booking.Listing)
                .WithMany(listing => listing.Bookings)
                .HasForeignKey(booking => booking.ListingId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(booking => booking.Client)
                .WithMany(user => user.Bookings)
                .HasForeignKey(booking => booking.ClientId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<UserFavorite>(entity =>
        {
            entity.HasKey(favorite => new { favorite.UserId, favorite.ListingId });
            entity.HasOne<MandapUser>()
                .WithMany()
                .HasForeignKey(favorite => favorite.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<MandapListing>()
                .WithMany()
                .HasForeignKey(favorite => favorite.ListingId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<BusinessAgentRun>(entity =>
        {
            entity.Property(run => run.Summary).IsRequired();
            entity.Property(run => run.ModelName).HasMaxLength(120).IsRequired();
            entity.HasIndex(run => run.CreatedAtUtc);
        });
    }
}
