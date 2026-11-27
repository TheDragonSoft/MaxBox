# MegaBox Architecture

_Current system architecture. Architectural decisions and trade-offs live in [`docs/adr/`](./adr/README.md)._

## 1. Stack & Boundaries ([ADR-0002](./adr/0002-windows-first-hybrid-architecture.md), [ADR-0003](./adr/0003-v1-product-and-ui-architecture.md), [ADR-0004](./adr/0004-pure-steam-big-picture-ux.md))

- **Pure Core (`crates/megabox-core`):** Platform-agnostic Rust library owning canonical `Game` + `LaunchTarget` models, SQLite (`WAL` + `FTS5`) persistence, storefront/ROM manifest parsers, Smart Collection evaluators, scraper orchestration, and `#[cfg(target_os = "windows")]` path adapters. Zero WebView2/Win32 coupling.
- **Windows Shell (`crates/megabox-win`):** Thin Tauri v2 + Windows WebView2 host (`megabox.exe`, release `windows_subsystem = "windows"`) attaching native Windows adapters: XInput gamepad daemon (`gilrs` `xinput`), native OS file/folder pickers (`rfd`), launch & playtime monitors, WASAPI master volume, monitor selection, Credential Manager keyring, HTTP `206` Range `megabox-media://` protocol, and typed Rust↔TS IPC (`tauri-specta`).
- **Steam Big Picture UI (`apps/ui`):** Pure controller-first React 19 + TypeScript + Tailwind v4 interface modeled directly on **Steam Big Picture (`GamepadUI`)**, with built-in 60fps WebView2 HTML5 Gamepad + spatial focus navigation, mouse/keyboard parity, and standalone Playwright E2E mode on `devbox`.

## 2. Catalog, Ingestion & Artwork Pipeline

- **Unified Catalog (`Game` + `LaunchTarget`):** Multi-disc ROM sets (`.m3u`/`.cue`), region revisions, and cross-storefront installs (e.g., Steam + GOG) collapse into one canonical `Game` with a version/source selector. Missing metadata stays `None` (rendered as `"—"`).
- **PC Storefronts (zero login):** Local Steam (`HKCU\Software\Valve\Steam\SteamPath`, `libraryfolders.vdf`, `appmanifest_*.acf`, `steam://`), Epic Games, GOG Galaxy, Xbox / PC Game Pass, plus easy in-app **Add Custom Game** (`.exe`, `.lnk`, ROMs) with native Windows file pickers.
- **Artwork Guarantee:** Scans Steam's flat and modern hashed `appcache/librarycache/<appid>/...` trees, user Media Root folders, and custom per-game artwork overrides, returning resolved `cover_url`, `header_url`, `hero_url`, and `logo_url` directly on every catalog card (with zero-key public Steam CDN fallback for Steam titles when local cache misses).
- **Storage, Secrets & Kiosk Lock:** SQLite DB & `settings.toml` live in `%LOCALAPPDATA%\MegaBox` (or `data/` beside `megabox.exe` when `portable.txt` exists). External API keys live strictly in Windows Credential Manager; optional 4-symbol Kiosk PIN is stored as a salted Argon2id hash.

## 3. Steam Big Picture UX, Input & Launch Lifecycle

- **Screens:** **Home** (full-bleed crossfading Hero backdrop + wide focused Recent card + `2:3` vertical posters & horizontal shelves), **Library** (`LB`/`RB` tabs: All, Installed, Favorites, Collections, Custom, Emulated), **Game Details** (hero banner, clear logo, vibrant green **PLAY** CTA, version selector, stats bar, artwork/metadata Properties editor), slide-over **Left Menu**, slide-over **Right Quick Access**, **Add Custom Game** modal, and 10-foot **OSK Search**.
- **Dual-Layer Input:** 60fps WebView2 HTML5 Gamepad API poller (Xbox, DualSense/DS4, Switch Pro, DirectInput) + native Windows XInput daemon with live glyph switching and unified spatial focus navigation across every screen and overlay.
- **Launch & OS Integration:** Minimizes MegaBox and pauses UI gamepad polling during gameplay; tracks playtime & auto-refocuses on exit via child PID, Steam `Running` registry key, or install-dir process monitor with honest untracked fallback; Quick Access provides WASAPI volume, monitor selector, Kiosk PIN lock, and 2-step Power Menu.

## 4. Repository Layout

```text
.forgejo/workflows/   # Fast Forgejo Actions CI + warm CARGO_TARGET_DIR Win64 cross-build (devbox-host)
.github/workflows/    # Native windows-latest NSIS/Portable ZIP releases, SemVer rollups & perf gates
apps/ui/              # Steam Big Picture React 19 + TypeScript + Tailwind v4 UI, Vitest & Playwright E2E
changes/              # In-flight branch handoff & SemVer fragments
crates/megabox-core/  # Pure domain logic, SQLite/FTS5 catalog, importers, scrapers & perf sampler
crates/megabox-win/   # Tauri v2 + Windows WebView2 shell, XInput daemon, file picker, launcher & OS adapters
docs/                 # Evergreen docs, immutable ADRs (ADR-0001..0004), auto-archived worklogs
performance/          # Base-vs-head median (p50) performance thresholds
tooling/              # Git hooks, check-windows.sh (lld-link/xwin), dev-windows.ps1
```
