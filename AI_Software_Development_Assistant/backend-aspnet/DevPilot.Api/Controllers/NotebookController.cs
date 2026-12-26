using System.Text.Json;
using System.Text.RegularExpressions;
using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Controllers;

/// <summary>
/// Notebook features of the RAG page: Studio outputs, notes, source view and overview.
/// Content is stored by the AI service; this controller checks permissions and translates document ids.
/// </summary>
[ApiController, Route("api/projects/{projectId:long}")]
public sealed class NotebookController(DevPilotDb db, ProjectAccess access, AiGateway ai) : ControllerBase
{
    private static readonly HashSet<string> Kinds = ["report", "slides", "audio", "mindmap", "flashcards", "quiz", "table"];
    public sealed record GenerateInput(string? Kind, Dictionary<string, JsonElement>? Options, List<long>? DocumentIds);
    public sealed record NoteInput(string? Title, string? Content, List<JsonElement>? Refs);
    public sealed record ItemInput(string? Title, string? Content);

    [HttpGet("notebook")]
    public async Task<IActionResult> List(long projectId)
    {
        await access.Read(projectId);
        return Ok(await ai.Post("/rag/notebook/list", new { project_id = projectId }));
    }
    [HttpPost("notebook/generate")]
    public async Task<IActionResult> Generate(long projectId, [FromBody] GenerateInput input)
    {
        await access.Write(projectId);
        if (input.Kind is null || !Kinds.Contains(input.Kind)) throw ApiException.Bad("Unknown Studio kind");
        List<string>? scope = null;
        if (input.DocumentIds is { Count: > 0 })
        {
            if (input.DocumentIds.Count > 200) throw ApiException.Bad("Too many documents selected");
            scope = await db.Documents.AsNoTracking()
                .Where(d => d.ProjectId == projectId && input.DocumentIds.Contains(d.Id))
                .Select(d => d.ExternalId).Distinct().ToListAsync();
            if (scope.Count == 0) throw ApiException.Bad("Nguồn đã chọn không còn trong dự án");
        }
        return Ok(await ai.Post("/rag/notebook/generate", new
        {
            project_id = projectId, kind = input.Kind, options = input.Options ?? new Dictionary<string, JsonElement>(),
            document_ids = scope, user_id = access.UserId
        }));
    }
    [HttpPost("notebook/notes")]
    public async Task<IActionResult> AddNote(long projectId, [FromBody] NoteInput input)
    {
        await access.Write(projectId);
        CheckNote(input.Title, input.Content);
        return Ok(await ai.Post("/rag/notebook/note", new
        {
            project_id = projectId, title = input.Title ?? "", content = input.Content ?? "",
            refs = input.Refs ?? [], user_id = access.UserId
        }));
    }
    [HttpGet("notebook/items/{itemId}")]
    public async Task<IActionResult> Item(long projectId, string itemId)
    {
        await access.Read(projectId);
        return Ok(await ai.Post("/rag/notebook/item", new { project_id = projectId, item_id = Id(itemId) }));
    }
    [HttpPut("notebook/items/{itemId}")]
    public async Task<IActionResult> Update(long projectId, string itemId, [FromBody] ItemInput input)
    {
        await access.Write(projectId);
        CheckNote(input.Title, input.Content);
        return Ok(await ai.Post("/rag/notebook/item/update",
            new { project_id = projectId, item_id = Id(itemId), title = input.Title, content = input.Content }));
    }
    [HttpPost("notebook/items/{itemId}/retry")]
    public async Task<IActionResult> Retry(long projectId, string itemId)
    {
        await access.Write(projectId);
        return Ok(await ai.Post("/rag/notebook/item/retry", new { project_id = projectId, item_id = Id(itemId) }));
    }
    [HttpDelete("notebook/items/{itemId}")]
    public async Task<IActionResult> Remove(long projectId, string itemId)
    {
        await access.Write(projectId);
        return Ok(await ai.Post("/rag/notebook/item/delete", new { project_id = projectId, item_id = Id(itemId) }));
    }
    [HttpPost("notebook/overview")]
    public async Task<IActionResult> Overview(long projectId)
    {
        await access.Read(projectId);
        return Ok(await ai.Post("/rag/notebook/overview", new { project_id = projectId }));
    }
    [HttpGet("documents/{id:long}/content")]
    public async Task<IActionResult> Source(long projectId, long id)
        => Ok(await ai.Post("/rag/notebook/source", new { project_id = projectId, document_id = await ExternalId(projectId, id) }));

    [HttpPost("documents/{id:long}/guide")]
    public async Task<IActionResult> Guide(long projectId, long id)
        => Ok(await ai.Post("/rag/notebook/source/guide", new { project_id = projectId, document_id = await ExternalId(projectId, id) }));

    private async Task<string> ExternalId(long projectId, long id)
    {
        await access.Read(projectId);
        return ProjectAccess.Belongs(await db.Documents.FindAsync(id), projectId, x => x.ProjectId).ExternalId;
    }
    private static string Id(string itemId)
        => Regex.IsMatch(itemId, "^[a-f0-9]{32}$") ? itemId : throw ApiException.Bad("Invalid item id");
    private static void CheckNote(string? title, string? content)
    {
        if (title is { Length: > 200 } || content is { Length: > 60000 }) throw ApiException.Bad("Ghi chú quá dài (tối đa 60.000 ký tự)");
    }
}
