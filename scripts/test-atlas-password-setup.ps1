$ErrorActionPreference = 'Stop'
$testFile = Join-Path $PSScriptRoot '.setup-atlas-test.env'
$syntheticValue = 'Synthetic th!s:Pass@2026/#?'
try {
  [System.IO.File]::WriteAllLines($testFile, @(
    'PORT=4999',
    'KEEP_THIS=preserved',
    'MONGODB_URI=mongodb+srv://demo-user:old%20value@cluster.invalid/testdb?retryWrites=true&w=majority&authSource=wrong'
  ), [System.Text.UTF8Encoding]::new($false))
  function global:Read-Host { param([string]$Prompt, [switch]$AsSecureString); ConvertTo-SecureString $syntheticValue -AsPlainText -Force }
  & (Join-Path $PSScriptRoot 'setup-atlas-password.ps1') -TargetEnvFile $testFile | Out-Null
  $actual = [System.IO.File]::ReadAllLines($testFile)
  $expectedEncoded = [Uri]::EscapeDataString($syntheticValue)
  $expectedUri = "MONGODB_URI=mongodb+srv://demo-user:$expectedEncoded@cluster.invalid/testdb?retryWrites=true&w=majority&authSource=admin"
  if ($actual.Count -ne 3 -or $actual[0] -ne 'PORT=4999' -or $actual[1] -ne 'KEEP_THIS=preserved' -or $actual[2] -cne $expectedUri) { throw 'Synthetic setup verification failed.' }
  'Synthetic setup execution: passed'
  'URI password escaping: passed'
  'authSource normalization: passed'
  'Unrelated environment preservation: passed'
} finally {
  Remove-Item function:\global:Read-Host -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $testFile -Force -ErrorAction SilentlyContinue
}
