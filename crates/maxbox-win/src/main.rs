// Hide the Win32 console window in release builds so the 10-foot UI launches cleanly.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod input;
mod ipc;
mod keyring;
mod launcher;
mod media_protocol;
mod os;
#[cfg(not(windows))]
mod os_stub;
#[cfg(windows)]
mod os_windows;
mod scrape;
mod themes;
mod updater;

use crate::input::spawn_gamepad_daemon;
use crate::ipc::{specta_builder, AppState};
use crate::keyring::create_platform_secret_store;
use crate::media_protocol::serve_media_request;
use maxbox_core::config::{AppConfig, AppPaths};
use maxbox_core::db::CatalogDb;
use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex, RwLock};
use tauri::Manager;

fn main() {
    // One-time legacy rebrand migration (ADR-0005): v0.x installs keep their
    // library, settings and media when the data dir moves MegaBox → MaxBox.
    if let Err(err) =
        maxbox_core::migrate_legacy_brand_data_dir(&maxbox_core::default_app_data_dir())
    {
        eprintln!("MaxBox warning: {err}");
    }

    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(Path::to_path_buf));
    let paths = AppPaths::resolve(exe_dir.as_deref());
    if let Err(err) = paths.ensure_dirs() {
        eprintln!("MaxBox warning: unable to initialize data directories: {err}");
    }

    let config = AppConfig::load(Path::new(&paths.settings_path)).unwrap_or_default();
    let db = CatalogDb::open(Path::new(&paths.db_path)).unwrap_or_else(|err| {
        eprintln!("MaxBox warning: opening fallback in-memory DB: {err}");
        CatalogDb::open_in_memory().expect("in-memory sqlite")
    });

    let input_paused = Arc::new(AtomicBool::new(false));
    let guide_chord_enabled = Arc::new(AtomicBool::new(config.guide_chord_enabled));

    let app_state = AppState {
        db: Arc::new(Mutex::new(db)),
        config: RwLock::new(config),
        paths,
        secrets: create_platform_secret_store(),
        input_paused: Arc::clone(&input_paused),
        guide_chord_enabled: Arc::clone(&guide_chord_enabled),
        http: reqwest::Client::new(),
        ra_list_cache: tokio::sync::Mutex::new(std::collections::HashMap::new()),
    };

    let specta = specta_builder();

    tauri::Builder::default()
        .manage(app_state)
        .register_uri_scheme_protocol("maxbox-media", |ctx, req| {
            let state = ctx.app_handle().state::<AppState>();
            let roots = state.allowed_media_roots();
            let range = req.headers().get("range").and_then(|v| v.to_str().ok());
            serve_media_request(&roots, req.uri().path(), range)
        })
        .invoke_handler(specta.invoke_handler())
        .setup(move |app| {
            specta.mount_events(app);
            spawn_gamepad_daemon(
                app.handle().clone(),
                Arc::clone(&input_paused),
                Arc::clone(&guide_chord_enabled),
            );
            // Zero-action artwork: start filling artless games shortly after
            // boot so the library completes itself without any user step.
            crate::scrape::spawn_background_artwork_sync(app.handle().clone(), 4000);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running MaxBox");
}
