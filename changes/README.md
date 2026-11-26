# Change Fragments (`changes/`)

Record one conflict-free handoff & SemVer fragment per branch using:

```bash
agent-kit note --bump <none|patch|minor|major> --summary "<what & why>" --verify "<commands run>"
```

On merge to `main`, `agent-kit rollup --apply` rolls these up into `CHANGELOG.md` and archives them to `docs/worklog/YYYY-MM.md`.
