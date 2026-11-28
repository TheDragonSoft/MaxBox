//! Typed Tauri v2 IPC surface (`tauri-specta`) and shared `AppState`.

use crate::input::GamepadEvent;
use crate::launcher::{spawn_game_session, SessionStateEvent};
use crate::os::platform as os_platform;
use crate::os::{MonitorInfo, PowerAction, VolumeState};
use crate::scrape::ScrapeProgressEvent;
use crate::themes::{load_all_themes, ThemeManifest};
use crate::updater::{check_github_release, UpdateCheckResult};
use chrono::Utc;
use maxbox_core::config::{resolve_media_dir, sanitize_path_segment, AppConfig, AppPaths};
use maxbox_core::db::CatalogDb;
use maxbox_core::emulators::rom_scanner::scan_rom_directory;
use maxbox_core::importers::{
    epic::{default_epic_manifests_dir, scan_epic_manifests_dir},
    gog::{default_gog_galaxy_db, scan_gog_galaxy_db},
    merge_candidates,
    standalone::scan_standalone_dir,
    steam::{default_steam_roots, scan_steam_root},
    xbox::scan_xbox_roots,
    ImportReport,
};
use maxbox_core::kiosk::{hash_pin, require_unlocked, verify_pin, KioskAction, KioskStatus};
use maxbox_core::model::{
    compute_sort_title, Collection, EmulatorProfile, FieldLockMask, Game, GameCard, GameDetails,
    GameMetadataPatch, GameQuery, LaunchSource, LaunchTarget, MediaAsset, MediaAssetKind, Platform,
};
use maxbox_core::retroachievements::{
    get_user_game_progress, resolve_ra_game_id, RaError, RaGameListEntry, RaProgressResult,
    RaProgressState,
};
use maxbox_core::scrapers::game_pipeline::{
    collect_keyed_outcome, provider_is_configured, KEYED_PROVIDERS,
};
use maxbox_core::scrapers::local_media::index_local_media_root;
use maxbox_core::scrapers::{
    apply_scrape_to_catalog, download_media_asset, list_provider_statuses, ScraperProviderId,
    ScraperProviderInfo,
};
use maxbox_core::secrets::{SecretKey, SecretStore};
use maxbox_core::slugify_id;
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use tauri::{AppHandle, Manager, State};
use tauri_specta::{collect_commands, collect_events, Builder};

pub struct AppState {
    pub db: Arc<Mutex<CatalogDb>>,
    pub config: RwLock<AppConfig>,
    pub paths: AppPaths,
    pub secrets: Arc<dyn SecretStore>,
    pub input_paused: Arc<AtomicBool>,
    pub guide_chord_enabled: Arc<AtomicBool>,
    pub http: reqwest::Client,
    /// Session cache for RetroAchievements console game lists (the docs flag
    /// `API_GetGameList.php` for aggressive caching). Tokio mutex: held across
    /// the resolve awaits inside `get_ra_progress`.
    pub ra_list_cache: tokio::sync::Mutex<HashMap<u32, Vec<RaGameListEntry>>>,
}

impl AppState {
    fn discovered_steam_roots(&self, cfg: &AppConfig) -> Vec<PathBuf> {
        let mut roots: Vec<PathBuf> = Vec::new();
        if let Some(ref custom) = cfg.steam_root_override {
            let p = PathBuf::from(custom);
            if !roots.contains(&p) {
                roots.push(p);
            }
        }
        if let Some(reg_path) = os_platform::detect_steam_path_from_registry() {
            let p = PathBuf::from(reg_path);
            if !roots.contains(&p) {
                roots.push(p);
            }
        }
        for sr in default_steam_roots() {
            if !roots.contains(&sr) {
                roots.push(sr);
            }
        }
        roots
    }

    pub fn allowed_media_roots(&self) -> Vec<PathBuf> {
        let mut roots = Vec::new();
        let steam_roots = if let Ok(cfg) = self.config.read() {
            roots.push(cfg.effective_media_root(&self.paths));
            self.discovered_steam_roots(&cfg)
        } else {
            default_steam_roots()
        };
        for sr in steam_roots {
            let cache = sr.join("appcache").join("librarycache");
            if cache.is_dir() && !roots.contains(&cache) {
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
        target_platform: maxbox_core::target_platform_label().to_owned(),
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

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct AddCustomGameRequest {
    pub title: String,
    pub platform_id: String,
    pub exe_or_rom_path: String,
    pub args: Vec<String>,
    pub working_dir: Option<String>,
    pub emulator_id: Option<String>,
    pub core_name: Option<String>,
    pub cover_path: Option<String>,
    pub header_path: Option<String>,
    pub hero_path: Option<String>,
    pub logo_path: Option<String>,
}

fn copy_artwork_into_media_root(
    media_root: &std::path::Path,
    platform_name: &str,
    game_id: &str,
    kind: MediaAssetKind,
    source_path: &str,
) -> Result<String, String> {
    let trimmed = source_path.trim();
    if trimmed.is_empty() {
        return Err("Artwork file path cannot be empty".to_owned());
    }
    let src = std::path::Path::new(trimmed);
    if !src.is_file() {
        return Err(format!("Artwork file not found: {trimmed}"));
    }
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();
    let allowed = matches!(
        ext.as_str(),
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp"
    );
    if !allowed {
        return Err(format!("Unsupported artwork image format: .{ext}"));
    }
    let dest_dir = resolve_media_dir(media_root, platform_name, kind);
    std::fs::create_dir_all(&dest_dir).map_err(|e| format!("Failed creating media dir: {e}"))?;
    let stem = sanitize_path_segment(game_id);
    let dest_path = dest_dir.join(format!("{stem}.{ext}"));
    std::fs::copy(src, &dest_path).map_err(|e| format!("Failed copying artwork: {e}"))?;
    Ok(dest_path.to_string_lossy().into_owned())
}

// ---------- Catalog & Collections ----------

#[tauri::command]
#[specta::specta]
pub fn query_games(
    state: State<'_, AppState>,
    mut query: GameQuery,
) -> Result<Vec<GameCard>, String> {
    if query.include_hidden && state.is_kiosk_locked() {
        query.include_hidden = false;
    }
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let games = db.query_games(&query).map_err(|e| e.to_string())?;
    db.enrich_games_to_cards(games).map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub fn add_custom_game(
    state: State<'_, AppState>,
    req: AddCustomGameRequest,
) -> Result<GameDetails, String> {
    state.enforce_unlocked(KioskAction::EditGame)?;
    let title = req.title.trim();
    if title.is_empty() {
        return Err("Game title cannot be blank".to_owned());
    }
    let exe_or_rom = req.exe_or_rom_path.trim();
    if exe_or_rom.is_empty() {
        return Err("Executable or ROM path cannot be blank".to_owned());
    }
    let platform_id = if req.platform_id.trim().is_empty() {
        "windows".to_owned()
    } else {
        req.platform_id.trim().to_owned()
    };

    let now = Utc::now().timestamp();
    let game_id = slugify_id(&platform_id, title);
    let working_dir = req
        .working_dir
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .or_else(|| {
            std::path::Path::new(exe_or_rom)
                .parent()
                .map(|p| p.to_string_lossy().into_owned())
                .filter(|s| !s.is_empty())
        });

    let (source, target_label) = if let Some(ref emu_id) = req
        .emulator_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        (
            LaunchSource::Emulator {
                emulator_id: (*emu_id).to_owned(),
                core_name: req
                    .core_name
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(str::to_owned),
                rom_path: exe_or_rom.to_owned(),
                disc_paths: Vec::new(),
            },
            format!("Emulator ({emu_id})"),
        )
    } else {
        (
            LaunchSource::Standalone {
                exe_path: exe_or_rom.to_owned(),
                args: req.args.clone(),
                working_dir,
            },
            "Custom / Non-Steam".to_owned(),
        )
    };

    let target_id = format!("custom:{}", sanitize_path_segment(&game_id));
    let media_root = state
        .config
        .read()
        .map_err(|e| e.to_string())?
        .effective_media_root(&state.paths);

    let db = state.db.lock().map_err(|e| e.to_string())?;
    let platform_name = db
        .list_platforms()
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|p| p.id == platform_id)
        .map(|p| p.name)
        .unwrap_or_else(|| "Windows PC".to_owned());

    let existing = db.get_game(&game_id).map_err(|e| e.to_string())?;
    let game = match existing {
        Some(mut g) => {
            g.title = title.to_owned();
            g.sort_title = compute_sort_title(title);
            g.default_target_id = Some(target_id.clone());
            g.locked_fields.insert(FieldLockMask::TITLE);
            g.updated_at = now;
            g
        }
        None => Game {
            id: game_id.clone(),
            title: title.to_owned(),
            sort_title: compute_sort_title(title),
            platform_id: platform_id.clone(),
            release_year: None,
            developer: None,
            publisher: None,
            description: None,
            genres: Vec::new(),
            max_players: None,
            favorite: false,
            hidden: false,
            playtime_secs: 0,
            last_played_at: None,
            default_target_id: Some(target_id.clone()),
            locked_fields: FieldLockMask(FieldLockMask::TITLE),
            ra_game_id: None,
            created_at: now,
            updated_at: now,
        },
    };
    db.upsert_game(&game).map_err(|e| e.to_string())?;

    let target = LaunchTarget {
        id: target_id,
        game_id: game_id.clone(),
        source,
        label: target_label,
        region: None,
        installed: true,
        pre_launch_cmd: None,
        post_exit_cmd: None,
    };
    db.upsert_launch_target(&target)
        .map_err(|e| e.to_string())?;

    let art_inputs = [
        (MediaAssetKind::BoxFront, req.cover_path.as_deref()),
        (MediaAssetKind::Header, req.header_path.as_deref()),
        (MediaAssetKind::Hero, req.hero_path.as_deref()),
        (MediaAssetKind::ClearLogo, req.logo_path.as_deref()),
    ];
    for (kind, maybe_src) in art_inputs {
        if let Some(src) = maybe_src.map(str::trim).filter(|s| !s.is_empty()) {
            let stored =
                copy_artwork_into_media_root(&media_root, &platform_name, &game_id, kind, src)?;
            let asset = MediaAsset {
                game_id: game_id.clone(),
                kind,
                path: stored,
                source: "user_custom".to_owned(),
                locked: true,
            };
            db.upsert_media_asset(&asset, true)
                .map_err(|e| e.to_string())?;
        }
    }

    db.get_game_details(&game_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Failed to reload newly added custom game".to_owned())
}

#[tauri::command]
#[specta::specta]
pub fn set_game_artwork(
    state: State<'_, AppState>,
    game_id: String,
    kind: MediaAssetKind,
    source_path: String,
) -> Result<GameDetails, String> {
    state.enforce_unlocked(KioskAction::EditGame)?;
    let media_root = state
        .config
        .read()
        .map_err(|e| e.to_string())?
        .effective_media_root(&state.paths);
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let details = db
        .get_game_details(&game_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Game not found: {game_id}"))?;
    let stored = copy_artwork_into_media_root(
        &media_root,
        &details.platform_name,
        &game_id,
        kind,
        &source_path,
    )?;
    let asset = MediaAsset {
        game_id: game_id.clone(),
        kind,
        path: stored,
        source: "user_custom".to_owned(),
        locked: true,
    };
    db.upsert_media_asset(&asset, true)
        .map_err(|e| e.to_string())?;
    db.get_game_details(&game_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Game not found: {game_id}"))
}

#[tauri::command]
#[specta::specta]
pub fn remove_game(state: State<'_, AppState>, game_id: String) -> Result<bool, String> {
    state.enforce_unlocked(KioskAction::EditGame)?;
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.delete_game(&game_id).map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn pick_file(kind: String) -> Option<String> {
    tokio::task::spawn_blocking(move || os_platform::pick_file_dialog(&kind))
        .await
        .ok()
        .flatten()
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
    state.enforce_unlocked(KioskAction::EditGame)?;
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.set_default_target(&game_id, &target_id)
        .map_err(|e| e.to_string())
}

/// Sets or clears the pre-launch / post-exit hook commands on one launch
/// target. Empty or whitespace-only values clear the hook (stored as None).
#[tauri::command]
#[specta::specta]
pub fn set_launch_target_hooks(
    state: State<'_, AppState>,
    game_id: String,
    target_id: String,
    pre_launch_cmd: Option<String>,
    post_exit_cmd: Option<String>,
) -> Result<GameDetails, String> {
    state.enforce_unlocked(KioskAction::EditGame)?;
    let normalize = |value: Option<String>| -> Option<String> {
        value.map(|v| v.trim().to_owned()).filter(|v| !v.is_empty())
    };
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let details = db
        .get_game_details(&game_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Game not found: {game_id}"))?;
    let mut target = details
        .targets
        .iter()
        .find(|t| t.id == target_id)
        .cloned()
        .ok_or_else(|| format!("Launch target not found: {target_id}"))?;
    target.pre_launch_cmd = normalize(pre_launch_cmd);
    target.post_exit_cmd = normalize(post_exit_cmd);
    db.upsert_launch_target(&target)
        .map_err(|e| e.to_string())?;
    db.get_game_details(&game_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Game not found: {game_id}"))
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
) -> Result<Vec<GameCard>, String> {
    let allow_hidden = include_hidden && !state.is_kiosk_locked();
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let games = db
        .query_collection_games(&collection_id, allow_hidden)
        .map_err(|e| e.to_string())?;
    db.enrich_games_to_cards(games).map_err(|e| e.to_string())
}

// ---------- Storefronts, Emulators & Scrapers ----------

#[tauri::command]
#[specta::specta]
pub fn detect_storefronts(state: State<'_, AppState>) -> Result<DetectedStorefronts, String> {
    let cfg = state.config.read().map_err(|e| e.to_string())?;
    let steam_roots: Vec<String> = state
        .discovered_steam_roots(&cfg)
        .into_iter()
        .filter(|p| p.join("steamapps").is_dir())
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
    Ok(DetectedStorefronts {
        steam_roots,
        epic_detected: default_epic_manifests_dir().is_dir(),
        gog_detected: default_gog_galaxy_db().is_file(),
    })
}

#[tauri::command]
#[specta::specta]
pub fn scan_library(state: State<'_, AppState>, app: AppHandle) -> Result<ImportReport, String> {
    let cfg = state.config.read().map_err(|e| e.to_string())?.clone();
    let mut candidates = Vec::new();

    for sr in state.discovered_steam_roots(&cfg) {
        if sr.join("steamapps").is_dir() {
            candidates.extend(scan_steam_root(&sr));
            break;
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

    // Zero-action artwork: the background sync fills in every artless game
    // without any user step (BYO-key providers when configured, zero-key
    // Steam/LaunchBox pipeline otherwise). No-op when the user turned the
    // scrape-after-import setting off.
    crate::scrape::spawn_background_artwork_sync(app, 0);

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

/// Honest result of one on-demand BYO-key scrape pass for a single game.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub struct ScrapeGameReport {
    pub metadata_updated: bool,
    pub media_linked: u32,
    pub providers_used: Vec<ScraperProviderId>,
    pub warnings: Vec<String>,
}

/// Runs the BYO-key scraper providers against one game on demand. This is the
/// explicit user-facing pass for user-supplied API keys; the zero-key sync
/// keeps running automatically in the background.
#[tauri::command]
#[specta::specta]
pub async fn scrape_game(
    state: State<'_, AppState>,
    game_id: String,
) -> Result<ScrapeGameReport, String> {
    state.enforce_unlocked(KioskAction::EditGame)?;

    // Clone everything needed out of state up front: no borrows or guards are
    // held across the network awaits below.
    let db = Arc::clone(&state.db);
    let secrets = Arc::clone(&state.secrets);
    // Bounded client so one stalled provider endpoint can never hang the
    // on-demand pass (60 s total leaves room for large video-snap downloads).
    let http = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .unwrap_or_else(|_| state.http.clone());
    let media_root = state
        .config
        .read()
        .map_err(|e| e.to_string())?
        .effective_media_root(&state.paths);

    // Brief DB lock: snapshot the game, platform name, and default-target ROM
    // file name, then drop the guard before any awaits.
    let (game, platform_name, rom_filename) = {
        let guard = db.lock().map_err(|e| e.to_string())?;
        let details = guard
            .get_game_details(&game_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("Game not found: {game_id}"))?;
        let target = details
            .game
            .default_target_id
            .clone()
            .and_then(|id| details.targets.iter().find(|t| t.id == id))
            .or_else(|| details.targets.first())
            .cloned();
        let rom_filename = target.and_then(|t| match t.source {
            LaunchSource::Emulator { rom_path, .. } => Some(
                std::path::Path::new(&rom_path)
                    .file_name()?
                    .to_string_lossy()
                    .into_owned(),
            ),
            _ => None,
        });
        (details.game, details.platform_name, rom_filename)
    };

    // Honest BYO-key contract: without any configured provider this button is
    // an explicit error instead of a silent zero-key rerun.
    let any_keyed = KEYED_PROVIDERS
        .iter()
        .any(|id| provider_is_configured(secrets.as_ref(), *id));
    if !any_keyed {
        return Err(
            "No scraper providers are configured — add API keys under System → Scraper Providers"
                .to_owned(),
        );
    }

    let keyed = collect_keyed_outcome(
        &http,
        secrets.as_ref(),
        &game.title,
        rom_filename.as_deref(),
        &platform_name,
    )
    .await;

    let mut warnings = keyed.outcome.warnings;
    let mut local_assets: Vec<(MediaAssetKind, String, String)> = Vec::new();
    for candidate in keyed.outcome.media {
        let kind = candidate.kind;
        let source = candidate.source.clone();
        match download_media_asset(&http, &media_root, &platform_name, &game, &candidate).await {
            Ok(path) => local_assets.push((kind, path, source)),
            Err(err) => warnings.push(format!("{source}: download failed: {err}")),
        }
    }

    let (metadata_updated, media_linked) = {
        let guard = db.lock().map_err(|e| e.to_string())?;
        apply_scrape_to_catalog(
            &guard,
            &game_id,
            keyed.outcome.metadata.as_ref(),
            &local_assets,
        )
        .map_err(|e| e.to_string())?
    };

    Ok(ScrapeGameReport {
        metadata_updated,
        media_linked,
        providers_used: keyed.providers_used,
        warnings,
    })
}

/// Sets or clears the manual RetroAchievements game-ID mapping for one game
/// (`None` clears it so the next progress lookup re-resolves automatically).
#[tauri::command]
#[specta::specta]
pub fn set_game_ra_match(
    state: State<'_, AppState>,
    game_id: String,
    ra_game_id: Option<u32>,
) -> Result<(), String> {
    state.enforce_unlocked(KioskAction::EditGame)?;
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.set_ra_game_id(&game_id, ra_game_id.map(|id| id.to_string()).as_deref())
        .map_err(|e| e.to_string())
}

/// Fetches the mapped user's RetroAchievements progress for one game.
/// Uses the stored game-ID mapping when present, otherwise auto-resolves the
/// title against RetroAchievements (and persists that resolution). Missing or
/// unresolvable mappings are calm states in the result, not errors.
/// Sanitized RA error text for the UI: reqwest's `Display` embeds the request
/// URL, and URLs must never reach the UI (even though we send the API key only
/// via the `X-API-Key` header). Expose the HTTP status or a generic note.
fn ra_error_message(error: &RaError) -> String {
    match error {
        RaError::Http(http) => format!(
            "RetroAchievements request failed ({})",
            http.status()
                .map(|status| status.to_string())
                .unwrap_or_else(|| "network error".to_owned())
        ),
        RaError::Provider(message) => message.clone(),
    }
}

#[tauri::command]
#[specta::specta]
pub async fn get_ra_progress(
    state: State<'_, AppState>,
    game_id: String,
) -> Result<RaProgressResult, String> {
    // Clone everything needed out of state up front: no borrows or guards are
    // held across the network awaits below.
    let db = Arc::clone(&state.db);
    let secrets = Arc::clone(&state.secrets);
    // Bounded client so one stalled RA endpoint can never hang the command
    // (RA responses are small JSON, so a 30 s total is generous).
    let http = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .unwrap_or_else(|_| state.http.clone());

    // Honest BYO-key contract: progress is only available with both mapped
    // credentials configured, otherwise this stays a calm "not configured".
    let ra_user = secrets
        .get_secret(SecretKey::RetroAchievementsUser)
        .map_err(|e| e.to_string())?
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty());
    let ra_key = secrets
        .get_secret(SecretKey::RetroAchievementsApiKey)
        .map_err(|e| e.to_string())?
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty());
    let (Some(ra_user), Some(ra_key)) = (ra_user, ra_key) else {
        return Ok(RaProgressResult {
            state: RaProgressState::NotConfigured,
            message: None,
            progress: None,
        });
    };

    // Brief DB lock: snapshot the game title, platform name, and any persisted
    // RA mapping, then drop the guard before the network awaits.
    let (title, platform_name, stored_ra_game_id) = {
        let guard = db.lock().map_err(|e| e.to_string())?;
        let details = guard
            .get_game_details(&game_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("Game not found: {game_id}"))?;
        (
            details.game.title,
            details.platform_name,
            details.game.ra_game_id,
        )
    };

    let ra_game_id = match stored_ra_game_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .and_then(|s| s.parse::<u32>().ok())
    {
        Some(id) => id,
        None => {
            let mut list_cache = state.ra_list_cache.lock().await;
            match resolve_ra_game_id(&http, &ra_key, &platform_name, &title, &mut list_cache).await
            {
                Ok(Some(id)) => {
                    // Persist the auto-resolved mapping (brief lock) so the
                    // next details open doesn't re-resolve; the user can
                    // correct it via `set_game_ra_match`.
                    let guard = db.lock().map_err(|e| e.to_string())?;
                    guard
                        .set_ra_game_id(&game_id, Some(&id.to_string()))
                        .map_err(|e| e.to_string())?;
                    id
                }
                Ok(None) => {
                    return Ok(RaProgressResult {
                        state: RaProgressState::NoMatch,
                        message: None,
                        progress: None,
                    });
                }
                Err(e) => {
                    return Ok(RaProgressResult {
                        state: RaProgressState::Error,
                        message: Some(ra_error_message(&e)),
                        progress: None,
                    });
                }
            }
        }
    };

    match get_user_game_progress(&http, &ra_user, &ra_key, ra_game_id).await {
        Ok(progress) => Ok(RaProgressResult {
            state: RaProgressState::Progress,
            message: None,
            progress: Some(progress),
        }),
        Err(e) => Ok(RaProgressResult {
            state: RaProgressState::Error,
            message: Some(ra_error_message(&e)),
            progress: None,
        }),
    }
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
            maxbox_core::model::LaunchSource::Emulator { emulator_id, .. } => db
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
            add_custom_game,
            set_game_artwork,
            remove_game,
            pick_file,
            get_game_details,
            update_game_metadata,
            set_game_favorite,
            set_game_hidden,
            set_default_target,
            set_launch_target_hooks,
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
            scrape_game,
            get_ra_progress,
            set_game_ra_match,
            launch_game,
            list_monitors,
            set_fullscreen_on_monitor,
            get_master_volume,
            set_master_volume,
            power_action,
            check_for_update,
        ])
        .events(collect_events![
            GamepadEvent,
            SessionStateEvent,
            ScrapeProgressEvent
        ])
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
