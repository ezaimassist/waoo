# Avvia lo stack in ordine (eseguito all'avvio di Windows dall'attività pianificata NosServer creata da setup-vps.ps1).
# Se un servizio non risponde in tempo lo registra e prosegue con gli altri: un errore non blocca tutto.
# Esito di ogni passo in C:\nos\logs\start-all.log; diagnosi completa con C:\nos\src\nostale-web\deploy\check.ps1
$ErrorActionPreference = 'Continue'
$Root = 'C:\nos'
$Dotnet = "$Root\dotnet\dotnet.exe"
$Logs = "$Root\logs"; New-Item -ItemType Directory -Force $Logs | Out-Null
$Report = "$Logs\start-all.log"
"=== avvio $(Get-Date -Format s)" | Out-File $Report -Encoding utf8
function Note($m) { "$(Get-Date -Format HH:mm:ss) $m" | Out-File $Report -Append -Encoding utf8 }

$env:DB_PASSWORD = (Get-Content "$Root\db-password.txt" -Raw).Trim()
$env:DOTNET_ROOT = "$Root\dotnet"
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$Build = "$Root\NosCore\build\net11.0"

function Start-Part($name, $file, $arguments, $dir, [hashtable]$envs = @{}) {
    if (-not (Test-Path $file)) { Note "ERRORE ${name}: manca $file"; return }
    foreach ($k in $envs.Keys) { Set-Item "env:$k" $envs[$k] }
    try {
        Start-Process -FilePath $file -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden `
            -RedirectStandardOutput "$Logs\$name.log" -RedirectStandardError "$Logs\$name.err.log"
        Note "avviato $name"
    } catch { Note "ERRORE ${name}: $_" }
    foreach ($k in $envs.Keys) { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
}
function Wait-Port($name, $port, $seconds) {
    $until = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $until) {
        $c = New-Object Net.Sockets.TcpClient
        try { $c.Connect('127.0.0.1', $port); $c.Close(); Note "OK $name risponde sulla porta $port"; return $true } catch { } finally { $c.Dispose() }
        Start-Sleep 2
    }
    Note "ERRORE ${name}: la porta $port non risponde dopo $seconds s (vedi $Logs\${name}.err.log e ${name}.log)"
    return $false
}

Start-Part 'master' $Dotnet 'NosCore.MasterServer.dll' $Build; [void](Wait-Port 'master' 5000 180)
Start-Part 'login'  $Dotnet 'NosCore.LoginServer.dll'  $Build; [void](Wait-Port 'login' 4000 180)
Start-Part 'world'  $Dotnet 'NosCore.WorldServer.dll'  $Build; [void](Wait-Port 'world' 1337 240)
Start-Part 'webapi' $Dotnet 'NosCore.WebApi.dll' $Build @{ ASPNETCORE_URLS = 'http://127.0.0.1:7001'; API_PORT = '8090' }
[void](Wait-Port 'webapi' 7001 300)

$cfg = Get-Content "$Root\deploy.json" -Raw | ConvertFrom-Json
Start-Part 'portal' $Dotnet 'NosPortal.dll' "$Root\portal" @{ ASPNETCORE_URLS = 'http://127.0.0.1:5099'; PORTAL_GAME_URL = "https://$($cfg.PlayDomain)/" }
[void](Wait-Port 'portal' 5099 120)
Start-Part 'clientlab' "$Root\clientlab\ClientLab.exe" '--serve --provider noscore --port 8077 --auth-url http://127.0.0.1:7001 --host 127.0.0.1 --data-dir C:\nos\clientlab-data' "$Root\clientlab"
[void](Wait-Port 'clientlab' 8077 180)
Start-Part 'caddy' "$Root\caddy\caddy.exe" "run --config $Root\caddy\Caddyfile --adapter caddyfile" "$Root\caddy"
[void](Wait-Port 'caddy' 443 120)
Note '=== fine'
