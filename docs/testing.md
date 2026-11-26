# MegaBox Testing & Performance Guide

_Layered verification strategy following Homelab DevKit standards._

## 1. Verification Layers

1. **Static & hygiene gates:** `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `./tooling/check-windows.sh check`, and `agent-kit gate` (4-tier docs, zero secrets, version sinks, Conventional Commits).
2. **Unit & golden-fixture tests:** Pure domain tests in `crates/megabox-core` verifying honesty invariants (missing year/developer stays `None`, blank entries rejected) and cross-OS slug determinism.
3. **Property / contract tests:** Fuzz/invariant checks on ROM/manifest parsers and cross-language wire contracts as UI layers land.
4. **Isolated E2E tests:** Zero-PII sandbox library directories (`tempdir`), never mutating real Steam/LaunchBox installs or OS keyrings.
5. **Performance regression gate:** Interleaved base-vs-head median (`p50`) comparison via `agent-kit perf` against `performance/thresholds.json`.

## 2. Performance Gate Usage

Emit Schema v1 JSON via the deterministic zero-network sampler (`catalog_normalize_1k`) and compare:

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
