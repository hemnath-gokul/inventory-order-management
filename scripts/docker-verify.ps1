<#
.SYNOPSIS
  Checks the running application, directly and through the frontend. Creates and changes no business data.
.EXAMPLE
  .\scripts\docker-verify.ps1
#>
. "$PSScriptRoot\docker-common.ps1"

Assert-Docker
$script:failed = 0
function Test-That([string]$Name, [bool]$Passed, [string]$Detail = '') {
    if ($Passed) { Write-Ok $Name } else { Write-Bad "$Name $Detail"; $script:failed++ }
}
$git = Get-GitInfo
$backend = Get-Container $BackendContainer
$frontend = Get-Container $FrontendContainer
$development = $frontend -and $frontend.Mode -eq 'development'

Write-Step 'Containers'
foreach ($name in $MysqlContainer, $BackendContainer, $FrontendContainer) {
    $c = Get-Container $name
    Test-That "$name is healthy" ($c -and $c.State -eq 'running' -and $c.Health -eq 'healthy') '- start with .\scripts\docker-start.ps1'
}

Write-Step 'Version'
$info = Invoke-Web 'GET' "$BackendUrl/actuator/info"
$version = if ($info.Status -eq 200) { ($info.Text | ConvertFrom-Json).app } else { $null }
$versionOk = $version -and $version.PSObject.Properties['commit']
Test-That 'The backend reports its version' ([bool]$versionOk) "(status $($info.Status))"
if ($versionOk) { Write-Host "         version $($version.version), commit $($version.commit), built $($version.'build-time')" }
if ($development) { Write-Host '         Development mode follows your files, so commits are not compared.' }
else {
    $page = Invoke-Web 'GET' "$FrontendUrl/version.json"
    $web = try { $page.Text | ConvertFrom-Json } catch { $null }
    Test-That 'The frontend reports its version' ([bool]$web)
    if ($web) { Write-Host "         version $($web.version), commit $($web.commit), built $($web.buildTime)" }
    foreach ($part in 'backend', 'frontend') {
        $reason = Get-StaleReason "stockledger-${part}:local" $part $git
        if ($reason) { Write-Warn "The $part may be outdated: $reason." } else { Write-Ok "The $part matches your code" }
    }
}

Write-Step 'Application'
$home1 = Invoke-Web 'GET' "$FrontendUrl/"
Test-That 'The frontend opens' ($home1.Status -eq 200 -and $home1.Text -match 'StockLedger') "(status $($home1.Status))"
Test-That 'A direct link such as /orders opens' ((Invoke-Web 'GET' "$FrontendUrl/orders").Status -eq 200)
$health = Invoke-Web 'GET' "$BackendUrl/actuator/health"
Test-That 'The backend and its database are up' ($health.Status -eq 200 -and $health.Text -match '"UP"') "(status $($health.Status))"

$demoWanted = (Get-Setting 'DEMO_ENABLED' 'true') -eq 'true'
foreach ($route in @(@('directly', $BackendUrl), @('through the frontend', $FrontendUrl))) {
    $how = $route[0]; $base = $route[1]
    Write-Step "API $how ($base)"
    $anonymous = Invoke-Web 'GET' "$base/api/products"
    Test-That 'Products need a login (401)' ($anonymous.Status -eq 401) "(status $($anonymous.Status))"
    $demo = Invoke-Web 'GET' "$base/api/auth/demo"
    Test-That 'GET /api/auth/demo answers 200' ($demo.Status -eq 200) "(status $($demo.Status); 401 means an old backend)"
    if (-not $demoWanted) { Write-Host '         The demo is turned off by DEMO_ENABLED, so its login is not tested.'; continue }
    $login = Invoke-Web 'POST' "$base/api/auth/demo" '' @{ Origin = $FrontendUrl }
    Test-That 'POST /api/auth/demo signs in' ($login.Status -eq 200) "(status $($login.Status))"
    if ($login.Status -ne 200) { continue }
    $auth = @{ Authorization = "Bearer $(($login.Text | ConvertFrom-Json).accessToken)" }
    foreach ($path in '/api/dashboard/summary', '/api/products', '/api/orders', '/api/purchase-orders', '/api/reports/sales', '/api/reports/inventory-valuation/export') {
        $read = Invoke-Web 'GET' "$base$path" '' $auth
        Test-That "The demo can read $path" ($read.Status -eq 200) "(status $($read.Status))"
    }
    # The body is empty on purpose: it could not create anything even if the check were broken.
    $write = Invoke-Web 'POST' "$base/api/categories" '{}' $auth
    Test-That 'The demo cannot change data (403)' ($write.Status -eq 403) "(status $($write.Status))"
}
$foreign = Invoke-Web 'POST' "$BackendUrl/api/auth/demo" '' @{ Origin = 'http://not-allowed.example' }
Test-That 'Another website is refused (403)' ($foreign.Status -eq 403) "(status $($foreign.Status))"

if ($script:failed -gt 0) { Stop-WithMessage "$script:failed check(s) failed. See the messages with: .\scripts\docker-logs.ps1" }
Write-Host "`nALL CHECKS PASSED`n" -ForegroundColor Green
