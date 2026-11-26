# STATUS — MegaBox Operational Snapshot

_Live snapshot & canonical verification commands (`<= 100` lines, enforced by `agent-kit gate`). Log branch work via `agent-kit note`._

## Snapshot

- **Current Version:** `0.1.0` (source of truth: `version.json`; synced sinks: `Cargo.toml`, `package.json`)
- **Primary Target:** Windows 10/11 `x86_64-pc-windows-msvc` ([ADR-0002](./adr/0002-windows-first-hybrid-architecture.md))
- **Primary Remote:** `origin` = Forgejo (`git@forgejo:GordyTheKat/MegaBox.git`, auto-mirrored to GitHub `TheDragonSoft/MegaBox`)
- **CI:** Fast host + Windows `.exe` cross-checks in `.forgejo/workflows/devbox-ci.yml` (`devbox-host`); native `windows-latest` releases & perf gates in `.github/workflows/`

## Canonical Verification Commands

```bash
agent-kit doctor                  # Repo health: Forgejo remote, CI, hooks, docs, version sinks
agent-kit preflight               # Worktrees, conflict radar, required gates
agent-kit version --check         # Verify Cargo.toml & package.json match version.json
agent-kit gate --hook pre-commit  # Docs budgets/allowlist, secrets, fragments
cargo fmt --all --check           # Rust formatting gate
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace            # Pure core unit & honesty tests
./tooling/check-windows.sh check  # Cross-check & clippy against x86_64-pc-windows-msvc
./tooling/check-windows.sh build  # Cross-compile debug megabox.exe (~0.3s)
```

## Quick Links

- [`AGENTS.md`](../AGENTS.md) · [`docs/README.md`](./README.md) · [`docs/architecture.md`](./architecture.md) · [`docs/testing.md`](./testing.md) · [`docs/release.md`](./release.md) · [`docs/adr/`](./adr/README.md)
