---
bump: none
surfaces: [app]
agent: ai-agent
branch: main
date: 2026-11-27
---

### Summary

Windows CI caught the legacy data migration missing TOML-escaped backslash paths: the settings.toml media-root rewrite now handles both raw and escaped legacy prefixes (plus a raw-form test), fixing the v0.5.0 tagged build.

### Verification

- cargo test -p maxbox-core --lib (21 passed incl. 3 migration tests), clippy -D warnings clean, cargo fmt

### Handoff / Follow-ups

- None.
