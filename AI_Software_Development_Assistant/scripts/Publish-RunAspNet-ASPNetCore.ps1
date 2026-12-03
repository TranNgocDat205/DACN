param([switch]$SkipNpmInstall)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root 'frontend'
$web = Join-Path $root 'backend-aspnet/DevPilot.Api'
$www = Join-Path $web 'wwwroot'
$publish = Join-Path $root 'backend-aspnet/_publish'
$package = Join-Path $root 'DevPilot-ASPNetCore-RunAspNet-Publish.zip'
if (!(Get-Command dotnet -ErrorAction SilentlyContinue)) { throw 'Missing .NET 10 SDK' }
if (!(Get-Command npm -ErrorAction SilentlyContinue)) { throw 'Missing Node.js/npm' }
# The website and ASP.NET API MUST use the same origin, so don't bake a stale Cloudflare API URL into React.
Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
foreach ($envFile in @('.env', '.env.local', '.env.production', '.env.production.local')) {
    $candidate = Join-Path $frontend $envFile
    if (Test-Path $candidate) {
        $raw = Get-Content $candidate -Raw
        if ($raw -match '(?m)^\s*VITE_API_URL\s*=\s*[^\s#]+') {
            throw "Remove VITE_API_URL from $candidate before building same-origin hosting. Never use a stale Cloudflare tunnel URL."
        }
    }
}
Push-Location $frontend
try {
    if (!$SkipNpmInstall) { & npm ci; if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' } }
    & npm run build
    if ($LASTEXITCODE -ne 0) { throw 'React production build failed' }
}
finally { Pop-Location }
if (Test-Path $www) { Remove-Item $www -Recurse -Force }
New-Item -ItemType Directory -Force -Path $www | Out-Null
Copy-Item (Join-Path $frontend 'dist/*') $www -Recurse -Force
if (Test-Path $publish) { Remove-Item $publish -Recurse -Force }
& dotnet publish (Join-Path $web 'DevPilot.Api.csproj') -c Release -o $publish
if ($LASTEXITCODE -ne 0) { throw 'dotnet publish failed - nothing was packaged' }
if (!(Test-Path (Join-Path $publish 'web.config'))) { throw 'Missing IIS web.config in publish output' }
if (!(Test-Path (Join-Path $publish 'wwwroot/index.html'))) { throw 'Missing React index.html in publish output' }
if (Test-Path $package) { Remove-Item $package -Force }
Compress-Archive -Path (Join-Path $publish '*') -DestinationPath $package -Force
Write-Host "Publish package: $package" -ForegroundColor Green
Write-Host 'Upload contents to the RunASP.NET wwwroot via FTP/WebDeploy or ZIP extract.'
Write-Host 'Never upload app secrets inside the ZIP; configure environment variables in MonsterASP.NET Control Panel.'
