---
bump: none
surfaces: [app]
agent: ai-agent
branch: feat/theming
date: 2026-11-28
---

### Summary

Token-only theming completes the 1.1 backlog: three built-in themes (Steam Dark identity, Neon Arcade obsidian/cyan/rose, Clean Glass frosted/emerald) ship as compile-time constant tables applying all 17 --color-bp-* tokens to <html> with a data-theme attribute, applied on boot, refreshConfig and patchConfig (every config path, incl. onboarding). Customization gains a real theme picker (built-in themes only — user JSON packs load as metadata and honestly state that pack colors apply once pack support is wired); picker mirrors the applier's resolution exactly via exported resolveThemeId so a stale/empty active_theme never desyncs ring vs reality. Mock bootstrap returns the three manifests verbatim from themes.rs. Compile-time-typed token keys make a missing token a build error. Reviewer BLOCKER fixed (e2e theme-switch steps had been lost to the runtime crash — restored with neon-arcade + revert-to-steam-dark assertions) plus its FIXes and the red/rose differentiation in neon-arcade.

### Verification

- cargo fmt --all --check
- cargo clippy --workspace --all-targets -- -D warnings
- cargo test --workspace (47 passed)
- pnpm run check:ui
- pnpm run build:ui
- pnpm run test:e2e (incl. theme-switch assertions)
- ./tooling/check-windows.sh check
- agent-kit gate --hook pre-commit

### Handoff / Follow-ups

- Deferred reviewer NITs: ~25 hardcoded slate hex utilities (inputs, BpButton dark, OSK keys) remain off-palette islands under non-default themes — replace with bp tokens when theming scope widens
- user-pack color application needs the token-engine extension first. ALL a–h backlog items now resolved
- 1.0 exit checklist awaits the real-Windows dogfood pass.
