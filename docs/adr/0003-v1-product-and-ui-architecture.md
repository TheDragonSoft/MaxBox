# ADR-0003: MegaBox v1 Product, UI Shell & Core Architecture

- **Status:** Accepted
- **Date:** 2026-11-26

## Context

MegaBox is a Windows 10/11 10-foot game launcher for couch HTPCs and desktop gaming PCs that fuses **Steam Big Picture (`GamepadUI`)** navigation with **LaunchBox Big Box** visual showcase views. Building on [ADR-0002](./0002-windows-first-hybrid-architecture.md), the workspace needs a finalized v1 architecture covering the presentation shell, library ingestion, catalog data model, metadata/media pipeline, controller input, launch lifecycle, and distribution format.

## Decision

1. **Unified 10-Foot UI Stack (Tauri v2 + React / TypeScript / Three.js):**
   - MegaBox ships as a single unified 10-foot application (no separate desktop manager app) built on **Tauri v2** (Rust backend + Windows WebView2) with **React + TypeScript + Three.js (WebGL)**, offering full controller-first navigation alongside seamless mouse/keyboard management.
   - Rust↔TypeScript IPC commands and events use compile-time generated wire contracts (`tauri-specta` / `ts-rs`). The UI supports a standalone browser/Playwright dev & E2E mode on Linux `devbox` with automatic keyboard/HTML5 Gamepad fallback.
2. **Library Sources & Unified `Game` + `LaunchTarget` Catalog Model:**
   - **PC Storefronts (zero login):** Local discovery for **Steam** (`libraryfolders.vdf` / `appmanifest_*.acf`, `steam://` launch), **Epic Games**, **GOG Galaxy**, and **Xbox / PC Game Pass** via local manifests/DBs, plus **Standalone / DRM-free Windows games** (folder watcher, `.exe`/`.lnk`, custom working dir & args).
   - **Emulation & ROMs:** **RetroArch** plus built-in profiles for major standalone emulators (Dolphin, PCSX2, DuckStation, RPCS3, Cemu, PPSSPP, MAME, etc.) and custom user-defined emulators. ROMs are discovered via folder-per-platform extension scanning with `.m3u`/`.cue` multi-disc grouping.
   - **Canonical Entries & Versions:** Multi-disc sets, region revisions, and cross-storefront copies (e.g., Steam + GOG) collapse into one canonical `Game` record with multiple `LaunchTarget` entries, a default launch target, and a version/source selector.
   - **Organization, Overrides & Kiosk Lock:** Single-user profile with Manual + declarative **Smart Collections** (platform, genre, year, players, playtime, source), Favorites, Recently Played, Hide toggle, **field-locked metadata/artwork overrides** (preventing future scrapes from clobbering manual edits), and an optional **4-digit Controller PIN Lock (Big Box Kiosk Mode)** protecting Settings, Game Editing, Power Shutdown, and Hidden games.
3. **Layered Metadata, Artwork & Video Scraping (Zero Embedded Keys):**
   - **Zero-key baseline:** Local Steam `librarycache`, user drop-in media folders, and free public LaunchBox GamesDB metadata work out of the box with no accounts.
   - **Optional BYO-key providers:** Pluggable **SteamGridDB**, **IGDB**, **ScreenScraper**, and **EmuMovies** scrapers store user API keys exclusively in **Windows Credential Manager** (never plaintext config or git, per ADR-0002).
   - **Honesty invariant:** Missing metadata fields remain `None` (rendered as `"—"` or omitted), never fabricated.
4. **Persistence, Media Root & Video Streaming:**
   - **SQLite (`WAL` + `FTS5`)** catalog and TOML settings live in `%LOCALAPPDATA%\MegaBox`, with an optional **Portable Mode** activated by placing `portable.txt` next to `megabox.exe`.
   - A user-configurable **Media Root** (on any drive) stores media under predictable platform/asset folders (`Clear Logo`, `Box Front`, `Box Back`, `Box Spine`, `Hero`, `Video`, `Music`), streamed into WebView2 through a custom HTTP Range-capable Tauri asset protocol.
5. **10-Foot Navigation, v1 Showcase Scope & Tokenized Theming:**
   - Top tabs (`Home`, `Platforms`, `Library`) boot to a Steam-style Home Hub (Continue Playing / Recent + Pinned/Smart Collections), with instant view switching inside platforms/collections between **Big Box Wheel**, **Cover Wall / Grid**, and **Split List + Details**, plus **Game Details**, slide-over **Left Main Menu** & **Right Quick Access** overlays, and first-run auto-detect onboarding.
   - **v1 Showcase:** **Interactive Three.js 3D Box Art** (platform-accurate box proportions mapped from Front/Back/Spine textures with idle tilt and right-stick/mouse rotation) and debounced **Hardware-Accelerated MP4/WebM Video Snaps**.
   - **Theming:** Design-token engine shipping 2–3 curated built-in themes (*Steam Dark*, *Neon Arcade*, *Clean Glass*) backed by CSS custom properties + JSON layout manifests in `themes/`, supporting safe custom CSS/JSON theme packs without arbitrary JS execution.
6. **Rust-Native Input Daemon & Built-In 10-Foot OSK:**
   - A native gamepad daemon (`gilrs`/Win32 supporting XInput, DualSense/DS4, Switch Pro, and DirectInput) emits normalized 10-foot navigation events, live Xbox/PlayStation/Nintendo/Keyboard glyph switching, accelerated hold-to-scroll, and optional Guide-chord refocus, paired with a lightweight built-in **10-foot On-Screen Keyboard (OSK)** for couch search and editing.
7. **Game Launch Lifecycle & Safe HTPC Windows Integration:**
   - Launching a game immediately suspends video snaps, pauses the Three.js render loop, and halts UI gamepad forwarding to eliminate background GPU/CPU overhead.
   - Playtime tracking and automatic foreground refocus on exit use direct PID/process-tree tracking for emulators & standalone `.exe`, the Steam `HKCU\Software\Valve\Steam\Apps\<appid>\Running` registry key, and an install-directory process monitor with startup grace window and honest untracked fallback for Epic/GOG/Xbox.
   - Safe HTPC controls include Quick-Access master volume (WASAPI), target-monitor borderless fullscreen selection, 2-step Power Menu (`Sleep`, `Restart`, `Shutdown`, `Exit`), optional Launch-at-Startup (`HKCU\...\Run`), and per-game pre/post launch hooks.
8. **Windows Distribution & Updates:**
   - GitHub Actions `windows-latest` releases produce both an **NSIS Windows installer (`.exe`)** and a **Portable ZIP (with `portable.txt`)**, paired with a passive in-app "Update Available" check against GitHub Releases (no silent background installs).
9. **Explicit v1.1 Deferrals (Schema & Media Hooks Preserved):**
   - **Attract Mode / Idle Screensaver**, **Console UI SFX & Background Music**, and **RetroAchievements / Steam Achievements** feeds are deferred to v1.1; the media folder layout and catalog hooks remain compatible so v1.1 lands without breaking migrations.

## Scope / Guardrails

- Pure domain logic, SQLite schema/queries, manifest/ROM parsers, and Smart Collection evaluators must remain in `crates/megabox-core` with zero WebView2 or Win32 dependencies so Linux `devbox` unit and `agent-kit perf` tests stay fast and hermetic.
- User theme packs are strictly declarative CSS custom properties and JSON layout manifests — never execute arbitrary third-party JavaScript inside WebView2.
- Kiosk PINs must be stored exclusively as salted cryptographic hashes (never plaintext); external scraper credentials must live exclusively in Windows Credential Manager / OS keyring.
- Automated storefront, ROM, and E2E tests must run against isolated zero-PII temporary fixture directories (`tempdir`), never mutating host Steam/LaunchBox installs or system credentials.

## Consequences

- Delivers hardware-accelerated video snaps, WebGL 3D box art, rich CSS transitions, and rapid Playwright visual testing on `devbox` inside a compact Windows native binary without bundling Chromium.
- Keeps v1 tightly scoped around core discovery, launching, 3D boxes, video snaps, theming, and HTPC ergonomics while reserving clean extension seams for v1.1 audiovisual and achievement features.

## Amendment (2026-11-28)

- **Attract Mode pulled forward from the v1.1 deferrals** (decision 9): it ships as the idle showcase (90s idle timer, full-screen rotating hero artwork with slow Ken Burns drift, `attract_mode_enabled` config flag). The additive, `#[serde(default)]`-covered config field honors the compatibility contract this ADR promised — no schema or media-hook changes were required.
