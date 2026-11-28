# Avvia lo stack in ordine (eseguito all'avvio di Windows da un'attività pianificata creata da setup-vps.ps1).
$ErrorActionPreference = 'Stop'
$Root = 'C:\nos'
$Dotnet = "$Root\dotnet\dotnet.exe"
$Logs = "$Root\logs"; New-Item -ItemType Directory -Force $Logs | Out-Null
$env:DB_PASSWORD = (Get-Content "$Root\db-password.txt" -Raw).Trim()
$env:DOTNET_ROOT = "$Root\dotnet"
$Build = "$Root\NosCore\build\net11.0"

function Start-Part($name, $file, $arguments, $dir, [hashtable]$envs = @{}) {
    foreach ($k in $envs.Keys) { Set-Item "env:$k" $envs[$k] }
    Start-Process -FilePath $file -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden `
        -RedirectStandardOutput "$Logs\$name.log" -RedirectStandardError "$Logs\$name.err.log"
    foreach ($k in $envs.Keys) { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
}
function Wait-Port($port, $seconds = 120) {
    $until = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $until) { if ((Test-NetConnection 127.0.0.1 -Port $port -WarningAction SilentlyContinue).TcpTestSucceeded) { return }; Start-Sleep 2 }
    throw "La porta $port non risponde dopo $seconds secondi"
}

Start-Part 'master' $Dotnet 'NosCore.MasterServer.dll' $Build; Wait-Port 5000
Start-Part 'login'  $Dotnet 'NosCore.LoginServer.dll'  $Build; Wait-Port 4000
Start-Part 'world'  $Dotnet 'NosCore.WorldServer.dll'  $Build; Wait-Port 1337
Start-Part 'webapi' $Dotnet 'NosCore.WebApi.dll' $Build @{ ASPNETCORE_URLS = 'http://127.0.0.1:7001'; API_PORT = '8090' }; Wait-Port 7001
$cfg = Get-Content "$Root\deploy.json" -Raw | ConvertFrom-Json
Start-Part 'portal' $Dotnet 'NosPortal.dll' "$Root\portal" @{ ASPNETCORE_URLS = 'http://127.0.0.1:5099'; PORTAL_GAME_URL = "https://$($cfg.PlayDomain)/" }
Start-Part 'clientlab' "$Root\clientlab\ClientLab.exe" '--serve --provider noscore --port 8077 --auth-url http://127.0.0.1:7001 --host 127.0.0.1 --data-dir C:\nos\clientlab-data' "$Root\clientlab"
Start-Part 'caddy' "$Root\caddy\caddy.exe" "run --config $Root\caddy\Caddyfile" "$Root\caddy"
