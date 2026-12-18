param([string]$TargetEnvFile)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($TargetEnvFile)) { $TargetEnvFile = Join-Path $PSScriptRoot '..\backend\.env' }
$TargetEnvFile = [System.IO.Path]::GetFullPath($TargetEnvFile)
if (-not (Test-Path -LiteralPath $TargetEnvFile)) { throw 'Environment file was not found; no changes were made.' }

$lines = [System.IO.File]::ReadAllLines($TargetEnvFile)
$uriLines = @($lines | Where-Object { $_ -match '^\s*MONGODB_URI\s*=' })
if ($uriLines.Count -ne 1) { throw 'Expected exactly one MONGODB_URI line; no file changes were made.' }
$current = ($uriLines[0] -replace '^\s*MONGODB_URI\s*=\s*', '').Trim()
$pattern = '^(mongodb(?:\+srv)?://)([^:@/?#]+):([^@/?#]*)@([^/?#]+)(/[^?#]*)(\?[^#]*)?$'
if ($current -notmatch $pattern -or $current -match '<[^>]+>') { throw 'The existing URI structure is incomplete; no file changes were made.' }
$scheme, $username, $oldPassword, $mongoHost, $dbPath, $query = $Matches[1], $Matches[2], $Matches[3], $Matches[4], $Matches[5], $Matches[6]
if ([string]::IsNullOrWhiteSpace($dbPath.Trim('/'))) { throw 'The URI needs a database name in its path; no file changes were made.' }
if ([string]::IsNullOrEmpty($query)) { $query = '?retryWrites=true&w=majority' }
if ($query -match '([?&])authSource=[^&]*') { $query = [regex]::Replace($query, '([?&])authSource=[^&]*', '$1authSource=admin') } else { $query += $(if ($query.Contains('?')) { '&' } else { '?' }) + 'authSource=admin' }

$secure = Read-Host 'Enter the Atlas database user password (input is hidden)' -AsSecureString
$pointer = [IntPtr]::Zero
$plain = $null
$encoded = $null
try {
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  $encoded = [Uri]::EscapeDataString($plain)
  $newUri = "$scheme$username`:$encoded@$mongoHost$dbPath$query"
  $updatedLine = "MONGODB_URI=$newUri"
  for ($i = 0; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match '^\s*MONGODB_URI\s*=') { $lines[$i] = $updatedLine }
  }
  $utf8NoBom = [System.Text.UTF8Encoding]::new($false)
  [System.IO.File]::WriteAllLines($TargetEnvFile, $lines, $utf8NoBom)
  Write-Output 'Environment file updated: MONGODB_URI only. Password was not displayed.'
}
finally {
  if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
  $plain = $null
  $encoded = $null
  $secure.Dispose()
}
