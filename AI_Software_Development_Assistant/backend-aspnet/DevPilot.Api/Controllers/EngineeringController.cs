using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Controllers;

[ApiController, Route("api/projects/{projectId:long}")]
public sealed class EngineeringController(DevPilotDb db, ProjectAccess access, AiGateway ai) : ControllerBase
{
    private async Task<Requirement> Req(long p, long id) => ProjectAccess.Belongs(await db.Requirements.FindAsync(id), p, r => r.ProjectId);
    private static string Field(JsonElement x, string k, string fallback = "") => Body.String(x, k, fallback) ?? fallback;
    private static long Num(JsonElement x, string k) => Body.Number(x, k) ?? -1;
    private static object ReqData(Requirement r) => new { id = r.Id, title = r.Title, description = r.Description, priority = r.Priority, status = r.Status };
    private static string Fingerprint(Requirement r)
        => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{r.Id}\0{r.Title}\0{r.Description}")));

    [HttpGet("requirements/conflicts")]
    public async Task<IActionResult> Conflicts(long projectId)
    {
        await access.Read(projectId);
        return Ok(await db.Conflicts.AsNoTracking().Where(c => c.ProjectId == projectId).OrderByDescending(c => c.CreatedAt).ToListAsync());
    }
    [HttpPost("requirements/scan-conflicts")]
    public async Task<IActionResult> ScanConflicts(long projectId)
    {
        await access.Write(projectId);
        var requirements = await db.Requirements.Where(r => r.ProjectId == projectId).OrderByDescending(r => r.CreatedAt).ToListAsync();
        if (requirements.Count > 50) throw ApiException.Bad("Scan supports max 50 requirements");
        if (requirements.Count < 2)
            return Ok(new { mode = "none", scanned = requirements.Count, findings = Array.Empty<object>(), warning = "Cần ít nhất 2 yêu cầu." });
        var response = await ai.Post("/ai/requirements/conflicts", new { requirements = requirements.Select(ReqData).ToArray() });
        var mode = Field(response, "mode", "unknown");
        var existing = await db.Conflicts.Where(c => c.ProjectId == projectId).ToListAsync();
        var found = new HashSet<string>();
        var valid = requirements.Select(r => r.Id).ToHashSet();
        if (response.TryGetProperty("findings", out var findings) && findings.ValueKind == JsonValueKind.Array)
        foreach (var item in findings.EnumerateArray().Take(50))
        {
            var x = Num(item, "firstId"); var y = Num(item, "secondId");
            if (!valid.Contains(x) || !valid.Contains(y) || x == y) continue;
            var first = Math.Min(x, y); var second = Math.Max(x, y);
            var kind = Field(item, "kind").ToUpperInvariant();
            if (kind is not ("CONTRADICTION" or "DUPLICATE" or "DEPENDENCY" or "AMBIGUITY")) continue;
            var key = $"{first}:{second}:{kind}";
            if (!found.Add(key)) continue;
            var c = existing.FirstOrDefault(v => v.FirstRequirementId == first && v.SecondRequirementId == second && v.Kind == kind);
            if (c is null)
            {
                c = new RequirementConflict { ProjectId = projectId, FirstRequirementId = first, SecondRequirementId = second, Kind = kind };
                db.Conflicts.Add(c);
            }
            var severity = Field(item, "severity").ToUpperInvariant();
            c.Severity = severity is "LOW" or "MEDIUM" or "HIGH" or "CRITICAL" ? severity : "MEDIUM";
            c.Explanation = Field(item, "explanation")[..Math.Min(4000, Field(item, "explanation").Length)];
            c.Suggestion = Field(item, "suggestion")[..Math.Min(4000, Field(item, "suggestion").Length)];
            c.Evidence = Field(item, "evidence")[..Math.Min(3000, Field(item, "evidence").Length)];
            c.DetectionMode = mode[..Math.Min(24, mode.Length)];
            if (c.Status == "STALE") c.Status = "OPEN";
        }
        if (mode == "llm")
        foreach (var c in existing)
        {
            if (c.Status == "OPEN" && !found.Contains($"{c.FirstRequirementId}:{c.SecondRequirementId}:{c.Kind}")) c.Status = "STALE";
        }
        await db.SaveChangesAsync();
        return Ok(new { mode, scanned = requirements.Count,
            findings = await db.Conflicts.Where(c => c.ProjectId == projectId).OrderByDescending(c => c.CreatedAt).ToListAsync(),
            warning = Field(response, "warning") });
    }
    [HttpPut("requirements/conflicts/{id:long}")]
    public async Task<IActionResult> ReviewConflict(long projectId, long id, [FromBody] JsonElement input)
    {
        await access.Write(projectId);
        var c = ProjectAccess.Belongs(await db.Conflicts.FindAsync(id), projectId, c => c.ProjectId);
        var status = Field(input, "status").ToUpperInvariant();
        if (status is not ("OPEN" or "RESOLVED" or "DISMISSED")) throw ApiException.Bad("Invalid review status");
        c.Status = status; c.ReviewedBy = access.UserId; c.ReviewedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(); return Ok(c);
    }
    [HttpPost("requirements/{id:long}/simulate-change")]
    public async Task<IActionResult> Simulate(long projectId, long id, [FromBody] JsonElement input)
    {
        await access.Write(projectId);
        var r = await Req(projectId, id);
        var newTitle = Body.Required(Field(input, "newTitle"), 200, "newTitle");
        var newDescription = Body.Required(Field(input, "newDescription"), 15000, "newDescription");
        var ss = await db.Stories.Where(s => s.ProjectId == projectId && s.RequirementId == id).ToListAsync();
        var storyIds = ss.Select(s => s.Id).ToHashSet();
        var cs = await db.Criteria.Where(c => c.ProjectId == projectId && storyIds.Contains(c.StoryId)).ToListAsync();
        var ts = await db.Tasks.Where(t => t.ProjectId == projectId && t.StoryId.HasValue && storyIds.Contains(t.StoryId.Value)).ToListAsync();
        var sprintIds = ts.Where(t => t.SprintId.HasValue).Select(t => t.SprintId!.Value).ToHashSet();
        var sprints = await db.Sprints.Where(s => s.ProjectId == projectId && sprintIds.Contains(s.Id)).ToListAsync();
        var links = new {
            stories = ss.Select(s => new { s.Id, s.Title }),
            criteria = cs.Select(c => new { c.Id, c.StoryId, text = $"{c.GivenText} / {c.WhenText} / {c.ThenText}" }),
            tasks = ts.Select(t => new { t.Id, t.Title, t.Status, t.StoryId }),
            sprints = sprints.Select(s => new { s.Id, s.Name, s.Status })
        };
        var before = new { title = r.Title, description = r.Description };
        var after = new { title = newTitle, description = newDescription };
        var answer = await ai.Post("/ai/requirements/impact", new {
            before, after, linkedStories = ss.Select(s => new { s.Id, s.Title }).ToArray(),
            linkedTasks = ts.Select(t => new { t.Id, t.Title }).ToArray()
        });
        var payload = new { requirementId = id, before, after, exactLinks = links, ai = answer,
            hasChanges = r.Title != newTitle || r.Description != newDescription };
        var report = new ImpactReport { ProjectId = projectId, RequirementId = id, BaselineFingerprint = Fingerprint(r),
            NewTitle = newTitle, NewDescription = newDescription, CreatedBy = access.UserId,
            ReportJson = JsonSerializer.Serialize(payload) };
        db.ImpactReports.Add(report); await db.SaveChangesAsync();
        return Ok(new { report.Id, report.Status, payload.requirementId, payload.before, payload.after,
            payload.exactLinks, payload.ai, payload.hasChanges });
    }
    [HttpPost("requirements/{id:long}/apply-change/{reportId:long}")]
    public async Task<IActionResult> Apply(long projectId, long id, long reportId)
    {
        await access.Write(projectId);
        var r = await Req(projectId, id);
        var report = ProjectAccess.Belongs(await db.ImpactReports.FindAsync(reportId), projectId, x => x.ProjectId);
        if (report.RequirementId != id) throw ApiException.NotFound("Analysis not found");
        if (report.Status != "PREVIEW") throw ApiException.Conflict("Analysis already applied");
        if (report.BaselineFingerprint != Fingerprint(r)) throw ApiException.Conflict("Requirement changed; simulate again");
        if (report.NewTitle != r.Title || report.NewDescription != r.Description)
        {
            db.Versions.Add(new RequirementVersion { ProjectId = projectId, RequirementId = id,
                OldTitle = r.Title, OldDescription = r.Description, NewTitle = report.NewTitle,
                NewDescription = report.NewDescription, ChangedBy = access.UserId, Source = "AI_IMPACT" });
            r.Title = report.NewTitle ?? r.Title; r.Description = report.NewDescription ?? r.Description; r.AiAnalysis = null;
            await Invalidate(projectId, id);
        }
        report.Status = "APPLIED"; report.AppliedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(); return Ok(r);
    }
    private async Task Invalidate(long projectId, long requirementId)
    {
        foreach (var c in await db.Conflicts.Where(c => c.ProjectId == projectId && (c.FirstRequirementId == requirementId || c.SecondRequirementId == requirementId)).ToListAsync()) c.Status = "STALE";
        var storyIds = await db.Stories.Where(s => s.ProjectId == projectId && s.RequirementId == requirementId).Select(s => s.Id).ToListAsync();
        var criterionIds = await db.Criteria.Where(c => c.ProjectId == projectId && storyIds.Contains(c.StoryId)).Select(c => c.Id).ToListAsync();
        foreach (var v in await db.Verifications.Where(v => v.ProjectId == projectId && criterionIds.Contains(v.CriterionId)).ToListAsync())
        { v.Status = "NOT_RUN"; v.Notes = "Cần kiểm thử lại do Requirement thay đổi"; v.VerifiedAt = null; v.VerifiedBy = null; }
    }
    [HttpGet("requirements/{id:long}/versions")]
    public async Task<IActionResult> Versions(long projectId, long id)
    {
        await access.Read(projectId); await Req(projectId, id);
        return Ok(await db.Versions.AsNoTracking().Where(v => v.ProjectId == projectId && v.RequirementId == id).OrderByDescending(v => v.CreatedAt).ToListAsync());
    }
    [HttpGet("requirements/{id:long}/impact-reports")]
    public async Task<IActionResult> ImpactReports(long projectId, long id)
    {
        await access.Read(projectId); await Req(projectId, id);
        return Ok(await db.ImpactReports.AsNoTracking().Where(v => v.ProjectId == projectId && v.RequirementId == id).OrderByDescending(v => v.CreatedAt).ToListAsync());
    }
    [HttpPut("criteria/{id:long}/verification")]
    public async Task<IActionResult> VerifyCriterion(long projectId, long id, [FromBody] JsonElement input)
    {
        await access.Write(projectId);
        ProjectAccess.Belongs(await db.Criteria.FindAsync(id), projectId, c => c.ProjectId);
        var status = Field(input, "status").ToUpperInvariant();
        if (status is not ("NOT_RUN" or "PASSED" or "FAILED" or "BLOCKED")) throw ApiException.Bad("Invalid verification status");
        var existing = await db.Verifications.SingleOrDefaultAsync(v => v.ProjectId == projectId && v.CriterionId == id);
        var v = existing ?? new CriterionVerification { ProjectId = projectId, CriterionId = id };
        if (existing is null) db.Verifications.Add(v);
        v.Status = status; v.Notes = Field(input, "notes")[..Math.Min(3000, Field(input, "notes").Length)];
        v.VerifiedAt = DateTime.UtcNow; v.VerifiedBy = access.UserId;
        await db.SaveChangesAsync(); return Ok(v);
    }
    [HttpGet("traceability")]
    public async Task<IActionResult> Traceability(long projectId)
    {
        await access.Read(projectId);
        var requirements = await db.Requirements.AsNoTracking().Where(r => r.ProjectId == projectId).ToListAsync();
        var stories = await db.Stories.AsNoTracking().Where(s => s.ProjectId == projectId).ToListAsync();
        var criteria = await db.Criteria.AsNoTracking().Where(c => c.ProjectId == projectId).ToListAsync();
        var tasks = await db.Tasks.AsNoTracking().Where(t => t.ProjectId == projectId).ToListAsync();
        var sprints = await db.Sprints.AsNoTracking().Where(s => s.ProjectId == projectId).ToDictionaryAsync(s => s.Id, s => s.Name);
        var verified = await db.Verifications.AsNoTracking().Where(v => v.ProjectId == projectId).ToDictionaryAsync(v => v.CriterionId, v => v);
        var totals = 0; var passed = 0; var ready = 0;
        var rows = new List<object>();
        foreach (var r in requirements)
        {
            var rs = stories.Where(s => s.RequirementId == r.Id).ToList();
            var gaps = new List<string>();
            if (rs.Count == 0) gaps.Add("Chưa có User Story");
            if (r.Status != "COMPLETED") gaps.Add("Requirement chưa hoàn thành");
            int ct = 0, cp = 0, tt = 0, td = 0;
            var storyData = new List<object>();
            foreach (var s in rs)
            {
                var cs = criteria.Where(c => c.StoryId == s.Id).ToList();
                var ts = tasks.Where(t => t.StoryId == s.Id).ToList();
                if (cs.Count == 0) gaps.Add($"US-{s.Id} thiếu Acceptance Criteria");
                if (ts.Count == 0) gaps.Add($"US-{s.Id} thiếu Task");
                var cc = cs.Select(c => {
                    ct++; totals++;
                    verified.TryGetValue(c.Id, out var v);
                    var st = v?.Status ?? "NOT_RUN";
                    if (st == "PASSED") { cp++; passed++; }
                    else gaps.Add($"AC-{c.Id} chưa đạt: {st}");
                    return new { c.Id, given = c.GivenText ?? "", @when = c.WhenText ?? "", then = c.ThenText ?? "",
                        verificationStatus = st, notes = v?.Notes ?? "", verifiedAt = v?.VerifiedAt };
                }).ToList();
                var linkedTasks = ts.Select(t => {
                    tt++;
                    if (t.Status == "DONE") td++; else gaps.Add($"Task-{t.Id} chưa xong: {t.Status}");
                    return new { t.Id, t.Title, t.Status, t.SprintId,
                        sprintName = t.SprintId.HasValue ? sprints.GetValueOrDefault(t.SprintId.Value) : null };
                }).ToList();
                storyData.Add(new { s.Id, s.Title, criteria = cc, tasks = linkedTasks });
            }
            var ok = gaps.Count == 0; if (ok) ready++;
            rows.Add(new { r.Id, r.Title, r.Status, ready = ok, stories = storyData, gaps,
                criteriaTotal = ct, criteriaPassed = cp, tasksTotal = tt, tasksDone = td });
        }
        return Ok(new { requirements = rows, total = requirements.Count, ready, criteriaTotal = totals,
            criteriaPassed = passed, notice = "PASSED là xác nhận thủ công; READY không đồng nghĩa phê duyệt phát hành." });
    }
}
