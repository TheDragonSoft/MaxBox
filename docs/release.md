# MegaBox Release & CI Runbook

## 1. Forgejo-First Workflow ([ADR-0001](./adr/0001-forgejo-first-git-and-ci.md))

- Push branches, PRs, and annotated release tags (`vX.Y.Z`) to **`origin` (Forgejo)**. Forgejo mirrors to GitHub automatically.
- **Forgejo Actions (`.forgejo/workflows/devbox-ci.yml`):** Fast single-pass checks on `devbox-host` (warm caches, 14-day artifact retention).
- **GitHub Actions (`.github/workflows/`):** Multi-OS releases, GitHub Pages, and SemVer rollups (`version-bump.yml`).

## 2. Versioning & SemVer Rollup

1. Feature branches never edit `version.json` or `CHANGELOG.md` — run `agent-kit note --bump <none|patch|minor|major> ...`.
2. On merge to `main`, run `agent-kit rollup --apply --tag` (locally or in CI) to bump SemVer, stamp sinks, update `CHANGELOG.md` and `docs/STATUS.md`, archive fragments into `docs/worklog/YYYY-MM.md`, and tag `vX.Y.Z`.
