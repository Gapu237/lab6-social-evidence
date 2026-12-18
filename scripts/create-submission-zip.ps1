param(
  [string]$Destination = (Join-Path (Get-Location) 'Lab6_24521368_AuGiaPhuc.zip')
)

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$workspace = (Resolve-Path (Get-Location).Path).Path
$destinationParent = Split-Path -Parent $Destination
if (-not $destinationParent) { $destinationParent = $workspace }
$destinationParent = [System.IO.Path]::GetFullPath($destinationParent)
$destinationFull = [System.IO.Path]::GetFullPath((Join-Path $destinationParent (Split-Path -Leaf $Destination)))
$allowedOutput = $destinationFull.StartsWith($workspace + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)
if (-not $allowedOutput) { throw 'The managed workspace only permits writing the archive inside the project folder.' }

$skipDirectories = @('.git', 'node_modules', '.npm-cache', 'dist', 'build', 'coverage', 'playwright-report', 'test-results', 'blob-report', '.vite', '.cache', '.next', '.local-verification')
function Get-SourceFiles([string]$directory) {
  foreach ($entry in Get-ChildItem -LiteralPath $directory -Force) {
    if ($entry.PSIsContainer) {
      $relativeDirectory = $entry.FullName.Substring($workspace.Length).TrimStart('\').Replace('\', '/')
      if ($relativeDirectory -in @('scripts/video-generator/profile', 'scripts/video-generator/downloads')) { continue }
      if ($skipDirectories -notcontains $entry.Name) { Get-SourceFiles $entry.FullName }
      continue
    }
    if ($entry.FullName -eq (Join-Path $workspace 'scripts/video-generator/chrome-output.html')) { continue }
    if ($entry.FullName -eq $destinationFull) { continue }
    if ($entry.Name -like '.env*' -and $entry.Name -ne '.env.example') { continue }
    if ($entry.Name -like '*.tsbuildinfo' -or $entry.Name -like '*.log' -or $entry.Name -like '*.zip') { continue }
    $entry
  }
}
$files = @(Get-SourceFiles $workspace)

if (Test-Path -LiteralPath $destinationFull) { Remove-Item -LiteralPath $destinationFull -Force }
$stream = [System.IO.File]::Open($destinationFull, [System.IO.FileMode]::CreateNew)
try {
  $archive = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
  try {
    foreach ($file in $files) {
      $relative = $file.FullName.Substring($workspace.Length).TrimStart('\').Replace('\', '/')
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, $relative, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $archive.Dispose() }
} finally { $stream.Dispose() }

Write-Output "Created $destinationFull ($($files.Count) files)."
