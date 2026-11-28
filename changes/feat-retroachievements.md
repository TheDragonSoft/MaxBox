---
bump: none
surfaces: [app, tooling]
agent: ai-agent
branch: feat/retroachievements
date: 2026-11-28
---

### Summary

RetroAchievements integration (first v1.1 item): user credentials (username + Web API key) live in the OS keyring via SecretStore; new core client verified against the live RA docs + RAWeb source — X-API-Key header only (never in URLs, so reqwest error text can't leak it), API_GetGameList.php (per-console, session-cached per the docs' aggressive-caching guidance) with exact-title matching, API_GetGameInfoAndUserProgress.php for real per-achievement chips, verified console-ID map (Dreamcast=40, NDS=18, Arcade=27 — corrections vs commonly cited values), badge URLs on media.retroachievements.org. games.ra_game_id added via an ATOMIC migration 0002 (BEGIN IMMEDIATE/COMMIT so a crash can't brick the catalog); auto-resolved matches persist and stay user-correctable (SET MATCH BY ID with strict numeric validation, available in every state); details view gains an Achievements tab with honest not_configured/no_match/error/progress states and earned-first chips. Mock backend ships procedural fixtures; e2e covers the credentials flow. Reviewer's 4 FIXes applied: sanitized error text (status only), correctable progress-state matches, numeric-input guard, atomic migration.

### Verification

- cargo fmt --all --check
- cargo clippy --workspace --all-targets -- -D warnings
- cargo test --workspace (46 passed incl. 6 new RA tests + migration idempotency)
- pnpm run check:ui
- pnpm run build:ui
- pnpm run test:e2e
- ./tooling/check-windows.sh check
- agent-kit gate --hook pre-commit

### Handoff / Follow-ups

- One e2e flake observed once under CI-compile load, two clean passes after. Match clearing (set_game_ra_match(null)) exists at the IPC layer but has no UI affordance because auto-resolve would immediately re-persist — a user_cleared flag would need a schema note
- deferred. Remaining 1.1: per-platform background music, theming.
