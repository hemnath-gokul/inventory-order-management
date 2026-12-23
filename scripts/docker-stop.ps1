<#
.SYNOPSIS
  Stops StockLedger. The containers and the database are kept.
.EXAMPLE
  .\scripts\docker-stop.ps1
#>
. "$PSScriptRoot\docker-common.ps1"

Assert-Docker
Write-Step 'Stopping StockLedger'
if ((Invoke-Compose @('stop')) -ne 0) { Stop-WithMessage 'Some containers did not stop. Check with: .\scripts\docker-status.ps1' }
Write-Ok 'Stopped. Your data is safe. Start again with: .\scripts\docker-start.ps1'
