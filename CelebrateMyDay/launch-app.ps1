param(
    [string]$Url = "http://127.0.0.1:5168"
)

$ErrorActionPreference = "Stop"
$manager = Join-Path $PSScriptRoot "manage-app.ps1"
& $manager -Action Start -Url $Url

$healthBaseUrl = $Url.TrimEnd('/')
if (([Uri]$Url).Host -eq 'localhost') {
    $builder = New-Object UriBuilder($Url)
    $builder.Host = '127.0.0.1'
    $healthBaseUrl = $builder.Uri.AbsoluteUri.TrimEnd('/')
}
$readyUrl = "$healthBaseUrl/health/ready"
try {
    $response = Invoke-WebRequest -Uri $readyUrl -UseBasicParsing -TimeoutSec 5
    if ([int]$response.StatusCode -ne 200) {
        throw "CelebrateMyDay readiness returned HTTP $([int]$response.StatusCode)."
    }
}
catch {
    Write-Error "CelebrateMyDay did not become ready at $Url. $($_.Exception.Message)"
    exit 1
}

Start-Process $Url
exit 0
