using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using DevPilot.Api.Data;
using Microsoft.IdentityModel.Tokens;
namespace DevPilot.Api.Services;

public sealed class TokenIssuer(IConfiguration configuration)
{
    public string Issue(AppUser user)
    {
        var key = Encoding.UTF8.GetBytes(configuration["Jwt:Secret"]!);
        var algorithm = key.Length >= 64 ? SecurityAlgorithms.HmacSha512
            : key.Length >= 48 ? SecurityAlgorithms.HmacSha384 : SecurityAlgorithms.HmacSha256;
        var now = DateTime.UtcNow;
        var jwt = new JwtSecurityToken(
            issuer: configuration["Jwt:Issuer"] ?? "devpilot",
            claims: [new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
                     new Claim("role", user.Role == "ADMIN" ? "ADMIN" : "USER"),
                     new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())],
            notBefore: now, expires: now.AddHours(24),
            signingCredentials: new SigningCredentials(new SymmetricSecurityKey(key), algorithm));
        return new JwtSecurityTokenHandler().WriteToken(jwt);
    }
}
