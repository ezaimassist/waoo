<#
.SYNOPSIS
  Primo passo su una VPS Windows Server 2022 vuota: scarica Git portatile, clona il repository e avvia setup-vps.ps1.
.EXAMPLE
  # PowerShell come Amministratore:
  Set-ExecutionPolicy -Scope Process Bypass -Force
  [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
  iwr -UseBasicParsing https://raw.githubusercontent.com/ezaimassist/waoo/ccr-2389c155-ymjljt/nostale-web/deploy/bootstrap.ps1 -OutFile bootstrap.ps1
  .\bootstrap.ps1                       # repository pubblico
  .\bootstrap.ps1 -GitHubToken ghp_xxx  # repository privato: token GitHub con permesso di lettura sul repo
#>
param(
    [string] $Repo = 'ezaimassist/waoo',
    [string] $Branch = 'ccr-2389c155-ymjljt',
    [string] $GitHubToken = '',
    [string] $Root = 'C:\nos',
    [string] $Email = ''
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
New-Item -ItemType Directory -Force $Root, "$Root\downloads" | Out-Null

if (-not (Test-Path "$Root\git\cmd\git.exe")) {
    Write-Host '=== Git portatile (MinGit)' -ForegroundColor Cyan
    $rel = Invoke-RestMethod -UseBasicParsing 'https://api.github.com/repos/git-for-windows/git/releases/latest' -Headers @{ 'User-Agent' = 'bootstrap' }
    $url = ($rel.assets | Where-Object { $_.name -match '^MinGit-[0-9.]+-64-bit\.zip$' } | Select-Object -First 1).browser_download_url
    Invoke-WebRequest -UseBasicParsing $url -OutFile "$Root\downloads\mingit.zip"
    Expand-Archive "$Root\downloads\mingit.zip" "$Root\git" -Force
}
$Git = "$Root\git\cmd\git.exe"

Write-Host "=== Repository $Repo ($Branch)" -ForegroundColor Cyan
$src = "$Root\src"
$auth = if ($GitHubToken) { "x-access-token:$GitHubToken@" } else { '' }
if (Test-Path "$src\.git") { & $Git -C $src pull --ff-only }
else { & $Git clone --depth 1 --branch $Branch "https://${auth}github.com/$Repo.git" $src }
if ($GitHubToken) { & $Git -C $src remote set-url origin "https://github.com/$Repo.git" }   # il token non resta salvato

Write-Host '=== Installazione' -ForegroundColor Cyan
Set-Location "$src\nostale-web\deploy"
if ($Email) { .\setup-vps.ps1 -Root $Root -Email $Email } else { .\setup-vps.ps1 -Root $Root }
