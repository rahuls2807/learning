using CelebrateMyDay.Models;

namespace CelebrateMyDay.Data;

public static class MandapSeed
{
    public static readonly MandapListing[] Listings =
    [
        new()
        {
            Title = "The Gulmohar Courtyard", Category = "Venues", Subcategory = "Mandap",
            City = "Jaipur, Rajasthan", Description = "A leafy courtyard for wedding rituals, family gatherings, and an evening of dancing. Includes a dedicated event coordinator and bridal suite.",
            Price = 185000, PriceUnit = "event onwards", Capacity = 650, ProviderName = "Gulmohar Events",
            ImageUrl = "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "Noor Mahal by the Lake", Category = "Venues", Subcategory = "Party Hall",
            City = "Jaipur, Rajasthan", Description = "An elegant indoor hall and lakeside lawn with flexible seating, guest rooms, and a celebration team.",
            Price = 260000, PriceUnit = "event onwards", Capacity = 1200, ProviderName = "Noor Hospitality",
            ImageUrl = "https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "Rangrez Royal Banquets", Category = "Venues", Subcategory = "Party Hall",
            City = "Jaipur, Rajasthan", Description = "A modern, air-conditioned hall with flexible layouts, custom lighting, and guest parking.",
            Price = 138000, PriceUnit = "event onwards", Capacity = 450, ProviderName = "Rangrez Events",
            ImageUrl = "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "Saffron & Sage Kitchen", Category = "Catering", Subcategory = "Live stations",
            City = "Jaipur, Rajasthan", Description = "Seasonal menus and regional favourites for intimate dinners or family feasts. Tastings are available before you book.",
            Price = 1450, PriceUnit = "per guest", Capacity = 1200, ProviderName = "Meera's Kitchen",
            ImageUrl = "https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "Mehfil by Ritu", Category = "Catering", Subcategory = "Vegetarian & Jain",
            City = "Jaipur, Rajasthan", Description = "Rajasthani family recipes, Jain options, and a live sweets counter prepared fresh for your celebration.",
            Price = 890, PriceUnit = "per guest", Capacity = 900, ProviderName = "Ritu & Family",
            ImageUrl = "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "Marigold & Mogra Studio", Category = "Decoration", Subcategory = "Floral mandap",
            City = "Jaipur, Rajasthan", Description = "Thoughtful floral work, custom palettes, and considered details to create a setting around your venue and rituals.",
            Price = 95000, PriceUnit = "package onwards", Capacity = 1000, ProviderName = "Naina & Studio",
            ImageUrl = "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "Rang Mahal Lights & Decor", Category = "Decoration", Subcategory = "Lighting & stage",
            City = "Jaipur, Rajasthan", Description = "Lighting, stage backdrops, and flexible decor add-ons to suit your venue and budget.",
            Price = 52000, PriceUnit = "package onwards", Capacity = 800, ProviderName = "Deepak's Crew",
            ImageUrl = "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "The Brass Band Co.", Category = "Music", Subcategory = "Live band",
            City = "Jaipur, Rajasthan", Description = "A live band for baraat entrances, cocktail evenings, and a lively dance floor. Sound equipment is included.",
            Price = 42000, PriceUnit = "package onwards", Capacity = 1500, ProviderName = "Rohan & The Brass",
            ImageUrl = "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "Little Things Photo Co.", Category = "Photography", Subcategory = "Wedding photography",
            City = "Jaipur, Rajasthan", Description = "A candid photo team for the happy tears, family portraits, and all the in-between moments.",
            Price = 78000, PriceUnit = "package onwards", Capacity = 2000, ProviderName = "Ishita & Kabir",
            ImageUrl = "https://images.unsplash.com/photo-1537633552985-df8429e8048b?auto=format&fit=crop&w=1000&q=82",
        },
        new()
        {
            Title = "Anokhi Celebrations", Category = "Planning", Subcategory = "Full-service planner",
            City = "Jaipur, Rajasthan", Description = "A steady hand for the timeline, vendors, and all the little details that add up to a joyful day.",
            Price = 125000, PriceUnit = "package onwards", Capacity = 1500, ProviderName = "Anokhi Team",
            ImageUrl = "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1000&q=82",
        }
    ];
}
