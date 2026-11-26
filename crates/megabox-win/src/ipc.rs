//! Typed Tauri v2 IPC surface (`tauri-specta`) and shared `AppState`.

use crate::input::GamepadEvent;
use crate::launcher::{spawn_game_session, SessionStateEvent};
use crate::os::platform as os_platform;
use crate::os::{MonitorInfo, PowerAction, VolumeState};
use crate::themes::{load_all_themes, ThemeManifest};
use crate::updater::{check_github_release, UpdateCheckResult};
use megabox_core::config::{AppConfig, AppPaths};
use megabox_core::db::CatalogDb;
use megabox_core::emulators::rom_scanner::scan_rom_directory;
use megabox_core::importers::{
    epic::{default_epic_manifests_dir, scan_epic_manifests_dir},
    gog::{default_gog_galaxy_db, scan_gog_galaxy_db},
    merge_candidates,
    standalone::scan_standalone_dir,
    steam::{default_steam_roots, scan_steam_root},
    xbox::scan_xbox_roots,
    ImportReport,
};
use megabox_core::kiosk::{hash_pin, require_unlocked, verify_pin, KioskAction, KioskStatus};
use megabox_core::model::{
    Collection, EmulatorProfile, Game, GameDetails, GameMetadataPatch, GameQuery, Platform,
};
use megabox_core::scrapers::local_media::index_local_media_root;
use megabox_core::scrapers::{list_provider_statuses, ScraperProviderInfo};
use megabox_core::secrets::{SecretKey, SecretStore};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use tauri::{AppHandle, Manager, State};
use tauri_specta::{collect_commands, collect_events, Builder};

pub struct AppState {
    pub db: Mutex<CatalogDb>,
    pub config: RwLock<AppConfig>,
    pub paths: AppPaths,
    pub secrets: Arc<dyn SecretStore>,
    pub input_paused: Arc<AtomicBool>,
    pub guide_chord_enabled: Arc<AtomicBool>,
    pub http: reqwest::Client,
}

impl AppState {
    pub fn allowed_media_roots(&self) -> Vec<PathBuf> {
        let mut roots = Vec::new();
        if let Ok(cfg) = self.config.read() {
            roots.push(cfg.effective_media_root(&self.paths));
            if let Some(ref steam_override) = cfg.steam_root_override {
                roots.push(
                    PathBuf::from(steam_override)
                        .join("appcache")
                        .join("librarycache"),
                );
            }
        }
        for sr in default_steam_roots() {
            let cache = sr.join("appcache").join("librarycache");
            if cache.is_dir() {
                roots.push(cache);
            }
        }
        roots
    }

    fn is_kiosk_locked(&self) -> bool {
        self.config
            .read()
            .map(|c| c.kiosk_locked && c.kiosk_pin_hash.is_some())
            .unwrap_or(false)
    }

    fn enforce_unlocked(&self, action: KioskAction) -> Result<(), String> {
        require_unlocked(self.is_kiosk_locked(), action).map_err(|e| e.to_string())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct DetectedStorefronts {
    pub steam_roots: Vec<String>,
    pub epic_detected: bool,
    pub gog_detected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct BootstrapSnapshot {
    pub version: String,
    pub target_platform: String,
    pub paths: AppPaths,
    pub config: AppConfig,
    pub kiosk: KioskStatus,
    pub themes: Vec<ThemeManifest>,
    pub platforms: Vec<Platform>,
    pub collections: Vec<Collection>,
    pub total_games: u32,
}

// ---------- Bootstrap & Settings ----------

#[tauri::command]
#[specta::specta]
pub fn get_bootstrap(state: State<'_, AppState>) -> Result<BootstrapSnapshot, String> {
    let cfg = state.config.read().map_err(|e| e.to_string())?.clone();
    let kiosk = KioskStatus {
        pin_configured: cfg.kiosk_pin_hash.is_some(),
        locked: cfg.kiosk_locked && cfg.kiosk_pin_hash.is_some(),
    };
    let themes = load_all_themes(std::path::Path::new(&state.paths.themes_dir));
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let platforms = db.list_platforms().map_err(|e| e.to_string())?;
    let collections = db.list_collections().map_err(|e| e.to_string())?;
    let total_games =
        u32::try_from(db.count_games().map_err(|e| e.to_string())?).unwrap_or(u32::MAX);
    Ok(BootstrapSnapshot {
        version: env!("CARGO_PKG_VERSION").to_owned(),
        target_platform: megabox_core::target_platform_label().to_owned(),
        paths: state.paths.clone(),
        config: cfg,
        kiosk,
        themes,
        platforms,
        collections,
        total_games,
    })
}

#[tauri::command]
#[specta::specta]
pub fn save_settings(state: State<'_, AppState>, mut next: AppConfig) -> Result<AppConfig, String> {
    state.enforce_unlocked(KioskAction::OpenSettings)?;
    let mut guard = state.config.write().map_err(|e| e.to_string())?;
    // Never allow client JSON payload to overwrite kiosk_pin_hash directly; use kiosk_set_pin.
    next.kiosk_pin_hash = guard.kiosk_pin_hash.clone();
    next.kiosk_locked = guard.kiosk_locked;
    if let Ok(exe) = std::env::current_exe() {
        let _ = os_platform::set_launch_on_startup(next.launch_on_startup, &exe);
    }
    state
        .guide_chord_enabled
        .store(next.guide_chord_enabled, Ordering::Relaxed);
    next.save(std::path::Path::new(&state.paths.settings_path))
        .map_err(|e| e.to_string())?;
    *guard = next.clone();
    Ok(next)
}

#[tauri::command]
#[specta::specta]
pub fn complete_onboarding(
    state: State<'_, AppState>,
    active_theme: String,
    media_root: Option<String>,
) -> Result<AppConfig, String> {
    let mut guard = state.config.write().map_err(|e| e.to_string())?;
    guard.active_theme = active_theme;
    guard.media_root = media_root;
    guard.onboarding_completed = true;
    guard
        .save(std::path::Path::new(&state.paths.settings_path))
        .map_err(|e| e.to_string())?;
    Ok(guard.clone())
}

// ---------- Kiosk PIN Lock ----------

#[tauri::command]
#[specta::specta]
pub fn kiosk_set_pin(state: State<'_, AppState>, pin: String) -> Result<KioskStatus, String> {
    state.enforce_unlocked(KioskAction::OpenSettings)?;
    let phc = hash_pin(&pin).map_err(|e| e.to_string())?;
    let mut guard = state.config.write().map_err(|e| e.to_string())?;
    guard.kiosk_pin_hash = Some(phc);
    guard.kiosk_locked = true;
    guard
        .save(std::path::Path::new(&state.paths.settings_path))
        .map_err(|e| e.to_string())?;
    Ok(KioskStatus {
        pin_configured: true,
        locked: true,
    })
}

#[tauri::command]
#[specta::specta]
pub fn kiosk_unlock(state: State<'_, AppState>, pin: String) -> Result<KioskStatus, String> {
    let mut guard = state.config.write().map_err(|e| e.to_string())?;
    let Some(ref stored) = guard.kiosk_pin_hash else {
        return Ok(KioskStatus {
            pin_configured: false,
            locked: false,
        });
    };
    let ok = verify_pin(&pin, stored).map_err(|e| e.to_string())?;
    if !ok {
        return Err("Incorrect PIN".to_owned());
    }
    guard.kiosk_locked = false;
    guard
        .save(std::path::Path::new(&state.paths.settings_path))
        .map_err(|e| e.to_string())?;
    Ok(KioskStatus {
        pin_configured: true,
        locked: false,
    })
}

#[tauri::command]
#[specta::specta]
pub fn kiosk_lock(state: State<'_, AppState>) -> Result<KioskStatus, String> {
    let mut guard = state.config.write().map_err(|e| e.to_string())?;
    if guard.kiosk_pin_hash.is_none() {
        return Err("Configure a 4-digit Kiosk PIN first".to_owned());
    }
    guard.kiosk_locked = true;
    guard.show_hidden_games = false;
    guard
        .save(std::path::Path::new(&state.paths.settings_path))
        .map_err(|e| e.to_string())?;
    Ok(KioskStatus {
        pin_configured: true,
        locked: true,
    })
}

// ---------- Catalog & Collections ----------

#[tauri::command]
#[specta::specta]
pub fn query_games(state: State<'_, AppState>, mut query: GameQuery) -> Result<Vec<Game>, String> {
    if query.include_hidden && state.is_kiosk_locked() {
        query.include_hidden = false;
    }
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.query_games(&query).map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn get_game_details(
    state: State<'_, AppState>,
    game_id: String,
) -> Result<Option<GameDetails>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.get_game_details(&game_id).map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn update_game_metadata(
    state: State<'_, AppState>,
    game_id: String,
    patch: GameMetadataPatch,
) -> Result<Game, String> {
    state.enforce_unlocked(KioskAction::EditGame)?;
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.apply_user_metadata_patch(&game_id, &patch)
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn set_game_favorite(
    state: State<'_, AppState>,
    game_id: String,
    favorite: bool,
) -> Result<(), String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.set_favorite(&game_id, favorite)
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn set_game_hidden(
    state: State<'_, AppState>,
    game_id: String,
    hidden: bool,
) -> Result<(), String> {
    state.enforce_unlocked(KioskAction::EditGame)?;
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.set_hidden(&game_id, hidden).map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn set_default_target(
    state: State<'_, AppState>,
    game_id: String,
    target_id: String,
) -> Result<(), String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.set_default_target(&game_id, &target_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn list_collections(state: State<'_, AppState>) -> Result<Vec<Collection>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.list_collections().map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn save_collection(
    state: State<'_, AppState>,
    collection: Collection,
) -> Result<Collection, String> {
    state.enforce_unlocked(KioskAction::EditGame)?;
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.upsert_collection(&collection)
        .map_err(|e| e.to_string())?;
    Ok(collection)
}

#[tauri::command]
#[specta::specta]
pub fn query_collection_games(
    state: State<'_, AppState>,
    collection_id: String,
    include_hidden: bool,
) -> Result<Vec<Game>, String> {
    let allow_hidden = include_hidden && !state.is_kiosk_locked();
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.query_collection_games(&collection_id, allow_hidden)
        .map_err(|e| e.to_string())
}

// ---------- Storefronts, Emulators & Scrapers ----------

#[tauri::command]
#[specta::specta]
pub fn detect_storefronts(state: State<'_, AppState>) -> Result<DetectedStorefronts, String> {
    let cfg = state.config.read().map_err(|e| e.to_string())?;
    let mut steam_roots: Vec<String> = default_steam_roots()
        .into_iter()
        .filter(|p| p.join("steamapps").is_dir())
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
    if let Some(ref custom) = cfg.steam_root_override {
        if PathBuf::from(custom).join("steamapps").is_dir() && !steam_roots.contains(custom) {
            steam_roots.insert(0, custom.clone());
        }
    }
    Ok(DetectedStorefronts {
        steam_roots,
        epic_detected: default_epic_manifests_dir().is_dir(),
        gog_detected: default_gog_galaxy_db().is_file(),
    })
}

#[tauri::command]
#[specta::specta]
pub fn scan_library(state: State<'_, AppState>) -> Result<ImportReport, String> {
    let cfg = state.config.read().map_err(|e| e.to_string())?.clone();
    let mut candidates = Vec::new();

    if let Some(ref custom_steam) = cfg.steam_root_override {
        candidates.extend(scan_steam_root(std::path::Path::new(custom_steam)));
    } else {
        for sr in default_steam_roots() {
            if sr.join("steamapps").is_dir() {
                candidates.extend(scan_steam_root(&sr));
                break;
            }
        }
    }
    candidates.extend(scan_epic_manifests_dir(&default_epic_manifests_dir()));
    candidates.extend(scan_gog_galaxy_db(&default_gog_galaxy_db()));

    let xbox_paths: Vec<PathBuf> = cfg.xbox_game_roots.iter().map(PathBuf::from).collect();
    candidates.extend(scan_xbox_roots(&xbox_paths));

    for dir in &cfg.standalone_scan_dirs {
        candidates.extend(scan_standalone_dir(std::path::Path::new(dir)));
    }

    let db = state.db.lock().map_err(|e| e.to_string())?;
    let platforms = db.list_platforms().map_err(|e| e.to_string())?;
    let emulators = db.list_emulators().map_err(|e| e.to_string())?;
    for plat in &platforms {
        if plat.rom_dirs.is_empty() {
            continue;
        }
        let emu = plat
            .default_emulator_id
            .as_deref()
            .and_then(|id| emulators.iter().find(|e| e.id == id))
            .or_else(|| {
                emulators
                    .iter()
                    .find(|e| e.supported_platforms.iter().any(|p| p == &plat.id))
            });
        let Some(emu) = emu else {
            continue;
        };
        for rom_dir in &plat.rom_dirs {
            candidates.extend(scan_rom_directory(
                std::path::Path::new(rom_dir),
                &plat.id,
                &emu.id,
                emu.core_name.as_deref(),
                &emu.supported_extensions,
            ));
        }
    }

    let mut report = merge_candidates(&db, &candidates).map_err(|e| e.to_string())?;
    let media_root = cfg.effective_media_root(&state.paths);
    let local_linked = index_local_media_root(&db, &media_root).map_err(|e| e.to_string())?;
    report.media_linked += local_linked;
    Ok(report)
}

#[tauri::command]
#[specta::specta]
pub fn list_emulators(state: State<'_, AppState>) -> Result<Vec<EmulatorProfile>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.list_emulators().map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn save_emulator(
    state: State<'_, AppState>,
    emulator: EmulatorProfile,
) -> Result<EmulatorProfile, String> {
    state.enforce_unlocked(KioskAction::OpenSettings)?;
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.upsert_emulator(&emulator).map_err(|e| e.to_string())?;
    Ok(emulator)
}

#[tauri::command]
#[specta::specta]
pub fn get_scraper_statuses(state: State<'_, AppState>) -> Vec<ScraperProviderInfo> {
    let lb_cache = PathBuf::from(&state.paths.data_dir).join("launchbox_cache.db");
    list_provider_statuses(state.secrets.as_ref(), lb_cache.is_file())
}

#[tauri::command]
#[specta::specta]
pub fn set_scraper_secret(
    state: State<'_, AppState>,
    key: SecretKey,
    value: String,
) -> Result<(), String> {
    state.enforce_unlocked(KioskAction::OpenSettings)?;
    state
        .secrets
        .set_secret(key, &value)
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn clear_scraper_secret(state: State<'_, AppState>, key: SecretKey) -> Result<(), String> {
    state.enforce_unlocked(KioskAction::OpenSettings)?;
    state.secrets.delete_secret(key).map_err(|e| e.to_string())
}

// ---------- Launch, OS Integration & Updates ----------

#[tauri::command]
#[specta::specta]
pub fn launch_game(
    app: AppHandle,
    state: State<'_, AppState>,
    game_id: String,
    target_id: Option<String>,
) -> Result<(), String> {
    let (target, emulator) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let details = db
            .get_game_details(&game_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("Game not found: {game_id}"))?;
        let wanted_id = target_id.or(details.game.default_target_id.clone());
        let target = wanted_id
            .as_deref()
            .and_then(|id| details.targets.iter().find(|t| t.id == id))
            .or_else(|| details.targets.first())
            .cloned()
            .ok_or_else(|| "No launch target configured for this game".to_owned())?;

        let emulator = match &target.source {
            megabox_core::model::LaunchSource::Emulator { emulator_id, .. } => db
                .list_emulators()
                .map_err(|e| e.to_string())?
                .into_iter()
                .find(|e| e.id == *emulator_id),
            _ => None,
        };
        (target, emulator)
    };

    spawn_game_session(app, game_id, target, emulator)
}

#[tauri::command]
#[specta::specta]
pub fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let Some(win) = app.get_webview_window("main") else {
        return Ok(Vec::new());
    };
    let primary_name = win
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());
    let monitors = win.available_monitors().map_err(|e| e.to_string())?;
    Ok(monitors
        .into_iter()
        .enumerate()
        .map(|(idx, m)| {
            let name = m
                .name()
                .cloned()
                .unwrap_or_else(|| format!("Display {}", idx + 1));
            let pos = m.position();
            let size = m.size();
            MonitorInfo {
                id: format!("monitor-{idx}"),
                primary: primary_name.as_deref() == Some(name.as_str()),
                name,
                width: size.width,
                height: size.height,
                x: pos.x,
                y: pos.y,
            }
        })
        .collect())
}

#[tauri::command]
#[specta::specta]
pub fn set_fullscreen_on_monitor(
    app: AppHandle,
    monitor_index: u32,
    fullscreen: bool,
) -> Result<(), String> {
    let Some(win) = app.get_webview_window("main") else {
        return Ok(());
    };
    let monitors = win.available_monitors().map_err(|e| e.to_string())?;
    if let Some(target) = monitors.get(monitor_index as usize) {
        let _ = win.set_fullscreen(false);
        let _ = win.set_position(*target.position());
    }
    win.set_fullscreen(fullscreen).map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn get_master_volume() -> VolumeState {
    os_platform::get_master_volume()
}

#[tauri::command]
#[specta::specta]
pub fn set_master_volume(level: f32, muted: bool) -> Result<VolumeState, String> {
    os_platform::set_master_volume(level, muted)
}

#[tauri::command]
#[specta::specta]
pub fn power_action(
    app: AppHandle,
    state: State<'_, AppState>,
    action: PowerAction,
) -> Result<(), String> {
    if matches!(action, PowerAction::Restart | PowerAction::Shutdown) {
        state.enforce_unlocked(KioskAction::PowerShutdown)?;
    }
    if action == PowerAction::ExitApp {
        app.exit(0);
        return Ok(());
    }
    os_platform::execute_power_action(action)
}

#[tauri::command]
#[specta::specta]
pub async fn check_for_update(state: State<'_, AppState>) -> Result<UpdateCheckResult, String> {
    Ok(check_github_release(&state.http).await)
}

/// Builds the `tauri-specta` typed command & event registry.
pub fn specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![
            get_bootstrap,
            save_settings,
            complete_onboarding,
            kiosk_set_pin,
            kiosk_unlock,
            kiosk_lock,
            query_games,
            get_game_details,
            update_game_metadata,
            set_game_favorite,
            set_game_hidden,
            set_default_target,
            list_collections,
            save_collection,
            query_collection_games,
            detect_storefronts,
            scan_library,
            list_emulators,
            save_emulator,
            get_scraper_statuses,
            set_scraper_secret,
            clear_scraper_secret,
            launch_game,
            list_monitors,
            set_fullscreen_on_monitor,
            get_master_volume,
            set_master_volume,
            power_action,
            check_for_update,
        ])
        .events(collect_events![GamepadEvent, SessionStateEvent])
}

#[cfg(test)]
mod tests {
    use super::specta_builder;
    use specta_typescript::Typescript;
    use std::path::PathBuf;

    #[test]
    fn export_typescript_bindings_succeeds() {
        let bindings_path =
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../apps/ui/src/bindings.ts");
        if let Some(parent) = bindings_path.parent() {
            std::fs::create_dir_all(parent).unwrap();
        }
        specta_builder()
            .export(Typescript::default(), &bindings_path)
            .expect("export tauri-specta bindings.ts");
        let content = std::fs::read_to_string(&bindings_path).expect("read bindings.ts");
        assert!(content.contains("getBootstrap"));
        assert!(content.contains("launchGame"));
        assert!(content.contains("kioskUnlock"));
    }
}
