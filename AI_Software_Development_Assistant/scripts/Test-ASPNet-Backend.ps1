param([string]$BaseUrl = 'http://127.0.0.1:8080')
$ErrorActionPreference = 'Stop'
function Check-Http {
    param([string]$Name, [string]$Method, [string]$Url, [int]$Expected, [string]$Body = '')
    try {
        $opt = @{ Uri = $Url; Method = $Method; UseBasicParsing = $true }
        if ($Body) { $opt.ContentType = 'application/json'; $opt.Body = $Body }
        $reply = Invoke-WebRequest @opt
        $code = [int]$reply.StatusCode
    }
    catch {
        if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
        else { throw "Unable to reach $Url : $($_.Exception.Message)" }
    }
    if ($code -ne $Expected) { throw "$Name FAILED: expected $Expected, got $code" }
    Write-Host "PASS $Name => HTTP $code" -ForegroundColor Green
}
Check-Http 'Health' 'GET' "$BaseUrl/api/health" 200
Check-Http 'Require JWT on /me' 'GET' "$BaseUrl/api/me" 401
Check-Http 'Require JWT on /projects' 'GET' "$BaseUrl/api/projects" 401
Check-Http 'Invalid login rejected' 'POST' "$BaseUrl/api/auth/login" 401 '{"email":"nonexistent@example.invalid","password":"invalid"}'
Write-Host 'Basic HTTP smoke test PASSED. Continue with real JWT, OTP, roles and AI integration tests.' -ForegroundColor Green
