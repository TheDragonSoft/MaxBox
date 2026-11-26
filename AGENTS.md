# AGENTS.md — MegaBox Engineering Protocol

_Canonical rulebook for humans and AI agents. Living truth lives in [`docs/`](./docs/README.md); immutable decisions live in [`docs/adr/`](./docs/adr/README.md)._

---

## 1. Project Overview

**MegaBox** — Windows-first 10-foot console & arcade launcher fusing Steam Big Picture GamepadUI with LaunchBox Big Box

## 2. Read-First Map

1. Run `agent-kit preflight` and check [`docs/STATUS.md`](./docs/STATUS.md) (version, worktrees, verification commands).
2. Read [`docs/README.md`](./docs/README.md) to find the evergreen doc for your task (`architecture.md`, `testing.md`, `release.md`).
3. Check [`docs/adr/`](./docs/adr/README.md) before altering or reverting architectural choices.

## 3. Golden Rules

1. **Honesty doctrine:** Never fabricate data, metrics, paths, or passing test claims. Report empty/failed results honestly.
2. **Zero secrets in git:** Never commit `.env`, API keys, tokens, `.pem`, or `.keystore` files (enforced by `agent-kit gate`).
3. **4-tier docs hygiene:** Never drop dated audits, demos, or essays into `docs/` or `docs/STATUS.md`. Keep evergreen docs under their line budgets, put architectural decisions in `docs/adr/NNNN-slug.md`, and log branch changes via `agent-kit note`.
4. **Conflict-free versioning:** Never edit the version source file or `CHANGELOG.md` directly on feature branches; `agent-kit rollup` bumps SemVer atomically on `main`.
5. **Scope & safety:** Work on isolated branches (`feat/`, `fix/`, `refactor/`, `test/`, `docs/`, `chore/`, `ci/`). Never touch sibling worktrees or rewrite shared history.

## 4. Git Remotes, CI/CD & Auto-Finish

- **Forgejo-first (`origin` = Forgejo, [ADR-0001](./docs/adr/0001-forgejo-first-git-and-ci.md)):** Always fetch, branch, push, and open PRs against **`origin`** (`git@forgejo:GordyTheKat/MegaBox.git`, auto-mirrored to GitHub `TheDragonSoft/MegaBox`). Never push directly to `github` unless asked.
- **CI split:** Fast Linux checks live in `.forgejo/workflows/` (`devbox-host`); multi-OS release builds, Pages, and heavy suites stay in `.github/workflows/`.
- **Auto-finish:** Once approved work is complete and all verification gates pass, automatically run `agent-kit note ...`, commit with Conventional Commits, and push to **`origin` (Forgejo)** without waiting to be asked.
