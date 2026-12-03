using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Controllers;

[ApiController, Route("api/admin"), Authorize(Roles = "ADMIN")]
public sealed class AdminController(DevPilotDb db, ProjectAccess access) : ControllerBase
{
    public sealed record RoleInput(string? Role);
    public sealed record ProjectView(long Id, string Name, string Description, long OwnerId,
        string OwnerName, string OwnerEmail, long Members, long Requirements, long Stories,
        long Tasks, long CompletedTasks, long Documents, DateTime CreatedAt, string? MembershipRole);
    private async Task<List<ProjectView>> ProjectViews(long? userId)
    {
        var owners = await db.Users.AsNoTracking().ToDictionaryAsync(u => u.Id, u => new { u.Name, u.Email });
        var projects = await db.Projects.AsNoTracking().OrderByDescending(p => p.CreatedAt).ToListAsync();
        var memberships = await db.Members.AsNoTracking().ToListAsync();
        var requirementCounts = await db.Requirements.GroupBy(x => x.ProjectId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count);
        var storyCounts = await db.Stories.GroupBy(x => x.ProjectId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count);
        var taskCounts = await db.Tasks.GroupBy(x => x.ProjectId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count);
        var completed = await db.Tasks.Where(t => t.Status == "DONE").GroupBy(x => x.ProjectId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count);
        var documentCounts = await db.Documents.GroupBy(x => x.ProjectId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count);
        return projects.Where(p => userId is null || p.OwnerId == userId || memberships.Any(m => m.ProjectId == p.Id && m.UserId == userId)).Select(p =>
        {
            owners.TryGetValue(p.OwnerId, out var owner);
            return new ProjectView(p.Id, p.Name, p.Description, p.OwnerId,
                owner?.Name ?? "Tài khoản không tồn tại", owner?.Email ?? "",
                memberships.LongCount(m => m.ProjectId == p.Id), requirementCounts.GetValueOrDefault(p.Id),
                storyCounts.GetValueOrDefault(p.Id), taskCounts.GetValueOrDefault(p.Id),
                completed.GetValueOrDefault(p.Id), documentCounts.GetValueOrDefault(p.Id), p.CreatedAt,
                userId is null ? null : p.OwnerId == userId ? "OWNER" : memberships.FirstOrDefault(m => m.ProjectId == p.Id && m.UserId == userId)?.Role);
        }).ToList();
    }
    [HttpGet("users")]
    public async Task<IActionResult> Users() => Ok(await db.Users.AsNoTracking().OrderBy(u => u.Id)
        .Select(u => new { u.Id, u.Name, u.Email, u.Role }).ToListAsync());
    [HttpPut("users/{id:long}/role")]
    public async Task<IActionResult> UpdateRole(long id, [FromBody] RoleInput input)
    {
        var role = (input.Role ?? "").Trim().ToUpperInvariant();
        if (role is not ("ADMIN" or "USER")) throw ApiException.Bad("Role must be ADMIN or USER");
        var target = await db.Users.FindAsync(id) ?? throw ApiException.NotFound("Account not found");
        if (target.Role == "ADMIN" && role == "USER")
        {
            if (id == access.UserId) throw ApiException.Conflict("Cannot demote self");
            if (await db.Users.CountAsync(u => u.Role == "ADMIN") <= 1) throw ApiException.Conflict("At least one ADMIN required");
        }
        target.Role = role; await db.SaveChangesAsync();
        return Ok(new { target.Id, target.Name, target.Email, target.Role });
    }
    [HttpGet("projects")]
    public async Task<IActionResult> Projects() => Ok(await ProjectViews(null));
    [HttpGet("users/{id:long}/projects")]
    public async Task<IActionResult> UserProjects(long id)
    {
        if (!await db.Users.AnyAsync(u => u.Id == id)) throw ApiException.NotFound("Account not found");
        return Ok(await ProjectViews(id));
    }
    [HttpGet("overview")]
    public async Task<IActionResult> Overview()
    {
        var users = await db.Users.AsNoTracking().Select(u => new { u.Id, u.Role, u.CreatedAt }).ToListAsync();
        var projects = await db.Projects.AsNoTracking().Select(p => new { p.Id, p.CreatedAt }).ToListAsync();
        var tasks = await db.Tasks.AsNoTracking().Select(t => new { t.Id, t.CreatedAt, t.Status }).ToListAsync();
        var projectViews = await ProjectViews(null);
        var statusCounts = tasks.GroupBy(t => t.Status).ToDictionary(g => g.Key, g => g.Count());
        var today = DateTime.UtcNow.Date;
        var activityDaily = Enumerable.Range(0, 90).Select(i => today.AddDays(i - 89)).Select(day => new {
            date = day.ToString("yyyy-MM-dd"),
            users = users.Count(u => u.CreatedAt.Date == day),
            projects = projects.Count(p => p.CreatedAt.Date == day),
            tasks = tasks.Count(t => t.CreatedAt.Date == day)
        }).ToArray();
        var startMonth = new DateTime(today.Year, today.Month, 1);
        var activity = Enumerable.Range(0, 6).Select(i => startMonth.AddMonths(i - 5)).Select(month => new {
            month = month.ToString("MM/yyyy"),
            users = users.Count(u => u.CreatedAt.Year == month.Year && u.CreatedAt.Month == month.Month),
            projects = projects.Count(p => p.CreatedAt.Year == month.Year && p.CreatedAt.Month == month.Month),
            tasks = tasks.Count(t => t.CreatedAt.Year == month.Year && t.CreatedAt.Month == month.Month)
        }).ToArray();
        return Ok(new {
            users = users.Count,
            admins = users.Count(u => u.Role == "ADMIN"),
            projects = projects.Count,
            requirements = await db.Requirements.CountAsync(),
            stories = await db.Stories.CountAsync(),
            sprints = await db.Sprints.CountAsync(),
            tasks = tasks.Count,
            documents = await db.Documents.CountAsync(),
            completedTasks = statusCounts.GetValueOrDefault("DONE"),
            activeTasks = statusCounts.GetValueOrDefault("IN_PROGRESS"),
            memberships = await db.Members.CountAsync(),
            taskStatuses = new Dictionary<string, int> {
                ["TODO"] = statusCounts.GetValueOrDefault("TODO"),
                ["IN_PROGRESS"] = statusCounts.GetValueOrDefault("IN_PROGRESS"),
                ["REVIEW"] = statusCounts.GetValueOrDefault("REVIEW"),
                ["DONE"] = statusCounts.GetValueOrDefault("DONE")
            },
            activity, activityDaily,
            recentProjects = projectViews.Take(6),
            busiestProjects = projectViews.OrderByDescending(p => p.Tasks).ThenBy(p => p.Name).Take(5)
        });
    }
}
