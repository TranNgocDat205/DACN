using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using DevPilot.Api.Data;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Services;
public sealed class ProjectAccess(DevPilotDb db, IHttpContextAccessor accessor)
{
    public long UserId
    {
        get
        {
            var sub = accessor.HttpContext?.User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
            if (!long.TryParse(sub, out var id)) throw new ApiException(401, "Login required");
            return id;
        }
    }
    public bool IsAdmin => accessor.HttpContext?.User.IsInRole("ADMIN") == true;
    public async Task<Project> Read(long projectId)
    {
        var project = await db.Projects.FindAsync(projectId)
            ?? throw ApiException.NotFound("Project not found");
        if (IsAdmin || project.OwnerId == UserId || await db.Members.AnyAsync(m => m.ProjectId == projectId && m.UserId == UserId))
            return project;
        throw ApiException.Forbidden("Not a project member");
    }
    public async Task<Project> Write(long projectId)
    {
        var project = await Read(projectId);
        if (IsAdmin || project.OwnerId == UserId || await db.Members.AnyAsync(m => m.ProjectId == projectId && m.UserId == UserId && (m.Role == "OWNER" || m.Role == "MEMBER")))
            return project;
        throw ApiException.Forbidden("Project is read-only for your account");
    }
    public async Task<Project> Owner(long projectId)
    {
        var project = await Read(projectId);
        if (IsAdmin || project.OwnerId == UserId) return project;
        throw ApiException.Forbidden("Only project owner can manage access");
    }
    public static T Belongs<T>(T? entity, long projectId, Func<T, long> project) where T : class
    {
        if (entity is null || project(entity) != projectId) throw ApiException.NotFound("Resource not found in this project");
        return entity;
    }
}
