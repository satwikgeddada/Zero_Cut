param(
  [string]$BaseUrl = "http://localhost:3000"
)

$script:failures = 0

function Test-Case {
  param([string]$Name, [scriptblock]$Test)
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
  param([string]$Method, [string]$Url, [object]$Body)
  $json = if ($null -eq $Body) { $null } else { $Body | ConvertTo-Json -Depth 10 -Compress }
  if ($json) {
    return Invoke-RestMethod -Method $Method -Uri $Url -ContentType "application/json" -Body $json -TimeoutSec 90
  }
  return Invoke-RestMethod -Method $Method -Uri $Url -TimeoutSec 90
}

function Get-SupabaseVerify {
  param([string]$Mode, [string]$Value)
  $output = node (Join-Path $PSScriptRoot "verify-stage1-supabase.mjs") $Mode $Value
  if ($LASTEXITCODE -ne 0) { throw "Supabase verification failed: $output" }
  return $output | ConvertFrom-Json
}

function Complete-TestJob {
  param(
    [string]$Description,
    [string]$CityName,
    [string]$Skill,
    [int]$FinalAmount = 975,
    [string]$ProviderId
  )
  $diagnosis = Invoke-Json "POST" "$BaseUrl/api/agent/diagnose" @{
    description = $Description
    cityName = $CityName
  }
  $match = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
    issues = @(@{ skill=$Skill; price_min=500; price_max=1000 })
    cityName = $CityName
  }
  $providerId = if ($ProviderId) { $ProviderId } else { $match.providers[0].id }
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{
    status="requested"; providerId=$providerId
  } | Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{ status="accepted" } | Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{ status="on_the_way" } | Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{
    status="completed"; finalAmount=$FinalAmount
  } | Out-Null
  return @{
    jobId = $diagnosis.jobId
    providerId = $providerId
  }
}

$script:providerId = $null

Test-Case "a. Seeded provider dashboard and arithmetic" {
  $providerRows = Get-SupabaseVerify "provider" "Cool Breeze AC Care"
  if ($providerRows.Count -lt 1) { throw "Cool Breeze provider not found" }
  $script:providerId = $providerRows[0].id
  $dashboard = Invoke-RestMethod -Uri "$BaseUrl/api/providers/$($script:providerId)/dashboard" -TimeoutSec 90
  $earnings = $dashboard.earnings
  $expectedCommission = [math]::Floor(($earnings.totalEarned * 0.25) + 0.5)
  $expectedMoneyKept = $expectedCommission - 2000
  if ($earnings.commissionTaken -ne $expectedCommission) {
    throw "Commission arithmetic mismatch"
  }
  if ($earnings.moneyKept -ne $expectedMoneyKept) {
    throw "Money-kept mismatch: $($earnings | ConvertTo-Json -Compress)"
  }
  if ($earnings.monthly.Count -ne 6) {
    throw "Expected 6 monthly chart points"
  }
  @("provider=$($dashboard.provider.name) earned=$($earnings.totalEarned) commission=$($earnings.commissionTaken) fee=$($earnings.flatFee) moneyKept=$($earnings.moneyKept) months=$($earnings.monthly.Count)")
}

$beforeEarned = 0
Test-Case "b. New completed job changes earnings" {
  $dashboardBefore = Invoke-RestMethod -Uri "$BaseUrl/api/providers/$($script:providerId)/dashboard?t=$([DateTime]::UtcNow.Ticks)" -TimeoutSec 90
  $beforeEarned = $dashboardBefore.earnings.totalEarned
  $completed = Complete-TestJob "AC service routine maintenance" "Mumbai" "ac-repair" 1500 $script:providerId
  $dashboardAfter = Invoke-RestMethod -Uri "$BaseUrl/api/providers/$($script:providerId)/dashboard?t=$([DateTime]::UtcNow.Ticks)" -TimeoutSec 90
  $afterEarned = $dashboardAfter.earnings.totalEarned
  if ($afterEarned -le $beforeEarned) {
    throw "Earnings did not increase: before=$beforeEarned after=$afterEarned"
  }
  @("jobId=$($completed.jobId) earnedBefore=$beforeEarned earnedAfter=$afterEarned")
}

$script:followupProviderId = $null
$script:followupJobId = $null
Test-Case "c. Completion creates 7-day followup" {
  $completed = Complete-TestJob "AC service with filter cleaning" "Mumbai" "ac-repair" 1200
  $script:followupJobId = $completed.jobId
  $script:followupProviderId = $completed.providerId
  $followups = Get-SupabaseVerify "followup" $completed.jobId
  if ($followups.Count -lt 1) { throw "No followup row for $($completed.jobId)" }
  $due = [DateTime]$followups[0].due_at
  $createdJob = Get-SupabaseVerify "job" $completed.jobId
  $difference = $due - [DateTime]::UtcNow
  if ($difference.TotalHours -lt 150 -or $difference.TotalHours -gt 174) {
    throw "Due date is not approximately 7 days: $($followups[0].due_at)"
  }
  @("jobId=$($completed.jobId) dueAt=$($followups[0].due_at) resolved=$($followups[0].resolved)")
}

Test-Case "d. Answer No lowers trust and flags provider" {
  $providerRows = Get-SupabaseVerify "provider-by-id" $script:followupProviderId
  $before = [int]$providerRows[0].trust_score
  $response = Invoke-Json "POST" "$BaseUrl/api/followups/simulate" @{
    jobId=$script:followupJobId; response="no"
  }
  $providerRowsAfter = Get-SupabaseVerify "provider-by-id" $script:followupProviderId
  $after = [int]$providerRowsAfter[0].trust_score
  if ($after -ge $before) {
    throw "No answer did not lower trust: before=$before after=$after"
  }
  $dashboard = Invoke-RestMethod -Uri "$BaseUrl/api/providers/$($script:followupProviderId)/dashboard" -TimeoutSec 90
  if (-not $dashboard.alert) { throw "Provider dashboard alert missing" }
  @("before=$before after=$after badge=$($response.trustBadge) flagged=$($response.flagged) alert=$($dashboard.alert)")
}

Test-Case "e. Answer Yes resolves followup without trust drop" {
  $completed = Complete-TestJob "routine AC follow-up check" "Mumbai" "ac-repair" 1100
  $providerRows = Get-SupabaseVerify "provider-by-id" $completed.providerId
  $before = [int]$providerRows[0].trust_score
  $response = Invoke-Json "POST" "$BaseUrl/api/followups/simulate" @{
    jobId=$completed.jobId; response="yes"
  }
  $providerRowsAfter = Get-SupabaseVerify "provider-by-id" $completed.providerId
  $after = [int]$providerRowsAfter[0].trust_score
  $followups = Get-SupabaseVerify "followup" $completed.jobId
  if ($followups.Count -lt 1 -or -not $followups[0].resolved -or $followups[0].response -ne "yes") {
    throw "Yes followup not resolved"
  }
  if ($after -lt $before) {
    throw "Yes answer dropped trust: before=$before after=$after"
  }
  @("before=$before after=$after response=$($followups[0].response) resolved=$($followups[0].resolved)")
}

Test-Case "f. Badge thresholds 90/75/60" {
  $values = @(
    @{ score=90; badge="Gold" },
    @{ score=75; badge="Silver" },
    @{ score=60; badge="New" }
  )
  foreach ($item in $values) {
    $response = Invoke-RestMethod -Uri "$BaseUrl/api/trust/badge?score=$($item.score)" -TimeoutSec 30
    if ($response.badge -ne $item.badge) {
      throw "Score $($item.score) returned $($response.badge)"
    }
  }
  @("90=Gold 75=Silver 60=New")
}

$script:acJobId = $null
$script:acProviderId = $null
$script:acCustomerId = $null
Test-Case "g. AC completion creates 6-month reminder on both sides" {
  $completed = Complete-TestJob "AC service and filter cleaning" "Mumbai" "ac-repair" 1300
  $script:acJobId = $completed.jobId
  $script:acProviderId = $completed.providerId
  $jobRows = Get-SupabaseVerify "job" $completed.jobId
  $script:acCustomerId = $jobRows[0].customer_id
  $providerReminders = Get-SupabaseVerify "reminders" "$($completed.providerId)|AC service"
  $customerReminders = Invoke-RestMethod -Uri "$BaseUrl/api/reminders?customerId=$($script:acCustomerId)" -TimeoutSec 90
  $providerRemindersApi = Invoke-RestMethod -Uri "$BaseUrl/api/reminders?providerId=$($script:acProviderId)" -TimeoutSec 90
  if ($providerReminders.Count -lt 1 -or $customerReminders.reminders.Count -lt 1 -or $providerRemindersApi.reminders.Count -lt 1) {
    throw "Reminder missing from customer/provider APIs"
  }
  $reminder = $providerReminders[0]
  $nextDue = [DateTime]$reminder.next_due
  $differenceDays = ($nextDue - [DateTime]::UtcNow).TotalDays
  if ($differenceDays -lt 175 -or $differenceDays -gt 190) {
    throw "AC reminder not about 6 months: $($reminder.next_due)"
  }
  @("jobId=$($completed.jobId) service=$($reminder.service) nextDue=$($reminder.next_due)")
}

Test-Case "h. Send reminder creates prefilled repeat booking" {
  if (-not $script:acProviderId) {
    $providerRows = Get-SupabaseVerify "provider" "Cool Breeze AC Care"
    if ($providerRows.Count -gt 0) { $script:acProviderId = $providerRows[0].id }
  }
  if (-not $script:acCustomerId -and $script:acProviderId) {
    $reminders = Invoke-RestMethod -Uri "$BaseUrl/api/reminders?providerId=$($script:acProviderId)" -TimeoutSec 90
    if ($reminders.reminders.Count -gt 0) {
      $script:acCustomerId = $reminders.reminders[0].customer_id
    }
  }
  if (-not $script:acCustomerId -or -not $script:acProviderId) { throw "AC reminder context unavailable" }
  $response = Invoke-Json "POST" "$BaseUrl/api/reminders/send" @{
    customerId=$script:acCustomerId
    providerId=$script:acProviderId
    service="AC service"
  }
  if (-not $response.job -or $response.job.status -ne "requested" -or $response.job.provider_id -ne $script:acProviderId) {
    throw "Reminder booking incorrect: $($response | ConvertTo-Json -Compress)"
  }
  if (-not $response.job.description -match "AC service") {
    throw "Reminder booking description not prefilled"
  }
  @("jobId=$($response.job.id) status=$($response.job.status) providerId=$($response.job.provider_id)")
}

if ($script:failures -gt 0) {
  Write-Output "STAGE3_FAIL_COUNT=$($script:failures)"
  exit 1
}
Write-Output "STAGE3_ALL_PASS"
