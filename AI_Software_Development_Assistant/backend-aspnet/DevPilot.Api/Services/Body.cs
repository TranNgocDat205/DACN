using System.Text.Json;
namespace DevPilot.Api.Services;
internal static class Body
{
    public static string? String(JsonElement json, string prop, string? fallback = null)
    {
        if (json.ValueKind != JsonValueKind.Object || !json.TryGetProperty(prop, out var item)) return fallback;
        return item.ValueKind == JsonValueKind.Null ? null : item.ValueKind == JsonValueKind.String ? item.GetString() : item.ToString();
    }
    public static long? Number(JsonElement json, string prop, long? fallback = null)
    {
        if (json.ValueKind != JsonValueKind.Object || !json.TryGetProperty(prop, out var item)) return fallback;
        if (item.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) return null;
        return item.ValueKind == JsonValueKind.Number && item.TryGetInt64(out var value) ? value : long.TryParse(item.ToString(), out value) ? value : throw ApiException.Bad("Invalid numeric ID");
    }
    public static bool Has(JsonElement json, string key) => json.ValueKind == JsonValueKind.Object && json.TryGetProperty(key, out _);
    public static string Required(string? s, int max, string name)
        => string.IsNullOrWhiteSpace(s) || s.Length > max ? throw ApiException.Bad($"{name} required (max {max})") : s.Trim();
    public static string Choice(string? raw, string field, params string[] values)
    {
        var s = (raw ?? "").Trim().ToUpperInvariant();
        return values.Contains(s) ? s : throw ApiException.Bad($"Invalid {field}");
    }
}
