# MegaBox Architecture

_Current system architecture. Architectural decisions and trade-offs live in [`docs/adr/`](./adr/README.md)._

## 1. Stack & Boundaries ([ADR-0002](./adr/0002-windows-first-hybrid-architecture.md), [ADR-0003](./adr/0003-v1-product-and-ui-architecture.md))

- **Pure Core (`crates/megabox-core`):** Platform-agnostic Rust domain library owning canonical `Game` + `LaunchTarget` models, SQLite (`WAL` + `FTS5`) persistence, storefront/ROM manifest parsers, Smart Collection evaluators, scraper orchestration, and `#[cfg(target_os = "windows")]` path adapters. Zero WebView2/Win32 coupling so host unit and `agent-kit perf` tests run hermetically on `devbox`.
- **Windows Shell (`crates/megabox-win`):** Thin Tauri v2 + Windows WebView2 host (`megabox.exe`, release `windows_subsystem = "windows"`) attaching native Windows adapters: gamepad daemon (`gilrs`/Win32), launch & playtime monitors, WASAPI master volume, monitor selection, Credential Manager keyring, HTTP Range media protocol, and typed Rust↔TS IPC (`tauri-specta` / `ts-rs`).
- **Unified 10-Foot UI (`apps/ui`):** Controller-first React 19 + TypeScript + Tailwind v4 + Three.js (WebGL) interface with full mouse/keyboard support in the same UI (no separate desktop manager) and standalone browser/Playwright dev/E2E parity on `devbox`.

## 2. Catalog, Ingestion & Media Boundaries

- **Unified Catalog (`Game` + `LaunchTarget`):** Multi-disc sets (`.m3u`/`.cue`), region revisions, and cross-storefront installs (e.g., Steam + GOG) collapse into a single canonical game with a default launch target and version/source selector. Missing metadata remains `None` (never fabricated).
- **PC Storefronts (zero login):** Local discovery for Steam (`libraryfolders.vdf` / `appmanifest_*.acf`, `steam://`), Epic Games, GOG Galaxy, Xbox / PC Game Pass, plus Standalone `.exe`/`.lnk` folder watching.
- **Emulation & ROMs:** RetroArch + built-in standalone emulator profiles (Dolphin, PCSX2, DuckStation, RPCS3, Cemu, PPSSPP, MAME, etc.) + custom profiles, fed by folder-per-platform extension scanning.
- **Organization & Kiosk Lock:** Single-user profile with Manual + declarative Smart Collections, Favorites, Recently Played, Hide toggle, field-locked metadata/artwork overrides, and optional 4-digit Controller PIN Lock (salted hash) gating Settings, Editing, Power Shutdown, and Hidden games.
- **Scraping & Secrets:** Zero-key baseline (local Steam `librarycache`, drop-in media, free public LaunchBox GamesDB metadata) + pluggable BYO-key providers (SteamGridDB, IGDB, ScreenScraper, EmuMovies) stored exclusively in Windows Credential Manager.
- **Storage & Media Root:** SQLite DB & TOML config live in `%LOCALAPPDATA%\MegaBox` (overridden by `portable.txt` next to `megabox.exe`). Configurable Media Root on any drive uses predictable platform/asset folders (`Clear Logo`, `Box Front`/`Back`/`Spine`, `Hero`, `Video`, `Music`).

## 3. 10-Foot UX, Input & Launch Lifecycle

- **Navigation & Views:** Top tabs (`Home`, `Platforms`, `Library`), instant view switcher (`Big Box Wheel`, `Cover Wall`, `Split List + Details`), `Game Details`, slide-over `Left Main Menu` & `Right Quick Access` overlays, and first-run onboarding.
- **v1 Showcase & Themes:** Interactive Three.js 3D Box Art (platform-accurate box proportions from Front/Back/Spine textures) + debounced hardware-accelerated MP4/WebM Video Snaps. Tokenized theme system (2–3 built-in themes + safe declarative CSS/JSON theme packs in `themes/`, no third-party JS).
- **Input & OSK:** Rust-native gamepad daemon (XInput, DualSense/DS4, Switch Pro, DirectInput) with live Xbox/PS/Nintendo/KB glyph switching, accelerated hold-to-scroll, optional Guide-chord refocus, and built-in 10-foot On-Screen Keyboard.
- **Launch & OS Integration:** Suspends video snaps, 3D rendering, and UI input forwarding during gameplay. Tracks playtime & refocuses MegaBox on exit via PID/process-tree (emulators/standalone), Steam `Running` registry key, or install-dir process monitor with honest untracked fallback (Epic/GOG/Xbox). Provides Quick-Access WASAPI volume, target-monitor selection, 2-step Power Menu, optional Launch-at-Startup, and per-game pre/post hooks.
- **Distribution & v1.1 Scope:** GitHub Actions `windows-latest` builds NSIS `.exe` + Portable ZIP with passive GitHub Releases update checks. Attract Mode, UI SFX/BGM, and RetroAchievements/Steam Achievements are deferred to v1.1 with schema/folder hooks kept ready.

## 4. Repository Layout

```text
.forgejo/workflows/   # Fast Forgejo Actions CI + x86_64-pc-windows-msvc cross-build (devbox-host)
.github/workflows/    # Native windows-latest builds, NSIS/ZIP releases, SemVer rollups & perf gates
apps/ui/              # React 19 + TypeScript + Three.js 10-foot UI, Vitest & Playwright E2E suite
changes/              # In-flight branch handoff & SemVer fragments
crates/megabox-core/  # Pure domain logic, SQLite/FTS5 catalog, parsers, smart collections & perf sampler
crates/megabox-win/   # Tauri v2 + Windows WebView2 shell, gamepad daemon, launch tracker & OS adapters
docs/                 # Evergreen docs, immutable ADRs, auto-archived worklogs
performance/          # Base-vs-head median (p50) performance thresholds
tooling/              # Git hooks, check-windows.sh (lld-link/xwin), dev-windows.ps1
```
