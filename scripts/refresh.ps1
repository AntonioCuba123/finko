# Refresco periodico: smoke + extraccion + reporte.
# Uso manual:  powershell -ExecutionPolicy Bypass -File scripts\refresh.ps1
# Programado:  ver docs\operacion.md

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$logDir = Join-Path $root "evidence"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "refresh.log"

function Write-Log {
    param([string]$Text)
    $Text | Out-File -Append -Encoding utf8 $log
}

function Invoke-Logged {
    param([string[]]$Command)
    $exe = $Command[0]
    $rest = @($Command | Select-Object -Skip 1)
    Write-Log ""
    Write-Log ">>> $($Command -join ' ')"
    $output = & $exe @rest 2>&1 | Out-String
    Write-Log $output.TrimEnd()
}

Write-Log "=== $(Get-Date -Format o) ==="
Invoke-Logged @("python", "run.py", "smoke")
Invoke-Logged @("python", "run.py", "fetch", "--all")
Invoke-Logged @("python", "run.py", "report")
Write-Log "=== fin $(Get-Date -Format o) ==="
