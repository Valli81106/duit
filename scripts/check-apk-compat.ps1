param(
  [Parameter(Mandatory=$true)][string]$InstalledApk,
  [Parameter(Mandatory=$true)][string]$NewApk,
  [string]$AndroidSdk = (Join-Path $env:LOCALAPPDATA 'Android\Sdk')
)
$ErrorActionPreference = 'Stop'
# Read public APK identity only. No keystore/password is opened or printed.
$oldPath = (Resolve-Path -LiteralPath $InstalledApk).Path
$newPath = (Resolve-Path -LiteralPath $NewApk).Path
if ([IO.Path]::GetExtension($oldPath) -ne '.apk' -or [IO.Path]::GetExtension($newPath) -ne '.apk') { throw 'Choose two APK files.' }
$buildTools = Join-Path $AndroidSdk 'build-tools'
if (-not (Test-Path -LiteralPath $buildTools)) { throw 'Android SDK Build-Tools were not found. Install them through Android Studio, or pass -AndroidSdk.' }
$candidates = Get-ChildItem -LiteralPath $buildTools -Directory | Sort-Object { try { [version]($_.Name -replace '-.*$','') } catch { [version]'0.0' } } -Descending
$selected = $candidates | Where-Object { (Test-Path -LiteralPath (Join-Path $_.FullName 'apksigner.bat')) -and (Test-Path -LiteralPath (Join-Path $_.FullName 'aapt2.exe')) } | Select-Object -First 1
if (-not $selected) { throw 'Install Android SDK Build-Tools through Android Studio, or pass -AndroidSdk with its location.' }
$signer = Join-Path $selected.FullName 'apksigner.bat'
$aapt = Join-Path $selected.FullName 'aapt2.exe'
function Read-ApkIdentity([string]$apkPath) {
  $signature = & $signer verify --print-certs $apkPath 2>&1
  if ($LASTEXITCODE -ne 0) { throw "APK signature verification failed: $apkPath" }
  $digests = @($signature | ForEach-Object { if ($_ -match '^Signer #\d+ certificate SHA-256 digest:\s*(\S+)') { $Matches[1].ToLowerInvariant() } } | Sort-Object)
  if ($digests.Count -eq 0) { throw 'No signing certificate digest was found.' }
  $badging = & $aapt dump badging $apkPath 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Could not read APK manifest: $apkPath" }
  $package = $badging | Where-Object { $_ -match "^package: name='([^']+)' versionCode='(\d+)'" } | Select-Object -First 1
  if (-not $package -or $package -notmatch "^package: name='([^']+)' versionCode='(\d+)'") { throw 'Could not identify APK package and version code.' }
  return [pscustomobject]@{ File=$apkPath; AppId=$Matches[1]; VersionCode=[long]$Matches[2]; CertificateSHA256=($digests -join ',') }
}
$old = Read-ApkIdentity $oldPath
$new = Read-ApkIdentity $newPath
@($old,$new) | Format-List
if ($old.AppId -ne $new.AppId) { throw 'App IDs differ. This is not a compatible update. Do not uninstall to force it.' }
if ($old.CertificateSHA256 -ne $new.CertificateSHA256) { throw 'Signing certificates differ. Rebuild using the original signing key. Do not uninstall to force it.' }
if ($new.VersionCode -le $old.VersionCode) { throw 'The new APK needs a higher versionCode.' }
Write-Output 'PASS: same app ID, same signing certificate, and increasing version code. Test data preservation on an update before relying on this release.'
