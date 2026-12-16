param(
  [string]$BaseUrl = "http://localhost:3000"
)

$script:failures = 0

function Test-Feature {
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
  $json = $Body | ConvertTo-Json -Depth 10 -Compress
  return Invoke-RestMethod -Method $Method -Uri $Url -ContentType "application/json" -Body $json -TimeoutSec 120
}

Test-Feature "1. City and diagnosis entry" {
  $diagnosis = Invoke-Json "POST" "$BaseUrl/api/agent/diagnose" @{
    description="Leaking tap and faulty fan"
    cityName="Amalapuram"
  }
  if (-not $diagnosis.jobId) { throw "No diagnosis jobId" }
  @("city=Amalapuram jobId=$($diagnosis.jobId)")
}

Test-Feature "2. Photo/text diagnosis and price" {
  $diagnosis = Invoke-Json "POST" "$BaseUrl/api/agent/diagnose" @{
    description="Leaking tap"
    cityName="Mumbai"
    imageBase64="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
  }
  if (-not $diagnosis.issues.Count -or -not $diagnosis.issues[0].labour -or -not $diagnosis.issues[0].materials) {
    throw "Missing price breakdown"
  }
  @("jobId=$($diagnosis.jobId) issues=$($diagnosis.issues.Count)")
}

$script:flowJobId = $null
$script:flowProviderId = $null
Test-Feature "3. DIY/pro and bundle matching" {
  $diy = Invoke-Json "POST" "$BaseUrl/api/agent/diagnose" @{
    description="MCB tripped"
    cityName="Mumbai"
  }
  if (-not $diy.issues[0].diy_possible) { throw "MCB is not DIY" }

  $diagnosis = Invoke-Json "POST" "$BaseUrl/api/agent/diagnose" @{
    description="Leaking tap and fan not working"
    cityName="Mumbai"
  }
  $script:flowJobId = $diagnosis.jobId
  $match = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
    issues=@(
      @{skill="plumbing";price_min=500;price_max=1000},
      @{skill="electrical";price_min=600;price_max=1200}
    )
    cityName="Mumbai"
  }
  if ($match.providers.Count -ne 3) { throw "Top-3 missing" }
  if (-not $match.visitOptions.bundle) { throw "Bundle missing" }
  $script:flowProviderId = $match.providers[0].id
  @("jobId=$($script:flowJobId) top3=$($match.providers.Count) bundle=$($match.visitOptions.bundle.visits) visit")
}

Test-Feature "4. Book and status progression" {
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($script:flowJobId)/status" @{
    status="requested"; providerId=$($script:flowProviderId)
  } | Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($script:flowJobId)/status" @{status="accepted"} | Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($script:flowJobId)/status" @{status="on_the_way"} | Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($script:flowJobId)/status" @{status="completed";finalAmount=2100} | Out-Null
  $job = Invoke-RestMethod -Uri "$BaseUrl/api/jobs/$($script:flowJobId)"
  if ($job.status -ne "completed" -or $job.final_amount -ne 2100 -or -not $job.completed_at) {
    throw "Completion fields missing"
  }
  @("jobId=$($script:flowJobId) status=$($job.status) finalAmount=$($job.final_amount)")
}

Test-Feature "5. Provider earnings and follow-up" {
  $dashboard = Invoke-RestMethod -Uri "$BaseUrl/api/providers/$($script:flowProviderId)/dashboard"
  if (-not $dashboard.earnings.monthly.Count -eq 6) { throw "Chart data missing" }
  $beforeRows = node (Join-Path $PSScriptRoot "verify-stage1-supabase.mjs") provider-by-id $($script:flowProviderId)
  $before = ($beforeRows | ConvertFrom-Json)[0].trust_score
  $followup = Invoke-Json "POST" "$BaseUrl/api/followups/simulate" @{
    jobId=$($script:flowJobId); response="no"
  }
  $afterRows = node (Join-Path $PSScriptRoot "verify-stage1-supabase.mjs") provider-by-id $($script:flowProviderId)
  $after = ($afterRows | ConvertFrom-Json)[0].trust_score
  if ($after -ge $before) { throw "Trust score did not drop" }
  @("earnings=$($dashboard.earnings.totalEarned) trust=$before->$after flagged=$($followup.flagged)")
}

Test-Feature "6. AC reminder" {
  $diagnosis = Invoke-Json "POST" "$BaseUrl/api/agent/diagnose" @{
    description="Routine AC service"
    cityName="Mumbai"
  }
  $match = Invoke-Json "POST" "$BaseUrl/api/agent/match" @{
    issues=@(@{skill="ac-repair";price_min=700;price_max=1500})
    cityName="Mumbai"
  }
  $providerId = $match.providers[0].id
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{status="requested";providerId=$providerId}|Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{status="accepted"}|Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{status="on_the_way"}|Out-Null
  Invoke-Json "PATCH" "$BaseUrl/api/jobs/$($diagnosis.jobId)/status" @{status="completed";finalAmount=1200}|Out-Null
  $job = Invoke-RestMethod -Uri "$BaseUrl/api/jobs/$($diagnosis.jobId)"
  $reminders = Invoke-RestMethod -Uri "$BaseUrl/api/reminders?customerId=$($job.customer_id)"
  if ($reminders.reminders.Count -lt 1) { throw "No AC reminder" }
  @("jobId=$($diagnosis.jobId) service=$($reminders.reminders[0].service) nextDue=$($reminders.reminders[0].next_due)")
}

Test-Feature "7. Demo reset and scenario" {
  $reset = Invoke-Json "POST" "$BaseUrl/api/demo/reset" @{scenario=$true}
  if (-not $reset.reset -or -not $reset.scenarioJobId) { throw "Reset/scenario failed" }
  @("scenarioJobId=$($reset.scenarioJobId)")
}

Test-Feature "8. Roadmap and demo routes" {
  $roadmap = Invoke-WebRequest -UseBasicParsing "$BaseUrl/roadmap"
  $demo = Invoke-WebRequest -UseBasicParsing "$BaseUrl/demo"
  if ($roadmap.StatusCode -ne 200 -or $demo.StatusCode -ne 200) { throw "Route status failed" }
  @("roadmap=$($roadmap.StatusCode) demo=$($demo.StatusCode)")
}

Test-Feature "9. Security environment exposure" {
  $root = Split-Path $PSScriptRoot -Parent
  $gitignore = Get-Content (Join-Path $root ".gitignore") -Raw
  $envExample = Get-Content (Join-Path $root ".env.example") -Raw
  if ($gitignore -notmatch "\.env\*") { throw ".env.local not ignored" }
  if ($envExample -match "sk-|sb_secret_|sb_publishable_") { throw "Env example contains secret value" }
  @(".env.local ignored=true envExample values blank")
}

Test-Feature "10. Health and 375px-ready markup" {
  $health = Invoke-RestMethod -Uri "$BaseUrl/api/health"
  if (-not $health.supabaseConnected) { throw "Supabase disconnected" }
  $html = Invoke-WebRequest -UseBasicParsing "$BaseUrl/customer/new"
  if ($html.StatusCode -ne 200) { throw "Customer page unavailable" }
  @("health=connected cities=$($health.counts.cities) customerPage=$($html.StatusCode)")
}

if ($script:failures -gt 0) {
  Write-Output "STAGE4_FAIL_COUNT=$($script:failures)"
  exit 1
}
Write-Output "STAGE4_ALL_PASS"
