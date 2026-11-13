namespace CelebrateMyDay.Models;

public sealed class EventBooking
{
    public int Id { get; set; }
    public int ListingId { get; set; }
    public MandapListing Listing { get; set; } = null!;
    public string ClientId { get; set; } = string.Empty;
    public MandapUser Client { get; set; } = null!;
    public DateOnly EventDate { get; set; }
    public int GuestCount { get; set; }
    public string Message { get; set; } = string.Empty;
    public string Status { get; set; } = "Requested";
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; set; }
}
