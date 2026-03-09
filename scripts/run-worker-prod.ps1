param(
  [Parameter(Mandatory = $true)]
  [string]$WorkerUrl,
  [Parameter(Mandatory = $false)]
  [string]$RunToken = $env:RUN_TOKEN
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not $RunToken) {
  throw "RUN_TOKEN is required. Pass -RunToken or set `$env:RUN_TOKEN`."
}

$projectRoot = Resolve-Path "$PSScriptRoot\.."
$workerDir = Join-Path $projectRoot "workers"

if (-not (Test-Path $workerDir)) {
  throw "Worker directory not found at $workerDir."
}

$wranglerCmdExe = $null
$wranglerCmdBaseArgs = @()
if (Get-Command wrangler -ErrorAction SilentlyContinue) {
  $wranglerCmdExe = "wrangler"
} elseif (Get-Command npx -ErrorAction SilentlyContinue) {
  $wranglerCmdExe = "npx"
  $wranglerCmdBaseArgs = @("wrangler")
} else {
  throw "wrangler not found. Install Node.js, then run: npm install -g wrangler"
}

Write-Host "Deploying worker from $workerDir..."
Push-Location $workerDir
try {
  & $wranglerCmdExe @wranglerCmdBaseArgs deploy

  $encodedToken = [System.Uri]::EscapeDataString($RunToken)
  $triggerUrl = "$WorkerUrl/run?token=$encodedToken"

  Write-Host "Triggering run: $WorkerUrl/run?token=***"
  $response = Invoke-WebRequest -Uri $triggerUrl -Method Get -UseBasicParsing -TimeoutSec 60
  if ($response.StatusCode -ne 200) {
    throw "Worker returned status $($response.StatusCode)."
  }

  Write-Host "Checking latest D1 entry..."
  $query = "SELECT challenge_date, item_name, target_price FROM daily_challenges ORDER BY challenge_date DESC LIMIT 1;"
  $d1Output = & $wranglerCmdExe @wranglerCmdBaseArgs d1 execute priceguess-israel --remote --command $query
  Write-Host $d1Output
} finally {
  Pop-Location
}
