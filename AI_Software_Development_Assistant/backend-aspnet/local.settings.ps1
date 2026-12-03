# Copy to local.settings.ps1 (gitignored). NEVER COMMIT PASSWORDS.
# Connect to an ISOLATED TEST database first. Do not use your production DB for migration testing.
$env:ConnectionStrings__DefaultConnection = 'Server=localhost,1433;Database=DevPilot_Test;User Id=TEST_SQL_USER;Password=YOUR_PASSWORD;Encrypt=True;TrustServerCertificate=True;'
# Use a random secret >= 32 UTF-8 bytes. For HS512 use 64+ bytes.
$env:Jwt__Secret = "WE22YqHmsjtk6HyvRh/AFGmExCt0m3YWODOHTd34CJGMU6QX2KzQCAeOtPHr0wpzT8EcVSr6qa0vSz3T7H2pKg=="
$env:Jwt__Issuer = 'devpilot'
$env:Database__Initialize = 'false' # true ONLY for a BRAND NEW empty test DB; then set back false
$env:Mail__Host = 'smtp.gmail.com'
$env:Mail__Port = '587'
$env:Mail__Username = 'SENDER_EMAIL'
$env:Mail__Password = 'GOOGLE_APP_PASSWORD'
$env:Mail__From = 'SENDER_EMAIL'
$env:Ai__BaseUrl = 'http://127.0.0.1:8000/' # local only; use HTTPS in production
$env:Ai__InternalKey = 'SAME_KEY_AS_AI_SERVICE'
