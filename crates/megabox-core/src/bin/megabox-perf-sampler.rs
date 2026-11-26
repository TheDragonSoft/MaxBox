//! Deterministic zero-network benchmark sampler emitting `agent-kit perf` Schema v1 JSON.

use std::env;
use std::hint::black_box;
use std::time::Instant;

use megabox_core::collections::SmartRule;
use megabox_core::db::CatalogDb;
use megabox_core::model::Game;
use megabox_core::GameRecord;

fn measure<F: FnMut()>(warmup: usize, samples: usize, mut f: F) -> Vec<String> {
    for _ in 0..warmup {
        f();
    }
    let mut out = Vec::with_capacity(samples);
    for _ in 0..samples {
        let start = Instant::now();
        f();
        let elapsed_ms = start.elapsed().as_secs_f64() * 1_000.0;
        out.push(format!("{elapsed_ms:.4}"));
    }
    out
}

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

    // Scenario 1: catalog_normalize_1k (existing baseline)
    let fixture_1k: Vec<(String, &'static str)> = (0..1_000)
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

    let norm_samples = measure(warmup_count, samples_count, || {
        let mut count = 0usize;
        for (title, platform) in &fixture_1k {
            if let Some(rec) = GameRecord::new(black_box(title), black_box(platform)) {
                count += black_box(rec.id.len());
            }
        }
        black_box(count);
    });

    // Scenarios 2 & 3: 10,000-game SQLite FTS5 search + Smart Collection query
    let mut db = CatalogDb::open_in_memory().expect("open in-memory db");
    let games_10k: Vec<Game> = (0..10_000)
        .map(|i| {
            let platform_id = match i % 5 {
                0 => "windows",
                1 => "snes",
                2 => "ps2",
                3 => "arcade",
                _ => "gamecube",
            };
            let title = if i % 250 == 0 {
                format!("Chrono Odyssey Deluxe #{i:05}")
            } else {
                format!("Catalog Entry #{i:05} Edition")
            };
            let mut g = Game::new(&title, platform_id, 1_700_000_000 + i as i64).unwrap();
            g.release_year = Some(1990 + (i % 35) as u16);
            g.genres = if i % 3 == 0 {
                vec!["RPG".to_owned(), "Adventure".to_owned()]
            } else {
                vec!["Action".to_owned()]
            };
            g.max_players = Some(if i % 4 == 0 { 2 } else { 1 });
            g
        })
        .collect();
    db.bulk_upsert_games(&games_10k).expect("bulk seed 10k");

    let fts_samples = measure(warmup_count, samples_count, || {
        let rows = db
            .search_games_fts(black_box("Chrono Ody"), false, 50)
            .expect("fts query");
        black_box(rows.len());
    });

    let smart_rule = SmartRule::All {
        rules: vec![
            SmartRule::Platform {
                platform_id: "snes".to_owned(),
            },
            SmartRule::ReleaseYearRange {
                min: Some(1990),
                max: Some(1999),
            },
            SmartRule::MinPlayers { min: 2 },
        ],
    };
    let smart_samples = measure(warmup_count, samples_count, || {
        let rows = db
            .query_smart_rule(black_box(&smart_rule), false)
            .expect("smart query");
        black_box(rows.len());
    });

    println!(
        "{{\n  \"schemaVersion\": 1,\n  \"surface\": \"core\",\n  \"revision\": \"{}\",\n  \"scenarios\": [\n    {{\n      \"id\": \"catalog_normalize_1k\",\n      \"samples\": [{}]\n    }},\n    {{\n      \"id\": \"catalog_fts_search_10k\",\n      \"samples\": [{}]\n    }},\n    {{\n      \"id\": \"smart_collection_eval_10k\",\n      \"samples\": [{}]\n    }}\n  ]\n}}",
        revision.replace('"', ""),
        norm_samples.join(", "),
        fts_samples.join(", "),
        smart_samples.join(", ")
    );
}
