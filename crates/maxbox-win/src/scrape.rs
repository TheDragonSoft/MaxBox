//! Background artwork & metadata sync glue: spawns the automatic pass at boot
//! and after library scans, emitting typed progress events to the 10-foot UI.
//! The pass uses BYO-key providers when the user configured credentials and
//! can be disabled entirely via `scrape_after_import`.

use std::sync::atomic::Ordering;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

use crate::ipc::AppState;
use maxbox_core::scrapers::auto::{auto_scrape_missing, AutoScrapeConfig};

/// Typed progress event for the automatic artwork & metadata sync.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct ScrapeProgressEvent {
    /// "started" | "complete"
    pub phase: String,
    pub examined: u32,
    pub artwork_updated: u32,
    pub metadata_updated: u32,
    pub message: Option<String>,
}

/// Spawns the background artwork sync: waits `delay_ms`, then walks every
/// artless game through the scrape pipeline (BYO-key providers when the user
/// configured credentials, zero-key Steam storefront CDN + LaunchBox metadata
/// otherwise). Pauses politely while a game session is running and emits
/// start/complete events for the UI.
pub fn spawn_background_artwork_sync(app: AppHandle, delay_ms: u64) {
    tauri::async_runtime::spawn(async move {
        if delay_ms > 0 {
            tokio::time::sleep(Duration::from_millis(delay_ms)).await;
        }
        run_sync(app).await;
    });
}

async fn run_sync(app: AppHandle) {
    // Honor the `scrape_after_import` setting: when disabled this pass is a
    // silent no-op (no events, no network) for both boot and post-scan runs.
    {
        let state = app.state::<AppState>();
        let enabled = state
            .config
            .read()
            .map(|c| c.scrape_after_import)
            .unwrap_or(true);
        if !enabled {
            return;
        }
    }

    // Defer while a game session owns the screen; retry a few times, then give
    // up until the next scan/boot triggers us again.
    {
        let state = app.state::<AppState>();
        for _ in 0..6 {
            if !state.input_paused.load(Ordering::Relaxed) {
                break;
            }
            tokio::time::sleep(Duration::from_secs(30)).await;
        }
        if state.input_paused.load(Ordering::Relaxed) {
            return;
        }
    }

    let _ = ScrapeProgressEvent {
        phase: "started".to_owned(),
        examined: 0,
        artwork_updated: 0,
        metadata_updated: 0,
        message: None,
    }
    .emit(&app);

    let (db, media_root, data_dir, http, secrets) = {
        let state = app.state::<AppState>();
        let cfg = state.config.read().map(|c| c.clone()).unwrap_or_default();
        (
            std::sync::Arc::clone(&state.db),
            cfg.effective_media_root(&state.paths),
            state.paths.data_dir.clone(),
            state.http.clone(),
            Some(std::sync::Arc::clone(&state.secrets)),
        )
    }; // state borrow ends here — no guards held across the long network pass

    let summary = auto_scrape_missing(
        db,
        media_root,
        data_dir.into(),
        http,
        secrets,
        AutoScrapeConfig::default(),
    )
    .await;

    let _ = ScrapeProgressEvent {
        phase: "complete".to_owned(),
        examined: summary.examined,
        artwork_updated: summary.artwork_updated,
        metadata_updated: summary.metadata_updated,
        message: summary.warnings.first().cloned(),
    }
    .emit(&app);
}
