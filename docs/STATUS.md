# STATUS — MegaBox Operational Snapshot

_Live snapshot & canonical verification commands (`<= 100` lines, enforced by `agent-kit gate`). Log branch work via `agent-kit note`._

## Snapshot

- **Current Version:** `0.3.0` (source of truth: `version.json`; synced sinks: `Cargo.toml`, `package.json`, `apps/ui/package.json`, `crates/megabox-win/tauri.conf.json`)
- **Primary Target:** Windows 10/11 `x86_64-pc-windows-msvc` ([ADR-0002](./adr/0002-windows-first-hybrid-architecture.md), [ADR-0003](./adr/0003-v1-product-and-ui-architecture.md), [ADR-0004](./adr/0004-pure-steam-big-picture-ux.md))
- **Primary Remote:** `origin` = Forgejo (`git@forgejo:GordyTheKat/MegaBox.git`, auto-mirrored to GitHub `TheDragonSoft/MegaBox`)
- **CI:** Fast host UI E2E + Rust tests + Windows `.exe` cross-checks in `.forgejo/workflows/devbox-ci.yml` (`devbox-host`); native `windows-latest` NSIS/Portable ZIP releases & perf gates in `.github/workflows/`

## Canonical Verification Commands

```bash
agent-kit doctor                  # Repo health: Forgejo remote, CI, hooks, docs, version sinks
agent-kit preflight               # Worktrees, conflict radar, required gates
agent-kit version --check         # Verify all 4 version sinks match version.json
agent-kit gate --hook pre-commit  # Docs budgets/allowlist, secrets, fragments
pnpm run check:ui                 # TypeScript strict check + Vitest unit tests
pnpm run build:ui                 # Vite production build (React + Tailwind v4 Steam Big Picture UI)
pnpm run test:e2e                 # Playwright 10-foot E2E against zero-PII mock backend
cargo fmt --all --check           # Rust formatting gate
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace            # Core SQLite/FTS5, importers, scrapers, Range & bindings.ts
./tooling/check-windows.sh check  # Cross-check & clippy against x86_64-pc-windows-msvc
./tooling/check-windows.sh build  # Cross-compile Tauri v2 Windows debug megabox.exe
```

## Quick Links

- [`AGENTS.md`](../AGENTS.md) · [`docs/README.md`](./README.md) · [`docs/architecture.md`](./architecture.md) · [`docs/testing.md`](./testing.md) · [`docs/release.md`](./release.md) · [`docs/adr/`](./adr/README.md)
