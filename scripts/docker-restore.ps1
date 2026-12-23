<#
.SYNOPSIS
  Replaces the current database with a backup. Asks first, and saves the current data before it starts.
.EXAMPLE
  .\scripts\docker-restore.ps1 -BackupFile "$HOME\StockLedger-Backups\stockledger-manual-20261224-120000.sql"
#>
param(
    [Parameter(Mandatory = $true)][string]$BackupFile
)
. "$PSScriptRoot\docker-common.ps1"

Write-Step 'Checking'
Assert-Docker
if (-not (Test-Path -LiteralPath $BackupFile -PathType Leaf)) { Stop-WithMessage "The backup file was not found: $BackupFile" }
$BackupFile = (Resolve-Path -LiteralPath $BackupFile).ProviderPath
if ("$(Get-Content -LiteralPath $BackupFile -Tail 1)" -notlike '-- Dump completed*') { Stop-WithMessage 'This backup is incomplete.' }
if (Test-Path -LiteralPath "$BackupFile.sha256") {
    $expected = ((Get-Content -LiteralPath "$BackupFile.sha256" -TotalCount 1) -split '\s+')[0]
    if ((Get-FileHash -LiteralPath $BackupFile -Algorithm SHA256).Hash -ne $expected) { Stop-WithMessage 'This backup has changed since it was made.' }
    Write-Ok 'The backup file is complete and unchanged'
}
$database = Get-Container $MysqlContainer
if (-not $database -or $database.Health -ne 'healthy') { Stop-WithMessage 'The database is not running. Start it with: docker compose up -d --wait mysql' }

Write-Warn "Everything in the current database will be replaced by: $(Split-Path -Leaf $BackupFile)"
if ((Read-Host '  Type RESTORE to continue') -cne 'RESTORE') { Stop-WithMessage 'Nothing was changed.' }

Write-Step 'Saving the current data'
$safety = New-DatabaseBackup 'before-restore'

Write-Step 'Restoring'
$wasRunning = $false
$backend = Get-Container $BackendContainer
if ($backend -and $backend.State -eq 'running') { $wasRunning = $true; Invoke-Quiet 'docker' @('stop', $BackendContainer) | Out-Null }
# Start from an empty database, so tables from a newer version do not stay behind.
$empty = @'
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
exec mysql -uroot -e "DROP DATABASE IF EXISTS \`$MYSQL_DATABASE\`; CREATE DATABASE \`$MYSQL_DATABASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
'@
$name = (& docker exec $MysqlContainer printenv MYSQL_DATABASE)
$code = Invoke-WithFiles -Arguments "exec -i $MysqlContainer sh" -InputText $empty
if ($code -eq 0) {
    $code = Invoke-WithFiles -Arguments "exec -i $MysqlContainer sh -c `"MYSQL_PWD=`$MYSQL_ROOT_PASSWORD exec mysql -uroot --default-character-set=utf8mb4 $name`"" -InputFile $BackupFile
}
if ($code -ne 0) { Stop-WithMessage "The restore failed. Your previous data is in: $safety" }
Write-Ok 'Restored'
if ($wasRunning) {
    Invoke-Quiet 'docker' @('start', $BackendContainer) | Out-Null
    Write-Host '  The backend is starting again. It adds any missing database changes by itself.'
}
Write-Host "  Your previous data is in: $safety`n"
