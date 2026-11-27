---
bump: minor
surfaces: [app]
agent: ai-agent
branch: feat/sfx-animations
date: 2026-11-27
---

### Summary

Console sound design + motion polish: original WebAudio synth engine (nav tick, confirm/back chirps, error buzz, boot pad — zero audio assets), sounds wired into the central 10-foot input router + error toasts + boot; boot splash with logo and animated loading bar; view-swap rise+fade on route changes; hero artwork crossfade on spotlight changes; staggered card entrances on Home shelves/grids; interface-sound toggle + volume in Quick Access; prefers-reduced-motion disables all motion.

### Verification

- pnpm exec tsc --noEmit (clean), vitest 2/2, vite build (349.52 kB js), Playwright E2E 1/1, visual capture verified hero crossfade + stagger

### Handoff / Follow-ups

- None.
