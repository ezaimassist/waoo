<#
.SYNOPSIS
  Installa il server privato su Windows Server 2022: NosCore + contenuti + portale + ClientLab (client nel browser) + HTTPS.
.DESCRIPTION
  Va eseguito in PowerShell come Amministratore, dalla cartella deploy del repository:
    Set-ExecutionPolicy -Scope Process Bypass
    .\setup-vps.ps1                                   # pokegrounds.it + gioca.pokegrounds.it
    .\setup-vps.ps1 -Email tu@esempio.it             # facoltativo: avvisi di Let's Encrypt sui certificati
  NON ancora provato su Windows (scritto e verificato per parti su Linux): al primo avvio può servire qualche correzione.
#>
param(
    [string] $Domain = 'pokegrounds.it',
    [string] $PlayDomain = 'gioca.pokegrounds.it',
    [string] $Email = '',
    [string] $Root = 'C:\nos',
    [string] $PostgresInstaller = 'https://get.enterprisedb.com/postgresql/postgresql-16.6-1-windows-x64.exe',
    [string] $PythonInstaller = 'https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe'
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Repo = (Resolve-Path "$PSScriptRoot\..").Path           # cartella nostale-web del repository
New-Item -ItemType Directory -Force $Root, "$Root\downloads", "$Root\logs" | Out-Null
function Step($m) { Write-Host "`n=== $m" -ForegroundColor Cyan }
function Download($url, $out) {
    for ($i = 1; $i -le 4; $i++) {
        try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $out; return } catch { Write-Warning "Tentativo $i fallito: $_"; Start-Sleep ($i * 5) }
    }
    throw "Download fallito: $url"
}
function GitHubAsset($repo, $pattern) {
    $rel = Invoke-RestMethod -UseBasicParsing "https://api.github.com/repos/$repo/releases/latest" -Headers @{ 'User-Agent' = 'setup-vps' }
    $a = $rel.assets | Where-Object { $_.name -match $pattern } | Select-Object -First 1
    if (-not $a) { throw "Nessun file '$pattern' nell'ultima release di $repo" }
    return $a.browser_download_url
}

Step 'Password del database'
$PwFile = "$Root\db-password.txt"
if (-not (Test-Path $PwFile)) {
    $chars = [char[]]'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    -join (1..24 | ForEach-Object { $chars | Get-Random }) | Set-Content $PwFile -NoNewline
    icacls $PwFile /inheritance:r /grant:r 'Administrators:F' 'SYSTEM:F' | Out-Null
}
$DbPassword = (Get-Content $PwFile -Raw).Trim()
[Environment]::SetEnvironmentVariable('DB_PASSWORD', $DbPassword, 'Machine'); $env:DB_PASSWORD = $DbPassword
@{ Domain = $Domain; PlayDomain = $PlayDomain } | ConvertTo-Json | Set-Content "$Root\deploy.json"

Step 'Git (MinGit)'
if (-not (Test-Path "$Root\git\cmd\git.exe")) {
    Download (GitHubAsset 'git-for-windows/git' '^MinGit-[0-9.]+-64-bit\.zip$') "$Root\downloads\mingit.zip"
    Expand-Archive "$Root\downloads\mingit.zip" "$Root\git" -Force
}
$Git = "$Root\git\cmd\git.exe"

Step 'Python 3'
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Download $PythonInstaller "$Root\downloads\python.exe"
    Start-Process "$Root\downloads\python.exe" '/quiet InstallAllUsers=1 PrependPath=1 Include_test=0' -Wait
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine')
}

Step 'PostgreSQL 16 (solo locale)'
$Psql = 'C:\Program Files\PostgreSQL\16\bin\psql.exe'
if (-not (Test-Path $Psql)) {
    Download $PostgresInstaller "$Root\downloads\postgresql.exe"
    Start-Process "$Root\downloads\postgresql.exe" "--mode unattended --unattendedmodeui none --superpassword `"$DbPassword`" --serverport 5432 --servicename postgresql-16" -Wait
}

Step '.NET 10 e 11'
Download 'https://dot.net/v1/dotnet-install.ps1' "$Root\downloads\dotnet-install.ps1"
foreach ($ch in '10.0', '11.0') { & "$Root\downloads\dotnet-install.ps1" -Channel $ch -InstallDir "$Root\dotnet" }
$Dotnet = "$Root\dotnet\dotnet.exe"; $env:DOTNET_ROOT = "$Root\dotnet"; $env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'

Step 'NosCore: compilazione'
foreach ($r in 'NosCore', 'NosCore.ParserInputGenerator') {
    if (-not (Test-Path "$Root\$r")) { & $Git clone --depth 1 "https://github.com/NosCoreIO/$r" "$Root\$r" }
}
& $Dotnet build "$Root\NosCore\NosCore.sln"
& $Dotnet build "$Root\NosCore.ParserInputGenerator\NosCore.ParserInputGenerator.sln"

Step 'Dati di gioco (dal server patch ufficiale) e database'
Push-Location "$Root\NosCore.ParserInputGenerator\build\net11.0"; & $Dotnet NosCore.ParserInputGenerator.Launcher.dll; Pop-Location
$Parser = "$Root\NosCore.ParserInputGenerator\build\net11.0\output\parser"
Push-Location "$Root\NosCore\build\net11.0"; & $Dotnet NosCore.Parser.dll --folder $Parser; Pop-Location

Step 'Contenuti del server (mostri, portali, negozi)'
python "$Repo\tools\seed_world.py" $Parser | Set-Content "$Root\seed.sql" -Encoding ASCII
$env:PGPASSWORD = $DbPassword
& $Psql -h localhost -U postgres -d noscore -v ON_ERROR_STOP=1 -q -f "$Root\seed.sql"

Step 'Portale (registrazione e accesso)'
& $Dotnet publish "$Repo\deploy\portal" -c Release -o "$Root\portal"

Step 'ClientLab (client originale nel browser)'
New-Item -ItemType Directory -Force "$Root\clientlab", "$Root\clientlab-data" | Out-Null
if (-not (Test-Path "$Root\clientlab\ClientLab.exe")) {
    Download (GitHubAsset 'NosCoreIO/NosCore.ClientLab' '^ClientLab-[0-9.]+-win-x64\.exe$') "$Root\clientlab\ClientLab.exe"
}
# Impostazioni del launcher già pronte: modalità NosCore, accesso dalla WebApi locale, connessioni verso questa VPS.
$clSettings = "$Root\clientlab-data\settings.json"
if (-not (Test-Path $clSettings)) {
    [ordered]@{ import_dir = ''; identity_file = ''; installation_id = ''; python = ''; ghidra = ''; java = ''; emcc = '';
        provider = 'noscore'; private_auth_url = 'http://127.0.0.1:7001'; private_server_host = '127.0.0.1'; private_port_remap = '';
        packet_logger = 'false'; packet_plugin = '' } | ConvertTo-Json | Set-Content $clSettings -Encoding UTF8
}

Step 'Caddy (HTTPS) con il modulo replace-response'
New-Item -ItemType Directory -Force "$Root\caddy", "$Root\web" | Out-Null
$caddyUrl = 'https://caddyserver.com/api/download?os=windows&arch=amd64&p=github.com%2Fcaddyserver%2Freplace-response'
$hasReplace = (Test-Path "$Root\caddy\caddy.exe") -and ((& "$Root\caddy\caddy.exe" list-modules) -match 'http.handlers.replace')
if (-not $hasReplace) {
    Get-Process caddy -ErrorAction SilentlyContinue | Stop-Process -Force
    Download $caddyUrl "$Root\caddy\caddy.exe"
}
Copy-Item "$PSScriptRoot\web\*" "$Root\web" -Recurse -Force          # script per mobile (/_pg/mobile.js)
$emailLine = if ($Email) { "email $Email" } else { '# nessuna email per Let''s Encrypt' }
if ($Domain -eq 'pokegrounds.it' -and $PlayDomain -eq 'gioca.pokegrounds.it') { $caddy = Get-Content "$PSScriptRoot\Caddyfile" -Raw }
else { $caddy = (Get-Content "$PSScriptRoot\Caddyfile.template" -Raw).Replace('__DOMAIN__', $Domain).Replace('__PLAY_DOMAIN__', $PlayDomain) }
$caddy -replace '# __EMAIL_LINE__.*', $emailLine | Set-Content "$Root\caddy\Caddyfile" -Encoding ASCII
& "$Root\caddy\caddy.exe" validate --config "$Root\caddy\Caddyfile" --adapter caddyfile
if ($LASTEXITCODE -ne 0) { throw 'Caddyfile non valido: vedi il messaggio sopra' }

Step 'Firewall: solo 80 e 443 dall''esterno'
foreach ($p in 80, 443) {
    if (-not (Get-NetFirewallRule -DisplayName "nos-$p" -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule -DisplayName "nos-$p" -Direction Inbound -Protocol TCP -LocalPort $p -Action Allow | Out-Null
    }
}

Step 'Avvio automatico'
Copy-Item "$PSScriptRoot\start-all.ps1" "$Root\start-all.ps1" -Force
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File $Root\start-all.ps1"
Register-ScheduledTask -TaskName 'NosServer' -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) `
    -Principal (New-ScheduledTaskPrincipal -UserId 'SYSTEM' -RunLevel Highest) -Force | Out-Null

Write-Host @"

FATTO. Ultimo passo manuale (una volta sola, ~30-60 minuti con 6 GB di RAM):
  1. Apri:   $Root\clientlab\ClientLab.exe --data-dir $Root\clientlab-data
  2. Le impostazioni NosCore sono già scritte (auth URL http://127.0.0.1:7001, host 127.0.0.1): controlla solo che sia in modalità NosCore
  3. Premi Prepare: scarica il client ufficiale e lo ricompila. Chiudi il launcher quando dice che è pronto.
  4. Riavvia la VPS (oppure: Start-ScheduledTask NosServer)
Poi apri https://$Domain : registrati, accedi e gioca su https://$PlayDomain
"@ -ForegroundColor Green
