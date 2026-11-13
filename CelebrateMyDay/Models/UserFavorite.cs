namespace CelebrateMyDay.Models;

public sealed class UserFavorite
{
    public string UserId { get; set; } = string.Empty;
    public int ListingId { get; set; }
}
