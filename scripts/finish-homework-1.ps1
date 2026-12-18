[CmdletBinding()]
param([switch]$SelfTest)

# One-command local acceptance workflow. No command output is written to the
# report unless it has first been reduced to safe, non-secret fields.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$workspace = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$backendDir = Join-Path $workspace 'backend'
$frontendDir = Join-Path $workspace 'frontend'
$videoDir = Join-Path $workspace 'frontend\public\videos'
$reportPath = Join-Path $workspace 'docs\HOMEWORK_1_LOCAL_VERIFICATION.md'
$npmCache = Join-Path $workspace '.npm-cache'
$auditPath = Join-Path $workspace 'AI_FAILURE_AUDIT.md'
$videoNames = @('himass-synthetic-60fps.mp4', 'tanvuu-synthetic-60fps.mp4', 'stage-synthetic-60fps.mp4')
$checks = [Collections.Generic.List[object]]::new()
$failures = [Collections.Generic.List[string]]::new()
$tempBase = Join-Path $workspace '.local-verification'
$tempRoot = Join-Path $tempBase ([guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $tempBase -Force
$null = New-Item -ItemType Directory -Path $tempRoot
$nodePath = $null
$npmCli = $null
$ffmpegPath = $null
$ffprobePath = $null
$mediaReady = $false
$databaseReady = $false
$seedSucceeded = $false
$testUri = $null
$backendProcess = $null
$frontendProcess = $null
$openedBrowser = $false

function Add-Check([string]$Name, [string]$Status, [string]$Detail) {
  $checks.Add([pscustomobject]@{ Name = $Name; Status = $Status; Detail = $Detail })
  if ($Status -eq 'FAIL' -or $Status -eq 'BLOCKED') { $failures.Add("$Name [$Status]: $Detail") }
  Write-Host ("[{0}] {1}: {2}" -f $Status, $Name, $Detail)
}

function Quote-WindowsArgument([string]$Value) {
  if ($Value.Length -gt 0 -and $Value -notmatch '[\s"]') { return $Value }
  $builder = [Text.StringBuilder]::new()
  $null = $builder.Append('"')
  $slashes = 0
  foreach ($character in $Value.ToCharArray()) {
    if ($character -eq [char]92) { $slashes++; continue }
    if ($character -eq '"') {
      $null = $builder.Append([string]::new([char]92, (2 * $slashes + 1))).Append('"')
      $slashes = 0
      continue
    }
    if ($slashes -gt 0) { $null = $builder.Append([string]::new([char]92, $slashes)); $slashes = 0 }
    $null = $builder.Append($character)
  }
  if ($slashes -gt 0) { $null = $builder.Append([string]::new([char]92, (2 * $slashes))) }
  $null = $builder.Append('"')
  return $builder.ToString()
}

function Invoke-Native([string]$Name, [string]$FilePath, [string[]]$Arguments, [int]$TimeoutSeconds = 180, [string]$WorkingDirectory = $workspace, [hashtable]$Environment = @{}) {
  $start = [Diagnostics.ProcessStartInfo]::new()
  $start.FileName = $FilePath
  $start.WorkingDirectory = $WorkingDirectory
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  $start.RedirectStandardOutput = $true
  $start.RedirectStandardError = $true
  # ProcessStartInfo.ArgumentList and .Environment are unavailable in Windows
  # PowerShell 5.1, so quote each individual token for its native argument line.
  $start.Arguments = (@($Arguments | ForEach-Object { Quote-WindowsArgument ([string]$_) }) -join ' ')
  foreach ($key in $Environment.Keys) { $start.EnvironmentVariables[$key] = [string]$Environment[$key] }
  $process = [Diagnostics.Process]::new()
  $process.StartInfo = $start
  try {
    try {
      if (-not $process.Start()) { return [pscustomobject]@{ ExitCode = 127; StdOut = ''; StdErr = ''; TimedOut = $false } }
    } catch { return [pscustomobject]@{ ExitCode = 127; StdOut = ''; StdErr = ''; TimedOut = $false } }
    $outTask = $process.StandardOutput.ReadToEndAsync()
    $errTask = $process.StandardError.ReadToEndAsync()
    $timedOut = -not $process.WaitForExit($TimeoutSeconds * 1000)
    if ($timedOut) {
      try { $process.Kill() } catch { }
      $null = $process.WaitForExit(2000)
    }
    if (-not $timedOut) { $process.WaitForExit() }
    $outReady = $outTask.Wait($(if ($timedOut) { 1000 } else { 5000 }))
    $errReady = $errTask.Wait($(if ($timedOut) { 1000 } else { 5000 }))
    $outText = if ($outReady) { $outTask.GetAwaiter().GetResult() } else { '' }
    $errText = if ($errReady) { $errTask.GetAwaiter().GetResult() } else { '' }
    return [pscustomobject]@{
      ExitCode = if ($timedOut) { 124 } else { $process.ExitCode }
      StdOut = $outText
      StdErr = $errText
      TimedOut = $timedOut
    }
  } finally {
    $process.Dispose()
  }
}

function Find-Executable([string]$CommandName, [string]$FileName) {
  $found = Get-Command $CommandName -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found -and $found.Source -and (Test-Path -LiteralPath $found.Source -PathType Leaf)) { return $found.Source }
  $roots = @()
  if ($env:LOCALAPPDATA) { $roots += (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages') }
  $roots += @('C:\Program Files\ffmpeg\bin', 'C:\ffmpeg\bin')
  foreach ($root in $roots) {
    if (Test-Path -LiteralPath $root -PathType Container) {
      $match = Get-ChildItem -LiteralPath $root -Filter $FileName -File -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($match) { return $match.FullName }
    }
  }
  return $null
}

function Get-VideoFacts([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $null }
  $file = Get-Item -LiteralPath $Path
  if ($file.Length -le 0) { return $null }
  $result = Invoke-Native 'FFprobe' $ffprobePath @('-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=codec_name,width,height,pix_fmt,avg_frame_rate,nb_read_frames:format=duration','-of','json',$Path) 30
  if ($result.ExitCode -ne 0) { return $null }
  try { $probe = $result.StdOut | ConvertFrom-Json -ErrorAction Stop } catch { return $null }
  if (-not $probe.streams -or -not $probe.format.duration) { return $null }
  $stream = $probe.streams[0]
  $duration = 0.0
  if (-not [double]::TryParse([string]$probe.format.duration, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$duration)) { return $null }
  return [pscustomobject]@{ Codec = [string]$stream.codec_name; Width = [int]$stream.width; Height = [int]$stream.height; PixelFormat = [string]$stream.pix_fmt; FrameRate = [string]$stream.avg_frame_rate; Frames = [int]$stream.nb_read_frames; Duration = $duration; Bytes = [long]$file.Length }
}

function Test-VideoFacts($Facts) {
  return ($null -ne $Facts -and $Facts.Codec -eq 'h264' -and $Facts.Width -eq 720 -and $Facts.Height -eq 1280 -and $Facts.PixelFormat -eq 'yuv420p' -and $Facts.FrameRate -eq '60/1' -and $Facts.Frames -eq 600 -and [Math]::Abs($Facts.Duration - 10.0) -le 0.15 -and $Facts.Bytes -gt 0)
}

function Get-PortListener([int]$Port) {
  try {
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop | Select-Object -ExpandProperty OwningProcess -Unique)
    foreach ($ownerPid in $listeners) {
      $ownerProcess = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue
      return [pscustomobject]@{ Pid = [int]$ownerPid; ProcessName = if ($ownerProcess) { $ownerProcess.ProcessName } else { 'unknown' } }
    }
  } catch {
    # Older Windows PowerShell hosts may lack the NetTCPIP cmdlet. netstat
    # exposes only listener PID/port here; command lines (which could contain
    # secrets) are intentionally never queried.
    try {
      $netstat = & (Join-Path $env:WINDIR 'System32\netstat.exe') -ano -p tcp 2>$null
      foreach ($line in $netstat) {
        if ($line -match ('^\s*TCP\s+\S+:' + $Port + '\s+\S+\s+LISTENING\s+(\d+)\s*$')) {
          $ownerPid = [int]$Matches[1]
          $ownerProcess = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue
          return [pscustomobject]@{ Pid = $ownerPid; ProcessName = if ($ownerProcess) { $ownerProcess.ProcessName } else { 'unknown' } }
        }
      }
    } catch { }
  }
  return $null
}

function Get-StartupLogCategory([string]$Path, [string]$Service) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return 'log-not-created' }
  $text = ''
  foreach ($logPath in @($Path,($Path + '.err'))) {
    if (Test-Path -LiteralPath $logPath -PathType Leaf) {
      try {
        $stream = [IO.File]::Open($logPath,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::ReadWrite)
        try { $reader = [IO.StreamReader]::new($stream); $text += $reader.ReadToEnd(); $reader.Dispose() }
        finally { $stream.Dispose() }
      } catch { return 'log-unavailable' }
    }
  }
  if ($text -match 'EADDRINUSE|address already in use|Port 5173 (is|was) (already )?in use') { return 'port-in-use' }
  if ($text -match 'Cannot read directory "\.\./\.\."|Could not resolve .*vite\.config\.ts') { return 'vite-config-bundle-access-denied' }
  if ($text -match 'EACCES|access denied|permission denied') { return 'permission-denied' }
  if ($Service -eq 'backend' -and $text -match 'API listening on http://localhost:4000') { return 'api-listening' }
  if ($Service -eq 'frontend' -and $text -match 'Local:\s+http://127\.0\.0\.1:5173|Local:\s+http://localhost:5173') { return 'vite-preview-listening' }
  return 'no-known-startup-marker'
}

function Get-HealthyApi {
  try {
    $response = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/health' -TimeoutSec 2
    if ($response.status -eq 'ok' -and $response.service -eq 'himass-telemetry-api') { return $response }
  } catch { }
  return $null
}

function Get-HealthyFrontend {
  try {
    $response = Invoke-WebRequest -Uri 'http://127.0.0.1:5173/' -TimeoutSec 2 -UseBasicParsing
    if ($response.StatusCode -eq 200 -and $response.Content -match '<title>Justice for Himass Tan Vuu</title>') { return $response }
  } catch { }
  return $null
}

function Write-Report {
  $lines = [Collections.Generic.List[string]]::new()
  $lines.Add('# Homework 1 local verification')
  $lines.Add('')
  $lines.Add(('Generated: {0}' -f (Get-Date).ToString('yyyy-MM-dd HH:mm:ss zzz')))
  $lines.Add('')
  $lines.Add('This report contains sanitized results only. It never includes database URIs, passwords, voter identities, or raw server errors.')
  $lines.Add('')
  $lines.Add('| Check | Status | Result |'); $lines.Add('|---|---|---|')
  foreach ($check in $checks) { $lines.Add(('| {0} | {1} | {2} |' -f ($check.Name -replace '\|','/'), $check.Status, ($check.Detail -replace '\|','/'))) }
  $lines.Add('')
  $lines.Add('## Runtime and verification notes')
  $lines.Add('')
  $lines.Add('- Seed and database integration operations are gated on the sanitized connection check; integration tests additionally require a separate URI and replica-set transaction/isolation preflight.')
  $lines.Add('- Seed writes are limited to the exact synthetic fixture keys; existing IDs and endorsement counts are preserved by the seed upsert.')
  $lines.Add('- Synthetic video files are demonstration media and are not esports evidence.')
  $lines.Add('- Services already healthy on ports 4000/5173 are reused. Unexpected listeners are reported by PID/process name and never terminated.')
  $lines.Add('- Newly started backend/preview processes use explicit workspace working directories and bounded HTTP readiness checks; startup logs are reduced to safe marker categories.')
  $lines.Add('- Browser autoplay/media decoding is reported separately and is skipped unless a browser automation runtime is installed.')
  $lines.Add('')
  $null = New-Item -ItemType Directory -Force -Path (Split-Path -Parent $reportPath)
  [IO.File]::WriteAllLines($reportPath, $lines, [Text.UTF8Encoding]::new($false))
}

function Add-AuditFailures {
  if ($failures.Count -eq 0) { return }
  $entry = [Collections.Generic.List[string]]::new()
  $entry.Add(''); $entry.Add('## Local automation run — ' + (Get-Date).ToString('yyyy-MM-dd HH:mm:ss zzz'))
  $entry.Add('')
  $entry.Add('Actual failures and blocked checks from `scripts/finish-homework-1.ps1` (sanitized):')
  foreach ($failure in $failures) { $entry.Add('- ' + $failure) }
  $entry.Add('')
  [IO.File]::AppendAllLines($auditPath, $entry, [Text.UTF8Encoding]::new($false))
}

try {
  Write-Host 'Homework 1 local verification starting. Sensitive configuration is not displayed.'

  $node = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $node) { $node = Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1 }
  if ($node) { $nodePath = $node.Source }
  $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $npm) { $npm = Get-Command npm -ErrorAction SilentlyContinue | Select-Object -First 1 }
  if ($nodePath -and $npm -and (Test-Path -LiteralPath (Join-Path (Split-Path -Parent $npm.Source) 'node_modules\npm\bin\npm-cli.js'))) {
    $npmCli = Join-Path (Split-Path -Parent $npm.Source) 'node_modules\npm\bin\npm-cli.js'
  }
  if ($nodePath -and $npmCli) { Add-Check 'Node and npm discovery' 'PASS' 'Node and npm CLI located.' }
  else { Add-Check 'Node and npm discovery' 'BLOCKED' 'Node or npm CLI could not be located; npm-based checks are unavailable.' }

  if ($SelfTest) {
    if (-not $nodePath) { Add-Check 'PowerShell native argument self-test' 'BLOCKED' 'Node is required for the safe argument round-trip test.' }
    else {
      if ($npmCli) {
        $npmVersionResult = Invoke-Native 'npm CLI self-test' $nodePath @($npmCli,'--version') 15
        if ($npmVersionResult.ExitCode -eq 0 -and $npmVersionResult.StdOut.Trim() -match '^\d+\.\d+') { Add-Check 'npm CLI execution self-test' 'PASS' 'npm CLI executed through Node without shell argument ambiguity.' }
        else { Add-Check 'npm CLI execution self-test' 'FAIL' 'npm CLI did not return a version.' }
      } else { Add-Check 'npm CLI execution self-test' 'BLOCKED' 'npm CLI path was not found.' }
      $echoFile = Join-Path $tempRoot 'echo-arguments.cjs'
      [IO.File]::WriteAllText($echoFile, "process.stdout.write(JSON.stringify(process.argv.slice(2)))", [Text.UTF8Encoding]::new($false))
      $syntheticArgs = @('plain','value with spaces','quote"inside','slash\tail','Host','HOME','MONGODB_URI=synthetic-only')
      $echoResult = Invoke-Native 'Synthetic native argument test' $nodePath (@($echoFile) + $syntheticArgs) 15
      $expectedArgs = ConvertTo-Json -InputObject $syntheticArgs -Compress -Depth 5
      $argumentTestPassed = ($echoResult.ExitCode -eq 0 -and $echoResult.StdOut -ceq $expectedArgs)
      if ($argumentTestPassed) { Add-Check 'PowerShell native argument self-test' 'PASS' 'Spaces, quotes, backslashes and reserved-name-like synthetic tokens round-tripped.' }
      else { Add-Check 'PowerShell native argument self-test' 'FAIL' 'Safe synthetic argument round-trip failed.' }

      $reservedAssignment = [regex]::Match((Get-Content -LiteralPath $PSCommandPath -Raw), '(?im)^\s*\$(Host|Input|Matches|PID|HOME|Error|Profile|PSVersionTable|args)\s*=')
      if (-not $reservedAssignment.Success) { Add-Check 'PowerShell reserved-variable review' 'PASS' 'No assignments use common read-only/automatic PowerShell variable names.' }
      else { Add-Check 'PowerShell reserved-variable review' 'FAIL' 'A custom assignment conflicts with a reserved PowerShell variable name.' }

      $uriTestFile = Join-Path $tempRoot 'synthetic-uri-test.cjs'
      $uriTestCode = @'
const dotenv = require(process.argv[2] + '/node_modules/dotenv');
const fs = require('node:fs');
const parsed = dotenv.parse(fs.readFileSync(process.argv[3]));
const u = new URL(parsed.MONGODB_URI);
const applicationDb = u.pathname.slice(1);
u.pathname = '/lab5_integration_test_synthetic';
const result = {isolated:u.pathname.slice(1) !== applicationDb, testName:/^lab5_integration_test_/.test(u.pathname.slice(1)), authSource:u.searchParams.get('authSource') === 'admin', options:u.searchParams.get('retryWrites') === 'true', encodedPassword:u.password === 'synthetic%40password'};
process.stdout.write(JSON.stringify(result));
'@
      [IO.File]::WriteAllText($uriTestFile, $uriTestCode, [Text.UTF8Encoding]::new($false))
      $syntheticEnvPath = Join-Path $tempRoot 'synthetic-backend.env'
      [IO.File]::WriteAllText($syntheticEnvPath, 'MONGODB_URI=mongodb+srv://synthetic-user:synthetic%40password@cluster.invalid/application_db?authSource=admin&retryWrites=true', [Text.UTF8Encoding]::new($false))
      $uriResult = Invoke-Native 'Synthetic URI isolation self-test' $nodePath @($uriTestFile,$workspace,$syntheticEnvPath) 15
      $uriTestPassed = $false
      if ($uriResult.ExitCode -eq 0) {
        try { $uriFacts = $uriResult.StdOut | ConvertFrom-Json -ErrorAction Stop; $uriTestPassed = ($uriFacts.isolated -and $uriFacts.testName -and $uriFacts.authSource -and $uriFacts.options -and $uriFacts.encodedPassword) }
        catch { $uriTestPassed = $false }
      }
      if ($uriTestPassed) { Add-Check 'Synthetic URI isolation self-test' 'PASS' 'Test database replacement preserved synthetic authSource/options and encoded credentials in memory.' }
      else { Add-Check 'Synthetic URI isolation self-test' 'FAIL' 'Synthetic URI transformation did not preserve required structure.' }

      $syntheticAudit = '{"vulnerabilities":{"mongodb":{"fixAvailable":false}}}' | ConvertFrom-Json
      $syntheticMongoAudit = $syntheticAudit.vulnerabilities.PSObject.Properties['mongodb'].Value
      if ($syntheticMongoAudit -and [string]$syntheticMongoAudit.fixAvailable -eq 'False') { Add-Check 'Synthetic audit summary self-test' 'PASS' 'npm fixAvailable=false is rendered as unresolved.' }
      else { Add-Check 'Synthetic audit summary self-test' 'FAIL' 'Synthetic unresolved-fix state was not recognized.' }
    }
    if ($failures.Count -eq 0) { Write-Host 'SELF-TEST PASS'; exit 0 } else { Write-Host 'SELF-TEST FAIL'; exit 1 }
  }

  $ffmpegPath = Find-Executable 'ffmpeg' 'ffmpeg.exe'
  $ffprobePath = Find-Executable 'ffprobe' 'ffprobe.exe'
  if ($ffmpegPath -and $ffprobePath) {
    $ffmpegVersion = Invoke-Native 'FFmpeg version' $ffmpegPath @('-version') 20
    $ffprobeVersion = Invoke-Native 'FFprobe version' $ffprobePath @('-version') 20
    if ($ffmpegVersion.ExitCode -eq 0 -and $ffprobeVersion.ExitCode -eq 0) { Add-Check 'FFmpeg/FFprobe discovery' 'PASS' 'Both executables launched successfully.' }
    else { $ffmpegPath = $null; $ffprobePath = $null; Add-Check 'FFmpeg/FFprobe discovery' 'FAIL' 'One or both media tools failed to launch.' }
  } else { Add-Check 'FFmpeg/FFprobe discovery' 'BLOCKED' 'FFmpeg or FFprobe was not found in PATH or common local install folders.' }

  if ($ffprobePath) {
    $mediaValid = $true
    foreach ($videoName in $videoNames) {
      $videoPath = Join-Path $videoDir $videoName
      $facts = Get-VideoFacts $videoPath
      if (Test-VideoFacts $facts) {
        Add-Check "Video $videoName" 'PASS' ("H.264, {0}x{1}, {2}, {3} fps, {4} frames, {5:N2}s, {6} bytes." -f $facts.Width,$facts.Height,$facts.PixelFormat,$facts.FrameRate,$facts.Frames,$facts.Duration,$facts.Bytes)
      } else {
        $mediaValid = $false
        Write-Host ("[REGENERATE] {0}: missing or fails FFprobe checks; testing only this invalid video for regeneration." -f $videoName)
      }
    }
    if (-not $mediaValid -and $ffmpegPath) {
      $generator = Join-Path $PSScriptRoot 'generate-synthetic-videos.ps1'
      if (Test-Path -LiteralPath $generator -PathType Leaf) {
        $originalProcessPath = $env:PATH
        try {
          # The generator's own discovery checks PATH/Winget. Make automatically
          # located tools visible only to this process, then restore PATH below.
          $toolDirs = @((Split-Path -Parent $ffmpegPath),(Split-Path -Parent $ffprobePath)) | Select-Object -Unique
          $env:PATH = (($toolDirs -join ';') + ';' + $originalProcessPath)
          Write-Host 'Regenerating only missing/invalid synthetic videos using the existing generator...'
          & $generator -ErrorAction Stop | Out-Host
          $mediaValid = $true
          foreach ($videoName in $videoNames) {
            $facts = Get-VideoFacts (Join-Path $videoDir $videoName)
            if (-not (Test-VideoFacts $facts)) { $mediaValid = $false; Add-Check "Regenerated video $videoName" 'FAIL' 'Generated file did not pass FFprobe requirements.' }
            else { Add-Check "Regenerated video $videoName" 'PASS' ("Verified H.264 720x1280 yuv420p 60fps/600 frames, {0:N2}s, {1} bytes." -f $facts.Duration,$facts.Bytes) }
          }
        } catch { $mediaValid = $false; Add-Check 'Synthetic video regeneration' 'FAIL' 'Generator failed; its raw error output was suppressed from the report.' }
        finally { $env:PATH = $originalProcessPath }
      } else { Add-Check 'Synthetic video regeneration' 'BLOCKED' 'Existing video generator script is missing.' }
    }
    $mediaReady = $mediaValid
    if ($mediaReady) { Add-Check 'Synthetic video verification' 'PASS' 'All three required videos passed.' }
    else { Add-Check 'Synthetic video verification' 'FAIL' 'One or more required videos remain invalid.' }
  } else { Add-Check 'Synthetic video verification' 'BLOCKED' 'FFprobe unavailable; media validation and any media-dependent seeding are skipped.' }

  if ($nodePath -and $npmCli) {
    $diagnostic = Invoke-Native 'MongoDB diagnostic' $nodePath @($npmCli,'--cache',$npmCache,'run','diagnose-db','--workspace','backend') 45
    if ($diagnostic.ExitCode -eq 0 -and $diagnostic.StdOut -match 'category=connected code=0') {
      $databaseReady = $true
      Add-Check 'MongoDB connectivity' 'PASS' 'Sanitized diagnostic returned category=connected code=0.'
    } else {
      $diagnosticText = $diagnostic.StdOut + "`n" + $diagnostic.StdErr
      $safeLine = @($diagnosticText -split "`r?`n" | Where-Object { $_ -match '^category=[a-z-]+ code=[A-Z0-9_-]+' } | Select-Object -Last 1)
      if ($safeLine.Count -gt 0) { Add-Check 'MongoDB connectivity' 'FAIL' ("Sanitized diagnostic returned {0}. Database-dependent operations skipped." -f $safeLine[0]) }
      else { Add-Check 'MongoDB connectivity' 'FAIL' 'Diagnostic failed or timed out without a safe category; database-dependent operations skipped.' }
    }
    if ($mediaReady -and $databaseReady) {
      $seed = Invoke-Native 'Development seed' $nodePath @($npmCli,'--cache',$npmCache,'run','seed','--workspace','backend') 90
      if ($seed.ExitCode -eq 0) { $seedSucceeded = $true; Add-Check 'Synthetic development seed' 'PASS' 'Seed command completed; exact synthetic keys only, existing IDs/counts preserved.' }
      else { Add-Check 'Synthetic development seed' 'FAIL' 'Seed command failed; raw output suppressed. No delete/reset command is used by the seed script.' }
    } else { Add-Check 'Synthetic development seed' 'SKIPPED' 'Requires both validated videos and successful MongoDB diagnostic.' }

    if ($databaseReady) {
      # Derive a distinct database URI in a child process. URI and credentials
      # remain only in memory and are never logged or included in the report.
      $deriveCode = @'
const dotenv = require(process.argv[2] + '/node_modules/dotenv');
const path = require('node:path');
const envPath = path.join(process.argv[3], '.env');
dotenv.config({path:envPath});
const raw = process.env.MONGODB_URI;
if (!raw) process.exit(31);
let uri;
try { uri = new URL(raw); } catch { process.exit(32); }
const appDb = uri.pathname.replace(/^\//, '').split('/')[0];
const name = 'lab5_integration_test_' + Date.now().toString(36) + '_' + require('node:crypto').randomBytes(3).toString('hex');
if (!appDb || !name || name === appDb) process.exit(33);
uri.pathname = '/' + name;
if (uri.pathname.replace(/^\//, '').split('/')[0] === appDb) process.exit(34);
process.stdout.write(uri.toString());
'@
      $deriveFile = Join-Path $tempRoot 'derive-test-uri.cjs'
      [IO.File]::WriteAllText($deriveFile, $deriveCode, [Text.UTF8Encoding]::new($false))
      # npm workspaces hoist dotenv/Mongoose under the workspace root. Pass
      # that root for module lookup and backendDir separately for dotenv.
      $derive = Invoke-Native 'Isolated test database URI derivation' $nodePath @($deriveFile,$workspace,$backendDir) 15
      if ($derive.ExitCode -eq 0 -and $derive.StdOut.Trim()) {
        $testUri = $derive.StdOut.Trim()
        $testDbName = ''
        try { $testDbName = ([uri]$testUri).AbsolutePath.Trim('/') } catch { }
        if ($testDbName -match '(^|[-_])(test|testing)([-_]|$)' -and $testDbName -notmatch 'prod|production|live|main|application') {
          $preflightCode = @'
const mongoose = require(process.argv[2] + '/node_modules/mongoose');
(async () => {
 let code = 'unknown';
 try {
  const uri = process.env.MONGODB_TEST_URI;
  if (!uri) throw Object.assign(new Error(), {code:'TEST_URI_MISSING'});
  await mongoose.connect(uri, {serverSelectionTimeoutMS:8000, connectTimeoutMS:8000});
  const hello = await mongoose.connection.db.admin().command({hello:1});
  if (!hello.setName || !hello.logicalSessionTimeoutMinutes) throw Object.assign(new Error(), {code:'TRANSACTIONS_UNAVAILABLE'});
  const collectionName = 'hw1_preflight_' + require('node:crypto').randomBytes(8).toString('hex');
  const collection = mongoose.connection.db.collection(collectionName);
  const session = await mongoose.startSession();
  const marker = require('node:crypto').randomBytes(16).toString('hex');
  try {
   session.startTransaction();
   await collection.insertOne({_id:marker, synthetic:true}, {session});
   await session.abortTransaction();
  } finally { await session.endSession(); }
  const remaining = await collection.countDocuments({_id:marker});
  if (remaining !== 0) throw Object.assign(new Error(), {code:'TRANSACTION_ROLLBACK_FAILED'});
  await mongoose.connection.db.dropCollection(collectionName).catch(()=>{});
  process.stdout.write('category=test-db-preflight code=isolated_transaction_ok');
 } catch (error) {
  if (error && Number.isInteger(error.code)) code = String(error.code);
  else if (error && typeof error.code === 'string') code = error.code.replace(/[^A-Za-z0-9_-]/g,'').slice(0,48) || 'unknown';
  else if (error && error.name === 'MongoServerSelectionError') code = 'SERVER_SELECTION';
  else if (error && error.name === 'MongoServerError') code = 'SERVER_REJECTED';
  process.stderr.write('category=test-db-preflight code=' + code);
  process.exitCode = 1;
 } finally { await mongoose.disconnect().catch(()=>{}); }
})();
'@
          $preflightFile = Join-Path $tempRoot 'test-db-preflight.cjs'
          [IO.File]::WriteAllText($preflightFile, $preflightCode, [Text.UTF8Encoding]::new($false))
          $preflight = Invoke-Native 'Isolated MongoDB test database preflight' $nodePath @($preflightFile,$workspace) 25 $workspace @{ MONGODB_TEST_URI = $testUri }
          if ($preflight.ExitCode -eq 0 -and $preflight.StdOut -match 'category=test-db-preflight code=isolated_transaction_ok') {
            Add-Check 'MongoDB test database isolation/permissions' 'PASS' 'A distinct test database accepted an isolated transaction and rollback.'
            $vitestCli = Join-Path $workspace 'node_modules\vitest\vitest.mjs'
            if (Test-Path -LiteralPath $vitestCli -PathType Leaf) {
              $integration = Invoke-Native 'MongoDB integration tests' $nodePath @($vitestCli,'run','src/__tests__/mongodb.integration.test.ts') 120 $backendDir @{ MONGODB_TEST_URI = $testUri }
              if ($integration.ExitCode -eq 0) { Add-Check 'MongoDB integration tests' 'PASS' 'Isolated MongoDB integration test file passed.' }
              else { Add-Check 'MongoDB integration tests' 'FAIL' 'Isolated integration tests failed; raw output suppressed.' }
            } else { Add-Check 'MongoDB integration tests' 'BLOCKED' 'Vitest executable was not found in local dependencies.' }
          } else {
            $preflightText = $preflight.StdOut + "`n" + $preflight.StdErr
            $preflightSafe = @($preflightText -split "`r?`n" | Where-Object { $_ -match '^category=test-db-preflight code=[A-Za-z0-9_-]+' } | Select-Object -Last 1)
            if ($preflightSafe.Count -gt 0) { Add-Check 'MongoDB test database isolation/permissions' 'BLOCKED' ("{0}; integration tests skipped." -f $preflightSafe[0]) }
            else { Add-Check 'MongoDB test database isolation/permissions' 'BLOCKED' 'Preflight failed/timed out; integration tests skipped.' }
          }
        } else { Add-Check 'MongoDB test database isolation' 'BLOCKED' 'Derived database name did not meet test-only isolation rules.' }
      } else { Add-Check 'MongoDB test database isolation' 'BLOCKED' 'Could not derive a separate test URI from backend environment configuration.' }
    } else { Add-Check 'MongoDB test database isolation' 'SKIPPED' 'MongoDB connectivity failed; no integration database operation was attempted.' }

    # Keep arbitrary shell-provided test URIs out of the unit suite. The only
    # database integration run is the isolated URI passed after preflight above.
    $unit = Invoke-Native 'Unit tests' $nodePath @($npmCli,'--cache',$npmCache,'test') 180 $workspace @{ MONGODB_TEST_URI = '' }
    if ($unit.ExitCode -eq 0) { Add-Check 'Frontend and backend unit tests' 'PASS' 'Root test command passed.' }
    else { Add-Check 'Frontend and backend unit tests' 'FAIL' 'Root test command failed; raw output suppressed.' }

    $typecheck = Invoke-Native 'TypeScript checks' $nodePath @($npmCli,'--cache',$npmCache,'run','typecheck') 180
    if ($typecheck.ExitCode -eq 0) { Add-Check 'TypeScript checks' 'PASS' 'Root typecheck command passed.' }
    else { Add-Check 'TypeScript checks' 'FAIL' 'Root typecheck command failed; raw output suppressed.' }

    $build = Invoke-Native 'Production builds' $nodePath @($npmCli,'--cache',$npmCache,'run','build') 240
    if ($build.ExitCode -eq 0) { Add-Check 'Frontend and backend production builds' 'PASS' 'Root production build command passed.' }
    else { Add-Check 'Frontend and backend production builds' 'FAIL' 'Root build command failed; raw output suppressed.' }

    $audit = Invoke-Native 'npm audit' $nodePath @($npmCli,'--cache',$npmCache,'audit','--json') 90
    if ($audit.StdOut) {
      try {
        $auditData = $audit.StdOut | ConvertFrom-Json -ErrorAction Stop
        $counts = $auditData.metadata.vulnerabilities
        $total = [int]$counts.total
        if ($total -eq 0) { Add-Check 'npm audit' 'PASS' 'No vulnerabilities reported.' }
        else {
          $findingNames = @($auditData.vulnerabilities.PSObject.Properties | ForEach-Object { '{0}:{1}' -f $_.Name,$_.Value.severity })
          $findingSummary = if ($findingNames.Count -gt 0) { ' Packages: ' + ($findingNames -join ', ') + '.' } else { '' }
          $advisoryDetails = [Collections.Generic.List[string]]::new()
          foreach ($vulnerabilityProperty in $auditData.vulnerabilities.PSObject.Properties) {
            foreach ($advisory in @($vulnerabilityProperty.Value.via)) {
              if ($advisory -isnot [string] -and $advisory.url -match '^https://github\.com/advisories/(GHSA-[a-z0-9-]+)$') {
                $advisoryDetails.Add(("{0}:{1} range={2}" -f $Matches[1],$advisory.severity,$advisory.range))
              }
            }
          }
          $advisorySummary = if ($advisoryDetails.Count -gt 0) { ' Advisory IDs/ranges: ' + (($advisoryDetails | Select-Object -Unique) -join '; ') + '.' } else { '' }
          $dependencySummary = ''
          try {
            $versionHelper = Join-Path $tempRoot 'dependency-versions.cjs'
            $versionCode = "const p=require('node:path');const l=require(p.join(process.argv[2],'package-lock.json'));const x=l.packages;process.stdout.write(JSON.stringify({mongodb:x['node_modules/mongodb']?.version,mongoose:x['node_modules/mongoose']?.version,mongooseMongoRange:x['node_modules/mongoose']?.dependencies?.mongodb,express:x['node_modules/express']?.version}));"
            [IO.File]::WriteAllText($versionHelper,$versionCode,[Text.UTF8Encoding]::new($false))
            $versionResult = Invoke-Native 'Dependency lock inspection' $nodePath @($versionHelper,$workspace) 15
            if ($versionResult.ExitCode -eq 0) {
              $versionInfo = $versionResult.StdOut | ConvertFrom-Json -ErrorAction Stop
              if ($versionInfo.mongodb -and $versionInfo.mongoose -and $versionInfo.express) { $dependencySummary = (" Installed tree: mongodb {0}, mongoose {1} (mongodb range {2}), express {3}." -f $versionInfo.mongodb,$versionInfo.mongoose,$versionInfo.mongooseMongoRange,$versionInfo.express) }
            }
          } catch { }
          $mongoAuditEntry = $auditData.vulnerabilities.PSObject.Properties['mongodb'].Value
          $fixSummary = ''
          if ($mongoAuditEntry -and $mongoAuditEntry.PSObject.Properties.Name -contains 'fixAvailable') {
            if ([string]$mongoAuditEntry.fixAvailable -eq 'False') { $fixSummary = ' npm reports fixAvailable=false for the locked tree.' }
            elseif ([string]$mongoAuditEntry.fixAvailable -eq 'True') { $fixSummary = ' npm reports a compatible automatic fix is available.' }
          }
          Add-Check 'npm audit' 'FAIL' (("{0} finding(s): {1} critical, {2} high, {3} moderate, {4} low." -f $total,[int]$counts.critical,[int]$counts.high,[int]$counts.moderate,[int]$counts.low) + $findingSummary + $dependencySummary + $advisorySummary + $fixSummary)
        }
      } catch { Add-Check 'npm audit' 'BLOCKED' 'Audit returned output that could not be parsed as npm audit JSON.' }
    } else { Add-Check 'npm audit' 'BLOCKED' 'Audit produced no parseable report; command may have timed out.' }
  } else {
    foreach ($name in @('MongoDB connectivity','Synthetic development seed','MongoDB test database isolation','Frontend and backend unit tests','TypeScript checks','Frontend and backend production builds','npm audit')) { Add-Check $name 'BLOCKED' 'Node/npm CLI unavailable.' }
  }

  # Start/reuse only our expected local services. A listener is never killed;
  # healthy matching services are reused, and unexpected port owners are left
  # untouched and reported as conflicts.
  $buildCheck = @($checks | Where-Object Name -eq 'Frontend and backend production builds' | Select-Object -Last 1)
  if ($nodePath -and $npmCli -and $buildCheck.Count -gt 0 -and $buildCheck[0].Status -eq 'PASS') {
    $backendLog = Join-Path $tempRoot 'backend.log'
    $frontendLog = Join-Path $tempRoot 'frontend.log'
    $backendListener = Get-PortListener 4000
    $frontendListener = Get-PortListener 5173
    $health = Get-HealthyApi
    $front = Get-HealthyFrontend

    if ($health) {
      $owner = if ($backendListener) { "PID $($backendListener.Pid) ($($backendListener.ProcessName))" } else { 'listener PID unavailable' }
      Add-Check 'Backend port 4000' 'PASS' ("Matching API already healthy on port 4000 ({0}); reused without stopping it." -f $owner)
    } elseif ($backendListener) {
      Add-Check 'Backend port 4000' 'BLOCKED' ("Port is held by PID {0} ({1}); it did not return this project's health signature, so it was left untouched." -f $backendListener.Pid,$backendListener.ProcessName)
    } else {
      $backendBootstrap = Join-Path $tempRoot 'start-backend.cjs'
      $bootstrapCode = @'
const { pathToFileURL } = require('node:url');
const path = require('node:path');
process.env.PORT = '4000';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
process.chdir(process.argv[2]);
import(pathToFileURL(path.join(process.argv[2], 'dist', 'server.js')).href).catch(() => { process.exitCode = 1; });
'@
      [IO.File]::WriteAllText($backendBootstrap, $bootstrapCode, [Text.UTF8Encoding]::new($false))
      try {
        $backendProcess = Start-Process -FilePath $nodePath -ArgumentList @((Quote-WindowsArgument $backendBootstrap),(Quote-WindowsArgument $backendDir)) -WorkingDirectory $backendDir -PassThru -WindowStyle Hidden -RedirectStandardOutput $backendLog -RedirectStandardError ($backendLog + '.err')
        $backendDeadline = [DateTime]::UtcNow.AddSeconds(25)
        while ([DateTime]::UtcNow -lt $backendDeadline) {
          $health = Get-HealthyApi
          if ($health) { break }
          if ($backendProcess.HasExited) { break }
          Start-Sleep -Milliseconds 500
        }
        if ($health -and -not $backendProcess.HasExited) { Add-Check 'Backend startup' 'PASS' ("PID {0}, exit=running, cwd=backend; startup log={1}." -f $backendProcess.Id,(Get-StartupLogCategory $backendLog 'backend')) }
        elseif ($health -and $backendProcess.HasExited) { Add-Check 'Backend process startup' 'FAIL' ("PID {0} exited with code {1} while a matching API answered on the port; startup log={2}." -f $backendProcess.Id,$backendProcess.ExitCode,(Get-StartupLogCategory $backendLog 'backend')); Add-Check 'Backend port 4000' 'PASS' 'A matching pre-existing/racing API answered; the exited child was not treated as its owner.' }
          elseif ($backendProcess.HasExited) { $backendProcess.Refresh(); Add-Check 'Backend startup' 'FAIL' ("PID {0} exited with code {1}; startup log={2}." -f $backendProcess.Id,$backendProcess.ExitCode,(Get-StartupLogCategory $backendLog 'backend')) }
        else { Add-Check 'Backend startup' 'FAIL' ("PID {0} did not become healthy within 25 seconds; startup log={1}." -f $backendProcess.Id,(Get-StartupLogCategory $backendLog 'backend')) }
      } catch { Add-Check 'Backend startup' 'FAIL' 'Backend process could not be launched; sanitized startup details are unavailable.' }
    }

    if ($front) {
      $owner = if ($frontendListener) { "PID $($frontendListener.Pid) ($($frontendListener.ProcessName))" } else { 'listener PID unavailable' }
      Add-Check 'Frontend port 5173' 'PASS' ("Matching frontend already healthy on port 5173 ({0}); reused without stopping it." -f $owner)
    } elseif ($frontendListener) {
      Add-Check 'Frontend port 5173' 'BLOCKED' ("Port is held by PID {0} ({1}); it did not serve this project's page signature, so it was left untouched." -f $frontendListener.Pid,$frontendListener.ProcessName)
    } else {
      # frontend/package.json has no preview npm script. Invoke Vite's local
      # preview CLI directly from frontend/ so it serves frontend/dist.
      $viteCli = Join-Path $workspace 'node_modules\vite\bin\vite.js'
      if (-not (Test-Path -LiteralPath $viteCli -PathType Leaf)) {
        Add-Check 'Frontend startup' 'BLOCKED' 'Local Vite CLI was not found.'
      } else {
        try {
          $frontendProcess = Start-Process -FilePath $nodePath -ArgumentList @((Quote-WindowsArgument $viteCli),'preview','--configLoader','runner','--host','0.0.0.0','--port','5173','--strictPort') -WorkingDirectory $frontendDir -PassThru -WindowStyle Hidden -RedirectStandardOutput $frontendLog -RedirectStandardError ($frontendLog + '.err')
          $frontendDeadline = [DateTime]::UtcNow.AddSeconds(25)
          while ([DateTime]::UtcNow -lt $frontendDeadline) {
            $front = Get-HealthyFrontend
            if ($front) { break }
            if ($frontendProcess.HasExited) { break }
            Start-Sleep -Milliseconds 500
          }
          if ($front -and -not $frontendProcess.HasExited) { Add-Check 'Frontend startup' 'PASS' ("PID {0}, exit=running, cwd=frontend; command=Vite preview; startup log={1}." -f $frontendProcess.Id,(Get-StartupLogCategory $frontendLog 'frontend')) }
          elseif ($front -and $frontendProcess.HasExited) { Add-Check 'Frontend process startup' 'FAIL' ("PID {0} exited with code {1} while a matching frontend answered on the port; startup log={2}." -f $frontendProcess.Id,$frontendProcess.ExitCode,(Get-StartupLogCategory $frontendLog 'frontend')); Add-Check 'Frontend port 5173' 'PASS' 'A matching pre-existing/racing frontend answered; the exited child was not treated as its owner.' }
          elseif ($frontendProcess.HasExited) { $frontendProcess.Refresh(); Add-Check 'Frontend startup' 'FAIL' ("PID {0} exited with code {1}; startup log={2}." -f $frontendProcess.Id,$frontendProcess.ExitCode,(Get-StartupLogCategory $frontendLog 'frontend')) }
          else { Add-Check 'Frontend startup' 'FAIL' ("PID {0} did not become ready within 25 seconds; startup log={1}." -f $frontendProcess.Id,(Get-StartupLogCategory $frontendLog 'frontend')) }
        } catch { Add-Check 'Frontend startup' 'FAIL' 'Vite preview process could not be launched; sanitized startup details are unavailable.' }
      }
    }

    if ($health) { Add-Check 'GET /api/health' 'PASS' 'API returned the expected service signature and status=ok.' }
    else { Add-Check 'GET /api/health' 'FAIL' 'No matching API became healthy within the bounded readiness check.' }
    $reels = $null
    try { $reels = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/v2/reels?limit=1' -TimeoutSec 8 } catch { }
    if ($reels -and $null -ne $reels.items) { Add-Check 'GET /api/v2/reels' 'PASS' ("Reels endpoint returned a valid page with {0} item(s)." -f $reels.items.Count) }
    elseif (-not $databaseReady) { Add-Check 'GET /api/v2/reels' 'BLOCKED' 'Database connectivity failed; endpoint cannot return database-backed reels.' }
    else { Add-Check 'GET /api/v2/reels' 'FAIL' 'Reels endpoint did not return a valid page.' }

    if ($front) { Add-Check 'Frontend preview' 'PASS' 'The expected application HTML/title returned HTTP 200 from port 5173.' }
    else { Add-Check 'Frontend preview' 'FAIL' 'Expected frontend page did not become ready.' }
    foreach ($videoName in $videoNames) {
      try {
        $videoUrl = "http://127.0.0.1:5173/videos/$videoName"
        $request = [System.Net.HttpWebRequest]::Create($videoUrl)
        $request.Method = 'GET'; $request.AddRange(0,1); $request.Timeout = 10000; $request.ReadWriteTimeout = 5000
        $videoResponse = $request.GetResponse()
        try {
          $videoType = [string]$videoResponse.ContentType
          $contentRange = [string]$videoResponse.Headers['Content-Range']
          $responseLength = [long]$videoResponse.ContentLength
          $stream = $videoResponse.GetResponseStream()
          $firstBytes = New-Object byte[] 2
          $bytesRead = $stream.Read($firstBytes,0,2)
        } finally { $videoResponse.Close() }
        $expectedBytes = [long](Get-Item -LiteralPath (Join-Path $videoDir $videoName)).Length
        $rangeTotal = [long]0
        $hasValidRange = $contentRange -match '^bytes 0-1/(\d+)$'
        if ($hasValidRange) { [void][long]::TryParse($Matches[1],[ref]$rangeTotal) }
        $rangeResponse = ($videoResponse.StatusCode -eq 206 -and $hasValidRange -and $rangeTotal -eq $expectedBytes -and $responseLength -ge 2 -and $bytesRead -gt 0)
        $fullResponse = ($videoResponse.StatusCode -eq 200 -and $responseLength -eq $expectedBytes -and $bytesRead -gt 0)
        if (($rangeResponse -or $fullResponse) -and $videoType -match '^video/mp4') {
          $size = if ($rangeResponse) { "bytes 0-1/{0}; expected-file-bytes={1}; read={2}" -f $rangeTotal,$expectedBytes,$bytesRead } else { "full-response-bytes={0}; read={1}" -f $responseLength,$bytesRead }
          Add-Check "Video URL $videoName" 'PASS' ("HTTP {0}, Content-Type={1}, range/length={2}." -f $videoResponse.StatusCode,$videoType,$size)
        } else { Add-Check "Video URL $videoName" 'FAIL' ("Unexpected HTTP/content headers: status={0}, type={1}." -f $videoResponse.StatusCode,$videoType) }
      } catch { Add-Check "Video URL $videoName" 'FAIL' 'Video URL request failed or returned no readable media bytes.' }
    }
    if ($front) {
      try { Start-Process 'http://localhost:5173' | Out-Null; $openedBrowser = $true; Add-Check 'Open browser' 'PASS' 'Default browser was asked to open the verified local frontend.' }
      catch { Add-Check 'Open browser' 'BLOCKED' 'Could not launch the default browser from this session.' }
    } else { Add-Check 'Open browser' 'SKIPPED' 'Frontend did not start successfully.' }
    $browserAutomationAvailable = (Test-Path (Join-Path $workspace 'node_modules\playwright')) -or (Test-Path (Join-Path $workspace 'node_modules\@playwright\test')) -or (Test-Path (Join-Path $workspace 'node_modules\puppeteer'))
    if ($front -and $browserAutomationAvailable) { Add-Check 'Browser video playback' 'SKIPPED' 'Browser automation package exists, but a browser playback assertion has not been configured.' }
    elseif ($front) { Add-Check 'Browser video playback' 'SKIPPED' 'No Playwright/Puppeteer browser automation runtime is installed; HTTP media bytes and Content-Type were verified.' }
    else { Add-Check 'Browser video playback' 'SKIPPED' 'Frontend did not become ready.' }
  } else {
    foreach ($name in @('Application startup','GET /api/health','GET /api/v2/reels','Frontend preview','Video URLs','Open browser','Browser video playback')) { Add-Check $name 'SKIPPED' 'Production builds did not pass or runtime prerequisites were unavailable.' }
  }

  Write-Report
  Add-AuditFailures
  Write-Host "Sanitized verification report: $reportPath"
  Write-Host 'Final summary:'
  foreach ($status in @('PASS','FAIL','SKIPPED','BLOCKED')) {
    $items = @($checks | Where-Object Status -eq $status)
    Write-Host ("  {0}: {1}" -f $status, $items.Count)
  }
  if ($failures.Count -gt 0) { Write-Host "Actual failures/blocks appended to $auditPath" }
} catch {
  $safeLineNumber = [int]$_.InvocationInfo.ScriptLineNumber
  $safeExceptionType = $_.Exception.GetType().Name
  Add-Check 'Automation script' 'FAIL' ("Unexpected {0} at script line {1}; message and native output were suppressed." -f $safeExceptionType,$safeLineNumber)
  if ($SelfTest) { Write-Host ("Safe self-test diagnostic: exception={0}, line={1}, detail={2}." -f $safeExceptionType,$safeLineNumber,$_.Exception.InnerException.Message) }
  try { Write-Report; Add-AuditFailures } catch { }
} finally {
  # Services intentionally remain running after a successful verification so
  # the browser opened above continues to work. Keep their redirected logs.
  $servicesRemainRunning = ($null -ne $backendProcess -or $null -ne $frontendProcess)
  if (-not $servicesRemainRunning -and (Test-Path -LiteralPath $tempRoot)) {
    Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
  foreach ($process in @($backendProcess,$frontendProcess)) { if ($process) { $process.Dispose() } }
}
if ($failures.Count -gt 0) { exit 1 }
exit 0
