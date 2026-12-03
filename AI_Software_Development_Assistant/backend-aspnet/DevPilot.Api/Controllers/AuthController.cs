using DevPilot.Api.Data;
using DevPilot.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Controllers;

[ApiController, Route("api")]
public sealed class AuthController(DevPilotDb db, EmailOtpService otp, TokenIssuer tokens, ProjectAccess access) : ControllerBase
{
    public sealed record Credentials(string? Name, string? Email, string? Password);
    public sealed record VerifyRequest(string? Email, string? Otp);
    public sealed record EmailRequest(string? Email);
    private object Session(AppUser u) => new { token = tokens.Issue(u), user = u };

    [AllowAnonymous, HttpGet("health")]
    public IActionResult Health() => Ok(new { status = "ok", service = "backend" });

    [AllowAnonymous, HttpPost("auth/register")]
    public async Task<IActionResult> Register([FromBody] Credentials request)
    {
        var email = EmailOtpService.Normalize(request.Email);
        EmailOtpService.Validate(request.Name, request.Password);
        await otp.Begin(request.Name!, email, request.Password!);
        return Accepted(new { email, expiresInSeconds = 600, resendAfterSeconds = 60,
            message = "Mã xác minh đã gửi. Kiểm tra hộp thư và Spam." });
    }
    [AllowAnonymous, HttpPost("auth/verify-email")]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyRequest request)
    {
        var user = await otp.Verify(EmailOtpService.Normalize(request.Email), request.Otp);
        return Ok(Session(user));
    }
    [AllowAnonymous, HttpPost("auth/resend-otp")]
    public async Task<IActionResult> Resend([FromBody] EmailRequest request)
    {
        await otp.Resend(EmailOtpService.Normalize(request.Email));
        return Ok(new { message = "Nếu có đăng ký chờ xác minh, email mới sẽ được gửi." });
    }
    [AllowAnonymous, HttpPost("auth/login")]
    public async Task<IActionResult> Login([FromBody] Credentials request)
    {
        var email = (request.Email ?? "").Trim().ToLowerInvariant();
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Email == email);
        if (user is null || request.Password is null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            throw new ApiException(401, "Email hoặc mật khẩu không đúng");
        return Ok(Session(user));
    }
    [HttpGet("me")]
    public async Task<IActionResult> Me()
        => Ok(await db.Users.AsNoTracking().SingleAsync(u => u.Id == access.UserId));
}
