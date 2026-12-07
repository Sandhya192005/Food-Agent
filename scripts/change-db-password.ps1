# Changes the password of the Docker PostgreSQL (user food_agent) in one go:
#   1. changes it inside the database
#   2. saves it in .env as POSTGRES_PASSWORD
#   3. restarts the API so it connects with the new password
# Run from the project folder:  .\scripts\change-db-password.ps1

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

$first = Read-Host "New database password (letters, numbers, - and _ only)"
$second = Read-Host "Type it again"

if ($first -ne $second) { Write-Host "The two passwords are different. Nothing changed." -ForegroundColor Red; exit 1 }
if ($first -notmatch '^[A-Za-z0-9_-]{8,}$') {
    Write-Host "Use at least 8 characters: only letters, numbers, - and _. Nothing changed." -ForegroundColor Red
    exit 1
}

Write-Host "1/3 Changing the password inside the database..."
"ALTER USER food_agent WITH PASSWORD '$first';" | docker compose exec -T db psql -q -U food_agent -d food_agent_db
if ($LASTEXITCODE -ne 0) { Write-Host "Could not change it. Is Docker running? Nothing else changed." -ForegroundColor Red; exit 1 }

Write-Host "2/3 Saving it in .env..."
$lines = Get-Content .env
if ($lines -match '^POSTGRES_PASSWORD=') {
    $lines = $lines -replace '^POSTGRES_PASSWORD=.*$', "POSTGRES_PASSWORD=$first"
} else {
    $lines += "POSTGRES_PASSWORD=$first"
}
# Plain UTF-8 without a BOM, so the first setting in .env still reads correctly.
[System.IO.File]::WriteAllLines((Join-Path (Get-Location) ".env"), [string[]]$lines, (New-Object System.Text.UTF8Encoding $false))

Write-Host "3/3 Restarting the API..."
docker compose up -d api | Out-Null

Write-Host ""
Write-Host "Done. In pgAdmin use: host 127.0.0.1, port 5433, user food_agent, and your new password." -ForegroundColor Green
