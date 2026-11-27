# ADR-0004: Pure Steam Big Picture (`GamepadUI`) UX, Native XInput/Gamepad Focus & Easy Custom Games

- **Status:** Accepted (supersedes the LaunchBox Big Box wheel, 3D box art, and multi-theme presentation decisions in [ADR-0003](./0003-v1-product-and-ui-architecture.md))
- **Date:** 2026-11-27

## Context

Initial Windows 10/11 dogfooding of MegaBox `v0.2.1` surfaced three critical UX and functional gaps:
1. **Visual Direction:** Combining LaunchBox Big Box wheels, procedural Three.js 3D boxes, and generic admin panels diluted usability; the target experience is a clean, authentic **Steam Big Picture (`GamepadUI`)** console interface with easy custom-game and custom-artwork management.
2. **Missing Game Artwork:** Cards on Home and Library did not query or render per-game artwork, Steam's modern hashed `librarycache/<appid>/<hash>/` subfolders and `HKCU\Software\Valve\Steam\SteamPath` registry path were not scanned, and Windows `megabox-media://` canonicalization needed case-insensitive root matching plus zero-key official Steam CDN fallback when local cache files are absent.
3. **Unresponsive Controllers:** `gilrs` defaulted to Windows `wgi` (which frequently drops controllers on background threads), and the frontend lacked a unified 10-foot spatial focus manager across Home shelves, Library grids, Game Details, Menus, and Modals.

## Decision

1. **Pure Steam Big Picture (`GamepadUI`) UI:**
   - Remove the Big Box Wheel, Three.js 3D Box Art canvas, and multi-theme chrome (`three` dependency dropped from `apps/ui`, cutting JS bundle size by >50%).
   - Deliver an authentic Valve Steam Big Picture / SteamOS layout: deep slate-navy canvas (`#0e141b`), full-bleed crossfading Hero artwork backdrop, **Home** screen with wide landscape focused Recent card + `2:3` vertical `600×900` posters and horizontal shelves, **Library** with `LB`/`RB` horizontal tabs (`All Games`, `Installed`, `Favorites`, `Collections`, `Custom / Non-Steam`, `Emulated`) and clean `2:3` poster grid, cinematic **Game Details** page with vibrant Steam green **PLAY** button + clear logo + stats bar, slide-over **Left Menu**, and slide-over **Right Quick Access**.
2. **Guaranteed Artwork Pipeline & Windows WebView2 Media Fix:**
   - Scan Steam's `HKCU\Software\Valve\Steam\SteamPath` registry key and recursively search `appcache/librarycache/<appid>/` (both flat and modern hashed subfolders) for vertical covers (`library_600x900`, `library_capsule`), wide capsules (`header`), hero banners (`library_hero`), and transparent logos (`logo`).
   - Return resolved per-game artwork URLs directly inside catalog queries (`GameCardView`) with zero-key public Steam CDN fallback (`shared.fastly.steamstatic.com`) whenever a Steam game's local cache file is absent.
   - Normalize Windows `\\?\` UNC prefixes and case-insensitive drive letters in `megabox-media://` path confinement so local images and videos always load cleanly in Windows WebView2.
3. **Dual-Layer Controller Engine & True 10-Foot Spatial Navigation:**
   - Switch Rust's Windows `gilrs` backend to native `xinput` (`default-features = false, features = ["xinput"]`) for rock-solid Xbox/XInput + Guide refocus support.
   - Add a 60fps WebView2 HTML5 Gamepad API (`navigator.getGamepads()`) poller in `apps/ui` covering Xbox, DualSense/DS4, Switch Pro, and DirectInput controllers immediately out of the box with live glyph switching and duplicate-event suppression.
   - Drive every screen, shelf, grid, button, menu, and modal through a unified DOM/zone spatial focus controller with crisp Steam Big Picture white focus outlines and automatic smooth scrolling.
4. **First-Class Easy Custom Games & Custom Artwork:**
   - Add native OS file/folder pickers (`rfd`) and typed IPC commands (`pick_file`, `add_custom_game`, `set_game_artwork`, `remove_game`) so users can add any `.exe`, `.lnk`, or emulated ROM and attach custom Cover / Hero / Logo images in seconds from the 10-foot UI.

## Scope / Guardrails

- Pure Rust core (`crates/megabox-core`) retains all SQLite `WAL`+`FTS5`, Smart Collections, zero-login Steam/Epic/GOG/Xbox/ROM importers, Argon2id Kiosk PIN, and zero-secret scraper architecture from ADR-0002/0003.
- All automated layers (Rust host tests, Vitest, Playwright 10-foot E2E, `devbox` Windows MSVC cross-build, and GitHub Actions `windows-latest` NSIS + Portable ZIP releases) remain green and mandatory.

## Consequences

- MegaBox looks, feels, and navigates like authentic open-source Steam Big Picture with zero visual clutter, instant artwork display across all Steam and custom games, responsive plug-and-play controller navigation, and dramatically smaller frontend bundles.
