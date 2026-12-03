$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$config = Join-Path $projectRoot 'backend-aspnet/local.settings.ps1'
if (!(Test-Path $config)) {
    throw 'Copy backend-aspnet/local.settings.example.ps1 to backend-aspnet/local.settings.ps1 and set an isolated TEST database + your own secrets.'
}
. $config
if (!(Get-Command dotnet -ErrorAction SilentlyContinue)) {
    throw '.NET 10 SDK is not installed or is not in PATH. Install the official .NET 10 SDK.'
}
$project = Join-Path $projectRoot 'backend-aspnet/DevPilot.Api/DevPilot.Api.csproj'
& dotnet run --project $project --urls 'http://127.0.0.1:8080'
if ($LASTEXITCODE -ne 0) { throw 'ASP.NET Core backend exited with an error.' }
