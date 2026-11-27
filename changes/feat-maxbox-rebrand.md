---
bump: minor
surfaces: [app, tooling, ci, docs]
agent: ai-agent
branch: feat/maxbox-rebrand
date: 2026-11-27
---

### Summary

Full product rebrand MegaBox -> MaxBox (ADR-0005): crates maxbox-core/maxbox-win, binary maxbox.exe, media protocol maxbox-media://, data dir %LOCALAPPDATA%/MaxBox with one-time legacy migration (dir rename + settings.toml media-root prefix rewrite, tested), updater slug, registry Run key, release scripts/workflows (MaxBox release titles, maxbox-* assets), @maxbox/ui package, UI strings/wordmarks, README + marketing site.

### Verification

- cargo test --workspace (22 tests incl. both migration tests, bindings regenerated), clippy -D warnings clean, pnpm install (lockfile), tsc clean, vitest 2/2, e2e 1/1, zero megabox occurrences outside historical ADRs/CHANGELOG/worklog

### Handoff / Follow-ups

- None.
