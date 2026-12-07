$ErrorActionPreference = "Stop"
$projectRoot = $PSScriptRoot
$desktop = [Environment]::GetFolderPath("DesktopDirectory")
$shell = New-Object -ComObject WScript.Shell
$actions = @(
    @{ Name = "Launch CelebrateMyDay"; Script = "launch-app.ps1"; Arguments = "" },
    @{ Name = "CelebrateMyDay Business Copilot"; Script = "open-business-copilot.ps1"; Arguments = "" },
    @{ Name = "Restart CelebrateMyDay"; Script = "manage-app.ps1"; Arguments = "-Action Restart" },
    @{ Name = "Stop CelebrateMyDay"; Script = "manage-app.ps1"; Arguments = "-Action Stop" },
    @{ Name = "CelebrateMyDay Status"; Script = "manage-app.ps1"; Arguments = "-Action Status" },
    @{ Name = "Build CelebrateMyDay"; Script = "manage-app.ps1"; Arguments = "-Action Build" }
)

foreach ($action in $actions) {
    $scriptPath = Join-Path $projectRoot $action.Script
    $shortcutPath = Join-Path $desktop "$($action.Name).lnk"
    $shortcut = $shell.CreateShortcut($shortcutPath)
    $shortcut.TargetPath = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
    $shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`" $($action.Arguments)"
    $shortcut.WorkingDirectory = $projectRoot
    $shortcut.Description = "$($action.Name) for the standalone CelebrateMyDay marketplace"
    $shortcut.Save()
    Write-Host "Created $shortcutPath"
}
