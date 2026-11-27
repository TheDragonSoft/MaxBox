---
bump: none
surfaces: [app]
agent: ai-agent
branch: feat/video-snaps
date: 2026-11-27
---

### Summary

Video snaps playback: new VideoSnap component mounts a muted, looping, playsInline <video> after a 900ms focus dwell (config.video_snaps_enabled gates it; broken/missing snaps honestly fall back to the poster), wired into the Home spotlight lead card, Library poster capsules (per-capsule DOM focus), and the Game Details hero — always beneath the scrims/logo so text stays readable, with bp-hero-fade crossfades matching the Steam BP hero treatment. Mock backend advertises a ~2.5KB procedurally generated WebM (headless-Chromium canvas capture) so E2E asserts real playback; Tauri paths unchanged (maxbox-media:// streams real snap files). Zero Rust changes: backend already resolves GameArtwork.video.

### Verification

- pnpm run check:ui
- pnpm run build:ui
- pnpm run test:e2e (1 passed incl. 2 video-snap assertions)
- cargo fmt --all --check
- cargo clippy --workspace --all-targets -- -D warnings
- cargo test --workspace
- agent-kit gate --hook pre-commit

### Handoff / Follow-ups

- Reviewer SHIP-AS-IS with 5 NITs, all applied: positioned aspect container, effect deps [active, enabled], bp-hero-fade on hero snaps, honest duration comment, aria-hidden on decorative video.
