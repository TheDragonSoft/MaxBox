# Contributing to MegaBox

Human contributors and AI agents share the protocol in **[`AGENTS.md`](./AGENTS.md)** and **[`docs/README.md`](./docs/README.md)**.

## Quickstart

1. Install hooks: `agent-kit hooks`
2. Check workspace & gates: `agent-kit preflight` (or `agent-kit doctor`)
3. Branch from `main` and push to **`origin` (Forgejo)** — commits mirror to GitHub automatically.
4. Record your change: `agent-kit note --bump <none|patch|minor|major> --summary "..." --verify "..."`
5. Commit with Conventional Commits (`feat:`, `fix:`, `perf:`, `refactor:`, `test:`, `docs:`, `chore:`, `ci:`).
