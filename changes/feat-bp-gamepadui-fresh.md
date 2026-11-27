---
bump: minor
surfaces: [app, tooling, docs]
agent: ai-agent
branch: feat/bp-gamepadui-fresh
date: 2026-11-27
---

### Summary

Rebuild apps/ui from scratch as a pure Steam Big Picture-style console UI (original code): expanding hero carousel + What's New/Friends/Recommended rails, poster-wall Library with LB/RB tabs, cinematic Game Details with properties modal, console Settings, main-menu/search/profile/quick-access/OSK overlays, onboarding wizard; new spatial focus engine + dual-layer gamepad input; kept Tauri bindings & IPC mock untouched; rewrote unit + Playwright E2E to the new flows.

### Verification

- pnpm run check:ui (tsc --noEmit + vitest 2/2), pnpm run build:ui (vite 344.97 kB js), pnpm run test:e2e (Playwright 1/1), agent-kit gate --hook pre-commit (exit 0), agent-kit version --check (4/4)

### Handoff / Follow-ups

- None.
