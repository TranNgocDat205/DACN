using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);
var cfg = builder.Configuration;
var connection = cfg.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connection))
    throw new InvalidOperationException("Missing ConnectionStrings__DefaultConnection (test SQL Server DB)");
var secret = cfg["Jwt:Secret"] ?? "";
if (Encoding.UTF8.GetByteCount(secret) < 32 || secret.StartsWith("CHANGE_ME", StringComparison.OrdinalIgnoreCase) || secret.StartsWith("REPLACE_", StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException("Configure a strong Jwt__Secret (min 32 UTF-8 bytes)");
var bytes = Encoding.UTF8.GetBytes(secret);
var key = new SymmetricSecurityKey(bytes);

builder.Services.AddDbContext<DevPilotDb>(o => o.UseSqlServer(connection, sql => sql.EnableRetryOnFailure()));
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ProjectAccess>();
builder.Services.AddScoped<TokenIssuer>();
builder.Services.AddScoped<EmailOtpService>();
builder.Services.AddHttpClient<AiGateway>(c => c.Timeout = TimeSpan.FromSeconds(65));
builder.Services.AddControllers().AddJsonOptions(o =>
{
    o.JsonSerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
});
builder.Services.AddCors(o => o.AddPolicy("DevPilot", p =>
{
    var origins = cfg.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:5173"];
    p.WithOrigins(origins).AllowAnyHeader().WithMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS");
}));
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.MapInboundClaims = false;
    o.RequireHttpsMetadata = !builder.Environment.IsDevelopment();
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true, ValidIssuer = cfg["Jwt:Issuer"] ?? "devpilot",
        ValidateAudience = false, ValidateLifetime = true, ValidateIssuerSigningKey = true,
        IssuerSigningKey = key, ClockSkew = TimeSpan.FromSeconds(30),
        NameClaimType = JwtRegisteredClaimNames.Sub,
        RoleClaimType = ClaimTypes.Role
    };
    o.Events = new JwtBearerEvents
    {
        OnTokenValidated = async context =>
        {
            var db = context.HttpContext.RequestServices.GetRequiredService<DevPilotDb>();
            var raw = context.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
            if (!long.TryParse(raw, out var id)) { context.Fail("Invalid user ID"); return; }
            var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == id);
            if (user is null) { context.Fail("User no longer exists"); return; }
            var identity = (ClaimsIdentity?)context.Principal?.Identity;
            if (identity is null) { context.Fail("Identity missing"); return; }
            // The DB, not stale JWT role claims, decides current permissions.
            identity.AddClaim(new Claim(ClaimTypes.Role, user.Role == "ADMIN" ? "ADMIN" : "USER"));
        }
    };
});
builder.Services.AddAuthorization();
var app = builder.Build();
app.Use(async (http, next) =>
{
    try { await next(); }
    catch (ApiException ex)
    {
        if (http.Response.HasStarted) throw;
        http.Response.StatusCode = ex.Status;
        await http.Response.WriteAsJsonAsync(new { error = ex.Message, status = ex.Status });
    }
    catch (Exception ex)
    {
        if (http.Response.HasStarted) throw;
        app.Logger.LogError(ex, "Unhandled request failure {Path}", http.Request.Path);
        http.Response.StatusCode = 500;
        await http.Response.WriteAsJsonAsync(new { error = "Internal server error", status = 500 });
    }
});
app.UseHttpsRedirection();
app.UseCors("DevPilot");
app.UseAuthentication();
app.UseAuthorization();
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapControllers().RequireAuthorization();
// React SPA fallback: must not rewrite missing /api/* into index.html.
app.MapFallback(async context =>
{
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.StatusCode = 404;
        await context.Response.WriteAsJsonAsync(new { error = "API endpoint not found", status = 404 });
        return;
    }
    var path = Path.Combine(app.Environment.WebRootPath ?? "", "index.html");
    if (!File.Exists(path)) { context.Response.StatusCode = 404; return; }
    context.Response.ContentType = "text/html; charset=utf-8";
    await context.Response.SendFileAsync(path);
}).AllowAnonymous();
if (cfg.GetValue<bool>("Database:Initialize"))
{
    // Only opt-in with a NEW, isolated test database; never auto-create against production.
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<DevPilotDb>().Database.EnsureCreatedAsync();
}
app.Run();
