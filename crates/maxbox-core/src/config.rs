//! Configuration (`settings.toml`), Portable Mode (`portable.txt`), and predictable Media Root paths.

use crate::model::MediaAssetKind;
use serde::{Deserialize, Serialize};
use specta::Type;
use std::fs;
use std::path::{Path, PathBuf};
use thiserror::Error;

pub const PORTABLE_MARKER_FILE: &str = "portable.txt";
pub const SETTINGS_FILE_NAME: &str = "settings.toml";
pub const CATALOG_DB_FILE_NAME: &str = "catalog.db";
pub const THEMES_DIR_NAME: &str = "themes";

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("I/O error accessing config path {path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("Failed to parse settings TOML: {0}")]
    Parse(#[from] toml::de::Error),
    #[error("Failed to serialize settings TOML: {0}")]
    Serialize(#[from] toml::ser::Error),
}

/// Resolved application filesystem roots (honoring `portable.txt` next to `maxbox.exe`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct AppPaths {
    pub data_dir: String,
    pub db_path: String,
    pub settings_path: String,
    pub themes_dir: String,
    pub default_media_root: String,
    pub portable: bool,
}

impl AppPaths {
    /// Resolves paths using `portable.txt` next to `exe_dir` if present; otherwise OS app-data dir.
    pub fn resolve(exe_dir: Option<&Path>) -> Self {
        let (base_dir, portable) = match exe_dir {
            Some(dir) if dir.join(PORTABLE_MARKER_FILE).is_file() => (dir.join("data"), true),
            _ => (crate::default_app_data_dir(), false),
        };
        Self::from_data_dir(&base_dir, portable)
    }

    pub fn from_data_dir(data_dir: &Path, portable: bool) -> Self {
        Self {
            data_dir: data_dir.to_string_lossy().into_owned(),
            db_path: data_dir
                .join(CATALOG_DB_FILE_NAME)
                .to_string_lossy()
                .into_owned(),
            settings_path: data_dir
                .join(SETTINGS_FILE_NAME)
                .to_string_lossy()
                .into_owned(),
            themes_dir: data_dir
                .join(THEMES_DIR_NAME)
                .to_string_lossy()
                .into_owned(),
            default_media_root: data_dir.join("media").to_string_lossy().into_owned(),
            portable,
        }
    }

    pub fn ensure_dirs(&self) -> Result<(), ConfigError> {
        for dir in [&self.data_dir, &self.themes_dir, &self.default_media_root] {
            let p = PathBuf::from(dir);
            fs::create_dir_all(&p).map_err(|source| ConfigError::Io { path: p, source })?;
        }
        Ok(())
    }
}

/// Active default view inside platform/collection screens.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum DefaultLibraryView {
    #[default]
    Wheel,
    CoverWall,
    SplitList,
}

/// Persisted user configuration stored in `settings.toml`.
/// Never holds plaintext external API keys or plaintext kiosk PINs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(default)]
pub struct AppConfig {
    pub media_root: Option<String>,
    pub active_theme: String,
    pub default_view: DefaultLibraryView,
    pub target_monitor: Option<String>,
    pub launch_on_startup: bool,
    pub guide_chord_enabled: bool,
    pub onboarding_completed: bool,
    pub kiosk_pin_hash: Option<String>,
    pub kiosk_locked: bool,
    pub show_hidden_games: bool,
    pub standalone_scan_dirs: Vec<String>,
    pub xbox_game_roots: Vec<String>,
    pub steam_root_override: Option<String>,
    pub video_snaps_enabled: bool,
    /// Runs the background artwork/metadata sync after import & boot
    /// (BYO-key providers when configured, zero-key pipeline otherwise).
    pub scrape_after_import: bool,
    /// Enables the attract-mode idle showcase while the UI is idle.
    pub attract_mode_enabled: bool,
    pub box_3d_enabled: bool,
    /// Enables platform-default background music playback while browsing.
    pub background_music_enabled: bool,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            media_root: None,
            active_theme: "steam-dark".to_owned(),
            default_view: DefaultLibraryView::Wheel,
            target_monitor: None,
            launch_on_startup: false,
            guide_chord_enabled: true,
            onboarding_completed: false,
            kiosk_pin_hash: None,
            kiosk_locked: false,
            show_hidden_games: false,
            standalone_scan_dirs: Vec::new(),
            xbox_game_roots: Vec::new(),
            steam_root_override: None,
            video_snaps_enabled: true,
            scrape_after_import: true,
            attract_mode_enabled: true,
            box_3d_enabled: true,
            background_music_enabled: true,
        }
    }
}

impl AppConfig {
    pub fn load(path: &Path) -> Result<Self, ConfigError> {
        if !path.exists() {
            return Ok(Self::default());
        }
        let raw = fs::read_to_string(path).map_err(|source| ConfigError::Io {
            path: path.to_path_buf(),
            source,
        })?;
        Ok(toml::from_str(&raw)?)
    }

    /// Saves configuration atomically (`settings.toml.tmp` -> rename) so power loss never corrupts settings.
    pub fn save(&self, path: &Path) -> Result<(), ConfigError> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|source| ConfigError::Io {
                path: parent.to_path_buf(),
                source,
            })?;
        }
        let body = toml::to_string_pretty(self)?;
        let tmp_path = path.with_extension("toml.tmp");
        fs::write(&tmp_path, body).map_err(|source| ConfigError::Io {
            path: tmp_path.clone(),
            source,
        })?;
        fs::rename(&tmp_path, path).map_err(|source| ConfigError::Io {
            path: path.to_path_buf(),
            source,
        })?;
        Ok(())
    }

    pub fn effective_media_root(&self, paths: &AppPaths) -> PathBuf {
        self.media_root
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from(&paths.default_media_root))
    }
}

/// Sanitizes a single path segment for Windows and POSIX safety (no traversal or illegal chars).
pub fn sanitize_path_segment(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.trim().chars() {
        if matches!(
            ch,
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' | '\0'
        ) || ch.is_control()
        {
            out.push('_');
        } else {
            out.push(ch);
        }
    }
    let trimmed = out.trim_matches(|c| c == '.' || c == ' ');
    if trimmed.is_empty() {
        "unknown".to_owned()
    } else {
        trimmed.to_owned()
    }
}

/// Resolves `<media_root>/<Platform>/<AssetFolder>/`.
pub fn resolve_media_dir(media_root: &Path, platform_name: &str, kind: MediaAssetKind) -> PathBuf {
    media_root
        .join(sanitize_path_segment(platform_name))
        .join(kind.folder_name())
}

/// Resolves `<media_root>/<Platform>/<AssetFolder>/<slug>.<ext>`.
pub fn resolve_media_file(
    media_root: &Path,
    platform_name: &str,
    kind: MediaAssetKind,
    slug: &str,
    ext: &str,
) -> PathBuf {
    let clean_ext = ext.trim().trim_start_matches('.');
    let file_name = format!(
        "{}.{}",
        sanitize_path_segment(slug),
        sanitize_path_segment(clean_ext)
    );
    resolve_media_dir(media_root, platform_name, kind).join(file_name)
}
