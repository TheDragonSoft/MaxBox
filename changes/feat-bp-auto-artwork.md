---
bump: minor
surfaces: [app, tooling, docs]
agent: ai-agent
branch: feat/bp-gamepadui-fresh
date: 2026-11-27
---

### Summary

Automatic zero-key artwork sync: new scrapers/steam_store.rs resolves any game title against the public Steam storefront catalog (storesearch + appdetails, verified keyless) and streams verified CDN artwork (header/library_600x900/hero/logo on shared.akamai.steamstatic.com) into the Media Root; new scrapers/auto.rs background pass (boot +4s and after every scan, paused during gameplay, honors user locks, capped at 250 games/run with 4-way concurrency) walks artless games and falls back to an auto-downloaded LaunchBox GamesDB Metadata.zip metadata cache; new typed ScrapeProgressEvent + db.list_games_without_media; UI toasts completion and refreshes shelves live.

### Verification

- cargo test --workspace (18 scrapers tests incl. new steam_store/auto units, bindings export), cargo clippy --workspace --all-targets -D warnings (clean), cargo fmt --all, pnpm run check:ui (2/2), pnpm run build:ui, pnpm run test:e2e (1/1)

### Handoff / Follow-ups

- None.
