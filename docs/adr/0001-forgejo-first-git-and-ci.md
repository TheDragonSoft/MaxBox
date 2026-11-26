# ADR-0001: Forgejo-First Git Remote & Split Forgejo/GitHub CI

- **Status:** Accepted
- **Date:** 2026-11-26

## Context

Personal repositories are hosted primarily on the self-hosted homelab Forgejo server (`http://192.168.2.212:3000`) with `devbox-runner` (`devbox-host`) warm caches, with automatic `sync_on_commit` mirroring to GitHub.

## Decision

1. **`origin` = Forgejo (`git@forgejo:GordyTheKat/MegaBox.git`):** Always fetch, branch, push, tag, and open PRs against `origin`. Never push directly to `github` unless explicitly requested.
2. **`.forgejo/workflows/`:** Fast local Linux unit/lint/gate checks on `devbox-host`. Forgejo ignores `.github/workflows/` whenever `.forgejo/workflows/` exists.
3. **`.github/workflows/`:** Reserved for multi-OS release builds, GitHub Pages, SemVer rollups, and heavy/emulator suites.
