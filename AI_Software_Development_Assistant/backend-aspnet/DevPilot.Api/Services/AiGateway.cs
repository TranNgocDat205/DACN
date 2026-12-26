using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
namespace DevPilot.Api.Services;
public sealed class AiGateway(HttpClient http, IConfiguration cfg)
{
    private Uri Base()
    {
        var raw = cfg["Ai:BaseUrl"] ?? "";
        if (!Uri.TryCreate(raw, UriKind.Absolute, out var url) ||
            (url.Scheme != "https" && !(url.Scheme == "http" && (url.Host == "localhost" || url.Host == "127.0.0.1"))))
            throw new ApiException(503, "Ai:BaseUrl must be HTTPS (or local HTTP for development)");
        return url;
    }
    private HttpRequestMessage Request(HttpMethod method, string path)
    {
        var key = cfg["Ai:InternalKey"];
        if (string.IsNullOrWhiteSpace(key) || key.StartsWith("SAME_KEY", StringComparison.OrdinalIgnoreCase)) throw new ApiException(503, "AI internal key not configured");
        var request = new HttpRequestMessage(method, new Uri(Base(), path.TrimStart('/')));
        request.Headers.Add("X-Internal-Key", key);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        return request;
    }
    private async Task<JsonElement> Send(HttpRequestMessage request)
    {
        try
        {
            using (request)
            using (var response = await http.SendAsync(request))
            {
                var payload = await response.Content.ReadAsStringAsync();
                if (!response.IsSuccessStatusCode) throw Failure((int)response.StatusCode, payload);
                using var json = JsonDocument.Parse(payload);
                return json.RootElement.Clone();
            }
        }
        catch (ApiException) { throw; }
        catch (Exception) { throw new ApiException(502, "Cannot reach configured AI service"); }
    }
    /// <summary>FastAPI answers {"detail":"..."}: show that reason instead of only the status code.</summary>
    private static ApiException Failure(int status, string payload)
    {
        var reason = $"AI service returned HTTP {status}";
        try
        {
            using var json = JsonDocument.Parse(payload);
            if (json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty("detail", out var detail)
                && detail.ValueKind == JsonValueKind.String)
            {
                var text = detail.GetString() ?? "";
                reason = "AI service: " + text[..Math.Min(350, text.Length)];
            }
        }
        catch (JsonException) { /* keep the status code */ }
        return new ApiException(status is >= 400 and < 500 and not 401 ? 400 : 502, reason);
    }
    public Task<JsonElement> Health() => Send(Request(HttpMethod.Get, "/health"));
    public Task<JsonElement> Post(string path, object body)
    {
        var req = Request(HttpMethod.Post, path);
        req.Content = new StringContent(JsonSerializer.Serialize(body, new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower }), Encoding.UTF8, "application/json");
        return Send(req);
    }
    public Task<JsonElement> Upload(long projectId, IFormFile file)
    {
        var req = Request(HttpMethod.Post, "/rag/upload");
        var form = new MultipartFormDataContent();
        form.Add(new StringContent(projectId.ToString()), "project_id");
        var content = new StreamContent(file.OpenReadStream());
        content.Headers.ContentType = new MediaTypeHeaderValue(file.ContentType ?? "application/octet-stream");
        form.Add(content, "file", Path.GetFileName(file.FileName));
        req.Content = form;
        return Send(req);
    }
    public async Task<bool> DeleteDocument(long projectId, string documentId)
    {
        // True means the document was already absent from the project's RAG index.
        using var request = Request(HttpMethod.Delete, $"/rag/documents/{projectId}/{Uri.EscapeDataString(documentId)}");
        try
        {
            using var response = await http.SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();
            if (response.IsSuccessStatusCode)
            {
                try
                {
                    using var json = JsonDocument.Parse(body);
                    return json.RootElement.ValueKind == JsonValueKind.Object &&
                        json.RootElement.TryGetProperty("already_missing", out var missing) && missing.ValueKind == JsonValueKind.True;
                }
                catch (JsonException) { return false; } // Older FastAPI may return an empty successful body.
            }
            if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
            {
                try
                {
                    using var json = JsonDocument.Parse(body);
                    if (json.RootElement.ValueKind == JsonValueKind.Object &&
                        json.RootElement.TryGetProperty("detail", out var detail) &&
                        detail.ValueKind == JsonValueKind.String && detail.GetString() == "Document not found")
                        return true;
                }
                catch (JsonException) { }
            }
            throw new ApiException(502, $"AI service document deletion failed (HTTP {(int)response.StatusCode})");
        }
        catch (HttpRequestException)
        {
            throw new ApiException(502, "Cannot contact FastAPI to delete document");
        }
        catch (TaskCanceledException)
        {
            throw new ApiException(504, "FastAPI document deletion timed out");
        }
    }
}
