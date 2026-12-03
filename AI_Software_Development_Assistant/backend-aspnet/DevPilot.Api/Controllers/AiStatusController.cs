using DevPilot.Api.Services;
using Microsoft.AspNetCore.Mvc;
namespace DevPilot.Api.Controllers;
[ApiController, Route("api/ai")]
public sealed class AiStatusController(AiGateway ai) : ControllerBase
{
    [HttpGet("status")]
    public async Task<IActionResult> Status() => Ok(await ai.Health());
}
