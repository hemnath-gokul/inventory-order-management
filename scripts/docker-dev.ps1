<#
.SYNOPSIS
  Starts development mode. React updates in the browser when you save. Java compiles and restarts by itself.
  It uses the same database as the normal mode. To go back: .\scripts\docker-start.ps1
.EXAMPLE
  .\scripts\docker-dev.ps1
#>
. "$PSScriptRoot\docker-common.ps1"

Write-Step 'Checking'
Assert-Docker
Write-Ok 'Docker Desktop is running'
$git = Get-GitInfo
Show-Source $git
Assert-PortsFree

Write-Step 'Backing up the database'
Backup-BeforeChange

Write-Step 'Starting development mode. The first start takes a few minutes.'
Set-BuildDetails $git
if ((Invoke-Compose @('up', '-d', '--build', '--wait', '--wait-timeout', '420') -Development) -ne 0) {
    Stop-WithMessage 'Development mode did not start correctly. See why with: .\scripts\docker-logs.ps1'
}
Write-Ok 'Development mode is running'
Show-Addresses -Development
Write-Host '  Save a file in frontend\src or backend\src to see the change.'
Write-Host '  Watch the Java restart with: .\scripts\docker-logs.ps1 -Service backend -Follow'
Write-Host ''
