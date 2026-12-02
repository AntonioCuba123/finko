# Refresco diario de la pagina publica: smoke -> datos del sitio -> deploy a Cloudflare Workers.
# Uso manual:  powershell -ExecutionPolicy Bypass -File scripts\publish-site.ps1
# Programado:  tarea "Sinapsis - publicar sitio" (ver docs\operacion.md)
#
# Solo publica si `run.py site` termina bien, para no subir datos a medias.
# El smoke puede devolver codigo 1 por drift critico: eso no detiene la publicacion,
# justamente la pagina debe mostrar la caida.
# `run.py site --max-age-hours` se niega (codigo 2) si los chequeos son viejos o cubren
# pocas fuentes: en ese caso se deja publicado lo anterior, que muestra su propia fecha.
# Tampoco publica desde otra rama ni con cambios sin confirmar en site/ o src/.

$ErrorActionPreference = "Continue"
$PublishBranch = "feat/sitio-publico"
$MaxAgeHours = 3
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$log = Join-Path $root "evidence\site-refresh.log"
New-Item -ItemType Directory -Force -Path (Split-Path $log) | Out-Null

function Write-Log {
    param([string]$Text)
    $Text | Out-File -Append -Encoding utf8 $log
}

function Invoke-Logged {
    param([string]$WorkDir, [string[]]$Command)
    Write-Log ""
    Write-Log ">>> $($Command -join ' ')"
    Push-Location $WorkDir
    try {
        $exe = $Command[0]
        $rest = @($Command | Select-Object -Skip 1)
        $output = & $exe @rest 2>&1 | Out-String
        $code = $LASTEXITCODE
    } finally {
        Pop-Location
    }
    Write-Log $output.TrimEnd()
    Write-Log "(codigo de salida: $code)"
    return $code
}

Write-Log "=== $(Get-Date -Format o) ==="

foreach ($tool in @("python", "npx")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        Write-Log "ERROR: '$tool' no esta en el PATH de esta sesion. No se publica."
        Write-Log "=== fin $(Get-Date -Format o) ==="
        exit 1
    }
}

$branch = (git -C $root rev-parse --abbrev-ref HEAD 2>$null | Out-String).Trim()
if ($branch -ne $PublishBranch) {
    Write-Log "ERROR: el checkout esta en '$branch', se publica solo desde '$PublishBranch'. No se publica."
    Write-Log "=== fin $(Get-Date -Format o) ==="
    exit 1
}
$dirty = (git -C $root status --porcelain -- site src registry 2>$null | Where-Object { $_ -notmatch 'site/public/data/status.json' } | Out-String).Trim()
if ($dirty) {
    Write-Log "ERROR: hay cambios sin confirmar en site/, src/ o registry/. No se publica:"
    Write-Log $dirty
    Write-Log "=== fin $(Get-Date -Format o) ==="
    exit 1
}

Invoke-Logged $root @("python", "run.py", "smoke", "--fail-on", "never") | Out-Null

$siteCode = Invoke-Logged $root @("python", "run.py", "site", "--max-age-hours", "$MaxAgeHours")
if ($siteCode -eq 2) {
    Write-Log "ERROR: los chequeos no son recientes o cubren pocas fuentes. Se mantiene la version publicada."
    Write-Log "=== fin $(Get-Date -Format o) ==="
    exit 2
}
if ($siteCode -ne 0) {
    Write-Log "ERROR: no se generaron los datos del sitio. No se publica."
    Write-Log "=== fin $(Get-Date -Format o) ==="
    exit 1
}

$deployCode = Invoke-Logged (Join-Path $root "site") @("npx", "wrangler", "deploy")
if ($deployCode -eq 0) {
    # Marca de vida: si este archivo deja de actualizarse, la publicacion diaria se detuvo.
    Get-Date -Format o | Out-File -Encoding utf8 (Join-Path $root "evidence\last-publish-ok.txt")
}
Write-Log "=== fin $(Get-Date -Format o) ==="
exit $deployCode
