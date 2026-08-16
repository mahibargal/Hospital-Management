# Switch Node.js version (works without admin)
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('14', '14.21.3', '24', '24.19.0')]
  [string]$Version
)

$nvmRoot = "$env:LOCALAPPDATA\nvm"
$versionMap = @{
  '14' = '14.21.3'
  '14.21.3' = '14.21.3'
  '24' = '24.19.0'
  '24.19.0' = '24.19.0'
}
$resolved = $versionMap[$Version]
$target = Join-Path $nvmRoot "v$resolved"
$link = "$env:LOCALAPPDATA\nodejs"

if (-not (Test-Path "$target\node.exe")) {
  Write-Error "Node v$resolved is not installed. Run: nvm install $resolved"
  exit 1
}

if (Test-Path $link) {
  Remove-Item $link -Force -Recurse
}

New-Item -ItemType Junction -Path $link -Target $target | Out-Null
$env:Path = "$nvmRoot;$link;" + ($env:Path -replace [regex]::Escape($link) + ';?', '')

Write-Host "Using Node $(node -v) (npm $(npm -v))"
