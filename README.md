<p align="center">
  <img src="docs/screenshots/logo.svg" alt="MegaBox logo" width="640" />
</p>

<h1 align="center">MegaBox</h1>

<p align="center">
  <strong>Your entire game library, on the big screen.</strong><br/>
  A Windows-first 10-foot console launcher inspired by Steam Big Picture — Steam, Epic, GOG, Xbox and
  retro ROMs in one controller-first interface.
</p>

<p align="center">
  <a href="https://github.com/TheDragonSoft/MaxBox/actions/workflows/pages.yml"><img src="https://github.com/TheDragonSoft/MaxBox/actions/workflows/pages.yml/badge.svg" alt="Pages deploy"/></a>
  <a href="https://github.com/TheDragonSoft/MaxBox/releases/latest"><img src="https://img.shields.io/github/v/release/TheDragonSoft/MaxBox?label=release&display_name=tag" alt="Latest release"/></a>
  <a href="https://git.zimaserver.dpdns.org/GordyTheKat/MaxBox"><img src="https://img.shields.io/badge/primary%20repo-Forgejo-orange" alt="Primary repo: Forgejo"/></a>
  <a href="https://thedragonsoft.github.io/MaxBox/"><img src="https://img.shields.io/website?url=https%3A%2F%2Fthedragonsoft.github.io%2FMaxBox%2F&label=website" alt="Website"/></a>
</p>

<p align="center">
  <img src="docs/screenshots/home-whats-new.png" alt="MegaBox Home — spotlight carousel, Recent Games and What's New rails" width="100%" />
</p>

## ✨ Highlights

- **Pure Big Picture console UX** — expanding spotlight carousel, poster walls, cinematic game details, slide-over menus, white pill focus and a bottom console button bar. Built entirely with original React + Tailwind code.
- **Zero-login library import** — scans Steam, Epic, GOG and Xbox app installs plus standalone executables and ROM folders. No account sign-in anywhere.
- **Instant artwork** — reads Steam's local `librarycache` (covers, headers, heroes, logos), falls back to the public Steam CDN with zero API keys, and ships first-class custom artwork pickers.
- **Emulation built in** — RetroArch and standalone emulator profiles (Dolphin, DuckStation, PCSX2, Ryujinx…), multi-disc `.m3u`/CHD sets and per-region launch versions collapsed under one game.
- **Smart Collections** — declarative rule trees (favorites, couch co-op, backlog, platform, playtime ranges…) resolved live over SQLite with FTS5 search.
- **True 10-foot input** — dual-layer gamepad engine (native Rust XInput daemon + HTML5 Gamepad poller), geometric spatial focus across every screen, and a 10-foot on-screen keyboard.
- **Kiosk Mode** — Argon2id-backed PIN lock (digits *or* controller symbols) for cabinet and living-room use.
- **Honest empty states** — features that don't exist yet say so, in the same visual language.

## 📸 Screenshots

| | |
|---|---|
| ![Library](docs/screenshots/library.png) | ![Game Details](docs/screenshots/details-hero.png) |
| **Library** — LB/RB category tabs over a 2:3 poster wall | **Game Details** — hero art, stats row and launch-version switching |
| ![Personal Calendar](docs/screenshots/home-calendar.png) | ![Main Menu](docs/screenshots/menu-overlay.png) |
| **Recommended** — your personal calendar of recently added games | **Main Menu** — slide-over navigation with Power shortcuts |

More views live on the [marketing website](https://thedragonsoft.github.io/MaxBox/).

## 🚀 Getting Started

### Download (Windows 10 / 11, x64)

Grab the latest **NSIS installer** or **portable ZIP** from
[GitHub Releases](https://github.com/TheDragonSoft/MaxBox/releases/latest) (also published on the
[Forgejo releases page](https://git.zimaserver.dpdns.org/GordyTheKat/MaxBox/releases)).
Drop a `portable.txt` next to `megabox.exe` to keep all data beside the executable.

### Build from source

Prerequisites: **Rust** (stable, MSVC target) · **Node 20+** · **pnpm** (via `packageManager` field).

```bash
pnpm install                 # workspace deps

pnpm run dev:ui              # browser playground against the zero-PII mock library
pnpm run check:ui            # TypeScript strict + Vitest unit tests
pnpm run test:e2e            # Playwright 10-foot flow against the mock backend

pnpm run check:host          # cargo fmt + clippy -D warnings + workspace tests
pnpm run build:win           # cross-compile Windows megabox.exe (UI + Tauri bundle)
```

Native Windows development uses `.\tooling\dev-windows.ps1` (MSVC + WebView2).
`pnpm run build:win:release` produces the release bundle that CI wraps into NSIS / portable artifacts.

## 🎮 Controls

| Input | Action |
|---|---|
| **D-pad / Left stick** | Move spatial focus |
| **A / Enter** | Confirm |
| **B / Esc** | Back |
| **X / Tab** | Switch view (Home ⇄ Library) |
| **Y / F** | Toggle favorite |
| **LB · RB / PgUp · PgDn** | Previous / next tab |
| **Menu button / M** | Main menu |
| **View button / Q** | Quick access (power, volume, kiosk) |
| **Guide chord / G** | Refocus the console UI (configurable) |

Every screen is fully navigable by controller; keyboard mirrors the gamepad for desktop testing.

## 🧭 Documentation

- [Engineering rules (`AGENTS.md`)](./AGENTS.md) — the canonical protocol for humans and AI agents
- [Docs map](./docs/README.md) · [Live status](./docs/STATUS.md) · [Architecture](./docs/architecture.md) · [Testing](./docs/testing.md) · [Release](./docs/release.md)
- [Architecture Decision Records](./docs/adr/README.md) — why the UI looks like this ([ADR-0004](./docs/adr/0004-pure-steam-big-picture-ux.md))
- [Contributing](./CONTRIBUTING.md)

## 🏗 Under the hood

| Layer | Tech |
|---|---|
| Shell | **Tauri v2** + WebView2, `megabox-media://` Range streaming for artwork/video |
| UI | **React 19**, TypeScript strict, Tailwind v4 design tokens, Zustand |
| Core | Pure **Rust**: SQLite (WAL) + FTS5 catalog, storefront importers, scraper pipeline, XInput daemon |
| Security | Argon2id Kiosk PIN hashing; zero secrets in the frontend |

## 🤝 Contributing

Read [`CONTRIBUTING.md`](./CONTRIBUTING.md), branch from `main`
(`feat/`, `fix/`, `docs/`…), record your change with `agent-kit note`, and open a PR against the
[Forgejo repo](https://git.zimaserver.dpdns.org/GordyTheKat/MaxBox) — commits mirror to GitHub automatically.

---

<div align="center">

**MegaBox** — developed on [Forgejo](https://git.zimaserver.dpdns.org/GordyTheKat/MaxBox) · mirrored to [GitHub](https://github.com/TheDragonSoft/MaxBox) · [marketing site](https://thedragonsoft.github.io/MaxBox/)

*Independent open-source project — not affiliated with or endorsed by Valve Corporation.
"Steam" and "Big Picture" are trademarks of Valve; LaunchBox Big Box is a trademark of its respective owner.
All in-app artwork shown above is procedurally generated demo data.*

</div>
