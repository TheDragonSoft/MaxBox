# Changelog

All notable changes to MegaBox are documented here.

## [0.3.0] — 2026-11-27

### Summaries

- **[app, docs]** Rebuild MegaBox as a pure Steam Big Picture (GamepadUI) launcher with working Windows XInput + HTML5 gamepad navigation, fixed Steam artwork & Windows media protocol resolution, and native custom game + artwork adding (ADR-0004).

### Features

- `9686940` feat(ui): rebuild pure Steam Big Picture UX, fix Windows gamepad & artwork, add custom game pickers

## [0.2.2] — 2026-11-27

### Summaries

- **[ci, tooling, docs]** Add automated Forgejo tag-release workflow (.forgejo/workflows/forgejo-release.yml) and tooling/publish-forgejo-release.py publishing Portable ZIP, standalone GUI megabox.exe and SHA256SUMS.txt directly to Forgejo Releases

### Maintenance & Docs

- `aebfacb` ci(forgejo): publish Windows portable releases directly to Forgejo Releases on v* tags
- `570e9d5` ci(forgejo): verify Windows cross-build without 500ing Forgejo artifact upload [skip-note]
- `7eaa0f8` ci(forgejo): switch artifact upload to actions/upload-artifact@v3 [skip-note]

## [0.2.1] — 2026-11-27

### Summaries

- **[ci]** Use Forgejo official upload-artifact@v4 in .forgejo/workflows/devbox-ci.yml to avoid GitHub GHESNotSupportedError on devbox-runner

- **[ci, tooling]** Pin shared CARGO_TARGET_DIR cache and 30m timeout on devbox-host Forgejo CI and honor CARGO_TARGET_DIR in tooling/check-windows.sh

### Maintenance & Docs

- `4653023` ci(forgejo): use shared devbox CARGO_TARGET_DIR cache and honor env in check-windows.sh
- `5d24f6f` ci(forgejo): use Forgejo official upload-artifact@v4 action

## [0.2.0] — 2026-11-26

### Summaries

- **[docs]** Codify MegaBox v1 product, Tauri v2 + React/Three.js UI shell, unified Game+LaunchTarget catalog, scraping, input, launch lifecycle, kiosk lock, and Windows packaging architecture in ADR-0003 and docs/architecture.md

- **[app, tooling, ci, docs]** Implement MegaBox v1 across 6 milestones per ADR-0003: SQLite WAL+FTS5 catalog, Smart Collections, Argon2id Kiosk PIN, zero-login PC storefront & multi-disc ROM importers, zero-key/BYO-key scrapers with OS keyring, Tauri v2 Windows shell with HTTP 206 Range streaming, gilrs gamepad daemon, launch/playtime tracker, unified React+Three.js 10-foot UI, tokenized themes, and Forgejo/GitHub CI + NSIS/Portable ZIP packaging

### Features

- `68a3c21` feat(ui): build unified 10-foot React + Three.js UI, tokenized themes, OSK and kiosk PIN modal
- `c7fd96b` feat(win): add Tauri v2 shell, typed IPC, Range media protocol, gamepad daemon and launcher
- `ee230e0` feat(scrapers): add SecretStore, local media indexer, LaunchBox XML/ZIP cache and BYO-key providers
- `f8bca38` feat(importers): add Steam, Epic, GOG, Xbox, standalone and multi-disc ROM scanners
- `4afc74f` feat(core): add SQLite WAL+FTS5 catalog, smart collections, portable config and kiosk PIN

### Maintenance & Docs

- `a66f51b` ci(release): wire UI E2E, NSIS/Portable Windows packaging, 10k perf thresholds and docs
- `c92e14e` docs(architecture): record ADR-0003 and v1 system architecture

## [0.1.0] — 2026-11-26

### Maintenance & Docs

- Initialized repository from Homelab DevKit template.
