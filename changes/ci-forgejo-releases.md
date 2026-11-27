---
bump: patch
surfaces: [ci, tooling, docs]
agent: antigravity
branch: ci/forgejo-releases
date: 2026-11-27
---

### Summary

Add automated Forgejo tag-release workflow (.forgejo/workflows/forgejo-release.yml) and tooling/publish-forgejo-release.py publishing Portable ZIP, standalone GUI megabox.exe and SHA256SUMS.txt directly to Forgejo Releases

### Verification

- python3 ./tooling/publish-forgejo-release.py --tag v0.2.1 ... (published id=61 with 3 assets)
- agent-kit version --check
- agent-kit gate --ci
- agent-kit doctor

### Handoff / Follow-ups

- Verify automated v0.2.2 Forgejo Actions release workflow run on devbox-host
