# MegaBox Testing & Performance Guide

_Layered verification strategy following Homelab DevKit standards._

## 1. Verification Layers

1. **Static & hygiene gates:** `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `./tooling/check-windows.sh check`, `pnpm --filter @megabox/ui typecheck`, and `agent-kit gate` (4-tier docs, zero secrets, 4 synced version sinks, Conventional Commits).
2. **Unit & golden-fixture tests:**
   - Rust (`cargo test --workspace`): SQLite `WAL`+`FTS5`, Smart Collection SQL/in-memory parity, Argon2id Kiosk PIN, Steam VDF/ACF + nested hashed `librarycache` & CDN fallback, Epic `.item`, GOG `.info`, Xbox `MicrosoftGame.config`, standalone `.lnk`/`.exe`, `.m3u`/`.cue` multi-disc ROM collapsing, local drop-in media indexing, LaunchBox `Metadata.zip` streaming cache, HTTP `206` Range streaming + Windows/POSIX path confinement, and `tauri-specta` TypeScript export.
   - Frontend (`pnpm run check:ui`): Vitest controller classification/deduplication, Steam Big Picture Home/Library/Add Custom Game modal, and honesty `"—"` invariant checks.
3. **Property & wire-contract tests:** `proptest` fuzzing on slugify, FTS5 sanitizer, VDF, ROM filename, and `.lnk` parsers, plus `tauri-specta` TypeScript contract export test (`apps/ui/src/bindings.ts`).
4. **Isolated E2E tests:** Playwright behavioral suite (`pnpm run test:e2e`) running against an isolated Vite mock server (port `4188`, `VITE_MOCK_MODE=1`) exercising Steam Big Picture Home Hero & Posters, 10-foot keyboard/controller spatial nav, Library LB/RB tabs, OSK search, Game Details green PLAY & version switcher, Add Custom Game modal, 2-step Power confirm, and Kiosk PIN lock/unlock.
5. **Performance regression gate:** Interleaved base-vs-head median (`p50`) comparison via `agent-kit perf` against `performance/thresholds.json` (`catalog_normalize_1k`, `catalog_fts_search_10k`, `smart_collection_eval_10k`).

## 2. Performance Gate Usage

Emit Schema v1 JSON via the deterministic zero-network sampler and compare:

```bash
mkdir -p performance/results
cargo run --release -p megabox-core --bin megabox-perf-sampler -- --revision base > performance/results/base.json
cargo run --release -p megabox-core --bin megabox-perf-sampler -- --revision head > performance/results/head.json
agent-kit perf compare \
  --base performance/results/base.json \
  --head performance/results/head.json \
  --thresholds performance/thresholds.json \
  --out performance/results
```

A scenario blocks only when head `p50` regresses beyond **both** `maxRegressionPercent` and `minAbsoluteDeltaMs`. Never commit `performance/results/`.
