using System.Net;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using DevPilot.Api.Data;
using Microsoft.EntityFrameworkCore;
namespace DevPilot.Api.Services;

public sealed class EmailOtpService(DevPilotDb db, IConfiguration config)
{
    public static string Normalize(string? raw)
    {
        var email = (raw ?? "").Trim().ToLowerInvariant();
        if (email.Length > 200 || !Regex.IsMatch(email, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
            throw ApiException.Bad("Email không hợp lệ");
        return email;
    }
    public static void Validate(string? name, string? password)
    {
        if (name?.Trim().Length is not (>= 2 and <= 120)) throw ApiException.Bad("Họ tên cần 2–120 ký tự");
        if (password is null || password.Length < 10 || Encoding.UTF8.GetByteCount(password) > 72 ||
            !Regex.IsMatch(password, "[A-Z]") || !Regex.IsMatch(password, "[a-z]") ||
            !Regex.IsMatch(password, "[0-9]") || !Regex.IsMatch(password, "[^A-Za-z0-9\\s]") ||
            password.Any(char.IsWhiteSpace))
            throw ApiException.Bad("Mật khẩu: tối thiểu 10 ký tự, chữ hoa/thường, số, ký tự đặc biệt, không có khoảng trắng (tối đa 72 byte)");
    }
    public async Task Begin(string name, string email, string password)
    {
        if (await db.Users.AnyAsync(u => u.Email == email)) throw ApiException.Conflict("Email đã được sử dụng");
        var now = DateTime.UtcNow;
        var p = await db.PendingRegistrations.SingleOrDefaultAsync(x => x.Email == email);
        if (p is not null && p.LastSentAt.AddSeconds(60) > now) throw new ApiException(429, "Vui lòng chờ 60 giây");
        if (p is not null && p.CreatedAt.AddHours(1) > now && p.SendCount >= 5) throw new ApiException(429, "Quá giới hạn gửi OTP");
        p ??= new PendingRegistration { Email = email, CreatedAt = now };
        if (p.CreatedAt.AddHours(1) <= now) { p.CreatedAt = now; p.SendCount = 0; }
        p.Name = name.Trim(); p.PasswordHash = BCrypt.Net.BCrypt.HashPassword(password);
        await Deliver(p, now);
        if (p.Id == 0) db.PendingRegistrations.Add(p);
        await db.SaveChangesAsync();
    }
    public async Task<AppUser> Verify(string email, string? otp)
    {
        if (otp is null || !Regex.IsMatch(otp, "^[0-9]{6}$")) throw ApiException.Bad("OTP gồm 6 chữ số");
        var p = await db.PendingRegistrations.SingleOrDefaultAsync(x => x.Email == email)
            ?? throw ApiException.Bad("Không có đăng ký chờ xác minh");
        if (p.ExpiresAt <= DateTime.UtcNow) throw new ApiException(410, "OTP hết hạn");
        if (p.Attempts >= 5) throw new ApiException(429, "Đã nhập sai quá 5 lần");
        if (!BCrypt.Net.BCrypt.Verify(otp, p.OtpHash))
        {
            p.Attempts++;
            await db.SaveChangesAsync();
            throw ApiException.Bad("OTP không đúng");
        }
        if (await db.Users.AnyAsync(u => u.Email == email)) throw ApiException.Conflict("Email đã được sử dụng");
        await using var tx = await db.Database.BeginTransactionAsync();
        var user = new AppUser { Email = p.Email, Name = p.Name, PasswordHash = p.PasswordHash, Role = "USER" };
        db.Users.Add(user); db.PendingRegistrations.Remove(p);
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return user;
    }
    public async Task Resend(string email)
    {
        var p = await db.PendingRegistrations.SingleOrDefaultAsync(x => x.Email == email);
        if (p is null || await db.Users.AnyAsync(u => u.Email == email)) return;
        var now = DateTime.UtcNow;
        if (p.LastSentAt.AddSeconds(60) > now || (p.CreatedAt.AddHours(1) > now && p.SendCount >= 5))
            throw new ApiException(429, "Vui lòng thử lại sau");
        if (p.CreatedAt.AddHours(1) <= now) { p.CreatedAt = now; p.SendCount = 0; }
        await Deliver(p, now); await db.SaveChangesAsync();
    }
    private async Task Deliver(PendingRegistration p, DateTime now)
    {
        var host = config["Mail:Host"];
        var from = config["Mail:From"];
        var username = config["Mail:Username"];
        var password = config["Mail:Password"];
        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
            throw new ApiException(503, "Chưa cấu hình SMTP");
        var otp = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6");
        using var message = new MailMessage(from, p.Email) {
            Subject = "DevPilot AI | Mã xác minh tài khoản",
            Body = $"Mã xác minh DevPilot AI: {otp}\nMã có hiệu lực trong 10 phút. Không chia sẻ mã.",
            IsBodyHtml = false
        };
        using var smtp = new SmtpClient(host, config.GetValue("Mail:Port", 587)) {
            EnableSsl = true, Credentials = new NetworkCredential(username, password)
        };
        try { await smtp.SendMailAsync(message); }
        catch (Exception) { throw new ApiException(503, "Không gửi được email OTP; kiểm tra SMTP"); }
        p.OtpHash = BCrypt.Net.BCrypt.HashPassword(otp);
        p.ExpiresAt = now.AddMinutes(10);
        p.LastSentAt = now; p.SendCount++; p.Attempts = 0;
    }
}
