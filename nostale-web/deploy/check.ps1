# Diagnosi rapida dello stack: porte, processi, ultime righe di log ed errori di ogni servizio.
# Uso (PowerShell come Amministratore):  C:\nos\src\nostale-web\deploy\check.ps1
# Non stampa mai la password del database.
$Logs = 'C:\nos\logs'
$services = [ordered]@{ master = 5000; login = 4000; world = 1337; webapi = 7001; portal = 5099; clientlab = 8077; caddy = 443 }

function Up($port) {
    $c = New-Object Net.Sockets.TcpClient
    try { $c.Connect('127.0.0.1', $port); $true } catch { $false } finally { $c.Dispose() }
}

Write-Host "`n== Porte" -ForegroundColor Cyan
foreach ($s in $services.GetEnumerator()) {
    $ok = Up $s.Value
    Write-Host ("{0,-10} {1,5}  {2}" -f $s.Key, $s.Value, $(if ($ok) { 'OK' } else { 'NON RISPONDE' })) -ForegroundColor $(if ($ok) { 'Green' } else { 'Red' })
}

Write-Host "`n== Processi" -ForegroundColor Cyan
Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'dotnet.exe', 'ClientLab.exe', 'caddy.exe' } |
    ForEach-Object { '{0,-14} pid {1,-6} {2}' -f $_.Name, $_.ProcessId, (($_.CommandLine -replace '.*\\', '') -replace '\s+', ' ') }

Write-Host "`n== Esito dell'ultimo avvio (start-all.log)" -ForegroundColor Cyan
if (Test-Path "$Logs\start-all.log") { Get-Content "$Logs\start-all.log" } else { 'start-all.log non trovato: lo stack non è stato avviato con la nuova versione di start-all.ps1' }

foreach ($name in $services.Keys) {
    if (Up $services[$name]) { continue }
    Write-Host "`n== ${name}: ultime righe di errore" -ForegroundColor Yellow
    foreach ($f in "$Logs\${name}.err.log", "$Logs\${name}.log") {
        if (Test-Path $f) {
            Write-Host "-- $f"
            Get-Content $f -Tail 25 | Where-Object { $_ -notmatch 'DBUG|Wolverine|PingChannel' } |
                ForEach-Object { $_ -replace 'Password=[^;\s]+', 'Password=***' }
        } else { Write-Host "-- $f non esiste (il servizio non è mai stato avviato)" }
    }
}

Write-Host "`n== Risorse" -ForegroundColor Cyan
$os = Get-CimInstance Win32_OperatingSystem
'RAM libera: {0:N1} GB di {1:N1} GB' -f ($os.FreePhysicalMemory / 1MB), ($os.TotalVisibleMemorySize / 1MB)
'Disco C: libero {0:N1} GB' -f ((Get-PSDrive C).Free / 1GB)
