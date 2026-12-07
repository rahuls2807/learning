param(
    [string]$Url = "http://127.0.0.1:5168"
)

$ErrorActionPreference = "Stop"
$manager = Join-Path $PSScriptRoot "manage-app.ps1"
& $manager -Action Start -Url $Url

$dashboardUrl = "$($Url.TrimEnd('/'))/ops/"
Start-Process $dashboardUrl
exit 0
