# CLAUDE.md — Agent Entrypoint

Read **[`AGENTS.md`](./AGENTS.md)** and **[`docs/STATUS.md`](./docs/STATUS.md)** first.

## 4-Step Loop

1. Run `agent-kit preflight` before editing.
2. Work on an isolated branch/worktree; always fetch, push, and open PRs against **`origin` (Forgejo)**.
3. Run all required verification gates honestly.
4. **Auto-finish:** Once verified, automatically run `agent-kit note --bump ... --summary "..." --verify "..."`, commit with Conventional Commits, and push to **`origin` (Forgejo)** without waiting to be asked.
