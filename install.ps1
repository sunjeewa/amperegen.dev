# amperegen Windows installer — https://amperegen.dev
# Usage: irm https://amperegen.dev/install.ps1 | iex
# Optional env vars:
#   $env:AMPEREGEN_VERSION = "v0.6.0"    (default: latest GitHub release)
#   $env:AMPEREGEN_VARIANT = "full"      (full | slim; default: full)
#   $env:AMPEREGEN_DIR     = "$env:LOCALAPPDATA\amperegen"

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = "sunjeewa/amperegen"
$Variant = if ($env:AMPEREGEN_VARIANT) { $env:AMPEREGEN_VARIANT } else { "full" }
$InstallRoot = if ($env:AMPEREGEN_DIR) { $env:AMPEREGEN_DIR } else { Join-Path $env:LOCALAPPDATA "amperegen" }

if ($Variant -notin @("full", "slim")) {
  throw "AMPEREGEN_VARIANT must be 'full' or 'slim' (got '$Variant')."
}

$Arch = switch ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture) {
  "X64"   { "x64" }
  "Arm64" { "arm64" }
  default { throw "Unsupported Windows architecture: $_" }
}

$ApiUrl = if ($env:AMPEREGEN_VERSION) {
  "https://api.github.com/repos/$Repo/releases/tags/$($env:AMPEREGEN_VERSION)"
} else {
  "https://api.github.com/repos/$Repo/releases/latest"
}

Write-Host "[amperegen] Querying GitHub Releases ($Repo)..." -ForegroundColor Green
$Release = Invoke-RestMethod -Uri $ApiUrl -Headers @{
  "Accept"     = "application/vnd.github+json"
  "User-Agent" = "amperegen-installer"
}

$Tag = $Release.tag_name
$Pattern = "win-$Arch-cu[0-9]+-$Variant\.zip$"
$Asset = $Release.assets | Where-Object { $_.name -match $Pattern } | Select-Object -First 1
if (-not $Asset) {
  throw "No matching Windows asset found for win-$Arch ($Variant) in release $Tag."
}

$SumsAsset = $Release.assets | Where-Object { $_.name -eq "SHA256SUMS.txt" } | Select-Object -First 1

$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("amperegen-install-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

try {
  $ZipPath = Join-Path $TmpDir $Asset.name
  Write-Host "[amperegen] Downloading $($Asset.name) ($Tag)..." -ForegroundColor Green
  Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $ZipPath -UseBasicParsing

  if ($SumsAsset) {
    Write-Host "[amperegen] Verifying SHA-256 checksum..." -ForegroundColor Green
    $SumsPath = Join-Path $TmpDir "SHA256SUMS.txt"
    Invoke-WebRequest -Uri $SumsAsset.browser_download_url -OutFile $SumsPath -UseBasicParsing
    $Expected = $null
    foreach ($line in Get-Content $SumsPath) {
      if ($line -match "^([0-9a-fA-F]{64})\s+\*?$([Regex]::Escape($Asset.name))$") {
        $Expected = $Matches[1].ToLowerInvariant()
        break
      }
    }
    if (-not $Expected) {
      throw "Checksum entry for $($Asset.name) not found in SHA256SUMS.txt."
    }
    $Actual = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($Actual -ne $Expected) {
      throw "SHA-256 mismatch! Expected $Expected, got $Actual."
    }
    Write-Host "[amperegen] Checksum verified." -ForegroundColor Green
  }

  $ExtractDir = Join-Path $TmpDir "extract"
  Write-Host "[amperegen] Extracting archive..." -ForegroundColor Green
  Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force

  $Exe = Get-ChildItem -Path $ExtractDir -Recurse -Filter "amperegen.exe" | Select-Object -First 1
  if (-not $Exe) {
    throw "Archive did not contain amperegen.exe."
  }

  $SourceRoot = Split-Path -Parent $Exe.DirectoryName
  $TargetDir = Join-Path $InstallRoot "current"
  $TargetBin = Join-Path $TargetDir "bin"

  New-Item -ItemType Directory -Force -Path $InstallRoot | Out-Null
  if (Test-Path $TargetDir) {
    Remove-Item -Recurse -Force $TargetDir
  }
  Move-Item -Path $SourceRoot -Destination $TargetDir

  # Add bin directory to current user's PATH if not already present
  $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $PathEntries = if ($UserPath) { $UserPath.Split(";") | Where-Object { $_ -ne "" } } else { @() }
  if ($PathEntries -notcontains $TargetBin) {
    $NewPath = ($PathEntries + $TargetBin) -join ";"
    [Environment]::SetEnvironmentVariable("Path", $NewPath, "User")
    $env:Path = "$TargetBin;$env:Path"
    Write-Host "[amperegen] Added $TargetBin to User PATH." -ForegroundColor Green
  }

  Write-Host ""
  Write-Host "[amperegen] Installed amperegen $Tag to $TargetBin\amperegen.exe" -ForegroundColor Green
  Write-Host ""
  Write-Host "Next step (restart PowerShell if PATH was updated):"
  Write-Host "  amperegen --list-gpus"
  Write-Host ""
} finally {
  if (Test-Path $TmpDir) {
    Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
  }
}
