using System.Text.Json;
using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Controllers;

[ApiController, Route("api/projects/{projectId:long}")]
public sealed class WorkController(DevPilotDb db, ProjectAccess access, AiGateway ai) : ControllerBase
{
    private async Task<Requirement> Req(long p, long id) => ProjectAccess.Belongs(await db.Requirements.FindAsync(id), p, r => r.ProjectId);
    private async Task<Story> Story(long p, long id) => ProjectAccess.Belongs(await db.Stories.FindAsync(id), p, s => s.ProjectId);
    private async Task<Sprint> Sprint(long p, long id) => ProjectAccess.Belongs(await db.Sprints.FindAsync(id), p, s => s.ProjectId);
    private async Task<WorkTask> Task(long p, long id) => ProjectAccess.Belongs(await db.Tasks.FindAsync(id), p, t => t.ProjectId);

    private static void Edit(Requirement r, JsonElement x)
    {
        r.Title = Body.Required(Body.String(x, "title", r.Title), 200, "Title");
        r.Description = Body.String(x, "description", r.Description) ?? "";
        r.Priority = Body.Choice(Body.String(x, "priority", r.Priority), "priority", "LOW", "MEDIUM", "HIGH", "CRITICAL");
        r.Type = Body.Choice(Body.String(x, "type", r.Type), "type", "FUNCTIONAL", "NON_FUNCTIONAL");
        r.Status = Body.Choice(Body.String(x, "status", r.Status), "status", "DRAFT", "ANALYZING", "APPROVED", "IN_DEVELOPMENT", "COMPLETED");
    }
    private static void Edit(Sprint s, JsonElement x)
    {
        s.Name = Body.Required(Body.String(x, "name", s.Name), 180, "Sprint name");
        s.Goal = Body.String(x, "goal", s.Goal) ?? "";
        s.StartDate = Body.String(x, "startDate", s.StartDate);
        s.EndDate = Body.String(x, "endDate", s.EndDate);
        s.Status = Body.Choice(Body.String(x, "status", s.Status), "status", "PLANNED", "ACTIVE", "COMPLETED");
        if (s.StartDate is not null && s.EndDate is not null && string.CompareOrdinal(s.StartDate, s.EndDate) > 0)
            throw ApiException.Bad("Start date must precede end date");
    }
    private async Task Edit(long p, WorkTask t, JsonElement x)
    {
        t.Title = Body.Required(Body.String(x, "title", t.Title), 230, "Task title");
        t.Description = Body.String(x, "description", t.Description) ?? "";
        t.Priority = Body.Choice(Body.String(x, "priority", t.Priority), "priority", "LOW", "MEDIUM", "HIGH", "CRITICAL");
        t.Status = Body.Choice(Body.String(x, "status", t.Status), "status", "TODO", "IN_PROGRESS", "REVIEW", "DONE");
        t.DueDate = Body.String(x, "dueDate", t.DueDate);
        if (Body.Has(x, "storyId"))
        {
            t.StoryId = Body.Number(x, "storyId");
            if (t.StoryId.HasValue) await Story(p, t.StoryId.Value);
        }
        if (Body.Has(x, "sprintId"))
        {
            t.SprintId = Body.Number(x, "sprintId");
            if (t.SprintId.HasValue) await Sprint(p, t.SprintId.Value);
        }
        if (Body.Has(x, "assigneeId"))
        {
            t.AssigneeId = Body.Number(x, "assigneeId");
            if (t.AssigneeId.HasValue && !await db.Members.AnyAsync(m => m.ProjectId == p && m.UserId == t.AssigneeId))
                throw ApiException.Bad("Assignee must be a project member");
        }
    }

    [HttpGet("requirements")]
    public async Task<IActionResult> Requirements(long projectId)
    {
        await access.Read(projectId);
        return Ok(await db.Requirements.AsNoTracking().Where(r => r.ProjectId == projectId).OrderByDescending(r => r.CreatedAt).ToListAsync());
    }
    [HttpPost("requirements")]
    public async Task<IActionResult> CreateRequirement(long projectId, [FromBody] JsonElement x)
    {
        await access.Write(projectId);
        var r = new Requirement { ProjectId = projectId }; Edit(r, x);
        db.Requirements.Add(r); await db.SaveChangesAsync(); return Ok(r);
    }
    [HttpPut("requirements/{id:long}")]
    public async Task<IActionResult> UpdateRequirement(long projectId, long id, [FromBody] JsonElement x)
    {
        await access.Write(projectId);
        var r = await Req(projectId, id);
        var oldName = r.Title; var oldDesc = r.Description;
        Edit(r, x);
        if (oldName != r.Title || oldDesc != r.Description)
        {
            db.Versions.Add(new RequirementVersion { ProjectId = projectId, RequirementId = id,
                OldTitle = oldName, OldDescription = oldDesc, NewTitle = r.Title,
                NewDescription = r.Description, ChangedBy = access.UserId, Source = "MANUAL" });
            // Do not retain an AI analysis for an edited requirement.
            r.AiAnalysis = null;
            foreach (var report in await db.ImpactReports.Where(q => q.ProjectId == projectId && q.RequirementId == id && q.Status == "PREVIEW").ToListAsync())
                report.Status = "STALE";
            foreach (var conflict in await db.Conflicts.Where(c => c.ProjectId == projectId && (c.FirstRequirementId == id || c.SecondRequirementId == id)).ToListAsync())
                conflict.Status = "STALE";
            var linkedStories = await db.Stories.Where(st => st.ProjectId == projectId && st.RequirementId == id).Select(st => st.Id).ToListAsync();
            var linkedCriteria = await db.Criteria.Where(cr => cr.ProjectId == projectId && linkedStories.Contains(cr.StoryId)).Select(cr => cr.Id).ToListAsync();
            foreach (var verification in await db.Verifications.Where(v => v.ProjectId == projectId && linkedCriteria.Contains(v.CriterionId)).ToListAsync())
            {
                verification.Status = "NOT_RUN";
                verification.Notes = "Cần kiểm thử lại do Requirement thay đổi";
                verification.VerifiedAt = null; verification.VerifiedBy = null;
            }
        }
        await db.SaveChangesAsync(); return Ok(r);
    }
    [HttpDelete("requirements/{id:long}")]
    public async Task<IActionResult> DeleteRequirement(long projectId, long id)
    {
        await access.Write(projectId);
        var r = await Req(projectId, id);
        if (await db.Stories.AnyAsync(s => s.RequirementId == id && s.ProjectId == projectId))
            throw ApiException.Conflict("Delete child stories first");
        db.Requirements.Remove(r);
        db.Versions.RemoveRange(db.Versions.Where(v => v.ProjectId == projectId && v.RequirementId == id));
        db.ImpactReports.RemoveRange(db.ImpactReports.Where(v => v.ProjectId == projectId && v.RequirementId == id));
        db.Conflicts.RemoveRange(db.Conflicts.Where(c => c.ProjectId == projectId && (c.FirstRequirementId == id || c.SecondRequirementId == id)));
        await db.SaveChangesAsync(); return NoContent();
    }
    [HttpPost("requirements/{id:long}/analyze")]
    public async Task<IActionResult> Analyze(long projectId, long id)
    {
        await access.Write(projectId);
        var r = await Req(projectId, id);
        var answer = await ai.Post("/ai/analyze", new { title = r.Title, description = r.Description });
        r.AiAnalysis = answer.GetRawText(); r.Status = "ANALYZING";
        await db.SaveChangesAsync(); return Ok(answer);
    }
    [HttpGet("stories")]
    public async Task<IActionResult> Stories(long projectId)
    {
        await access.Read(projectId);
        return Ok(await db.Stories.AsNoTracking().Where(s => s.ProjectId == projectId).OrderByDescending(s => s.CreatedAt).ToListAsync());
    }
    [HttpGet("criteria")]
    public async Task<IActionResult> Criteria(long projectId)
    {
        await access.Read(projectId);
        return Ok(await db.Criteria.AsNoTracking().Where(s => s.ProjectId == projectId).ToListAsync());
    }
    [HttpPost("requirements/{id:long}/generate-stories")]
    public async Task<IActionResult> GenerateStories(long projectId, long id)
    {
        await access.Write(projectId);
        var r = await Req(projectId, id);
        var answer = await ai.Post("/ai/stories", new { title = r.Title, description = r.Description });
        var stories = new List<Story>();
        if (answer.TryGetProperty("stories", out var rows) && rows.ValueKind == JsonValueKind.Array)
        foreach (var item in rows.EnumerateArray())
        {
            var s = new Story { ProjectId = projectId, RequirementId = id,
                Title = Body.Required(Body.String(item, "title", "User story"), 240, "Story title"),
                Narrative = Body.String(item, "narrative", ""), Priority = r.Priority };
            db.Stories.Add(s); stories.Add(s);
        }
        await db.SaveChangesAsync(); return Ok(stories);
    }
    [HttpPost("stories")]
    public async Task<IActionResult> CreateStory(long projectId, [FromBody] JsonElement x)
    {
        await access.Write(projectId);
        var rid = Body.Number(x, "requirementId") ?? throw ApiException.Bad("requirementId required");
        await Req(projectId, rid);
        var s = new Story { ProjectId = projectId, RequirementId = rid,
            Title = Body.Required(Body.String(x, "title"), 240, "Story title"), Narrative = Body.String(x, "narrative", "") };
        db.Stories.Add(s); await db.SaveChangesAsync(); return Ok(s);
    }
    [HttpDelete("stories/{id:long}")]
    public async Task<IActionResult> DeleteStory(long projectId, long id)
    {
        await access.Write(projectId); var story = await Story(projectId, id);
        if (await db.Tasks.AnyAsync(t => t.ProjectId == projectId && t.StoryId == id)) throw ApiException.Conflict("Unlink tasks first");
        var linkedCriterionIds = await db.Criteria.Where(c => c.ProjectId == projectId && c.StoryId == id).Select(c => c.Id).ToListAsync();
        db.Verifications.RemoveRange(db.Verifications.Where(v => v.ProjectId == projectId && linkedCriterionIds.Contains(v.CriterionId)));
        db.Criteria.RemoveRange(db.Criteria.Where(c => c.ProjectId == projectId && c.StoryId == id));
        db.Stories.Remove(story); await db.SaveChangesAsync(); return NoContent();
    }
    [HttpPost("stories/{id:long}/generate-criteria")]
    public async Task<IActionResult> GenerateCriteria(long projectId, long id)
    {
        await access.Write(projectId); var s = await Story(projectId, id);
        var answer = await ai.Post("/ai/criteria", new { title = s.Title, narrative = s.Narrative ?? "" });
        var result = new List<Criterion>();
        if (answer.TryGetProperty("criteria", out var rows) && rows.ValueKind == JsonValueKind.Array)
        foreach (var row in rows.EnumerateArray())
        {
            var criterion = new Criterion { ProjectId = projectId, StoryId = id,
                GivenText = Body.String(row, "given", ""), WhenText = Body.String(row, "when", ""), ThenText = Body.String(row, "then", "") };
            db.Criteria.Add(criterion); result.Add(criterion);
        }
        await db.SaveChangesAsync(); return Ok(result);
    }
    [HttpGet("sprints")]
    public async Task<IActionResult> Sprints(long projectId)
    {
        await access.Read(projectId);
        return Ok(await db.Sprints.AsNoTracking().Where(s => s.ProjectId == projectId).OrderByDescending(s => s.CreatedAt).ToListAsync());
    }
    [HttpPost("sprints")]
    public async Task<IActionResult> CreateSprint(long projectId, [FromBody] JsonElement x)
    {
        await access.Write(projectId); var s = new Sprint { ProjectId = projectId }; Edit(s, x);
        db.Sprints.Add(s); await db.SaveChangesAsync(); return Ok(s);
    }
    [HttpPut("sprints/{id:long}")]
    public async Task<IActionResult> UpdateSprint(long projectId, long id, [FromBody] JsonElement x)
    {
        await access.Write(projectId); var s = await Sprint(projectId, id); Edit(s, x);
        await db.SaveChangesAsync(); return Ok(s);
    }
    [HttpDelete("sprints/{id:long}")]
    public async Task<IActionResult> DeleteSprint(long projectId, long id)
    {
        await access.Write(projectId); var sprint = await Sprint(projectId, id);
        if (await db.Tasks.AnyAsync(t => t.ProjectId == projectId && t.SprintId == id)) throw ApiException.Conflict("Move tasks first");
        db.Sprints.Remove(sprint); await db.SaveChangesAsync(); return NoContent();
    }
    [HttpGet("tasks")]
    public async Task<IActionResult> Tasks(long projectId)
    {
        await access.Read(projectId);
        return Ok(await db.Tasks.AsNoTracking().Where(t => t.ProjectId == projectId).OrderByDescending(t => t.CreatedAt).ToListAsync());
    }
    [HttpPost("tasks")]
    public async Task<IActionResult> CreateTask(long projectId, [FromBody] JsonElement x)
    {
        await access.Write(projectId); var t = new WorkTask { ProjectId = projectId };
        await Edit(projectId, t, x); db.Tasks.Add(t); await db.SaveChangesAsync(); return Ok(t);
    }
    [HttpPut("tasks/{id:long}")]
    public async Task<IActionResult> UpdateTask(long projectId, long id, [FromBody] JsonElement x)
    {
        await access.Write(projectId); var t = await Task(projectId, id);
        await Edit(projectId, t, x); await db.SaveChangesAsync(); return Ok(t);
    }
    [HttpDelete("tasks/{id:long}")]
    public async Task<IActionResult> DeleteTask(long projectId, long id)
    {
        await access.Write(projectId); db.Tasks.Remove(await Task(projectId, id));
        await db.SaveChangesAsync(); return NoContent();
    }
}
