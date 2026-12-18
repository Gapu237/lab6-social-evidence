$ErrorActionPreference = 'Stop'
$workspace = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputDir = Join-Path $workspace 'frontend\public\videos'
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

Write-Host '[1/4] Locating FFmpeg and FFprobe...'
$ffmpegCommand = Get-Command ffmpeg -ErrorAction SilentlyContinue
$ffprobeCommand = Get-Command ffprobe -ErrorAction SilentlyContinue
if (-not $ffmpegCommand -or -not $ffprobeCommand) {
  $wingetPackages = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
  $installRoot = Join-Path $wingetPackages 'Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe'
  if (-not (Test-Path -LiteralPath $installRoot)) { throw 'FFmpeg/FFprobe not found in PATH or the known Winget Gyan.FFmpeg package folder.' }
  $ffmpegPath = Get-ChildItem -LiteralPath $installRoot -Filter ffmpeg.exe -File -Recurse | Select-Object -First 1 -ExpandProperty FullName
  $ffprobePath = Get-ChildItem -LiteralPath $installRoot -Filter ffprobe.exe -File -Recurse | Select-Object -First 1 -ExpandProperty FullName
} else {
  $ffmpegPath = $ffmpegCommand.Source
  $ffprobePath = $ffprobeCommand.Source
}
if (-not $ffmpegPath -or -not $ffprobePath) { throw 'Could not locate both FFmpeg and FFprobe.' }
Write-Host '[2/4] Executable discovery complete.'

function Get-ValidatedVideo([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path) -or (Get-Item -LiteralPath $Path).Length -le 0) { return $null }
  $probeArgs = @('-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,pix_fmt,avg_frame_rate,nb_frames:format=duration','-of','json',$Path)
  $probeOutput = & $ffprobePath @probeArgs
  if ($LASTEXITCODE -ne 0) { return $null }
  try { $probe = ($probeOutput -join "`n") | ConvertFrom-Json } catch { return $null }
  if (-not $probe.streams -or -not $probe.format.duration) { return $null }
  $stream = $probe.streams[0]
  $duration = [double]$probe.format.duration
  $bytes = (Get-Item -LiteralPath $Path).Length
  if ($stream.codec_name -ne 'h264' -or $stream.width -ne 720 -or $stream.height -ne 1280 -or $stream.pix_fmt -ne 'yuv420p' -or $stream.avg_frame_rate -ne '60/1' -or $stream.nb_frames -ne '600' -or [Math]::Abs($duration - 10) -gt 0.1 -or $bytes -le 0) { return $null }
  return [pscustomobject]@{ File=[System.IO.Path]::GetFileName($Path); Codec=$stream.codec_name; PixelFormat=$stream.pix_fmt; Resolution="$($stream.width)x$($stream.height)"; AverageFrameRate=$stream.avg_frame_rate; DurationSeconds=$duration; Frames=$stream.nb_frames; Bytes=$bytes }
}

Add-Type -AssemblyName System.Drawing
$videos = @(
  @{ Name = 'himass-synthetic-60fps.mp4'; Index = '01'; Accent = [System.Drawing.Color]::FromArgb(232,126,99) },
  @{ Name = 'tanvuu-synthetic-60fps.mp4'; Index = '02'; Accent = [System.Drawing.Color]::FromArgb(94,164,219) },
  @{ Name = 'stage-synthetic-60fps.mp4'; Index = '03'; Accent = [System.Drawing.Color]::FromArgb(122,190,140) }
)

foreach ($video in $videos) {
  $finalPath = Join-Path $outputDir $video.Name
  $temporaryPath = Join-Path $outputDir ($video.Name + '.partial.mp4')
  $watermarkPath = Join-Path $outputDir ('.synthetic-watermark-' + $video.Index + '.png')
  if (Test-Path -LiteralPath $finalPath) {
    Write-Host "Checking existing $($video.Name) before regeneration..."
    $existingVideo = Get-ValidatedVideo $finalPath
    if ($existingVideo) { Write-Host 'Existing video is valid; preserving it.'; $existingVideo; continue }
    Write-Host 'Existing file did not pass verification. It will be preserved unless a replacement fully passes verification.'
  }
  foreach ($temporary in @($temporaryPath,$watermarkPath)) {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force }
  }

  try {
    Write-Host "[3/4] Creating watermark PNG for $($video.Name)..."
    $bitmap = [System.Drawing.Bitmap]::new(620,110)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
      $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
      $graphics.Clear([System.Drawing.Color]::FromArgb(220,12,14,20))
      $border = [System.Drawing.Pen]::new($video.Accent,5)
      $font = [System.Drawing.Font]::new('Arial',34,[System.Drawing.FontStyle]::Bold,[System.Drawing.GraphicsUnit]::Pixel)
      $brush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
      try {
        $graphics.DrawRectangle($border,2,2,615,105)
        $graphics.DrawString('SYNTHETIC DEMO',$font,$brush,18,30)
      } finally { $brush.Dispose(); $font.Dispose(); $border.Dispose() }
      $bitmap.Save($watermarkPath,[System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $graphics.Dispose(); $bitmap.Dispose() }
    if (-not (Test-Path -LiteralPath $watermarkPath) -or (Get-Item -LiteralPath $watermarkPath).Length -eq 0) { throw 'Watermark PNG creation failed.' }

    Write-Host "[3/4] Encoding animated test pattern for $($video.Name)..."
    $filterGraph = '[0:v][1:v]overlay=20:20:shortest=1,format=yuv420p[v]'
    $arguments = @(
      '-hide_banner','-loglevel','error',
      '-f','lavfi','-i','testsrc2=size=720x1280:rate=60:duration=10',
      '-loop','1','-framerate','60','-i',$watermarkPath,
      '-filter_complex',$filterGraph,'-map','[v]',
      '-frames:v','600','-an','-c:v','libx264','-preset','veryfast','-crf','27',
      '-pix_fmt','yuv420p','-r','60','-movflags','+faststart','-y',$temporaryPath
    )
    & $ffmpegPath @arguments
    if ($LASTEXITCODE -ne 0) { throw "FFmpeg failed generating $($video.Name) (exit $LASTEXITCODE)." }
    if (-not (Test-Path -LiteralPath $temporaryPath) -or (Get-Item -LiteralPath $temporaryPath).Length -eq 0) { throw "FFmpeg created no usable output for $($video.Name)." }

    Write-Host "[4/4] Verifying codec, pixel format, size, frame rate, duration and resolution with FFprobe..."
    $verifiedVideo = Get-ValidatedVideo $temporaryPath
    if (-not $verifiedVideo) { throw "FFprobe validation failed for $($video.Name). Existing final video, if any, is preserved." }

    Move-Item -LiteralPath $temporaryPath -Destination $finalPath -Force
    $verifiedVideo.File = $video.Name
    $verifiedVideo.Bytes = (Get-Item -LiteralPath $finalPath).Length
    $verifiedVideo
  } catch {
    if (Test-Path -LiteralPath $temporaryPath) { Remove-Item -LiteralPath $temporaryPath -Force }
    throw
  } finally {
    if (Test-Path -LiteralPath $watermarkPath) { Remove-Item -LiteralPath $watermarkPath -Force }
  }
}
Write-Host 'All videos generated and verified. Existing synthetic records can now be safely seeded.'

