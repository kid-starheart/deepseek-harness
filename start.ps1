# DeepSeek Harness Startup Script (PowerShell)
# This script releases port 3080 and starts the DSH Web UI.

$Port = 3080
$Process = Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*dsh web*" }

if ($Process) {
    Write-Host "Killing existing DSH process..."
    Stop-Process -Id $Process.Id -Force
}

# Ensure dependencies are ready (optional, uncomment if needed)
# Write-Host "Installing dependencies..."
# pnpm install

Write-Host "Starting DSH Web UI..."
pnpm dsh web
