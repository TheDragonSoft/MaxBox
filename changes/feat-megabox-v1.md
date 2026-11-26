---
bump: minor
surfaces: [app, tooling, ci, docs]
agent: antigravity
branch: feat/megabox-v1
date: 2026-11-26
---

### Summary

Implement MegaBox v1 across 6 milestones per ADR-0003: SQLite WAL+FTS5 catalog, Smart Collections, Argon2id Kiosk PIN, zero-login PC storefront & multi-disc ROM importers, zero-key/BYO-key scrapers with OS keyring, Tauri v2 Windows shell with HTTP 206 Range streaming, gilrs gamepad daemon, launch/playtime tracker, unified React+Three.js 10-foot UI, tokenized themes, and Forgejo/GitHub CI + NSIS/Portable ZIP packaging

### Verification

- agent-kit doctor
- agent-kit gate --ci
- pnpm run check:ui
- pnpm run build:ui
- pnpm run test:e2e
- cargo fmt --all --check
- cargo clippy --workspace --all-targets -- -D warnings
- cargo test --workspace
- ./tooling/check-windows.sh check
- ./tooling/check-windows.sh build

### Handoff / Follow-ups

- Validate physical Xbox/DualSense controller glyphs, WASAPI volume, live Steam/emulator session tracking, and NSIS/Portable ZIP builds on Windows 10/11
- v1.1 scope covers Attract Mode, UI SFX/BGM, and Achievements
