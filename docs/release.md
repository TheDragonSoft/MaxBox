# MegaBox Release & CI Runbook

## 1. Forgejo-First Workflow ([ADR-0001](./adr/0001-forgejo-first-git-and-ci.md))

- Push branches, PRs, and annotated release tags (`vX.Y.Z`) to **`origin` (Forgejo)**. Forgejo mirrors to GitHub automatically.
- **Forgejo Actions (`.forgejo/workflows/`):**
  - `devbox-ci.yml`: Fast single-pass checks on `devbox-host` (hygiene gate, UI unit/build/Playwright E2E, Rust tests, and `x86_64-pc-windows-msvc` `megabox.exe` cross-build using shared `/home/dev/.cache/megabox-ci-target`).
  - `forgejo-release.yml`: Triggered on `v*` tags (or manual dispatch) to cross-compile the release Windows GUI binary, package `megabox-<tag>-portable-win64.zip` + `megabox-<tag>-win64.exe` + `SHA256SUMS.txt`, and publish them straight to Forgejo's **Releases** page via `tooling/publish-forgejo-release.py`.
- **GitHub Actions (`.github/workflows/`):** Native `windows-latest` NSIS + Portable ZIP releases (`release.yml`), base-vs-head perf sampling (`performance.yml`), and SemVer rollups (`version-bump.yml`).

## 2. Windows Release Packaging ([ADR-0003](./adr/0003-v1-product-and-ui-architecture.md))

- Tagged `v*` pushes automatically publish Portable ZIP + release `.exe` + `SHA256SUMS.txt` on **Forgejo Releases**, and mirror to GitHub `windows-latest` to publish the **NSIS Windows installer (`.exe`)** + **Portable ZIP (`portable.txt`)** + `SHA256SUMS.txt` on **GitHub Releases**.
- MegaBox performs only a passive, non-blocking update check against GitHub Releases (`check_for_update`) and never runs silent background installers.

## 3. Versioning & SemVer Rollup

1. Feature branches never edit `version.json` or `CHANGELOG.md` — run `agent-kit note --bump <none|patch|minor|major> ...`.
2. On merge to `main`, run `agent-kit rollup --apply --tag` (locally or in CI) to bump SemVer across all 4 sinks (`Cargo.toml`, `package.json`, `apps/ui/package.json`, `crates/megabox-win/tauri.conf.json`), update `CHANGELOG.md` and `docs/STATUS.md`, archive fragments into `docs/worklog/YYYY-MM.md`, and tag `vX.Y.Z`.
