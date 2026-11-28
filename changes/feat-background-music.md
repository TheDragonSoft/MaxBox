---
bump: none
surfaces: [app, tooling]
agent: ai-agent
branch: feat/background-music
date: 2026-11-28
---

### Summary

Per-platform background music (second v1.1 item, built on the reserved MediaAssetKind::Music slot — no migrations): the local media indexer now binds a platform-default track (<MediaRoot>/<Platform>/Music/<Platform>.mp3) to every game of that platform lacking its own music (source platform_music; per-game matches always win; locked assets never touched), and upsert_media_asset gained change detection so unchanged bindings are never recounted in media_linked. Game Details plays the game's music via a hidden looping <audio> (background_music_enabled config, default on, Storage-page toggle) that unmounts on navigation AND on game-session start (new session_running store flag — ADR-0003 §7 suspend rule). Mock backend ships a procedurally generated ~4KB WAV for the E2E attached-assertion. Reviewer FIX applied (session suspension); NITs applied (sibling-consistent toggle read, onError fallback, honest linked counts).

### Verification

- cargo fmt --all --check
- cargo clippy --workspace --all-targets -- -D warnings
- cargo test --workspace (47 passed)
- pnpm run check:ui
- pnpm run build:ui
- pnpm run test:e2e
- ./tooling/check-windows.sh check
- agent-kit gate --hook pre-commit

### Handoff / Follow-ups

- Known honest gap: pure-gamepad desktop sessions may deny audible autoplay until one real pointer/key gesture (sticky activation)
- code claims presence only, never playback. Attract-mode screensaver intentionally keeps ambience. Remaining 1.1: theming.
