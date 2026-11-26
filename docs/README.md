# MegaBox Documentation System

This repository uses the **Homelab DevKit 4-tier documentation system**, enforced automatically by `agent-kit gate`.

| Tier | Location | Purpose | Mutability |
|---|---|---|---|
| **1. Entrypoints** | `README.md`, `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md` | Overview & canonical rules | Living (tight caps) |
| **2. Evergreen Docs** | `docs/*.md` (allowlisted below) | Current truth only — no dated audits | Updated in place |
| **3. Decisions (ADRs)** | [`docs/adr/`](./adr/README.md) | Numbered `NNNN-slug.md` architectural records | Append-only |
| **4. Change History** | `changes/*.md` → `CHANGELOG.md` + `docs/worklog/` | Per-branch summaries, verification & handoffs | Automated via `agent-kit rollup` |

## Evergreen Doc Allowlist

| File | Scope | Budget |
|---|---|---:|
| [`docs/README.md`](./README.md) | Documentation system index | ≤ 90 lines |
| [`docs/STATUS.md`](./STATUS.md) | Live version snapshot & canonical commands | ≤ 100 lines |
| [`docs/architecture.md`](./architecture.md) | System architecture, data boundaries & layout | ≤ 180 lines |
| [`docs/testing.md`](./testing.md) | Layered testing & median performance gate | ≤ 200 lines |
| [`docs/release.md`](./release.md) | SemVer rollup, Forgejo/GitHub CI & releases | ≤ 120 lines |
