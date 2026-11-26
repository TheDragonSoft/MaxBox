---
bump: none
surfaces: [ci]
agent: antigravity
branch: ci/fix-forgejo-artifact-upload
date: 2026-11-26
---

### Summary

Use Forgejo official upload-artifact@v4 in .forgejo/workflows/devbox-ci.yml to avoid GitHub GHESNotSupportedError on devbox-runner

### Verification

- agent-kit gate --ci
- agent-kit doctor
- Forgejo Actions devbox-ci run

### Handoff / Follow-ups

- None
