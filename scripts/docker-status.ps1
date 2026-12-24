<#
.SYNOPSIS
  Shows what is running, which commit it was built from, and whether it is outdated. Changes nothing.
.EXAMPLE
  .\scripts\docker-status.ps1
#>
. "$PSScriptRoot\docker-common.ps1"

Assert-Docker
$git = Get-GitInfo
Write-Step 'Your code'
Show-Source $git

Write-Step 'Containers'
$frontend = Get-Container $FrontendContainer
$backend = Get-Container $BackendContainer
$database = Get-Container $MysqlContainer
foreach ($name in $FrontendContainer, $BackendContainer, $MysqlContainer) {
    $c = Get-Container $name
    if (-not $c) { Write-Warn "$name does not exist. Start with: .\scripts\docker-start.ps1" }
    elseif ($c.State -eq 'running' -and $c.Health -eq 'healthy') { Write-Ok "$name is running and healthy" }
    else { Write-Warn "$name is $($c.State) (health: $($c.Health))" }
}

Write-Step 'Version'
$outdated = $false
foreach ($pair in @(@('backend', $backend), @('frontend', $frontend))) {
    $part = $pair[0]; $c = $pair[1]
    if (-not $c) { continue }
    if ($c.Mode -eq 'development') { Write-Ok "$part is in development mode and follows your files"; continue }
    $built = if ($c.Commit) { $c.Commit } else { 'unknown' }
    Write-Host "  $part was built from $built at $($c.Built)"
    $image = Get-ImageDetails $c.Image
    if ($image -and $image.Id -ne $c.ImageId) { Write-Warn "A newer $part image exists, but the container still uses the old one."; $outdated = $true; continue }
    $reason = Get-StaleReason $c.Image $part $git
    if ($reason) { Write-Warn "The $part may be outdated: $reason."; $outdated = $true } else { Write-Ok "The $part matches your code" }
}
if ($outdated) { Write-Host "`n  To update: .\scripts\docker-rebuild.ps1" -ForegroundColor Yellow }

Write-Step 'Other copies of StockLedger'
$others = @(Invoke-Quiet 'docker' @('ps', '-a', '--format', '{{.Names}}|{{.Status}}') | Where-Object { $_ -match '^inventory-(frontend|backend|mysql)\|' })
if ($others.Count -gt 0) { $others | ForEach-Object { Write-Warn "Old container: $($_.Replace('|', ', '))" } } else { Write-Ok 'None' }

if ($frontend -and $frontend.State -eq 'running') { Show-Addresses -Development:($frontend.Mode -eq 'development') }
