---
bump: none
surfaces: [app, tooling, docs]
agent: ai-agent
branch: feat/attract-mode
date: 2026-11-27
---

### Summary

Attract mode idle showcase (pulled forward from the v1.1 deferrals, ADR-0003 amendment appended): after 90 idle seconds on a booted, overlay-free, session-free shell the full-screen showcase arms — rotating hero artwork with a slow Ken Burns drift and hero-fade crossfades, logo/title with honest fallbacks, platform+playtime caption, pulsing 'press any button' hint; honest empty state when no hero art exists. Dismissal input is swallowed (module-level attractJustDismissed flag + capture-phase pointerdown swallow) so dismissing can never double-act on a focused control; game sessions force-exit; prefers-reduced-motion neutralizes both animations. Config flag attract_mode_enabled (default on, Settings → System toggle) with regenerated bindings; e2e uses Playwright virtual clock (runFor 91s) to exercise the real idle path.

### Verification

- cargo fmt --all --check
- cargo clippy --workspace --all-targets -- -D warnings
- cargo test --workspace (38 passed)
- pnpm run check:ui
- pnpm run build:ui
- pnpm run test:e2e (1 passed incl. virtual-clock attract flow)
- ./tooling/check-windows.sh check
- agent-kit gate --hook pre-commit

### Handoff / Follow-ups

- Reviewer FIX applied (dismissal-input swallow) + pointerdown capture-phase click-through prevention
- ADR-0003 amendment appended rather than editing the decision line (ADRs are append-only). Remaining 1.1: RetroAchievements, per-platform music, theming.
