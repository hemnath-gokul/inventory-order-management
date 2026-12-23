<#
.SYNOPSIS
  Starts StockLedger in production-like mode. Rebuilds an image first when it does not match the code.
.EXAMPLE
  .\scripts\docker-start.ps1
.EXAMPLE
  .\scripts\docker-start.ps1 -NoBuild
#>
param(
    # Only warn about outdated images. Do not rebuild them.
    [switch]$NoBuild
)
. "$PSScriptRoot\docker-common.ps1"

Write-Step 'Checking'
Assert-Docker
Write-Ok 'Docker Desktop is running'
$git = Get-GitInfo
Show-Source $git
Assert-PortsFree

$outdated = @()
foreach ($part in 'backend', 'frontend') {
    $reason = Get-StaleReason "stockledger-${part}:local" $part $git
    if ($reason) { Write-Warn "The $part image is outdated: $reason."; $outdated += $part } else { Write-Ok "The $part image matches the code" }
}

if ($outdated.Count -gt 0 -and -not $NoBuild) {
    Write-Step "Backing up, then rebuilding: $($outdated -join ', ')"
    Backup-BeforeChange
    Set-BuildDetails $git
    if ((Invoke-Compose (@('build') + $outdated)) -ne 0) { Stop-WithMessage 'The build failed. Read the last lines above. What was running before is still running.' }
}

Write-Step 'Starting'
if ((Invoke-Compose @('up', '-d', '--no-build', '--wait', '--wait-timeout', '240')) -ne 0) {
    Stop-WithMessage 'StockLedger did not start correctly. See why with: .\scripts\docker-logs.ps1'
}
Write-Ok 'StockLedger is running'
Show-Addresses
