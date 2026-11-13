namespace CelebrateMyDay.Models;

public sealed class MandapListing
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Subcategory { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public string PriceUnit { get; set; } = "event onwards";
    public int? Capacity { get; set; }
    public string? ImageUrl { get; set; }
    public string ProviderName { get; set; } = string.Empty;
    public string? ProviderId { get; set; }
    public MandapUser? Provider { get; set; }
    public decimal Rating { get; set; }
    public int ReviewCount { get; set; }
    public bool IsVerified { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public ICollection<EventBooking> Bookings { get; set; } = new List<EventBooking>();
}
