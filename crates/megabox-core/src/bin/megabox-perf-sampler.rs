//! Deterministic zero-network benchmark sampler emitting `agent-kit perf` Schema v1 JSON.

use std::env;
use std::hint::black_box;
use std::time::Instant;

use megabox_core::GameRecord;

fn main() {
    let mut revision = String::from("working-tree");
    let mut samples_count: usize = 15;
    let warmup_count: usize = 3;

    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--revision" => {
                if let Some(rev) = args.next() {
                    revision = rev;
                }
            }
            "--samples" => {
                if let Some(n) = args.next().and_then(|v| v.parse::<usize>().ok()) {
                    samples_count = n.max(1);
                }
            }
            _ => {}
        }
    }

    let fixture: Vec<(String, &'static str)> = (0..1_000)
        .map(|i| {
            let platform = match i % 4 {
                0 => "Steam",
                1 => "SNES",
                2 => "Arcade (MAME)",
                _ => "PlayStation 2",
            };
            (
                format!("Sample Game Title #{i:04} — Collector's Edition (USA, Rev 2)"),
                platform,
            )
        })
        .collect();

    let run_batch = || {
        let mut count = 0usize;
        for (title, platform) in &fixture {
            if let Some(rec) = GameRecord::new(black_box(title), black_box(platform)) {
                count += black_box(rec.id.len());
            }
        }
        black_box(count)
    };

    for _ in 0..warmup_count {
        run_batch();
    }

    let mut samples_ms = Vec::with_capacity(samples_count);
    for _ in 0..samples_count {
        let start = Instant::now();
        run_batch();
        let elapsed_ms = start.elapsed().as_secs_f64() * 1_000.0;
        samples_ms.push(format!("{elapsed_ms:.4}"));
    }

    println!(
        "{{\n  \"schemaVersion\": 1,\n  \"surface\": \"core\",\n  \"revision\": \"{}\",\n  \"scenarios\": [\n    {{\n      \"id\": \"catalog_normalize_1k\",\n      \"samples\": [{}]\n    }}\n  ]\n}}",
        revision.replace('"', ""),
        samples_ms.join(", ")
    );
}
