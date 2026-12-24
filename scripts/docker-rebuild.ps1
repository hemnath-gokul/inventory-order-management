<#
.SYNOPSIS
  Rebuilds both images from the current code and restarts StockLedger. The database is kept and backed up first.
.EXAMPLE
  .\scripts\docker-rebuild.ps1
.EXAMPLE
  .\scripts\docker-rebuild.ps1 -NoCache
#>
param(
    # Build every layer again. Slow. Use it only when a normal rebuild does not help.
    [switch]$NoCache,
    # Also fetch newer base images (Java, Node, Nginx).
    [switch]$Pull
)
. "$PSScriptRoot\docker-common.ps1"

Write-Step 'Checking'
Assert-Docker
Write-Ok 'Docker Desktop is running'
$git = Get-GitInfo
Show-Source $git
Assert-PortsFree

Write-Step 'Backing up the database'
Backup-BeforeChange

Write-Step 'Building'
Set-BuildDetails $git
$build = @('build')
if ($NoCache) { $build += '--no-cache' }
if ($Pull) { $build += '--pull' }
if ((Invoke-Compose ($build + @('backend', 'frontend'))) -ne 0) { Stop-WithMessage 'The build failed. Read the last lines above. What was running before is still running.' }

Write-Step 'Starting'
if ((Invoke-Compose @('up', '-d', '--no-build', '--wait', '--wait-timeout', '240')) -ne 0) {
    Stop-WithMessage 'StockLedger did not start correctly. See why with: .\scripts\docker-logs.ps1'
}
Write-Ok "StockLedger is running commit $($git.Short)"
Show-Addresses
