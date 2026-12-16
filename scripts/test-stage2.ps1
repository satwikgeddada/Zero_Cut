param(
  [string]$BaseUrl = "http://localhost:3000"
)

$script:failures = 0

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

function Invoke-Json {
  param(
    [string]$Method,
    [string]$Url,
    [object]$Body
  )
  $json = if ($null -eq $Body) { $null } else { $Body | ConvertTo-Json -Depth 10 -Compress }
  if ($json) {
    return Invoke-RestMethod -Method $Method -Uri $Url -ContentType "application/json" -Body $json -TimeoutSec 90
  }
  return Invoke-RestMethod -Method $Method -Uri $Url -TimeoutSec 90
}

function Get-SupabaseJob {
  param([string]$JobId)
  $output = node (Join-Path $PSScriptRoot "verify-stage1-supabase.mjs") job $JobId
  if ($LASTEXITCODE -ne 0) { throw "Supabase job verification failed: $output" }
  return $output | ConvertFrom-Json
}

$skillNames = @("plumbing","electrical","ac-repair","cooking","painting")
$skillLists = @{}

foreach ($skill in $skillNames) {
  Test-Case "a. Match skill $skill returns top 3" {
    $response = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
      issues = @(@{
        skill = $skill
        price_min = 500
        price_max = 1000
      })
      cityName = "Mumbai"
    }
    if ($response.providers.Count -ne 3) {
      throw "Expected 3 providers, got $($response.providers.Count): $($response | ConvertTo-Json -Compress)"
    }
    foreach ($provider in $response.providers) {
      if ([string]::IsNullOrWhiteSpace([string]$provider.why)) {
        throw "Empty why for $($provider.name)"
      }
    }
    $skillLists[$skill] = ($response.providers | ForEach-Object { $_.id }) -join ","
    @("skill=$skill ids=$($skillLists[$skill]) whyCount=$($response.providers.Count)")
  }
}

Test-Case "a. Skill provider lists differ" {
  $pairs = @(
    @("plumbing","electrical"),
    @("plumbing","painting"),
    @("ac-repair","cooking")
  )
  foreach ($pair in $pairs) {
    if ($skillLists[$pair[0]] -eq $skillLists[$pair[1]]) {
      throw "Lists unexpectedly identical for $($pair[0])/$($pair[1])"
    }
  }
  @("checked plumbing/electrical, plumbing/painting, ac-repair/cooking")
}

Test-Case "b. Brand-new city match fallback" {
  $response = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
    issues = @(@{ skill="plumbing"; price_min=500; price_max=1000 })
    cityName = "Stage2 Brand New 123"
  }
  if ($response.providers.Count -ne 3) {
    throw "Expected 3 fallback providers: $($response | ConvertTo-Json -Compress)"
  }
  foreach ($provider in $response.providers) {
    if ($provider.distanceKm -lt 1 -or $provider.distanceKm -gt 8) {
      throw "Fallback distance outside 1-8 km: $($provider | ConvertTo-Json -Compress)"
    }
  }
  @("providers=$($response.providers.Count) distances=$($response.providers.distanceKm -join ',')")
}

Test-Case "c. Every match has why this one" {
  $response = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
    issues = @(@{ skill="electrical"; price_min=600; price_max=1200 })
    cityName = "Mumbai"
  }
  foreach ($provider in $response.providers) {
    if ([string]::IsNullOrWhiteSpace([string]$provider.why)) {
      throw "Empty why sentence"
    }
  }
  @("whyCount=$($response.providers.Count)")
}

$bundleResponse = $null
Test-Case "d. Multi-issue bundle and total" {
  $bundleResponse = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
    issues = @(
      @{ skill="plumbing"; price_min=500; price_max=1000 },
      @{ skill="electrical"; price_min=600; price_max=1200 }
    )
    cityName = "Mumbai"
  }
  if (-not $bundleResponse.visitOptions.bundle) {
    throw "No bundle option: $($bundleResponse | ConvertTo-Json -Compress)"
  }
  $bundle = $bundleResponse.visitOptions.bundle
  if ($bundle.visits -ne 1 -or $bundle.priceMin -ne 1100 -or $bundle.priceMax -ne 2200) {
    throw "Incorrect bundle summary: $($bundle | ConvertTo-Json -Compress)"
  }
  if (-not $bundleResponse.visitOptions.separate) {
    throw "No separate-specialists option"
  }
  @("bundle=$($bundle.provider.name) visits=$($bundle.visits) total=₹$($bundle.priceMin)-₹$($bundle.priceMax)")
}

$script:testJobId = $null
$script:providerId = $null
Test-Case "e. Book sets requested and provider_id" {
  $diagnosis = Invoke-Json "POST" "$BaseUrl/api/agent/diagnose" @{
    description = "leaking tap"
    cityName = "Mumbai"
  }
  $script:testJobId = $diagnosis.jobId

  $match = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
    issues = @(@{ skill="plumbing"; price_min=500; price_max=1000 })
    cityName = "Mumbai"
  }
  $script:providerId = $match.providers[0].id

  $response = Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($script:testJobId)/status" @{
    status = "requested"
    providerId = $script:providerId
  }
  $jobRows = Get-SupabaseJob $script:testJobId
  if ($jobRows.Count -lt 1) { throw "Job not found" }
  $job = $jobRows[0]
  if ($job.status -ne "requested" -or $job.provider_id -ne $script:providerId) {
    throw "Wrong booked job state: $($job | ConvertTo-Json -Compress)"
  }
  @("jobId=$($script:testJobId) status=$($job.status) providerId=$($job.provider_id)")
}

Test-Case "f. Status progression and completion" {
  if (-not $script:testJobId -or -not $script:providerId) { throw "Test job/provider unavailable" }

  $accepted = Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($script:testJobId)/status" @{ status="accepted" }
  $jobRows = Get-SupabaseJob $script:testJobId
  if ($jobRows[0].status -ne "accepted") { throw "Accepted step failed: $($jobRows[0] | ConvertTo-Json -Compress)" }

  $onTheWay = Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($script:testJobId)/status" @{ status="on_the_way" }
  $jobRows = Get-SupabaseJob $script:testJobId
  if ($jobRows[0].status -ne "on_the_way") { throw "On-the-way step failed: $($jobRows[0] | ConvertTo-Json -Compress)" }

  $completed = Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($script:testJobId)/status" @{ status="completed"; finalAmount=975 }
  $jobRows = Get-SupabaseJob $script:testJobId
  $job = $jobRows[0]
  if ($job.status -ne "completed" -or $job.final_amount -ne 975 -or -not $job.completed_at) {
    throw "Completion fields wrong: $($job | ConvertTo-Json -Compress)"
  }
  @("jobId=$($script:testJobId) status=$($job.status) finalAmount=$($job.final_amount) completedAt=$($job.completed_at)")
}

Test-Case "g. Invalid requested -> completed is rejected" {
  $diagnosis = Invoke-Json "POST" "$BaseUrl/api/agent/diagnose" @{
    description = "tap leak"
    cityName = "Mumbai"
  }
  $match = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
    issues = @(@{ skill="plumbing"; price_min=500; price_max=1000 })
    cityName = "Mumbai"
  }
  $providerId = $match.providers[0].id
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{
    status = "requested"
    providerId = $providerId
  }

  try {
    Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{
      status = "completed"
      finalAmount = 800
    }
    throw "Invalid status jump was accepted"
  } catch {
    $message = $_.Exception.Message
    if ($message -notmatch "Invalid status jump|400") {
      throw "Unexpected invalid jump response: $message"
    }
  }
  @("requested job $($diagnosis.jobId) correctly rejected completion")
}

if ($script:failures -gt 0) {
  Write-Output "STAGE2_FAIL_COUNT=$($script:failures)"
  exit 1
}
Write-Output "STAGE2_ALL_PASS"
