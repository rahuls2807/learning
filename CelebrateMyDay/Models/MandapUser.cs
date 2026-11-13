using Microsoft.AspNetCore.Identity;

namespace CelebrateMyDay.Models;

public sealed class MandapUser : IdentityUser
{
    public string DisplayName { get; set; } = string.Empty;
    public ICollection<MandapListing> Listings { get; set; } = new List<MandapListing>();
    public ICollection<EventBooking> Bookings { get; set; } = new List<EventBooking>();
}
