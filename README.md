# MegaBox

**MegaBox** is an open-source, Windows-first 10-foot **Steam Big Picture (`GamepadUI`)** style game launcher with automatic PC storefront scanning (Steam, Epic, GOG, Xbox), effortless custom/non-Steam game & artwork adding, and built-in emulator support.

## Quickstart

### On `devbox` (Linux Host Cross-Compiling for Windows)
```bash
agent-kit doctor                  # Audit repo health, hooks, docs, and Forgejo remote
agent-kit preflight               # Check version sync, worktrees, and required gates
pnpm run check:host               # Format, Clippy (-D warnings), and unit tests
pnpm run build:win                # Cross-compile native Windows x64 megabox.exe (~0.3s)
```

### On Windows 10 / 11 (Native MSVC)
```powershell
.\tooling\dev-windows.ps1
```

## Documentation

- Engineering rules: [`AGENTS.md`](./AGENTS.md)
- Documentation map: [`docs/README.md`](./docs/README.md)
- Live status & commands: [`docs/STATUS.md`](./docs/STATUS.md)
- Architecture & ADRs: [`docs/architecture.md`](./docs/architecture.md) · [`docs/adr/`](./docs/adr/README.md)
