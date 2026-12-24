<#
.SYNOPSIS
  Saves a copy of the database in your user folder, outside the repository.
.EXAMPLE
  .\scripts\docker-backup.ps1
.EXAMPLE
  .\scripts\docker-backup.ps1 -TestRestore
#>
param(
    # Also load the backup into a temporary database and compare every table.
    [switch]$TestRestore
)
. "$PSScriptRoot\docker-common.ps1"

Assert-Docker
Write-Step 'Backing up the database'
$file = New-DatabaseBackup 'manual'

if ($TestRestore) {
    Write-Step 'Testing the backup in a temporary database'
    $actual = Get-BackupChecksums $file
    if ($null -eq $actual) { Stop-WithMessage 'The backup could not be loaded. Do not rely on it.' }
    $expected = Get-TableChecksums $MysqlContainer
    if (-not $expected -or ($expected -join '|') -ne ($actual -join '|')) {
        Stop-WithMessage 'The restored tables differ. If someone used the application just now, run this again.'
    }
    Write-Ok "All $($expected.Count) tables were restored and are identical"
}
Write-Host "`n  Backups contain customer details and password hashes. Do not share them or add them to Git.`n"
