namespace DevPilot.Api.Services;
public sealed class ApiException(int status, string message) : Exception(message)
{
    public int Status { get; } = status;
    public static ApiException Bad(string message) => new(400, message);
    public static ApiException NotFound(string message) => new(404, message);
    public static ApiException Forbidden(string message) => new(403, message);
    public static ApiException Conflict(string message) => new(409, message);
}
