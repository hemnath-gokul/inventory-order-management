<#
.SYNOPSIS
  Shows recent messages from the containers.
.EXAMPLE
  .\scripts\docker-logs.ps1
.EXAMPLE
  .\scripts\docker-logs.ps1 -Service backend -Follow
#>
param(
    [ValidateSet('all', 'frontend', 'backend', 'mysql')][string]$Service = 'all',
    [ValidateRange(1, 10000)][int]$Lines = 100,
    # Keep showing new messages. Press Ctrl+C to leave. StockLedger keeps running.
    [switch]$Follow
)
. "$PSScriptRoot\docker-common.ps1"

Assert-Docker
$arguments = @('logs', '--tail', "$Lines")
if ($Follow) { $arguments += '--follow' }
if ($Service -ne 'all') { $arguments += $Service }
if ((Invoke-Compose $arguments) -ne 0) { Stop-WithMessage 'The messages could not be read. Check with: .\scripts\docker-status.ps1' }
