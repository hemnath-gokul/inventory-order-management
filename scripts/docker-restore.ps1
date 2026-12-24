<#
.SYNOPSIS
  Replaces the current database with a backup. Asks first, and saves the current data before it starts.
.DESCRIPTION
  1. Loads the backup into a temporary database. A damaged or wrong file stops here, and nothing has changed.
  2. Stops the backend, so nothing can be saved after the safety backup and then get lost.
  3. Saves the current data. If that fails, nothing has changed.
  4. Replaces the data and compares every table. If that fails, it puts the previous data back.
  The backend starts again at the end, unless the database is not complete.
.EXAMPLE
  .\scripts\docker-restore.ps1 -BackupFile "$HOME\StockLedger-Backups\stockledger-manual-20261224-120000.sql"
#>
param(
    [Parameter(Mandatory = $true)][string]$BackupFile
)
. "$PSScriptRoot\docker-common.ps1"

# Waits until no program is connected. A connection could still save something after the safety backup.
function Assert-NobodyConnected {
    $sql = "select distinct concat(user, ' from ', substring_index(host, ':', 1)) from information_schema.processlist where id <> connection_id() and user not in ('event_scheduler', 'system user')"
    $others = $null
    for ($i = 0; $i -lt 15; $i++) {
        $others = Get-SqlLines $MysqlContainer $sql
        if ($null -ne $others -and $others.Count -eq 0) { return }
        Start-Sleep -Seconds 1
    }
    if ($null -eq $others) { Stop-WithMessage 'The database does not answer. Nothing was changed.' }
    Stop-WithMessage "Another program is still using the database: $($others -join ', '). Close it and try again. Nothing was changed."
}

# Starts from an empty database, so tables from a newer version do not stay behind. Returns $true when every table is right.
function Set-DatabaseContent([string]$File, [string[]]$Checksums) {
    $code = Invoke-WithFiles -Arguments "exec -i $MysqlContainer sh" -InputText @'
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
exec mysql -uroot -e "DROP DATABASE IF EXISTS \`$MYSQL_DATABASE\`; CREATE DATABASE \`$MYSQL_DATABASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
'@
    if ($code -ne 0 -or (Import-Backup $MysqlContainer $File) -ne 0) { return $false }
    return ((Get-TableChecksums $MysqlContainer) -join '|') -eq ($Checksums -join '|')
}

Write-Step 'Checking the backup'
Assert-Docker
if (-not (Test-Path -LiteralPath $BackupFile -PathType Leaf)) { Stop-WithMessage "The backup file was not found: $BackupFile" }
$BackupFile = (Resolve-Path -LiteralPath $BackupFile).ProviderPath
if ("$(Get-Content -LiteralPath $BackupFile -Tail 1)" -notlike '-- Dump completed*') { Stop-WithMessage 'This backup is incomplete.' }
if (Test-Path -LiteralPath "$BackupFile.sha256") {
    $expected = ((Get-Content -LiteralPath "$BackupFile.sha256" -TotalCount 1) -split '\s+')[0]
    if ((Get-FileHash -LiteralPath $BackupFile -Algorithm SHA256).Hash -ne $expected) { Stop-WithMessage 'This backup has changed since it was made.' }
    Write-Ok 'The file is complete and unchanged'
} else { Write-Warn 'There is no .sha256 file next to this backup, so changes to it cannot be noticed' }
if (Select-String -LiteralPath $BackupFile -Pattern '^\s*(USE|CREATE DATABASE|DROP DATABASE)\s' -List) { Stop-WithMessage 'This backup writes to a database that it names itself. Only backups of one database can be used.' }

$database = Get-Container $MysqlContainer
if (-not $database -or $database.State -ne 'running' -or $null -eq (Get-SqlLines $MysqlContainer 'select 1')) { Stop-WithMessage 'The database is not running. Start it with: docker compose up -d --wait mysql' }
$volume = "$(Invoke-Quiet 'docker' @('container', 'inspect', '-f', '{{range .Mounts}}{{if eq .Type `volume`}}{{.Name}}{{end}}{{end}}', $MysqlContainer))"
if ($volume -and $volume -ne $MysqlVolume) { Stop-WithMessage "The database uses the volume $volume, not $MysqlVolume. This script does not change other volumes." }

$tables = Get-BackupChecksums $BackupFile
if (-not $tables) { Stop-WithMessage 'This backup cannot be loaded. Nothing was changed.' }
if (-not ($tables -match '^flyway_schema_history\s')) { Stop-WithMessage 'This is not a backup of StockLedger. Nothing was changed.' }
Write-Ok "It loads without mistakes in a temporary database ($($tables.Count) tables)"

Write-Warn "Everything in the current database will be replaced by: $(Split-Path -Leaf $BackupFile)"
if ((Read-Host '  Type RESTORE to continue') -cne 'RESTORE') { Stop-WithMessage 'Nothing was changed.' }

$stopped = $false
$complete = $true
try {
    Write-Step 'Pausing the application'
    $backend = Get-Container $BackendContainer
    # "restarting" is a backend that fails at every start. It must not come back in the middle of the restore.
    if ($backend -and $backend.State -in @('running', 'restarting', 'paused')) {
        $stopped = $true
        Invoke-Quiet 'docker' @('stop', $BackendContainer) | Out-Null
        if ((Get-Container $BackendContainer).State -ne 'exited') { Stop-WithMessage 'The backend could not be stopped. Nothing was changed.' }
    }
    Assert-NobodyConnected
    Write-Ok 'Nothing can change the data now'

    Write-Step 'Saving the current data'
    $safety = $null
    $exists = Get-SqlLines $MysqlContainer "select count(*) from information_schema.schemata where schema_name = '`$MYSQL_DATABASE'"
    if ($null -eq $exists) { Stop-WithMessage 'The database does not answer. Nothing was changed.' }
    if ("$exists" -eq '0') { Write-Warn 'The database does not exist, so there is nothing to save' }
    else {
        $before = Get-TableChecksums $MysqlContainer
        if ($null -eq $before) { Stop-WithMessage 'The current data cannot be read. Nothing was changed.' }
        $safety = New-DatabaseBackup 'before-restore'
        Assert-NobodyConnected
    }

    Write-Step 'Restoring'
    $complete = $false
    if (-not (Set-DatabaseContent $BackupFile $tables)) {
        Write-Bad 'The restore failed.'
        if ($safety) {
            Write-Host '  Putting the previous data back.'
            if (Set-DatabaseContent $safety $before) {
                $complete = $true
                Stop-WithMessage "The restore failed. Your previous data is back, and every table is the same as before. A copy is in: $safety"
            }
        }
        Stop-WithMessage "The database is not complete, so the backend stays stopped.$(if ($safety) { " Your previous data is safe in: $safety" }) See 'If a restore fails' in docs/DOCKER_GUIDE.md"
    }
    $complete = $true
    Write-Ok "Restored, and all $($tables.Count) tables are the same as in the backup"
} finally {
    if ($stopped -and $complete) {
        if ($null -eq (Invoke-Quiet 'docker' @('start', $BackendContainer))) { Write-Warn "The backend did not start. Start it with: docker start $BackendContainer" }
        else { Write-Host '  The backend is starting again. It adds any missing database changes by itself.' }
    }
}
if ($safety) { Write-Host "  Your previous data is in: $safety`n" }
