param(
    [ValidateSet('Start','Stop','Restart','Status','Build')]
    [string]$Action = 'Status',
    [string]$Url = 'http://127.0.0.1:5168'
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = $PSScriptRoot
$ProjectFile = Join-Path $ProjectRoot 'CelebrateMyDay.csproj'
$DataDirectory = Join-Path $ProjectRoot 'runtime-logs'
$PidFile = Join-Path $DataDirectory 'app.pid'
$OutLog = Join-Path $DataDirectory 'app.out.log'
$ErrLog = Join-Path $DataDirectory 'app.err.log'
$AssemblyPath = Join-Path $ProjectRoot 'bin\Release\net8.0\CelebrateMyDay.dll'
$HealthUrl = "$($Url.TrimEnd('/'))/health/ready"

function Get-CelebrateMyDayProcess {
    $expected = [IO.Path]::GetFullPath($ProjectRoot)
    foreach ($candidate in (Get-CimInstance Win32_Process -Filter "Name = 'dotnet.exe'" -ErrorAction SilentlyContinue)) {
        $cmd = [string]$candidate.CommandLine
        if ($cmd.IndexOf($ProjectFile, [StringComparison]::OrdinalIgnoreCase) -ge 0 -or
            ($cmd.IndexOf('CelebrateMyDay.dll', [StringComparison]::OrdinalIgnoreCase) -ge 0 -and
             $cmd.IndexOf($expected, [StringComparison]::OrdinalIgnoreCase) -ge 0)) {
            return $candidate
        }
    }
    return $null
}

function Get-HttpCode([string]$RequestUrl) {
    $uri = [Uri]$RequestUrl
    if ($uri.Host -eq 'localhost') {
        $builder = New-Object UriBuilder($uri)
        $builder.Host = '127.0.0.1'
        $RequestUrl = $builder.Uri.AbsoluteUri
    }
    try { return [int](Invoke-WebRequest -Uri $RequestUrl -UseBasicParsing -TimeoutSec 2).StatusCode }
    catch { if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }; return 0 }
}

function Build-App {
    $node = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $node) {
        $nodePackages = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
        $nodePackage = Get-ChildItem -Path (Join-Path $nodePackages 'OpenJS.NodeJS.LTS_*') -Directory -ErrorAction SilentlyContinue |
            Sort-Object -Property Name -Descending |
            Select-Object -First 1
        if ($nodePackage) {
            $nodeDirectory = Get-ChildItem -Path $nodePackage.FullName -Directory -ErrorAction SilentlyContinue |
                Where-Object { Test-Path (Join-Path $_.FullName 'node.exe') } |
                Select-Object -First 1
            if ($nodeDirectory) { $env:Path = "$($nodeDirectory.FullName);$env:Path" }
        }
    }

    Push-Location $ProjectRoot
    try {
        & dotnet build $ProjectFile -c Release --nologo
        if ($LASTEXITCODE -ne 0) { throw "Build failed with exit code $LASTEXITCODE." }
        if (-not (Test-Path (Join-Path $ProjectRoot 'client\package.json'))) { return }

        $clientRoot = Join-Path $ProjectRoot 'client'
        Push-Location $clientRoot
        try {
            if (-not (Test-Path (Join-Path $clientRoot 'node_modules'))) {
                & npm.cmd ci
                if ($LASTEXITCODE -ne 0) { throw "Frontend dependency installation failed with exit code $LASTEXITCODE." }
            }
            & npm.cmd run export:web
            if ($LASTEXITCODE -ne 0) { throw "Frontend export failed with exit code $LASTEXITCODE." }
            Copy-Item -Path (Join-Path $clientRoot 'dist\*') -Destination (Join-Path $ProjectRoot 'wwwroot') -Recurse -Force
        } finally { Pop-Location }
    } finally { Pop-Location }
}

function Stop-App {
    $process = Get-CelebrateMyDayProcess
    if (-not $process) { Write-Host 'CelebrateMyDay is not running.' -ForegroundColor Yellow; return }
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
    for ($i=0; $i -lt 20; $i++) {
        if (-not (Get-CelebrateMyDayProcess)) { break }
        Start-Sleep -Milliseconds 250
    }
    if (Get-CelebrateMyDayProcess) { throw 'CelebrateMyDay did not stop.' }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
    Write-Host 'CelebrateMyDay stopped.' -ForegroundColor Green
}

function Start-App([switch]$SkipBuild) {
    if ((Get-HttpCode $Url) -ne 0) { throw "Port $(([Uri]$Url).Port) is already in use. CelebrateMyDay was not started." }
    if (-not $SkipBuild) { Build-App }
    New-Item -ItemType Directory -Path $DataDirectory -Force | Out-Null
    $env:ASPNETCORE_ENVIRONMENT = 'Production'
    if ([string]::IsNullOrWhiteSpace($env:Authentication__JwtSigningSecret)) {
        $secretFile = Join-Path $ProjectRoot 'runtime-data\jwt-signing-key'
        if (-not (Test-Path -LiteralPath $secretFile)) {
            $random = [Security.Cryptography.RandomNumberGenerator]::Create()
            $bytes = New-Object byte[] 64
            try { $random.GetBytes($bytes) } finally { $random.Dispose() }
            [IO.File]::WriteAllText($secretFile, [Convert]::ToBase64String($bytes))
        }
        $env:Authentication__JwtSigningSecret = (Get-Content -LiteralPath $secretFile -Raw).Trim()
    }
    $listenUrl = "$(([Uri]$Url).Scheme)://0.0.0.0:$(([Uri]$Url).Port)"
    $proc = Start-Process -FilePath 'dotnet' -ArgumentList @($AssemblyPath, '--urls', $listenUrl) `
        -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardOutput $OutLog `
        -RedirectStandardError $ErrLog -PassThru
    Set-Content -Path $PidFile -Value $proc.Id
    for ($i=0; $i -lt 30; $i++) {
        if ($proc.HasExited) { throw "CelebrateMyDay exited during startup. Check $ErrLog" }
        if ((Get-HttpCode $Url) -eq 200 -and (Get-HttpCode $HealthUrl) -eq 200) {
            Write-Host "CelebrateMyDay is running at $Url" -ForegroundColor Green
            Write-Host "Logs: $DataDirectory"
            return
        }
        Start-Sleep -Seconds 1
    }
    throw "CelebrateMyDay did not become ready. Check $OutLog and $ErrLog"
}

try {
    switch ($Action) {
        'Build' { Build-App }
        'Stop' { Stop-App }
        'Start' {
            if ((Get-HttpCode $HealthUrl) -eq 200) { Write-Host "CelebrateMyDay is already running at $Url" -ForegroundColor Green }
            else { Start-App }
        }
        'Restart' { Stop-App; Build-App; Start-App -SkipBuild }
        'Status' {
            if ((Get-HttpCode $Url) -eq 200 -and (Get-HttpCode $HealthUrl) -eq 200) {
                Write-Host "CelebrateMyDay is RUNNING at $Url" -ForegroundColor Green
                $p = Get-CelebrateMyDayProcess
                if ($p) { Write-Host "Process: $($p.ProcessId)" }
                Write-Host "Logs: $DataDirectory"
            } else {
                Write-Host "CelebrateMyDay is NOT running at $Url" -ForegroundColor Yellow
                exit 1
            }
        }
    }
} catch {
    Write-Error $_
    exit 1
}
