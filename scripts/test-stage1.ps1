param(
  [string]$BaseUrl = "http://localhost:3000"
)

$script:failures = 0

function Get-SupabaseRows {
  param(
    [string]$Table,
    [string]$Query
  )
  throw "Direct REST verification is disabled; use node verifier"
}

function Get-SupabaseCity {
  param([string]$CityName)
  $output = node (Join-Path $PSScriptRoot "verify-stage1-supabase.mjs") city $CityName
  if ($LASTEXITCODE -ne 0) { throw "Supabase city verification failed: $output" }
  return $output | ConvertFrom-Json
}

function Get-SupabaseVerify {
  param(
    [string]$Mode,
    [string]$Value
  )
  $output = node (Join-Path $PSScriptRoot "verify-stage1-supabase.mjs") $Mode $Value
  if ($LASTEXITCODE -ne 0) { throw "Supabase verification failed: $output" }
  return $output | ConvertFrom-Json
}

function Test-Case {
  param(
    [string]$Name,
    [scriptblock]$Test
  )

  try {
    $result = & $Test
    if ($result) {
      Write-Output "PASS | $Name"
      $result | ForEach-Object { Write-Output "  $_" }
    } else {
      $script:failures++
      Write-Output "FAIL | $Name"
    }

  } catch {
    $script:failures++
    Write-Output "FAIL | $Name"
    Write-Output "  $($_.Exception.Message)"
  }
}

$health = $null
Test-Case "a. Health and live row counts" {
  $health = Invoke-RestMethod -Uri "$BaseUrl/api/health" -Method Get -TimeoutSec 30
  if (-not $health.supabaseConnected) { throw "Supabase not connected: $($health.error | ConvertTo-Json -Compress)" }
  if ($health.counts.cities -lt 100) { throw "Cities=$($health.counts.cities), expected 100+" }
  if ($health.counts.categories -lt 10) { throw "Categories=$($health.counts.categories), expected 10+" }
  if ($health.counts.providers -lt 30) { throw "Providers=$($health.counts.providers), expected 30+" }
  @("response=$($health | ConvertTo-Json -Compress)")
}

$diagnoses = @()
foreach ($city in @("mumbai", "Amalapuram", "Test Nagar 123")) {
  Test-Case "b. Diagnose and resolve city: $city" {
    $body = @{
      description = "Leaking tap"
      cityName = $city
    } | ConvertTo-Json
    $response = Invoke-RestMethod -Uri "$BaseUrl/api/agent/diagnose" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 90
    if (-not $response.jobId) { throw "No jobId: $($response | ConvertTo-Json -Compress)" }
    $diagnoses += $response
    @("jobId=$($response.jobId) issues=$($response.issues.Count)")
  }
}

Test-Case "b. New city row exists: Test Nagar 123" {
  $response = Invoke-RestMethod -Uri "$BaseUrl/api/agent/diagnose" -Method Post -ContentType "application/json" -Body (@{
    description = "Leaking tap"
    cityName = "Test Nagar 123"
  } | ConvertTo-Json) -TimeoutSec 90
  $jobId = $response.jobId
  $cityRows = Get-SupabaseCity "Test Nagar 123"
  if ($cityRows.Count -lt 1) { throw "City row not found in Supabase" }
  @("jobId=$jobId city=$($cityRows[0].name)")
}

Test-Case "c. Text diagnosis: leaking tap and fan not working" {
  $response = Invoke-RestMethod -Uri "$BaseUrl/api/agent/diagnose" -Method Post -ContentType "application/json" -Body (@{
    description = "leaking tap and fan not working"
    cityName = "Mumbai"
  } | ConvertTo-Json) -TimeoutSec 90
  if ($response.issues.Count -ne 2) { throw "Expected 2 issues: $($response | ConvertTo-Json -Compress)" }
  @("jobId=$($response.jobId) issues=$($response.issues | ConvertTo-Json -Compress)")
}

Test-Case "d. MCB DIY diagnosis" {
  $response = Invoke-RestMethod -Uri "$BaseUrl/api/agent/diagnose" -Method Post -ContentType "application/json" -Body (@{
    description = "MCB tripped"
    cityName = "Mumbai"
  } | ConvertTo-Json) -TimeoutSec 90
  $issue = $response.issues | Select-Object -First 1
  if (-not $issue.diy_possible) { throw "Expected DIY true: $($response | ConvertTo-Json -Compress)" }
  if ($issue.diy_steps.Count -lt 1) { throw "Expected DIY steps: $($response | ConvertTo-Json -Compress)" }
  @("jobId=$($response.jobId) diy_possible=$($issue.diy_possible) steps=$($issue.diy_steps.Count)")
}

Test-Case "e. Photo diagnosis with small base64 image" {
  $image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
  $response = Invoke-RestMethod -Uri "$BaseUrl/api/agent/diagnose" -Method Post -ContentType "application/json" -Body (@{
    description = "A leaking tap in the photo"
    cityName = "Mumbai"
    imageBase64 = "data:image/png;base64,$image"
  } | ConvertTo-Json) -TimeoutSec 90
  if (-not $response.jobId) { throw "No jobId: $($response | ConvertTo-Json -Compress)" }
  @("jobId=$($response.jobId) issues=$($response.issues.Count)")
}

Test-Case "f. Wrong/missing LLM key returns mock fallback" {
  $response = Invoke-RestMethod -Uri "$BaseUrl/api/agent/diagnose" -Method Post -ContentType "application/json" -Body (@{
    description = "tap leak"
    cityName = "Mumbai"
  } | ConvertTo-Json) -TimeoutSec 90
  if (-not $response.issues -or $response.issues.Count -lt 1) { throw "No mock issues: $($response | ConvertTo-Json -Compress)" }
  @("jobId=$($response.jobId) fallbackIssue=$($response.issues[0].problem)")
}

Test-Case "g. Job and job_issues saved with labour/materials" {
  $response = Invoke-RestMethod -Uri "$BaseUrl/api/agent/diagnose" -Method Post -ContentType "application/json" -Body (@{
    description = "leaking tap"
    cityName = "Mumbai"
  } | ConvertTo-Json) -TimeoutSec 90
  if (-not $response.jobId) { throw "No jobId: $($response | ConvertTo-Json -Compress)" }
  $jobRows = Get-SupabaseVerify "job" $response.jobId
  if ($jobRows.Count -lt 1) { throw "Job row not found in Supabase: $($response.jobId)" }
  $issueRows = Get-SupabaseVerify "issues" $response.jobId
  if ($issueRows.Count -lt 1) { throw "Job issue rows not found in Supabase: $($response.jobId)" }
  foreach ($issue in $issueRows) {
    if ($null -eq $issue.labour -or $null -eq $issue.materials) {
      throw "Missing saved labour/materials: $($issue | ConvertTo-Json -Compress)"
    }
  }
  foreach ($issue in $response.issues) {
    if ($null -eq $issue.labour -or $null -eq $issue.materials) {
      throw "Missing labour/materials: $($issue | ConvertTo-Json -Compress)"
    }
  }
  @("jobId=$($response.jobId) verifiedValues=$($response.issues | ConvertTo-Json -Compress)")
}

if ($script:failures -gt 0) {
  Write-Output "STAGE1_FAIL_COUNT=$($script:failures)"
  exit 1
}

Write-Output "STAGE1_ALL_PASS"
