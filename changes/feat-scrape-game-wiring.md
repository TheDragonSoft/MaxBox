---
bump: minor
surfaces: [app, tooling]
agent: ai-agent
branch: feat/scrape-game-wiring
date: 2026-11-27
---

### Summary

Wire the four BYO-key scrapers (SteamGridDB, IGDB, ScreenScraper, EmuMovies) end to end: new scrapers::game_pipeline keyed pipeline (providers run only when every credential is configured, per-provider failures isolated as warnings), scrape_game on-demand IPC command with kiosk EditGame gate + bounded HTTP client and an honest no-providers error, Scrape After Import setting gating the background pass (boot + post-scan), keyed-first auto pass with zero-key fallback, and 'Scrape metadata & artwork…' SCRAPE NOW action in the Game Properties General page. apply_scraped_metadata now reports whether anything actually changed (locked/empty/identical values never bump updated_at or claim metadata_updated).

### Verification

- cargo fmt --all --check
- cargo clippy --workspace --all-targets -- -D warnings
- cargo test --workspace (38 passed)
- pnpm run check:ui
- pnpm run build:ui
- pnpm run test:e2e (1 passed incl. scrape flow)
- ./tooling/check-windows.sh check
- agent-kit gate --hook pre-commit

### Handoff / Follow-ups

- Deferred reviewer NITs: properties-modal Escape closes the whole Details view (needs overlay back-stack entry) and scrape_igdb fetches an OAuth token per game (consider a per-pass token cache). Attract-mode/UI-polish work comes next per backlog order.
