#!/usr/bin/env pwsh
# Sinapsis Dashboard - Backend Launcher

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$backendDir = Join-Path $scriptDir "backend"

Write-Host "╔══════════════════════════════════════════════════════════════╗" -ForegroundColor Yellow
Write-Host "║         SINAPSIS TERMINAL — Backend API                      ║" -ForegroundColor Yellow
Write-Host "╚══════════════════════════════════════════════════════════════╝" -ForegroundColor Yellow
Write-Host ""

Write-Host "[*] Iniciando servidor FastAPI en puerto 8000..." -ForegroundColor Cyan
Write-Host "[*] API docs: http://localhost:8000/docs" -ForegroundColor Cyan
Write-Host "[*] WebSocket: ws://localhost:8000/ws/stream" -ForegroundColor Cyan
Write-Host ""

Set-Location $backendDir
python main.py