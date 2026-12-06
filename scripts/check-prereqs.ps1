# Comprueba los prerrequisitos para compilar Cozy Pomodoro (Tauri 2) en Windows.
# Solo verifica y sugiere comandos; no instala nada. (Mensajes sin acentos a proposito.)

$missing = @()

function Test-Cmd($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }

function Show-Status($ok, $label, $detail) {
    if ($ok) { Write-Host "[OK]    $label $detail" -ForegroundColor Green }
    else     { Write-Host "[FALTA] $label" -ForegroundColor Red }
}

# Node.js y npm
$nodeOk = (Test-Cmd "node") -and (Test-Cmd "npm")
$nodeVer = ""
if ($nodeOk) { $nodeVer = (node -v) }
Show-Status $nodeOk "Node.js / npm" $nodeVer
if (-not $nodeOk) { $missing += "winget install OpenJS.NodeJS.LTS" }

# Rust
$rustOk = (Test-Cmd "rustc") -and (Test-Cmd "cargo")
$rustVer = ""
if ($rustOk) { $rustVer = (rustc --version) }
Show-Status $rustOk "Rust (rustc / cargo)" $rustVer
if (-not $rustOk) { $missing += "winget install Rustlang.Rustup" }

# Visual Studio Build Tools con el componente de C++
$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
$vsOk = $false
if (Test-Path $vswhere) {
    $path = & $vswhere -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2>$null
    if ($path) { $vsOk = $true }
}
Show-Status $vsOk "Visual Studio Build Tools (C++)" ""
if (-not $vsOk) {
    $missing += 'winget install Microsoft.VisualStudio.2022.BuildTools --override "--add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"'
}

# WebView2 Runtime (viene con Windows 10/11 actualizado)
$wvGuid = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
$wvKeys = @(
    "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$wvGuid",
    "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$wvGuid",
    "HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$wvGuid"
)
$wvOk = $false
foreach ($k in $wvKeys) { if (Test-Path $k) { $wvOk = $true } }
Show-Status $wvOk "WebView2 Runtime" ""
if (-not $wvOk) { $missing += "winget install Microsoft.EdgeWebView2Runtime" }

Write-Host ""
if ($missing.Count -eq 0) {
    Write-Host "Todo listo. Puedes ejecutar el prompt de PROMPT.md." -ForegroundColor Green
    exit 0
} else {
    Write-Host "Instala lo que falta (en PowerShell) y reinicia la terminal:" -ForegroundColor Yellow
    $missing | ForEach-Object { Write-Host "  $_" }
    exit 1
}
