# DeepSeek Harness Setup & Startup Script (PowerShell)
# This script installs Node.js via winget if missing, releases port 3080, and starts the DSH Web UI.

$ErrorActionPreference = "Stop"

Write-Host "--- Checking Environment ---"

# 1. Check for Node.js
if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
    Write-Host "Node.js not found. Installing via winget..."
    if (Get-Command "winget" -ErrorAction SilentlyContinue) {
        winget install OpenJS.NodeJS.LTS --silent
        Write-Host "Node.js installed. Please restart this script to ensure PATH is updated."
        exit
    } else {
        Write-Error "Winget not found. Please install Node.js manually from https://nodejs.org/"
        exit
    }
} else {
    Write-Host "Node.js is installed: $(node -v)"
}

# 2. Check for pnpm
if (-not (Get-Command "pnpm" -ErrorAction SilentlyContinue)) {
    Write-Host "pnpm not found. Installing via npm..."
    npm install -g pnpm
}

# 3. Port Cleanup
$Port = 3080
Write-Host "--- Cleaning up port $Port ---"
$Process = Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*dsh web*" }
if ($Process) {
    Write-Host "Killing existing DSH process..."
    Stop-Process -Id $Process.Id -Force
}

# 4. Start DSH
Write-Host "--- Starting DSH Web UI ---"
# Uncomment the line below if you need to install dependencies every time:
# pnpm install
pnpm dsh web
