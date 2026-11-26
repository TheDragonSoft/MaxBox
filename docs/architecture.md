# MegaBox Architecture

_Current system architecture. Architectural overrides and trade-offs live in [`docs/adr/`](./adr/README.md)._

## 1. Stack & Boundaries ([ADR-0002](./adr/0002-windows-first-hybrid-architecture.md))

- **Pure Core (`crates/megabox-core`):** Platform-agnostic Rust library holding game/platform records, deterministic slug/ID generation, smart-playlist filters, and `#[cfg(target_os = "windows")]` path adapters (`%LOCALAPPDATA%\MegaBox`). Missing metadata fields remain `None` (never fabricated).
- **Windows Entry Shell (`crates/megabox-win`):** Thin `megabox.exe` entrypoint configured with `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]` so release builds launch directly into the 10-foot UI without flashing a console window.
- **UI & Scraper Stack (Pending `/grill-me` & `/plan`):** Workspace is ready to attach the chosen 10-foot presentation shell (e.g., Tauri v2 WebView2 + WebGL/Three.js or native GPU UI), storefront importers, and async scraper workers.

## 2. Repository Layout

```text
.forgejo/workflows/   # Fast Forgejo Actions CI + x86_64-pc-windows-msvc cross-build (devbox-host)
.github/workflows/    # Native windows-latest builds, releases, SemVer rollups & perf gates
changes/              # In-flight branch handoff & SemVer fragments
crates/megabox-core/  # Pure domain logic, platform path adapters & perf sampler binary
crates/megabox-win/   # Windows executable shell (megabox.exe)
docs/                 # Evergreen docs, immutable ADRs, auto-archived worklogs
performance/          # Base-vs-head median (p50) performance thresholds
tooling/              # Git hooks, check-windows.sh (lld-link/xwin), dev-windows.ps1
```
