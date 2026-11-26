# Native Windows 10/11 developer check & build script (PowerShell 5.1+ compatible; no &&)
$ErrorActionPreference = "Stop"

Write-Host "==> Checking MegaBox Windows developer prerequisites..." -ForegroundColor Cyan

foreach ($cmd in @("rustc", "cargo", "node", "pnpm")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        throw "Missing required command '$cmd' on PATH."
    }
    $ver = & $cmd --version | Select-Object -First 1
    Write-Host ("  [OK] {0,-8} : {1}" -f $cmd, $ver)
}

$targets = & rustup target list --installed
if ($targets -notcontains "x86_64-pc-windows-msvc") {
    Write-Host "==> Adding Rust target x86_64-pc-windows-msvc..." -ForegroundColor Yellow
    & rustup target add x86_64-pc-windows-msvc
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$wv2Key = "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
if (Test-Path $wv2Key) {
    $wv2Ver = (Get-ItemProperty $wv2Key).pv
    Write-Host ("  [OK] WebView2 : {0}" -f $wv2Ver)
} else {
    Write-Host "  [INFO] WebView2 registry key not found (included natively on Windows 11)." -ForegroundColor Yellow
}

Write-Host "==> Installing, testing & building apps/ui..." -ForegroundColor Cyan
& pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& pnpm run check:ui
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& pnpm run build:ui
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> Running native Windows fmt, clippy, tests & Tauri build..." -ForegroundColor Cyan
& cargo fmt --all --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& cargo clippy --workspace --all-targets -- -D warnings
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& cargo test --workspace
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& cargo build --workspace
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
