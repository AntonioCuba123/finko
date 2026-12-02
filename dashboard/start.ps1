#!/usr/bin/env pwsh
# Sinapsis Dashboard - Full Stack Launcher

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$scriptDir = (Split-Path -Parent $MyInvocation.MyCommand.Definition)
$frontendDir = Join-Path $scriptDir "frontend"
$backendDir = Join-Path $scriptDir "backend"

Write-Host "Starting Sinapsis Terminal Dashboard" -ForegroundColor Yellow

# Start backend in background
Write-Host "Starting Backend API (port 8000)..." -ForegroundColor Cyan
$backendJob = Start-Job -ScriptBlock { param($d) Set-Location $d; python main.py } -ArgumentList $backendDir

# Wait for backend to start
Start-Sleep 5

# Check backend health
$backendHealthy = $false
try {
    $health = Invoke-RestMethod -Uri "http://localhost:8000/health" -Method Get -TimeoutSec 5
    Write-Host "Backend started - $($health.indicators_loaded) indicators loaded" -ForegroundColor Green
    $backendHealthy = $true
} catch {
    Write-Host "Error starting backend" -ForegroundColor Red
}

# Only proceed if backend started successfully
if ($backendHealthy) {
    # Start frontend
    Write-Host "Starting Frontend Vite (port 3000)..." -ForegroundColor Cyan
    Write-Host "Dashboard available at: http://localhost:3000" -ForegroundColor Cyan

    Set-Location $frontendDir
    npm run dev

    # Wait for frontend to complete, then cleanup
    Write-Host "Frontend stopped, cleaning up backend..." -ForegroundColor Yellow
    Receive-Job $backendJob
    Stop-Job $backendJob
}
else {
    Write-Host "Backend failed to start, exiting" -ForegroundColor Red
    # Try to cleanup the job even if it failed
    if (Get-Job $backendJob -ErrorAction SilentlyContinue) {
        Receive-Job $backendJob
        Stop-Job $backendJob
    }
}