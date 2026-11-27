# ADR-0005: MaxBox Product Rebrand & Legacy Data-Dir Migration

- **Status:** Accepted
- **Date:** 2026-11-27

## Context

The Forgejo/GitHub repositories are named `MaxBox`, but every user-facing and
internal identifier still carried the original product name (`MegaBox`) —
release titles, the UI wordmark, the binary (`megabox.exe`), the WebView2 media
protocol (`megabox-media://`), and the data directory
(`%LOCALAPPDATA%\MegaBox`). Running a public launch under two different names
was confusing, and the mismatch showed up directly on the release pages.

## Decision

1. **Full rebrand to MaxBox.** All display surfaces (UI wordmark, boot splash,
   README, marketing site, release titles, window title) and internal
   identifiers (crate names `maxbox-core` / `maxbox-win`, binary
   `maxbox.exe`, protocol `maxbox-media://`, registry Run-key value, package
   `@maxbox/ui`) now use the MaxBox name.
2. **One-time data migration preserves v0.x libraries.** At startup, before
   any storage is opened, `migrate_legacy_brand_data_dir` moves the legacy
   `%LOCALAPPDATA%\MegaBox` directory to `%LOCALAPPDATA%\MaxBox` when the
   legacy directory exists and the new one does not, then rewrites
   `settings.toml` media-root prefixes that pointed into the old directory.
   Portable-mode installs are unaffected (data stays beside the executable).
   Migration failures surface as honest startup warnings and never block the
   app from running with a fresh data directory.
3. **Append-only history untouched.** Existing ADRs, CHANGELOG entries, and
   worklog archives keep their original MegaBox-era naming; this ADR is the
   marker for the rename. Release titles and asset names carry `MaxBox` /
   `maxbox-*` from v0.4.1 forward.

## Scope / Guardrails

- The migration is idempotent: it is a no-op when the legacy directory is
  absent or the new directory already exists.
- Zero secrets or credentials are affected: scraper keys live in the OS
  keyring scoped to the running user, not the data directory.
- All existing tests, FTS5 catalog data, media layouts, and the
  `portable.txt` marker behavior remain unchanged.

## Consequences

- v0.x users upgrade with zero data loss and zero manual steps.
- Branding is consistent across Forgejo, GitHub, releases, the marketing site,
  and the product UI from the next release onward.
