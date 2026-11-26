# ADR-0002: Windows-First Hybrid Architecture & DevBox MSVC Cross-Compilation

- **Status:** Accepted
- **Date:** 2026-11-26

## Context

MegaBox combines Steam Big Picture (`GamepadUI`) console navigation with LaunchBox Big Box arcade presentation, targeting **Windows 10/11 (`x86_64-pc-windows-msvc`)** as the primary desktop/couch platform while primary agent-assisted development and fast local CI execute on the Linux `devbox` VM (`Ubuntu 24.04`).

## Decision

1. **Pure Core, Thin Windows Shell:** Domain models, library indexing, metadata normalization, and smart-playlist queries live in platform-agnostic `crates/megabox-core` with zero UI/OS coupling. Windows-specific paths (`%LOCALAPPDATA%`), storefront discovery, XInput/gamepad hooks, and GUI subsystem entrypoints (`windows_subsystem = "windows"`) stay isolated behind `#[cfg(target_os = "windows")]` adapters and `crates/megabox-win`.
2. **Sub-Second `devbox` MSVC Cross-Compilation:** `tooling/check-windows.sh` compiles real `PE32+` `x86_64-pc-windows-msvc` `.exe` binaries on `devbox` using `lld-link` + LLVM 18 (`clang-cl`, `llvm-lib`, `llvm-rc`) against the cached MSVC CRT & Windows SDK (`cargo-xwin`), while `.github/workflows/release.yml` validates native `windows-latest` builds and release artifacts.
3. **Zero Embedded Scraper Keys:** Open-source readiness requires user-supplied credentials or external proxies for IGDB, SteamGridDB, ScreenScraper, and RetroAchievements—never hardcoded repository tokens.

## Scope / Guardrails

- Every PR touching `crates/` must pass both Linux host unit tests (`cargo test --workspace`) and Windows MSVC cross-checks (`./tooling/check-windows.sh check`).
- PowerShell helper scripts (`tooling/*.ps1`) must remain compatible with Windows PowerShell 5.1 (no `&&` pipeline operators).

## Consequences

- Agents and `.forgejo/workflows/devbox-ci.yml` verify real Windows `.exe` compilation in `< 1s` on `devbox-host` without spinning up a Windows VM per commit, while mirrored tags on GitHub cut native `windows-latest` releases.
