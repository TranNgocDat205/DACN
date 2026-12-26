using System.Text.Json;
using System.Text.RegularExpressions;
using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Controllers;

[ApiController, Route("api/projects/{projectId:long}")]
public sealed class DocumentsController(DevPilotDb db, ProjectAccess access, AiGateway ai) : ControllerBase
{
    public sealed record SearchInput(string? Query, int? Limit);
    public sealed record ImportInput(string? SourceId);
    public sealed record ImportUrlInput(string? Url);
    public sealed record Turn(string? Role, string? Text);
    public sealed record QuestionInput(string? Question, bool? IncludeOfficialSources, List<long>? DocumentIds,
        List<Turn>? History, string? Style, string? Length);
    private static string Field(JsonElement j, string key, string fallback = "")
        => j.ValueKind == JsonValueKind.Object && j.TryGetProperty(key, out var x) && x.ValueKind != JsonValueKind.Null ? x.ToString() : fallback;
    private static int Number(JsonElement j, string key)
        => int.TryParse(Field(j, key, "0"), out var value) ? value : 0;
    private static DateTime? Instant(JsonElement j, string key)
        => DateTime.TryParse(Field(j, key), out var time) ? time.ToUniversalTime() : null;

    [HttpGet("documents")]
    public async Task<IActionResult> List(long projectId)
    {
        await access.Read(projectId);
        return Ok(await db.Documents.AsNoTracking().Where(d => d.ProjectId == projectId).OrderByDescending(d => d.CreatedAt).ToListAsync());
    }
    [HttpPost("documents"), RequestSizeLimit(10 * 1024 * 1024 + 1024 * 256)]
    public async Task<IActionResult> Upload(long projectId, [FromForm] IFormFile file)
    {
        await access.Write(projectId);
        if (file is null || file.Length == 0 || file.Length > 10 * 1024 * 1024) throw ApiException.Bad("File 1–10 MB required");
        var name = Path.GetFileName(file.FileName.Replace('\\', '/'));
        if (name.Length > 255 || !Regex.IsMatch(name, @"\.(pdf|docx|txt|md)$", RegexOptions.IgnoreCase))
            throw ApiException.Bad("Only PDF, DOCX, TXT, MD allowed");
        var response = await ai.Upload(projectId, file);
        var externalId = Field(response, "document_id");
        if (externalId.Length == 0) throw new ApiException(502, "AI document ID missing");
        // Identical content already indexed in this project: reuse the existing row, no duplicate.
        if (response.ValueKind == JsonValueKind.Object && response.TryGetProperty("already_indexed", out var dup) && dup.ValueKind == JsonValueKind.True)
        {
            var same = await db.Documents.FirstOrDefaultAsync(d => d.ProjectId == projectId && d.ExternalId == externalId);
            if (same is not null) return Ok(same);
        }
        var doc = new ProjectDocument { ProjectId = projectId, Filename = name, ExternalId = externalId,
            ChunkCount = Number(response, "chunks"), UploadedBy = access.UserId };
        db.Documents.Add(doc); await db.SaveChangesAsync(); return Ok(doc);
    }
    [HttpDelete("documents/{id:long}")]
    public async Task<IActionResult> Delete(long projectId, long id)
    {
        await access.Write(projectId);
        var doc = ProjectAccess.Belongs(await db.Documents.FindAsync(id), projectId, x => x.ProjectId);
        var indexAlreadyMissing = await ai.DeleteDocument(projectId, doc.ExternalId);
        db.Documents.Remove(doc);
        await db.SaveChangesAsync();
        return Ok(new { removed = true, indexAlreadyMissing });
    }
    [HttpPost("official-sources/search")]
    public async Task<IActionResult> Search(long projectId, [FromBody] SearchInput input)
    {
        await access.Read(projectId); var query = (input.Query ?? "").Trim();
        if (query.Length > 300) throw ApiException.Bad("Query too long");
        return Ok(await ai.Post("/rag/official/catalog", new { query, limit = Math.Clamp(input.Limit ?? 10, 1, 25) }));
    }
    [HttpPost("official-sources/discover")]
    public async Task<IActionResult> Discover(long projectId, [FromBody] SearchInput input)
    {
        await access.Read(projectId); var query = (input.Query ?? "").Trim();
        if (query.Length > 300) throw ApiException.Bad("Query too long");
        return Ok(await ai.Post("/rag/official/discover", new { query, limit = Math.Clamp(input.Limit ?? 12, 1, 25) }));
    }
    [HttpPost("official-sources/import")]
    public async Task<IActionResult> Import(long projectId, [FromBody] ImportInput input)
    {
        await access.Write(projectId); var source = input.SourceId ?? "";
        if (!Regex.IsMatch(source, "^[a-z0-9-]{1,80}$")) throw ApiException.Bad("Invalid official source ID");
        var previous = await db.Documents.FirstOrDefaultAsync(d => d.ProjectId == projectId && d.ExternalId == "official-" + source);
        if (previous is not null) return Ok(previous);
        var result = await ai.Post("/rag/official/import", new { project_id = projectId, source_id = source });
        return Ok(await SaveOfficial(projectId, result));
    }
    [HttpPost("official-sources/import-url")]
    public async Task<IActionResult> ImportUrl(long projectId, [FromBody] ImportUrlInput input)
    {
        await access.Write(projectId);
        var url = input.Url ?? "";
        if (url.Length > 800 || !Uri.TryCreate(url, UriKind.Absolute, out var parsed) || parsed.Scheme != "https")
            throw ApiException.Bad("HTTPS URL required");
        var previous = await db.Documents.FirstOrDefaultAsync(d => d.ProjectId == projectId && d.SourceUrl == url);
        if (previous is not null) return Ok(previous);
        // Server-side FastAPI has an independent approved-host allowlist; do not fetch arbitrary URLs here.
        var result = await ai.Post("/rag/official/import-url", new { project_id = projectId, url });
        if (!Regex.IsMatch(Field(result, "document_id"), "^official-web-[a-f0-9]{32}$"))
            throw new ApiException(502, "Invalid official document ID");
        return Ok(await SaveOfficial(projectId, result, url));
    }
    private async Task<ProjectDocument> SaveOfficial(long projectId, JsonElement result, string? fallbackUrl = null)
    {
        var ext = Field(result, "document_id");
        if (ext.Length == 0 || ext.Length > 100) throw new ApiException(502, "Invalid document ID");
        var existing = await db.Documents.FirstOrDefaultAsync(d => d.ProjectId == projectId && d.ExternalId == ext);
        if (existing is not null) return existing;
        var doc = new ProjectDocument {
            ProjectId = projectId, ExternalId = ext, Filename = Field(result, "filename", "Official documentation")[..Math.Min(255, Field(result, "filename", "Official documentation").Length)],
            ChunkCount = Number(result, "chunks"), UploadedBy = access.UserId, SourceType = "OFFICIAL",
            SourceUrl = Field(result, "sourceUrl", fallbackUrl ?? ""),
            Publisher = Field(result, "publisher", "")[..Math.Min(140, Field(result, "publisher").Length)],
            FetchedAt = Instant(result, "fetchedAt")
        };
        db.Documents.Add(doc); await db.SaveChangesAsync(); return doc;
    }
    [HttpPost("chat")]
    public async Task<IActionResult> Chat(long projectId, [FromBody] QuestionInput input)
    {
        await access.Read(projectId); var question = input.Question?.Trim() ?? "";
        if (question.Length is < 1 or > 3000) throw ApiException.Bad("Question required (max 3000)");
        List<string>? scope = null;
        if (input.DocumentIds is { Count: > 0 })
        {
            if (input.DocumentIds.Count > 200) throw ApiException.Bad("Too many documents selected");
            // Only documents of THIS project may be used as scope.
            scope = await db.Documents.AsNoTracking()
                .Where(d => d.ProjectId == projectId && input.DocumentIds.Contains(d.Id))
                .Select(d => d.ExternalId).Distinct().ToListAsync();
            if (scope.Count == 0) throw ApiException.Bad("Tài liệu đã chọn không còn trong dự án");
        }
        // Only the latest turns, trimmed: they help the model understand a follow-up question.
        var history = (input.History ?? []).Where(t => t.Role is "user" or "ai" && t.Text is not null).TakeLast(6)
            .Select(t => new { role = t.Role, text = t.Text!.Length > 2000 ? t.Text[..2000] : t.Text }).ToList();
        return Ok(await ai.Post("/rag/chat", new
        {
            project_id = projectId, question, include_official_sources = input.IncludeOfficialSources == true, document_ids = scope,
            history, style = input.Style is "tutor" or "analyst" ? input.Style : "default",
            length = input.Length is "short" or "long" ? input.Length : "default"
        }));
    }
}
