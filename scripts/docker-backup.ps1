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
    $temporary = "stockledger-restore-test-$PID"
    $password = [Guid]::NewGuid().ToString('N')
    $count = @'
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
for t in $(mysql -uroot -N -e "select table_name from information_schema.tables where table_schema='$MYSQL_DATABASE' order by 1"); do
  mysql -uroot -N -e "checksum table \`$MYSQL_DATABASE\`.\`$t\`" | sed 's/^[^.]*\.//'
done
'@
    $expected = [System.IO.Path]::GetTempFileName(); $actual = [System.IO.Path]::GetTempFileName()
    $name = (& docker exec $MysqlContainer printenv MYSQL_DATABASE)
    $started = Invoke-Quiet 'docker' @('run', '-d', '--name', $temporary, '--tmpfs', '/var/lib/mysql', '-e', "MYSQL_ROOT_PASSWORD=$password", '-e', "MYSQL_DATABASE=$name", 'mysql:8.0')
    if (-not $started) { Stop-WithMessage 'The temporary database could not be started. The backup itself was saved.' }
    try {
        $ready = $false
        for ($i = 0; $i -lt 90 -and -not $ready; $i++) {
            Start-Sleep -Seconds 1
            $ready = $null -ne (Invoke-Quiet 'docker' @('exec', '-e', "MYSQL_PWD=$password", $temporary, 'mysql', '-h127.0.0.1', '-uroot', '-e', 'select 1'))
        }
        if (-not $ready) { Stop-WithMessage 'The temporary database did not become ready. The backup itself was saved.' }
        $code = Invoke-WithFiles -Arguments "exec -i -e MYSQL_PWD=$password $temporary mysql -uroot --default-character-set=utf8mb4 $name" -InputFile $file
        if ($code -ne 0) { Stop-WithMessage 'The backup could not be loaded. Do not rely on it.' }
        Invoke-WithFiles -Arguments "exec -i $MysqlContainer sh" -InputText $count -OutputFile $expected | Out-Null
        Invoke-WithFiles -Arguments "exec -i $temporary sh" -InputText $count -OutputFile $actual | Out-Null
        $tables = @(Get-Content -LiteralPath $expected)
        if ($tables.Count -eq 0 -or ($tables -join '|') -ne (@(Get-Content -LiteralPath $actual) -join '|')) {
            Stop-WithMessage 'The restored tables differ. If someone used the application just now, run this again.'
        }
        Write-Ok "All $($tables.Count) tables were restored and are identical"
    } finally {
        # Only the temporary container made above. Its data was in memory.
        Invoke-Quiet 'docker' @('rm', '-f', $temporary) | Out-Null
        Remove-Item -LiteralPath $expected, $actual -ErrorAction SilentlyContinue
    }
}
Write-Host "`n  Backups contain customer details and password hashes. Do not share them or add them to Git.`n"
