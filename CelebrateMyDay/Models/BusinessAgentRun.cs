namespace CelebrateMyDay.Models;

public sealed class BusinessAgentRun
{
    public int Id { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public string Summary { get; set; } = string.Empty;
    public string ModelName { get; set; } = string.Empty;
}
