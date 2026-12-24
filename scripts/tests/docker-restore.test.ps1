<#
.SYNOPSIS
  Tests docker-backup.ps1 and docker-restore.ps1 with throwaway databases.
.DESCRIPTION
  Copies the scripts to a temporary folder and gives the copies other container names, so your own environment
  is never touched. All test data is in memory. No Docker volume is created, used or removed.
  Everything takes about five minutes. The parts can run at the same time in separate terminals.
.EXAMPLE
  .\scripts\tests\docker-restore.test.ps1
.EXAMPLE
  .\scripts\tests\docker-restore.test.ps1 -Part Recovery
#>
param([ValidateSet('All', 'Saving', 'Files', 'Recovery')][string]$Part = 'All')
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

$Network = "slrestoretest-$PID"
$Mysql = "$Network-mysql"
$Backend = "$Network-backend"
$Visitor = "$Network-visitor"
$Temporary = "$Network-temporary"
$Image = 'mysql:8.0'
$Work = Join-Path ([System.IO.Path]::GetTempPath()) $Network
$Backups = Join-Path $Work 'backups'
$script:Failures = 0

function Invoke-Docker([string[]]$Arguments) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { $output = & docker @Arguments 2>$null; $script:DockerExit = $LASTEXITCODE } finally { $ErrorActionPreference = $previous }
    return $output
}
function Invoke-Sql([string]$Sql) {
    return ((Invoke-Docker @('exec', '-e', 'MYSQL_PWD=test-root', $Mysql, 'mysql', '-uroot', '-N', '-e', $Sql)) -join "`n")
}
function Test-That([string]$Name, [bool]$Passed, [string]$Details = '') {
    if ($Passed) { Write-Host "  [PASS] $Name" -ForegroundColor Green; return }
    $script:Failures++
    Write-Host "  [FAIL] $Name $Details" -ForegroundColor Red
}
function Get-State([string]$Name) { return "$(Invoke-Docker @('container', 'inspect', '-f', '{{.State.Status}}', $Name))" }

# Runs a copied script in its own PowerShell, and answers its question.
function Invoke-Script([string]$Name, [string[]]$Arguments, [string]$Answer = 'RESTORE') {
    $program = (Get-Process -Id $PID).Path
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $lines = $Answer | & $program -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Work "repo\scripts\$Name") @Arguments 2>&1
        return [pscustomobject]@{ Code = $LASTEXITCODE; Text = (@($lines | ForEach-Object { "$_" }) -join "`n") }
    } finally { $ErrorActionPreference = $previous }
}
function Get-NewestBackup([string]$Reason) {
    return Get-ChildItem -LiteralPath $Backups -Filter "stockledger-$Reason-*.sql" | Sort-Object LastWriteTime | Select-Object -Last 1
}

# A small stand-in for the backend. It adds rows without a pause and logs a number only after it is saved.
function Start-Writer {
    Invoke-Docker @('rm', '-f', $Backend) | Out-Null
    # No double quotes: Windows PowerShell removes them when it passes text to a program.
    $loop = "trap 'exit 0' TERM; i=0; while true; do i=`$((i+1)); echo 'INSERT INTO sales(ref) VALUES ('`$i')' | mysql -h$Mysql -uapp shop 2>/dev/null && echo `$i; done"
    Invoke-Docker @('run', '-d', '--name', $Backend, '--network', $Network, '--tmpfs', '/var/lib/mysql', '-e', 'MYSQL_PWD=test-app', '--entrypoint', 'sh', $Image, '-c', $loop) | Out-Null
    for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 1; if (@(Invoke-Docker @('logs', $Backend)).Count -gt 5) { return } }
    throw 'The test writer did not start.'
}
function Stop-Writer { Invoke-Docker @('rm', '-f', $Backend) | Out-Null }

function Reset-Database {
    Invoke-Sql ('SET GLOBAL max_allowed_packet=67108864; DROP DATABASE IF EXISTS shop; CREATE DATABASE shop CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci; USE shop; ' +
        'CREATE TABLE flyway_schema_history (installed_rank INT PRIMARY KEY, version VARCHAR(50)); INSERT INTO flyway_schema_history VALUES (1, 1); ' +
        'CREATE TABLE sales (id INT AUTO_INCREMENT PRIMARY KEY, ref INT NOT NULL); CREATE TABLE marker (name VARCHAR(50)); INSERT INTO marker VALUES (0x63757272656E74);') | Out-Null
    if ($script:DockerExit -ne 0) { throw 'The test database could not be prepared.' }
}
function Get-Marker { return Invoke-Sql 'SELECT name FROM shop.marker' }

# A backup of an older state, with "older" in the marker table. Extra lines run at the end of the restore.
function New-TestDump([string]$Name, [string]$Extra = '') {
    $file = Join-Path $Backups $Name
    $text = (Get-Content -LiteralPath (Join-Path $Backups 'base.sql') -Raw).Replace("('current')", "('older')")
    if ($Extra) { $text = $text.Replace('-- Dump completed', "$Extra`n-- Dump completed") }
    [System.IO.File]::WriteAllText($file, $text)
    return $file
}

try {
    Write-Host "`n==> Preparing"
    $volumesBefore = @(Invoke-Docker @('volume', 'ls', '-q'))
    New-Item -ItemType Directory -Force -Path (Join-Path $Work 'repo\scripts'), $Backups | Out-Null
    $root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    Copy-Item -LiteralPath (Join-Path $root 'docker-compose.yml') -Destination (Join-Path $Work 'repo')
    foreach ($name in 'docker-backup.ps1', 'docker-restore.ps1') { Copy-Item -LiteralPath (Join-Path $root "scripts\$name") -Destination (Join-Path $Work 'repo\scripts') }
    $common = [System.IO.File]::ReadAllText((Join-Path $root 'scripts\docker-common.ps1'))
    foreach ($change in @(
            @("`$MysqlContainer = 'stockledger-mysql'", "`$MysqlContainer = '$Mysql'"),
            @("`$BackendContainer = 'stockledger-backend'", "`$BackendContainer = '$Backend'"),
            @('stockledger-restore-test-', "$Temporary-"),
            @("Join-Path `$HOME 'StockLedger-Backups'", "'$Backups'"))) {
        if (-not $common.Contains($change[0])) { throw "docker-common.ps1 no longer contains: $($change[0])" }
        $common = $common.Replace($change[0], $change[1])
    }
    [System.IO.File]::WriteAllText((Join-Path $Work 'repo\scripts\docker-common.ps1'), $common)

    Invoke-Docker @('network', 'create', $Network) | Out-Null
    Invoke-Docker @('run', '-d', '--name', $Mysql, '--network', $Network, '--tmpfs', '/var/lib/mysql',
        '-e', 'MYSQL_ROOT_PASSWORD=test-root', '-e', 'MYSQL_DATABASE=shop', '-e', 'MYSQL_USER=app', '-e', 'MYSQL_PASSWORD=test-app',
        '--health-cmd', "MYSQL_PWD=test-app mysql -h127.0.0.1 -uapp -e 'SELECT 1' shop", '--health-interval', '2s', $Image) | Out-Null
    for ($i = 0; $i -lt 90; $i++) {
        Start-Sleep -Seconds 1
        if ("$(Invoke-Docker @('container', 'inspect', '-f', '{{.State.Health.Status}}', $Mysql))" -eq 'healthy') { break }
    }
    Reset-Database
    $result = Invoke-Script 'docker-backup.ps1' @('-TestRestore')
    Test-That 'A backup can be made and tested' ($result.Code -eq 0 -and $result.Text -like '*identical*') $result.Text
    Move-Item -LiteralPath (Get-NewestBackup 'manual').FullName -Destination (Join-Path $Backups 'base.sql')

    if ($Part -in 'All', 'Saving') {
        Write-Host "`n==> Records saved while the restore starts"
        Start-Writer
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql'))
        Invoke-Docker @('stop', '-t', '1', $Backend) | Out-Null
        # The writer starts at 1 again after the restore, so its first run ends at the highest number.
        $saved = (@(Invoke-Docker @('logs', $Backend)) | ForEach-Object { [int]$_ } | Measure-Object -Maximum).Maximum
        $inBackup = ([regex]::Matches((Get-Content -LiteralPath (Get-NewestBackup 'before-restore').FullName -Raw), '\(\d+,(\d+)\)') | ForEach-Object { [int]$_.Groups[1].Value } | Measure-Object -Maximum).Maximum
        Test-That 'The restore worked' ($result.Code -eq 0 -and (Get-Marker) -eq 'older') $result.Text
        Test-That 'Every saved record is in the safety backup' ($inBackup -ge $saved) "(saved $saved, in the backup $inBackup, missing $($saved - $inBackup))"
        Stop-Writer

        Write-Host "`n==> The current data cannot be backed up"
        Reset-Database
        Invoke-Sql 'USE shop; CREATE TABLE gone (id INT); CREATE VIEW broken AS SELECT id FROM gone; DROP TABLE gone;' | Out-Null
        Start-Writer
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql'))
        Test-That 'The restore stops' ($result.Code -ne 0)
        Test-That 'The data is still there' ((Get-Marker) -eq 'current') (Get-Marker)
        Test-That 'The application runs again' ((Get-State $Backend) -eq 'running') (Get-State $Backend)
        Stop-Writer


        Write-Host "`n==> Another program is using the database"
        Reset-Database
        Invoke-Docker @('run', '-d', '--name', $Visitor, '--network', $Network, '--tmpfs', '/var/lib/mysql', '-e', 'MYSQL_PWD=test-app', '--entrypoint', 'mysql', $Image, "-h$Mysql", '-uapp', 'shop', '-e', 'SELECT SLEEP(600)') | Out-Null
        Start-Sleep -Seconds 2
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql'))
        Test-That 'The restore stops, and nothing changed' ($result.Code -ne 0 -and (Get-Marker) -eq 'current') "(exit $($result.Code), marker '$(Get-Marker)')"
        Invoke-Docker @('rm', '-f', $Visitor) | Out-Null

        Write-Host "`n==> The backend fails at every start"
        Reset-Database
        Invoke-Docker @('run', '-d', '--name', $Backend, '--restart', 'unless-stopped', '--network', $Network, '--tmpfs', '/var/lib/mysql', '--entrypoint', 'false', $Image) | Out-Null
        Start-Sleep -Seconds 3
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql'))
        Test-That 'It is stopped for the restore and started again after it' ($result.Code -eq 0 -and (Get-Marker) -eq 'older' -and $result.Text -like '*starting again*' -and (Get-State $Backend) -in 'restarting', 'running') "$($result.Text) $(Get-State $Backend)"
        Stop-Writer
    }

    if ($Part -in 'All', 'Files') {
        Write-Host "`n==> Files that must be refused"
        Reset-Database
        Start-Writer
        $files = @{
            'not a backup'                  = (New-TestDump 'text.sql')
            'damaged in the middle'         = (New-TestDump 'damaged.sql' 'INSERT INTO marker VALUES (;')
            'from another application'      = (New-TestDump 'foreign.sql' 'DROP TABLE flyway_schema_history;')
            'writing to another database'   = (New-TestDump 'elsewhere.sql' "CREATE DATABASE elsewhere;`nUSE elsewhere;")
            'changed after it was made'     = (New-TestDump 'changed.sql')
            'cut off'                       = (New-TestDump 'cut.sql')
        }
        [System.IO.File]::WriteAllText($files['not a backup'], "hello`n-- Dump completed`n")
        [System.IO.File]::WriteAllText("$($files['changed after it was made']).sha256", ('0' * 64))
        [System.IO.File]::WriteAllText($files['cut off'], (Get-Content -LiteralPath $files['cut off'] -Raw).Replace('-- Dump completed', '--'))
        foreach ($kind in $files.Keys) {
            if ((Get-Marker) -ne 'current') { Reset-Database }
            if ((Get-State $Backend) -ne 'running') { Start-Writer }
            $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $files[$kind])
            Test-That "A file $kind is refused, and nothing changed" ($result.Code -ne 0 -and (Get-Marker) -eq 'current' -and (Get-State $Backend) -eq 'running') "(exit $($result.Code), marker '$(Get-Marker)', backend $(Get-State $Backend))"
        }
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql')) 'no'
        Test-That 'Another answer than RESTORE changes nothing' ($result.Code -ne 0 -and (Get-Marker) -eq 'current')
        Stop-Writer
    }

    if ($Part -in 'All', 'Recovery') {
        # The next two fail only in the real database: it accepts less data at once than the temporary one.
        $large = "INSERT INTO marker SELECT 'x' FROM (SELECT '$('y' * 2000000)' AS filler) AS f;"
        Write-Host "`n==> The restore fails halfway"
        Reset-Database
        Start-Writer
        Invoke-Sql 'SET GLOBAL max_allowed_packet=1048576' | Out-Null
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'large.sql' $large))
        Test-That 'The failure is reported' ($result.Code -ne 0 -and $result.Text -like '*previous data*') $result.Text
        Test-That 'The previous data is back' ((Get-Marker) -eq 'current') (Get-Marker)
        Test-That 'The application runs again' ((Get-State $Backend) -eq 'running') (Get-State $Backend)
        Stop-Writer

        Write-Host "`n==> The restore fails, and so does putting the data back"
        Reset-Database
        Start-Writer
        Invoke-Sql "INSERT INTO shop.marker VALUES (REPEAT('z', 40)); ALTER TABLE shop.marker MODIFY name TEXT; UPDATE shop.marker SET name = REPEAT('z', 60000) WHERE name LIKE 'z%'; SET GLOBAL max_allowed_packet=1048576" | Out-Null
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'larger.sql' "SET GLOBAL max_allowed_packet=1024;`n$large"))
        $safety = (Get-NewestBackup 'before-restore').FullName
        Test-That 'The message names the safety backup' ($result.Code -ne 0 -and $result.Text.Replace("`n", '').Contains((Split-Path -Leaf $safety))) $result.Text
        Test-That 'The application stays stopped' ((Get-State $Backend) -ne 'running') (Get-State $Backend)
        Invoke-Sql 'SET GLOBAL max_allowed_packet=67108864' | Out-Null
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $safety)
        Test-That 'Recovery as documented brings the data back' ($result.Code -eq 0 -and (Get-Marker) -like 'current*zzzz*') $result.Text

        Write-Host "`n==> The database itself is gone"
        Invoke-Sql 'DROP DATABASE shop' | Out-Null
        Start-Sleep -Seconds 8
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $safety)
        Test-That 'Recovery as documented brings the data back' ($result.Code -eq 0 -and (Get-Marker) -like 'current*zzzz*') $result.Text

    }

    Write-Host "`n==> Docker"
    $extra = @(Invoke-Docker @('volume', 'ls', '-q') | Where-Object { $_ -notin $volumesBefore })
    Test-That 'No volume was added' ($extra.Count -eq 0) ($extra -join ' ')
    $gone = @($volumesBefore | Where-Object { $_ -notin @(Invoke-Docker @('volume', 'ls', '-q')) })
    Test-That 'No volume was removed' ($gone.Count -eq 0) ($gone -join ' ')
    Test-That 'No temporary database is left' (-not (Invoke-Docker @('ps', '-aq', '--filter', "name=$Temporary")))
} finally {
    # Only what this test made. The data was in memory.
    Invoke-Docker @('rm', '-f', $Backend, $Visitor, $Mysql) | Out-Null
    Invoke-Docker @('network', 'rm', $Network) | Out-Null
    if (Test-Path -LiteralPath $Work) { Remove-Item -LiteralPath $Work -Recurse -Force }
}
if ($script:Failures -gt 0) { Write-Host "`n$($script:Failures) checks failed`n" -ForegroundColor Red; exit 1 }
Write-Host "`nAll checks passed`n" -ForegroundColor Green
