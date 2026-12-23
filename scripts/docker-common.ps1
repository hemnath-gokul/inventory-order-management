# Shared functions for the docker-*.ps1 scripts. Not meant to be run on its own.
# Works with Windows PowerShell 5.1 and PowerShell 7.

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$ProjectName = 'stockledger'
$MysqlContainer = 'stockledger-mysql'
$BackendContainer = 'stockledger-backend'
$FrontendContainer = 'stockledger-frontend'
# Outside the repository, so a backup can never be committed or copied into an image.
$BackupFolder = Join-Path $HOME 'StockLedger-Backups'

function Write-Step([string]$Text) { Write-Host "`n==> $Text" -ForegroundColor Cyan }
function Write-Ok([string]$Text) { Write-Host "  [OK]   $Text" -ForegroundColor Green }
function Write-Warn([string]$Text) { Write-Host "  [WARN] $Text" -ForegroundColor Yellow }
function Write-Bad([string]$Text) { Write-Host "  [FAIL] $Text" -ForegroundColor Red }
function Stop-WithMessage([string]$Text) { Write-Host "`nSTOPPED: $Text`n" -ForegroundColor Red; exit 1 }

# Runs a program without showing its messages. Returns its output, or $null when it failed.
function Invoke-Quiet([string]$Program, [string[]]$Arguments) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & $Program @Arguments 2>$null
        if ($LASTEXITCODE -ne 0) { return $null }
        if ($null -eq $output) { return '' }
        return $output
    } catch { return $null } finally { $ErrorActionPreference = $previous }
}

# Reads a setting the way Docker Compose does: the terminal first, then .env, then the default.
function Get-Setting([string]$Name, [string]$Default) {
    $value = [Environment]::GetEnvironmentVariable($Name)
    if ($value) { return $value }
    $file = Join-Path $RepoRoot '.env'
    if (Test-Path -LiteralPath $file) {
        foreach ($line in Get-Content -LiteralPath $file) {
            if ($line -match "^\s*$Name\s*=\s*(.*?)\s*$" -and $Matches[1]) { return $Matches[1].Trim('"', "'") }
        }
    }
    return $Default
}

$FrontendPort = [int](Get-Setting 'FRONTEND_PORT' '3000')
$BackendPort = [int](Get-Setting 'BACKEND_PORT' '8080')
$DatabasePort = [int](Get-Setting 'DB_PORT' '3307')
$FrontendUrl = "http://localhost:$FrontendPort"
$BackendUrl = "http://localhost:$BackendPort"

function Assert-Docker {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Stop-WithMessage 'Docker is not installed. Install Docker Desktop, then open a new terminal.'
    }
    if (-not (Invoke-Quiet 'docker' @('version', '--format', '{{.Server.Version}}'))) {
        Stop-WithMessage 'Docker Desktop is not running. Open it, wait until it says "Engine running", then try again.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $RepoRoot 'docker-compose.yml'))) {
        Stop-WithMessage "docker-compose.yml was not found in $RepoRoot."
    }
}

function Get-GitInfo {
    $commit = Invoke-Quiet 'git' @('-C', $RepoRoot, 'rev-parse', 'HEAD')
    if (-not $commit) { return [pscustomobject]@{ Commit = 'unknown'; Short = 'unknown'; Branch = 'unknown'; Dirty = $false } }
    $branch = Invoke-Quiet 'git' @('-C', $RepoRoot, 'rev-parse', '--abbrev-ref', 'HEAD')
    $changes = Invoke-Quiet 'git' @('-C', $RepoRoot, 'status', '--porcelain', '--', 'backend', 'frontend')
    return [pscustomobject]@{ Commit = "$commit"; Short = "$commit".Substring(0, 7); Branch = "$branch"; Dirty = [bool]$changes }
}

function Show-Source($Git) {
    Write-Host "  Folder: $RepoRoot"
    Write-Host "  Branch: $($Git.Branch)"
    Write-Host "  Commit: $($Git.Short)$(if ($Git.Dirty) { ' plus changes that are not committed' })"
}

# These values become image labels and the version details of the application.
function Set-BuildDetails($Git) {
    $env:APP_GIT_COMMIT = if ($Git.Dirty) { "$($Git.Commit)-dirty" } else { $Git.Commit }
    $env:APP_GIT_BRANCH = $Git.Branch
    $env:APP_BUILD_TIME = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
}

function Get-ImageDetails([string]$Image) {
    $json = Invoke-Quiet 'docker' @('image', 'inspect', $Image)
    if (-not $json) { return $null }
    $data = @(($json -join "`n") | ConvertFrom-Json)[0]
    $labels = @{}
    if ($data.Config.PSObject.Properties['Labels'] -and $data.Config.Labels) {
        foreach ($p in $data.Config.Labels.PSObject.Properties) { $labels[$p.Name] = $p.Value }
    }
    return [pscustomobject]@{ Id = $data.Id; Commit = $labels['org.opencontainers.image.revision']; Built = $labels['org.opencontainers.image.created'] }
}

# Says why an image needs a rebuild. Returns an empty string when it matches the code.
function Get-StaleReason([string]$Image, [string]$SourceFolder, $Git) {
    $details = Get-ImageDetails $Image
    if (-not $details) { return 'it has not been built yet' }
    if (-not $details.Commit -or $details.Commit -eq 'unknown') { return 'it does not say which commit it was built from' }
    if ($details.Commit -like '*-dirty') { return 'it was built from changes that were not committed' }
    if ($Git.Dirty) { return 'you have changes that are not committed' }
    if ($details.Commit -eq $Git.Commit) { return '' }
    $short = $details.Commit.Substring(0, [Math]::Min(7, $details.Commit.Length))
    # Not every commit touches the application, so compare the files.
    if ($null -eq (Invoke-Quiet 'git' @('-C', $RepoRoot, 'diff', '--quiet', $details.Commit, $Git.Commit, '--', $SourceFolder))) {
        return "it was built from commit $short and the code is different now"
    }
    return ''
}

function Get-Container([string]$Name) {
    $json = Invoke-Quiet 'docker' @('container', 'inspect', $Name)
    if (-not $json) { return $null }
    $data = @(($json -join "`n") | ConvertFrom-Json)[0]
    $labels = @{}
    foreach ($p in $data.Config.Labels.PSObject.Properties) { $labels[$p.Name] = $p.Value }
    $health = if ($data.State.PSObject.Properties['Health'] -and $data.State.Health) { $data.State.Health.Status } else { '-' }
    return [pscustomobject]@{
        Name = $Name; State = $data.State.Status; Health = $health; ImageId = $data.Image; Image = $data.Config.Image
        Mode = $labels['com.stockledger.mode']; Commit = $labels['org.opencontainers.image.revision']; Built = $labels['org.opencontainers.image.created']
    }
}

# Stops when another program or container already uses one of our ports.
function Assert-PortsFree {
    $problems = @()
    foreach ($port in @($FrontendPort, $BackendPort, $DatabasePort)) {
        $owners = @(Invoke-Quiet 'docker' @('ps', '--filter', "publish=$port", '--format', '{{.Names}}') | Where-Object { $_ })
        if ($owners.Count -gt 0) {
            $others = @($owners | Where-Object { $_ -notin @($MysqlContainer, $BackendContainer, $FrontendContainer) })
            if ($others.Count -gt 0) { $problems += "Port $port is used by the container '$($others -join ', ')'. To stop it: docker stop $($others -join ' ')" }
            continue
        }
        $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($listener) {
            $process = Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
            $problems += "Port $port is used by the program '$(if ($process) { $process.ProcessName } else { 'unknown' })' (process $($listener.OwningProcess)). Close it, or set another port in .env."
        }
    }
    if ($problems.Count -gt 0) {
        $problems | ForEach-Object { Write-Bad $_ }
        Stop-WithMessage 'A port is already in use. Nothing was started.'
    }
    Write-Ok "Ports $FrontendPort, $BackendPort and $DatabasePort are available"
}

function Invoke-Compose([string[]]$Arguments, [switch]$Development) {
    $files = @('-f', (Join-Path $RepoRoot 'docker-compose.yml'))
    if ($Development) { $files += @('-f', (Join-Path $RepoRoot 'docker-compose.dev.yml')) }
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & docker compose --project-directory $RepoRoot @files @Arguments | Out-Host } finally { $ErrorActionPreference = $previous }
    return $LASTEXITCODE
}

# Runs a program with files as input and output, byte for byte.
# PowerShell's own < and > would change the text encoding and damage a backup.
function Invoke-WithFiles([string]$Arguments, [string]$InputFile, [string]$OutputFile, [string]$InputText) {
    $info = New-Object System.Diagnostics.ProcessStartInfo 'docker', $Arguments
    $info.UseShellExecute = $false
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = [bool]$OutputFile
    $process = [System.Diagnostics.Process]::Start($info)
    if ($InputFile) {
        $source = [System.IO.File]::OpenRead($InputFile)
        try { $source.CopyTo($process.StandardInput.BaseStream) } finally { $source.Dispose() }
    } elseif ($InputText) {
        $bytes = [System.Text.Encoding]::ASCII.GetBytes($InputText.Replace("`r`n", "`n"))
        $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
    }
    $process.StandardInput.Close()
    if ($OutputFile) {
        $target = [System.IO.File]::Create($OutputFile)
        try { $process.StandardOutput.BaseStream.CopyTo($target) } finally { $target.Dispose() }
    }
    $process.WaitForExit()
    return $process.ExitCode
}

# The password is read inside the container, so it never appears on screen or in the command history.
$DumpCommand = @'
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
exec mysqldump -uroot --single-transaction --routines --triggers --events --hex-blob --no-tablespaces --set-gtid-purged=OFF --default-character-set=utf8mb4 "$MYSQL_DATABASE"
'@

function New-DatabaseBackup([string]$Reason) {
    $database = Get-Container $MysqlContainer
    if (-not $database -or $database.Health -ne 'healthy') { Stop-WithMessage 'The database is not running, so it cannot be backed up. Start it with .\scripts\docker-start.ps1' }
    New-Item -ItemType Directory -Force -Path $BackupFolder | Out-Null
    $file = Join-Path $BackupFolder ("stockledger-{0}-{1}.sql" -f $Reason, (Get-Date -Format 'yyyyMMdd-HHmmss'))
    $code = Invoke-WithFiles -Arguments "exec -i $MysqlContainer sh" -InputText $DumpCommand -OutputFile $file
    $lastLine = if (Test-Path -LiteralPath $file) { Get-Content -LiteralPath $file -Tail 1 } else { '' }
    if ($code -ne 0 -or "$lastLine" -notlike '-- Dump completed*') {
        Stop-WithMessage "The backup is incomplete. Do not use this file: $file"
    }
    (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLower() | Set-Content -LiteralPath "$file.sha256" -Encoding ascii
    Write-Ok "Backup saved: $file ($([Math]::Round((Get-Item -LiteralPath $file).Length / 1KB)) KB)"
    return $file
}

# Backs up only when there is a running database to lose.
function Backup-BeforeChange {
    $database = Get-Container $MysqlContainer
    if ($database -and $database.Health -eq 'healthy') { New-DatabaseBackup 'before-update' | Out-Null }
    else { Write-Host '  The database is not running, so no backup was made.' }
}

# Returns the status code and the text of a web request, also when it fails.
function Invoke-Web([string]$Method, [string]$Url, [string]$Body, [hashtable]$Headers = @{}) {
    $request = @{ Method = $Method; Uri = $Url; UseBasicParsing = $true; TimeoutSec = 30; Headers = $Headers }
    if ($Body) { $request.Body = $Body; $request.ContentType = 'application/json' }
    try {
        $answer = Invoke-WebRequest @request
        $text = if ($answer.Content -is [byte[]]) { [System.Text.Encoding]::UTF8.GetString($answer.Content) } else { "$($answer.Content)" }
        return [pscustomobject]@{ Status = [int]$answer.StatusCode; Text = $text }
    } catch {
        $response = if ($_.Exception.PSObject.Properties['Response']) { $_.Exception.Response } else { $null }
        return [pscustomobject]@{ Status = $(if ($response) { [int]$response.StatusCode } else { 0 }); Text = '' }
    }
}

function Show-Addresses([switch]$Development) {
    Write-Host ''
    Write-Host "  Application:  $FrontendUrl" -ForegroundColor Green
    Write-Host "  Backend:      $BackendUrl"
    Write-Host "  API pages:    $BackendUrl/swagger-ui/index.html"
    Write-Host "  Version:      $BackendUrl/actuator/info"
    if (-not $Development) { Write-Host "                $FrontendUrl/version.json" }
    Write-Host "  Database:     localhost:$DatabasePort"
    Write-Host ''
}
