using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Controllers;

[ApiController, Route("api/projects")]
public sealed class ProjectsController(DevPilotDb db, ProjectAccess access) : ControllerBase
{
    public sealed record ProjectInput(string? Name, string? Description);
    public sealed record MemberInput(string? Email, string? Role);
    public sealed record RoleInput(string? Role);
    private static string MemberRole(string? r)
    {
        var role = string.IsNullOrWhiteSpace(r) ? "MEMBER" : r.Trim().ToUpperInvariant();
        if (role is not ("MEMBER" or "VIEWER")) throw ApiException.Bad("Role must be MEMBER or VIEWER");
        return role;
    }
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var uid = access.UserId;
        var projects = access.IsAdmin
            ? await db.Projects.AsNoTracking().ToListAsync()
            : await db.Projects.AsNoTracking().Where(p => p.OwnerId == uid || db.Members.Any(m => m.ProjectId == p.Id && m.UserId == uid)).ToListAsync();
        return Ok(projects);
    }
    [HttpGet("{id:long}")]
    public async Task<IActionResult> Get(long id) => Ok(await access.Read(id));
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] ProjectInput input)
    {
        var name = input.Name?.Trim() ?? "";
        if (name.Length is < 1 or > 160) throw ApiException.Bad("Project name required, max 160 chars");
        await using var tx = await db.Database.BeginTransactionAsync();
        var project = new Project { Name = name, Description = input.Description ?? "", OwnerId = access.UserId };
        db.Projects.Add(project); await db.SaveChangesAsync();
        db.Members.Add(new ProjectMember { ProjectId = project.Id, UserId = access.UserId, Role = "OWNER" });
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return Ok(project);
    }
    [HttpPut("{id:long}")]
    public async Task<IActionResult> Update(long id, [FromBody] ProjectInput input)
    {
        var project = await access.Owner(id);
        if (!string.IsNullOrWhiteSpace(input.Name))
        {
            if (input.Name.Length > 160) throw ApiException.Bad("Project name too long");
            project.Name = input.Name.Trim();
        }
        if (input.Description is not null) project.Description = input.Description;
        await db.SaveChangesAsync(); return Ok(project);
    }
    [HttpGet("{id:long}/members")]
    public async Task<IActionResult> Members(long id)
    {
        await access.Read(id);
        return Ok(await (from m in db.Members.AsNoTracking() join u in db.Users.AsNoTracking() on m.UserId equals u.Id
            where m.ProjectId == id
            select new { id = m.Id, userId = u.Id, name = u.Name, email = u.Email, role = m.Role }).ToListAsync());
    }
    [HttpPost("{id:long}/members")]
    public async Task<IActionResult> AddMember(long id, [FromBody] MemberInput input)
    {
        await access.Owner(id);
        var email = EmailOtpService.Normalize(input.Email);
        var user = await db.Users.SingleOrDefaultAsync(u => u.Email == email) ?? throw ApiException.NotFound("Account must register first");
        if (await db.Members.AnyAsync(m => m.ProjectId == id && m.UserId == user.Id)) throw ApiException.Conflict("Already a member");
        var member = new ProjectMember { ProjectId = id, UserId = user.Id, Role = MemberRole(input.Role) };
        db.Members.Add(member); await db.SaveChangesAsync();
        return Ok(new { id = member.Id, userId = user.Id, name = user.Name, email = user.Email, role = member.Role });
    }
    [HttpPut("{id:long}/members/{userId:long}/role")]
    public async Task<IActionResult> UpdateRole(long id, long userId, [FromBody] RoleInput input)
    {
        var p = await access.Owner(id);
        if (p.OwnerId == userId) throw ApiException.Conflict("Cannot demote project owner");
        var member = await db.Members.SingleOrDefaultAsync(m => m.ProjectId == id && m.UserId == userId)
            ?? throw ApiException.NotFound("Member not found");
        member.Role = MemberRole(input.Role);
        await db.SaveChangesAsync(); return Ok(new { userId, role = member.Role });
    }
    [HttpDelete("{id:long}/members/{userId:long}")]
    public async Task<IActionResult> DeleteMember(long id, long userId)
    {
        var p = await access.Owner(id);
        if (p.OwnerId == userId) throw ApiException.Conflict("Cannot remove owner");
        var member = await db.Members.SingleOrDefaultAsync(m => m.ProjectId == id && m.UserId == userId)
            ?? throw ApiException.NotFound("Member not found");
        db.Members.Remove(member); await db.SaveChangesAsync(); return NoContent();
    }
}
