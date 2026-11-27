---
bump: none
surfaces: [app, tooling]
agent: ai-agent
branch: feat/launch-hooks
date: 2026-11-27
---

### Summary

Settings completion: Launch at Startup toggle (Power page) wires the orphaned config.launch_on_startup through save_settings -> os set_launch_on_startup (Windows Run key); per-target pre-launch / post-exit hooks editor on the Game Properties versions page backed by the new set_launch_target_hooks IPC command (kiosk EditGame gate, trim/empty clears the hook) — launcher.rs already executes both hooks around the session. Reviewer's stale-props FIX applied: fresh details are pushed to the parent after saves so remounting editors can never re-seed (or silently clear) saved hooks; also tightened the missing kiosk gate on the pre-existing set_default_target command (Rust + mock parity).

### Verification

- cargo fmt --all --check
- cargo clippy --workspace --all-targets -- -D warnings
- cargo test --workspace (38 passed)
- pnpm run check:ui
- pnpm run build:ui
- pnpm run test:e2e (1 passed incl. hooks editor flow)
- ./tooling/check-windows.sh check
- agent-kit gate --hook pre-commit

### Handoff / Follow-ups

- Reviewer NIT 3 (JS trim strips U+FEFF, Rust str::trim does not) accepted as-is: unreachable via the UI. Gamepad text entry for hook fields relies on the Library OSK pattern — a modal OSK for text inputs is potential future polish.
