---
bump: patch
surfaces: [ci, tooling]
agent: antigravity
branch: ci/warm-devbox-target-cache
date: 2026-11-27
---

### Summary

Pin shared CARGO_TARGET_DIR cache and 30m timeout on devbox-host Forgejo CI and honor CARGO_TARGET_DIR in tooling/check-windows.sh

### Verification

- agent-kit version --check
- agent-kit gate --ci
- agent-kit doctor
- CARGO_TARGET_DIR=/home/dev/.cache/megabox-ci-target ./tooling/check-windows.sh build

### Handoff / Follow-ups

- None
