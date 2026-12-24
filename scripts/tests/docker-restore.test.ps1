<#
.SYNOPSIS
  Tests docker-backup.ps1 and docker-restore.ps1 with throwaway databases.
.DESCRIPTION
  Copies the scripts to a temporary folder and gives the copies other names, so your own environment is never
  touched. All test data is in memory. The test makes its own volumes, and removes only those.
  Everything takes about ten minutes. The parts can run at the same time in separate terminals.
.EXAMPLE
  .\scripts\tests\docker-restore.test.ps1
.EXAMPLE
  .\scripts\tests\docker-restore.test.ps1 -Part Recovery
#>
param(
    [ValidateSet('All', 'Saving', 'Files', 'Schema', 'Volume', 'Recovery')][string]$Part = 'All',
    # The folder with the scripts to test. Another folder shows how an older version behaves.
    [string]$ScriptFolder = (Split-Path -Parent $PSScriptRoot)
)
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

$Network = "slrestoretest-$PID"
$Mysql = "$Network-mysql"
$Backend = "$Network-backend"
$Visitor = "$Network-visitor"
$Temporary = "$Network-temporary"
$Volume = "$Network-data"
$OtherVolume = "$Network-other"
$Image = 'mysql:8.0'
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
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

# A program that saves rows without a pause, with a new connection for each. It logs a number only after it is saved,
# and "refused" when the database does not accept changes. As the backend, it is a stand-in for the application.
function Start-Writer([string]$Name = $Backend, [string]$User = 'app', [int]$First = 0, [string]$WhenRefused = 'sleep 0.1') {
    Invoke-Docker @('rm', '-f', $Name) | Out-Null
    # No double quotes: Windows PowerShell removes them when it passes text to a program.
    $loop = "trap 'exit 0' TERM; i=$First; while true; do i=`$((i+1)); out=`$(echo 'INSERT INTO sales(ref) VALUES ('`$i')' | mysql -h$Mysql -u$User shop 2>&1) && echo `$i || case `$out in *1290*) echo refused; $WhenRefused;; esac; sleep 0.05; done"
    Invoke-Docker @('run', '-d', '--name', $Name, '--network', $Network, '--tmpfs', '/var/lib/mysql', '-e', "MYSQL_PWD=test-$User", '--entrypoint', 'sh', $Image, '-c', $loop) | Out-Null
    for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 1; if (@(Invoke-Docker @('logs', $Name)).Count -gt 5) { return } }
    throw 'The test writer did not start.'
}
function Stop-Writer([string]$Name = $Backend) { Invoke-Docker @('rm', '-f', $Name) | Out-Null }

# Numbers that a writer saved, but that are neither in the safety backup nor in the database.
function Get-LostRows([string]$Name) {
    $known = @{}
    [regex]::Matches((Get-Content -LiteralPath (Get-NewestBackup 'before-restore').FullName -Raw), '\(\d+,(\d+)\)') | ForEach-Object { $known[$_.Groups[1].Value] = $true }
    (Invoke-Sql 'SELECT ref FROM shop.sales') -split "`n" | ForEach-Object { $known[$_] = $true }
    return @(Invoke-Docker @('logs', $Name) | Where-Object { $_ -ne 'refused' -and -not $known.ContainsKey("$_") })
}

# The real schema of a version, made by the real migrations, and two extra tables for the test.
function Reset-Database([int]$Version = 10) {
    Invoke-Sql ('SET GLOBAL super_read_only=OFF; SET GLOBAL read_only=OFF; SET GLOBAL max_allowed_packet=67108864; ' +
        'DROP DATABASE IF EXISTS shop; CREATE DATABASE shop CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci; USE shop; ' +
        'CREATE TABLE flyway_schema_history (installed_rank INT PRIMARY KEY, version VARCHAR(50), success BOOLEAN NOT NULL);') | Out-Null
    Invoke-Docker @('exec', '-e', 'MYSQL_PWD=test-root', $Mysql, 'sh', '-c', "for v in `$(seq $Version); do cat /tmp/migration/V`${v}__*.sql; echo; echo 'INSERT INTO flyway_schema_history VALUES ('`$v', '`$v', 1);'; done | mysql -uroot shop") | Out-Null
    if ($script:DockerExit -eq 0) {
        Invoke-Sql ("USE shop; INSERT INTO users(full_name, email, password_hash, role_id) SELECT 'Test', 'test@example.test', 'x', id FROM roles WHERE name = 'ROLE_ADMIN'; " +
            "CREATE TABLE sales (id INT AUTO_INCREMENT PRIMARY KEY, ref INT NOT NULL); CREATE TABLE marker (name TEXT); INSERT INTO marker VALUES ('current')") | Out-Null
    }
    if ($script:DockerExit -ne 0) { throw 'The test database could not be prepared.' }
}
function Get-Marker { return Invoke-Sql 'SELECT name FROM shop.marker' }
function Get-ReadOnly { return Invoke-Sql 'SELECT @@read_only' }

# A backup of an older state, with "older" in the marker table. Extra lines run at the end of the restore.
function New-TestDump([string]$Name, [string]$Extra = '', [string]$Base = 'base.sql') {
    $file = Join-Path $Backups $Name
    $text = (Get-Content -LiteralPath (Join-Path $Backups $Base) -Raw).Replace("('current')", "('older')")
    if ($Extra) { $text = $text.Replace('-- Dump completed', "$Extra`n-- Dump completed") }
    [System.IO.File]::WriteAllText($file, $text)
    return $file
}

function Start-Database([string[]]$Mount, [string[]]$Options = @()) {
    Invoke-Docker @('rm', '-f', $Mysql) | Out-Null
    Invoke-Docker (@('run', '-d', '--name', $Mysql, '--network', $Network) + $Mount + @(
            '-e', 'MYSQL_ROOT_PASSWORD=test-root', '-e', 'MYSQL_DATABASE=shop', '-e', 'MYSQL_USER=app', '-e', 'MYSQL_PASSWORD=test-app',
            '--health-cmd', "MYSQL_PWD=test-app mysql -h127.0.0.1 -uapp -e 'SELECT 1' shop", '--health-interval', '2s', $Image) + $Options) | Out-Null
    for ($i = 0; $i -lt 90; $i++) {
        Start-Sleep -Seconds 1
        if ("$(Invoke-Docker @('container', 'inspect', '-f', '{{.State.Health.Status}}', $Mysql))" -eq 'healthy') { break }
    }
    Invoke-Docker @('cp', (Join-Path $Root 'backend\src\main\resources\db\migration'), "${Mysql}:/tmp/migration") | Out-Null
    Reset-Database
}
function New-MemoryVolume([string]$Name) {
    Invoke-Docker @('volume', 'create', '--driver', 'local', '--opt', 'type=tmpfs', '--opt', 'device=tmpfs', $Name) | Out-Null
    if ($script:DockerExit -ne 0) { throw 'The test volume could not be made.' }
}
$DataMount = @('-v', "${Volume}:/var/lib/mysql")

# A file that must be refused before anything happens to the database or the application.
function Test-Refused([string]$Kind, [string]$File, [string]$Message) {
    if ((Get-Marker) -ne 'current') { Reset-Database }
    if ((Get-State $Backend) -ne 'running') { Start-Writer }
    $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $File)
    $unchanged = (Get-Marker) -eq 'current' -and (Get-State $Backend) -eq 'running' -and (Get-ReadOnly) -eq '0'
    Test-That "$Kind is refused, and nothing changed" ($result.Code -ne 0 -and $unchanged -and $result.Text.Replace("`n", ' ') -like "*$Message*") "(exit $($result.Code), marker '$(Get-Marker)', backend $(Get-State $Backend)) $(@($result.Text -split "`n" -match 'STOPPED'))"
}

try {
    Write-Host "`n==> Preparing"
    $volumesBefore = @(Invoke-Docker @('volume', 'ls', '-q'))
    $migrations = Join-Path $Work 'repo\backend\src\main\resources\db'
    New-Item -ItemType Directory -Force -Path (Join-Path $Work 'repo\scripts'), $Backups, $migrations | Out-Null
    Copy-Item -LiteralPath (Join-Path $Root 'docker-compose.yml') -Destination (Join-Path $Work 'repo')
    Copy-Item -LiteralPath (Join-Path $Root 'backend\src\main\resources\db\migration') -Destination $migrations -Recurse
    foreach ($name in 'docker-backup.ps1', 'docker-restore.ps1') { Copy-Item -LiteralPath (Join-Path $ScriptFolder $name) -Destination (Join-Path $Work 'repo\scripts') }
    $common = [System.IO.File]::ReadAllText((Join-Path $ScriptFolder 'docker-common.ps1'))
    foreach ($change in @(
            @("`$MysqlContainer = 'stockledger-mysql'", "`$MysqlContainer = '$Mysql'"),
            @("`$BackendContainer = 'stockledger-backend'", "`$BackendContainer = '$Backend'"),
            @("`$MysqlVolume = 'stockledger_mysql_data'", "`$MysqlVolume = '$Volume'"),
            @('stockledger-restore-test-', "$Temporary-"),
            @("Join-Path `$HOME 'StockLedger-Backups'", "'$Backups'"))) {
        if (-not $common.Contains($change[0])) { throw "docker-common.ps1 no longer contains: $($change[0])" }
        $common = $common.Replace($change[0], $change[1])
    }
    [System.IO.File]::WriteAllText((Join-Path $Work 'repo\scripts\docker-common.ps1'), $common)

    Invoke-Docker @('network', 'create', $Network) | Out-Null
    New-MemoryVolume $Volume
    Start-Database $DataMount
    $result = Invoke-Script 'docker-backup.ps1' $(if ($Part -in 'All', 'Saving') { @('-TestRestore') } else { @() })
    Test-That 'A backup can be made' ($result.Code -eq 0) $result.Text
    if ($Part -in 'All', 'Saving') { Test-That 'It can be tested' ($result.Text -like '*identical*') $result.Text }
    Move-Item -LiteralPath (Get-NewestBackup 'manual').FullName -Destination (Join-Path $Backups 'base.sql')

    if ($Part -in 'All', 'Saving') {
        Write-Host "`n==> Records saved while the restore starts"
        Start-Writer
        Start-Writer -Name $Visitor -First 1000000
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql'))
        Invoke-Docker @('stop', '-t', '1', $Backend, $Visitor) | Out-Null
        Test-That 'The restore worked' ($result.Code -eq 0 -and (Get-Marker) -eq 'older') $result.Text
        $lost = @(Get-LostRows $Backend)
        Test-That 'No record of the application is lost' ($lost.Count -eq 0) "($($lost.Count) lost)"
        $lost = @(Get-LostRows $Visitor)
        Test-That 'No record of another program with short connections is lost' ($lost.Count -eq 0) "($($lost.Count) lost)"
        Test-That 'Its changes were refused during the restore' (@(Invoke-Docker @('logs', $Visitor)) -contains 'refused')
        Test-That 'Changes are accepted again after the restore' ((Get-ReadOnly) -eq '0')
        Stop-Writer $Backend; Stop-Writer $Visitor

        Write-Host "`n==> An administrator saves records while the restore starts"
        Reset-Database
        # It stops at the first refusal, so everything it saved was saved before the protection.
        Start-Writer -Name $Visitor -User 'root' -First 2000000 -WhenRefused 'exit 0'
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql'))
        $lost = @(Get-LostRows $Visitor)
        Test-That 'Changes are refused, also for an administrator' (@(Invoke-Docker @('logs', $Visitor)) -contains 'refused')
        Test-That 'Every record saved before that is kept' ($result.Code -eq 0 -and $lost.Count -eq 0) "($($lost.Count) lost) $($result.Text)"
        Stop-Writer $Visitor

        Write-Host "`n==> The current data cannot be backed up"
        Reset-Database
        Invoke-Sql 'USE shop; CREATE TABLE gone (id INT); CREATE VIEW broken AS SELECT id FROM gone; DROP TABLE gone;' | Out-Null
        Start-Writer
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql'))
        Test-That 'The restore stops' ($result.Code -ne 0)
        Test-That 'The data is still there' ((Get-Marker) -eq 'current') (Get-Marker)
        Test-That 'The application runs again and can save' ((Get-State $Backend) -eq 'running' -and (Get-ReadOnly) -eq '0') (Get-State $Backend)
        Stop-Writer

        Write-Host "`n==> Another program keeps its connection open"
        Reset-Database
        Invoke-Docker @('run', '-d', '--name', $Visitor, '--network', $Network, '--tmpfs', '/var/lib/mysql', '-e', 'MYSQL_PWD=test-app', '--entrypoint', 'mysql', $Image, "-h$Mysql", '-uapp', 'shop', '-e', 'SELECT SLEEP(600)') | Out-Null
        Start-Sleep -Seconds 2
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql'))
        Test-That 'The restore stops, and nothing changed' ($result.Code -ne 0 -and (Get-Marker) -eq 'current' -and (Get-ReadOnly) -eq '0') "(exit $($result.Code), marker '$(Get-Marker)')"
        Stop-Writer $Visitor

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
        $file = New-TestDump 'text.sql'
        [System.IO.File]::WriteAllText($file, "hello`n-- Dump completed`n")
        Test-Refused 'A file that is not a backup' $file 'cannot be loaded'
        Test-Refused 'A file damaged in the middle' (New-TestDump 'damaged.sql' 'INSERT INTO marker VALUES (;') 'cannot be loaded'
        Test-Refused 'A backup of another application' (New-TestDump 'foreign.sql' 'DROP TABLE flyway_schema_history;') 'not a backup of StockLedger'
        Test-Refused 'A backup that writes to another database' (New-TestDump 'elsewhere.sql' "CREATE DATABASE elsewhere;`nUSE elsewhere;") 'names itself'
        $file = New-TestDump 'changed.sql'
        [System.IO.File]::WriteAllText("$file.sha256", ('0' * 64))
        Test-Refused 'A file changed after it was made' $file 'has changed'
        $file = New-TestDump 'cut.sql'
        [System.IO.File]::WriteAllText($file, (Get-Content -LiteralPath $file -Raw).Replace('-- Dump completed', '--'))
        Test-Refused 'A file that is cut off' $file 'incomplete'
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'older.sql')) 'no'
        Test-That 'Another answer than RESTORE changes nothing' ($result.Code -ne 0 -and (Get-Marker) -eq 'current' -and (Get-State $Backend) -eq 'running')
        Stop-Writer
    }

    if ($Part -in 'All', 'Schema') {
        Write-Host "`n==> Backups of older versions"
        foreach ($version in 7, 1) {
            # Version 1 has no users yet, so it gets no test user.
            if ($version -eq 1) {
                Invoke-Sql 'DROP DATABASE shop; CREATE DATABASE shop; USE shop; CREATE TABLE flyway_schema_history (installed_rank INT PRIMARY KEY, version VARCHAR(50), success BOOLEAN NOT NULL); INSERT INTO flyway_schema_history VALUES (1, 1, 1); SOURCE /tmp/migration/V1__baseline.sql; CREATE TABLE marker (name TEXT); INSERT INTO marker VALUES (0x63757272656E74)' | Out-Null
            } else { Reset-Database $version }
            Invoke-Script 'docker-backup.ps1' @() | Out-Null
            Move-Item -LiteralPath (Get-NewestBackup 'manual').FullName -Destination (Join-Path $Backups "base-$version.sql")
            Reset-Database
            $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump "older-$version.sql" '' "base-$version.sql"))
            Test-That "A complete backup of version $version is restored" ($result.Code -eq 0 -and (Get-Marker) -eq 'older' -and (Invoke-Sql 'SELECT MAX(installed_rank) FROM shop.flyway_schema_history') -eq "$version") $result.Text
        }

        Write-Host "`n==> Incomplete backups that load without mistakes"
        Reset-Database
        Test-Refused 'A backup without its orders' (New-TestDump 'no-orders.sql' 'DROP TABLE order_items, orders;') 'orders'
        Test-Refused 'A backup with only the version table' (New-TestDump 'only-history.sql' 'SET FOREIGN_KEY_CHECKS=0; DROP TABLE categories, roles, users, suppliers, products, stock_movements, notifications, customers, orders, order_items, purchase_orders, purchase_order_items, login_attempts;') 'products'
        Test-Refused 'A backup of version 7 that says it is version 10' (New-TestDump 'pretends.sql' "INSERT INTO flyway_schema_history VALUES (8, '8', 1), (9, '9', 1), (10, '10', 1);" 'base-7.sql') 'login_attempts'
        Test-Refused 'A backup without a column' (New-TestDump 'no-column.sql' 'ALTER TABLE orders DROP COLUMN total;') 'orders total'
        Test-Refused 'A backup without a rule against duplicate orders' (New-TestDump 'no-index.sql' 'ALTER TABLE orders DROP INDEX uk_orders_order_number;') 'uk_orders_order_number'
        Test-Refused 'A backup without rows that others need' (New-TestDump 'no-roles.sql' 'SET FOREIGN_KEY_CHECKS=0; DELETE FROM roles;') 'users to roles'
        Test-Refused 'A backup with a failed database change' (New-TestDump 'failed.sql' "UPDATE flyway_schema_history SET success = 0 WHERE version = '10';") 'not finished'
        Test-Refused 'A backup with a gap in its versions' (New-TestDump 'gap.sql' "DELETE FROM flyway_schema_history WHERE version = '5';") 'version 5'
        Test-Refused 'A backup of a version this code does not know' (New-TestDump 'newer.sql' "INSERT INTO flyway_schema_history VALUES (11, '11', 1);") 'version 11'
        Stop-Writer
    }

    if ($Part -in 'All', 'Volume') {
        Write-Host "`n==> The database is not in the expected volume"
        New-MemoryVolume $OtherVolume
        $file = New-TestDump 'older.sql'
        # These containers only wait. The script must stop before it speaks to a database.
        $cases = [ordered]@{
            'No volume at all'                              = @('--tmpfs', '/var/lib/mysql')
            'Another volume'                                = @('-v', "${OtherVolume}:/var/lib/mysql")
            'The right volume in another folder'            = @('--tmpfs', '/var/lib/mysql', '-v', "${Volume}:/backup")
            'A folder of this computer'                     = @('-v', "${Backups}:/var/lib/mysql")
            'The right volume, partly covered by another'   = @('-v', "${Volume}:/var/lib/mysql", '-v', "${OtherVolume}:/var/lib/mysql/shop")
        }
        foreach ($case in $cases.Keys) {
            Invoke-Docker @('rm', '-f', $Mysql) | Out-Null
            Invoke-Docker (@('run', '-d', '--name', $Mysql) + $cases[$case] + @('--entrypoint', 'sleep', $Image, '600')) | Out-Null
            $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $file)
            Test-That "$case is refused" ((Get-State $Mysql) -eq 'running' -and $result.Code -ne 0 -and $result.Text.Replace("`n", ' ') -like '*volume*Nothing was changed*') "(exit $($result.Code)) $(@($result.Text -split "`n" -match 'STOPPED'))"
        }
        Start-Database @('--tmpfs', '/var/lib/mysql')
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $file)
        Test-That 'A working database without a volume is refused, and nothing changed' ($result.Code -ne 0 -and (Get-Marker) -eq 'current') "(exit $($result.Code), marker '$(Get-Marker)')"
        Start-Database ($DataMount + @('--tmpfs', '/data')) @('--datadir=/data/mysql')
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $file)
        Test-That 'A database that keeps its data outside the volume is refused, and nothing changed' ($result.Code -ne 0 -and (Get-Marker) -eq 'current') "(exit $($result.Code), marker '$(Get-Marker)')"
    }

    if ($Part -in 'All', 'Recovery') {
        if ($Part -eq 'All') { Start-Database $DataMount }
        # The next two fail only in the real database: it accepts less data at once than the temporary one.
        $large = "INSERT INTO marker SELECT 'x' FROM (SELECT '$('y' * 2000000)' AS filler) AS f;"
        Write-Host "`n==> The restore fails halfway"
        Reset-Database
        Start-Writer
        Invoke-Sql 'SET GLOBAL max_allowed_packet=1048576' | Out-Null
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'large.sql' $large))
        Test-That 'The failure is reported' ($result.Code -ne 0 -and $result.Text -like '*previous data*') $result.Text
        Test-That 'The previous data is back' ((Get-Marker) -eq 'current') (Get-Marker)
        Test-That 'The application runs again and can save' ((Get-State $Backend) -eq 'running' -and (Get-ReadOnly) -eq '0') (Get-State $Backend)
        $lost = @(Get-LostRows $Backend)
        Test-That 'No record is lost' ($lost.Count -eq 0) "($($lost.Count) lost)"
        Stop-Writer

        Write-Host "`n==> The restore fails, and so does putting the data back"
        Reset-Database
        Start-Writer
        Invoke-Sql "INSERT INTO shop.marker VALUES (REPEAT('z', 60000)); SET GLOBAL max_allowed_packet=1048576" | Out-Null
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', (New-TestDump 'larger.sql' "SET GLOBAL max_allowed_packet=1024;`n$large"))
        $safety = (Get-NewestBackup 'before-restore').FullName
        Test-That 'The message names the safety backup' ($result.Code -ne 0 -and $result.Text.Replace("`n", '').Contains((Split-Path -Leaf $safety))) $result.Text
        Test-That 'The application stays stopped, and the database refuses changes' ((Get-State $Backend) -ne 'running' -and (Get-ReadOnly) -eq '1') "$(Get-State $Backend) $(Get-ReadOnly)"
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $safety) 'no'
        Test-That 'Stopping a second attempt keeps the protection' ($result.Code -ne 0 -and (Get-ReadOnly) -eq '1')
        Invoke-Sql 'SET GLOBAL max_allowed_packet=67108864' | Out-Null
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $safety)
        Test-That 'Recovery as documented brings the data back' ($result.Code -eq 0 -and (Get-Marker) -like 'current*zzzz*') $result.Text
        Test-That 'The database accepts changes again' ((Get-ReadOnly) -eq '0')

        Write-Host "`n==> The script was closed in the middle"
        Invoke-Sql 'DROP DATABASE shop; SET GLOBAL read_only=ON' | Out-Null
        Start-Sleep -Seconds 8
        $result = Invoke-Script 'docker-restore.ps1' @('-BackupFile', $safety)
        Test-That 'Recovery as documented brings the data back' ($result.Code -eq 0 -and (Get-Marker) -like 'current*zzzz*' -and (Get-ReadOnly) -eq '0') $result.Text
    }

    Write-Host "`n==> Docker"
    $now = @(Invoke-Docker @('volume', 'ls', '-q'))
    # Other parts may run at the same time, with their own volumes.
    $extra = @($now | Where-Object { $_ -notin $volumesBefore -and $_ -notlike 'slrestoretest-*' })
    Test-That 'The scripts made no volume' ($extra.Count -eq 0) ($extra -join ' ')
    $gone = @($volumesBefore | Where-Object { $_ -notin $now -and $_ -notlike 'slrestoretest-*' })
    Test-That 'No volume of yours was removed' ($gone.Count -eq 0) ($gone -join ' ')
    Test-That 'No temporary database is left' (-not (Invoke-Docker @('ps', '-aq', '--filter', "name=$Temporary")))
} finally {
    # Only what this test made, by its exact name. The data was in memory.
    Invoke-Docker @('rm', '-f', $Backend, $Visitor, $Mysql) | Out-Null
    Invoke-Docker @('volume', 'rm', $Volume, $OtherVolume) | Out-Null
    Invoke-Docker @('network', 'rm', $Network) | Out-Null
    if (Test-Path -LiteralPath $Work) { Remove-Item -LiteralPath $Work -Recurse -Force }
}
if ($script:Failures -gt 0) { Write-Host "`n$($script:Failures) checks failed`n" -ForegroundColor Red; exit 1 }
Write-Host "`nAll checks passed`n" -ForegroundColor Green
