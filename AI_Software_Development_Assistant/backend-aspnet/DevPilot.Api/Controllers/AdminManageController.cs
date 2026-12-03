using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Controllers;
[ApiController, Route("api/admin/manage"), Authorize(Roles = "ADMIN")]
public sealed class AdminManageController(DevPilotDb db, ProjectAccess access) : ControllerBase
{
    public sealed record UserInput(string? Name, string? Email, string? Password, string? Role);
    public sealed record ProjectInput(string? Name, string? Description, long? OwnerId);
    public sealed record MemberInput(string? Email);
    private static string ValidName(string? name, int max)
    {
        var n = name?.Trim() ?? "";
        return n.Length >= 1 && n.Length <= max ? n : throw ApiException.Bad($"Name required (max {max})");
    }
    private static string Role(string? r)
    {
        var role = (r ?? "USER").Trim().ToUpperInvariant();
        return role is "ADMIN" or "USER" ? role : throw ApiException.Bad("Role must be ADMIN or USER");
    }
    private static object UserView(AppUser u) => new { u.Id, u.Name, u.Email, u.Role };
    [HttpPost("users")]
    public async Task<IActionResult> CreateUser([FromBody] UserInput input)
    {
        var email = EmailOtpService.Normalize(input.Email);
        if (await db.Users.AnyAsync(u => u.Email == email)) throw ApiException.Conflict("Email exists");
        EmailOtpService.Validate(input.Name, input.Password);
        var u = new AppUser { Name = input.Name!.Trim(), Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(input.Password), Role = Role(input.Role) };
        db.Users.Add(u); await db.SaveChangesAsync(); return Ok(UserView(u));
    }
    [HttpPut("users/{id:long}")]
    public async Task<IActionResult> UpdateUser(long id, [FromBody] UserInput input)
    {
        var user = await db.Users.FindAsync(id) ?? throw ApiException.NotFound("User not found");
        var email = EmailOtpService.Normalize(input.Email);
        if (await db.Users.AnyAsync(u => u.Email == email && u.Id != id)) throw ApiException.Conflict("Email exists");
        user.Name = ValidName(input.Name, 120); user.Email = email;
        // Preserve password and role; they are managed through separate secure flows.
        await db.SaveChangesAsync(); return Ok(UserView(user));
    }
    [HttpDelete("users/{id:long}")]
    public async Task<IActionResult> DeleteUser(long id)
    {
        if (id == access.UserId) throw ApiException.Conflict("Cannot delete self");
        var user = await db.Users.FindAsync(id) ?? throw ApiException.NotFound("User not found");
        if (user.Role == "ADMIN" && await db.Users.CountAsync(u => u.Role == "ADMIN") <= 1)
            throw ApiException.Conflict("Cannot delete last ADMIN");
        if (await db.Projects.AnyAsync(p => p.OwnerId == id))
            throw ApiException.Conflict("Transfer project ownership first");
        await using var tx = await db.Database.BeginTransactionAsync();
        foreach (var t in await db.Tasks.Where(t => t.AssigneeId == id).ToListAsync()) t.AssigneeId = null;
        foreach (var d in await db.Documents.Where(d => d.UploadedBy == id).ToListAsync()) d.UploadedBy = null;
        db.Members.RemoveRange(db.Members.Where(m => m.UserId == id));
        db.Users.Remove(user); await db.SaveChangesAsync(); await tx.CommitAsync(); return NoContent();
    }
    [HttpPost("projects")]
    public async Task<IActionResult> CreateProject([FromBody] ProjectInput input)
    {
        var name = ValidName(input.Name, 160);
        var id = input.OwnerId ?? throw ApiException.Bad("Project owner required");
        if (!await db.Users.AnyAsync(u => u.Id == id)) throw ApiException.NotFound("Owner not found");
        await using var tx = await db.Database.BeginTransactionAsync();
        var p = new Project { Name = name, Description = input.Description ?? "", OwnerId = id };
        db.Projects.Add(p); await db.SaveChangesAsync();
        db.Members.Add(new ProjectMember { ProjectId = p.Id, UserId = id, Role = "OWNER" });
        await db.SaveChangesAsync(); await tx.CommitAsync(); return Ok(p);
    }
    [HttpPut("projects/{id:long}")]
    public async Task<IActionResult> UpdateProject(long id, [FromBody] ProjectInput input)
    {
        var p = await db.Projects.FindAsync(id) ?? throw ApiException.NotFound("Project not found");
        p.Name = ValidName(input.Name, 160);
        if (input.Description is not null) p.Description = input.Description;
        if (input.OwnerId.HasValue && input.OwnerId.Value != p.OwnerId)
        {
            if (!await db.Users.AnyAsync(u => u.Id == input.OwnerId)) throw ApiException.NotFound("New owner not found");
            var old = await db.Members.SingleOrDefaultAsync(m => m.ProjectId == id && m.UserId == p.OwnerId);
            if (old is not null) old.Role = "MEMBER";
            var next = await db.Members.SingleOrDefaultAsync(m => m.ProjectId == id && m.UserId == input.OwnerId);
            if (next is null)
            {
                next = new ProjectMember { ProjectId = id, UserId = input.OwnerId.Value };
                db.Members.Add(next);
            }
            next.Role = "OWNER"; p.OwnerId = input.OwnerId.Value;
        }
        await db.SaveChangesAsync(); return Ok(p);
    }
    [HttpDelete("projects/{id:long}")]
    public async Task<IActionResult> DeleteProject(long id)
    {
        var p = await db.Projects.FindAsync(id) ?? throw ApiException.NotFound("Project not found");
        if (await db.Documents.AnyAsync(d => d.ProjectId == id)) throw ApiException.Conflict("Delete RAG documents before project");
        await using var tx = await db.Database.BeginTransactionAsync();
        db.Verifications.RemoveRange(db.Verifications.Where(x => x.ProjectId == id));
        db.Conflicts.RemoveRange(db.Conflicts.Where(x => x.ProjectId == id));
        db.Versions.RemoveRange(db.Versions.Where(x => x.ProjectId == id));
        db.ImpactReports.RemoveRange(db.ImpactReports.Where(x => x.ProjectId == id));
        db.Tasks.RemoveRange(db.Tasks.Where(x => x.ProjectId == id));
        db.Criteria.RemoveRange(db.Criteria.Where(x => x.ProjectId == id));
        db.Stories.RemoveRange(db.Stories.Where(x => x.ProjectId == id));
        db.Sprints.RemoveRange(db.Sprints.Where(x => x.ProjectId == id));
        db.Requirements.RemoveRange(db.Requirements.Where(x => x.ProjectId == id));
        db.Members.RemoveRange(db.Members.Where(x => x.ProjectId == id));
        db.Projects.Remove(p);
        await db.SaveChangesAsync(); await tx.CommitAsync(); return NoContent();
    }
    [HttpGet("projects/{id:long}/team")]
    public async Task<IActionResult> Team(long id)
    {
        var p = await db.Projects.FindAsync(id) ?? throw ApiException.NotFound("Project not found");
        var result = await (from m in db.Members.AsNoTracking() join u in db.Users.AsNoTracking() on m.UserId equals u.Id
            where m.ProjectId == id
            select new { membershipId = m.Id, userId = u.Id, u.Name, u.Email, m.Role,
                isOwner = p.OwnerId == u.Id }).ToListAsync();
        return Ok(result);
    }
    [HttpPost("projects/{id:long}/team")]
    public async Task<IActionResult> AddMember(long id, [FromBody] MemberInput input)
    {
        if (!await db.Projects.AnyAsync(p => p.Id == id)) throw ApiException.NotFound("Project not found");
        var email = EmailOtpService.Normalize(input.Email);
        var u = await db.Users.SingleOrDefaultAsync(u => u.Email == email) ?? throw ApiException.NotFound("Account not found");
        if (await db.Members.AnyAsync(m => m.ProjectId == id && m.UserId == u.Id)) throw ApiException.Conflict("Already a member");
        var member = new ProjectMember { ProjectId = id, UserId = u.Id, Role = "MEMBER" };
        db.Members.Add(member); await db.SaveChangesAsync();
        return Ok(new { membershipId = member.Id, userId = u.Id, u.Name, u.Email, role = member.Role, isOwner = false });
    }
    [HttpDelete("projects/{id:long}/team/{userId:long}")]
    public async Task<IActionResult> RemoveMember(long id, long userId)
    {
        var p = await db.Projects.FindAsync(id) ?? throw ApiException.NotFound("Project not found");
        if (p.OwnerId == userId) throw ApiException.Conflict("Transfer ownership first");
        var member = await db.Members.SingleOrDefaultAsync(m => m.ProjectId == id && m.UserId == userId)
            ?? throw ApiException.NotFound("Member not found");
        foreach (var t in await db.Tasks.Where(t => t.ProjectId == id && t.AssigneeId == userId).ToListAsync()) t.AssigneeId = null;
        db.Members.Remove(member); await db.SaveChangesAsync(); return NoContent();
    }
}
