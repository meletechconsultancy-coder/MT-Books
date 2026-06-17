# Push MT Books to GitHub — meletechconsultancy-coder
# Run in PowerShell from this folder after Git is installed.

$ErrorActionPreference = 'Stop'
$RepoOwner = 'meletechconsultancy-coder'
$RepoName  = 'mt-books'
$GitExe    = 'C:\Program Files\Git\bin\git.exe'

if (-not (Test-Path $GitExe)) {
  Write-Host 'Git is not installed.' -ForegroundColor Red
  Write-Host 'Install from https://git-scm.com/download/win then run this script again.'
  exit 1
}

Set-Location $PSScriptRoot

if (-not (Test-Path '.git')) {
  & $GitExe init
  & $GitExe branch -M main
}

& $GitExe add .
& $GitExe status

$changes = & $GitExe status --porcelain
if ($changes) {
  & $GitExe commit -m "Initial commit: MT Books Payroll & Petty Cash system"
} else {
  Write-Host 'No changes to commit.'
}

$remoteUrl = "https://github.com/$RepoOwner/$RepoName.git"
$existing  = & $GitExe remote get-url origin 2>$null
if ($LASTEXITCODE -ne 0) {
  & $GitExe remote add origin $remoteUrl
} elseif ($existing -ne $remoteUrl) {
  & $GitExe remote set-url origin $remoteUrl
}

Write-Host ""
Write-Host "Before pushing, create an empty repo on GitHub:" -ForegroundColor Yellow
Write-Host "  https://github.com/new?name=$RepoName" -ForegroundColor Cyan
Write-Host "  Owner: $RepoOwner | Do NOT add README, .gitignore, or license" -ForegroundColor Yellow
Write-Host ""
Read-Host "Press Enter when the GitHub repo is created (or Ctrl+C to cancel)"

& $GitExe push -u origin main

Write-Host ""
Write-Host "Done! Repository:" -ForegroundColor Green
Write-Host "  https://github.com/$RepoOwner/$RepoName" -ForegroundColor Cyan
