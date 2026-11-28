//! Layered metadata & media scraping pipeline (zero-key baseline + optional BYO-key providers).

pub mod auto;
pub mod game_pipeline;
pub mod launchbox_db;
pub mod local_media;
pub mod providers;
pub mod steam_store;

use crate::config::resolve_media_file;
use crate::db::{CatalogDb, DbError};
use crate::model::{Game, MediaAsset, MediaAssetKind, ScrapedMetadata};
use crate::secrets::{SecretKey, SecretStore};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::path::Path;
use thiserror::Error;

pub const MAX_IMAGE_BYTES: usize = 25 * 1024 * 1024;
pub const MAX_VIDEO_BYTES: usize = 150 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum ScraperProviderId {
    LocalMedia,
    LaunchBoxDb,
    SteamGridDb,
    Igdb,
    ScreenScraper,
    EmuMovies,
    RetroAchievements,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum ProviderStatus {
    Ready,
    NotConfigured,
    Error { message: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct ScraperProviderInfo {
    pub id: ScraperProviderId,
    pub name: String,
    pub requires_credentials: bool,
    pub required_keys: Vec<SecretKey>,
    pub status: ProviderStatus,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MediaDownloadCandidate {
    pub kind: MediaAssetKind,
    pub url: String,
    pub ext: String,
    pub source: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ScrapeOutcome {
    pub metadata: Option<ScrapedMetadata>,
    pub media: Vec<MediaDownloadCandidate>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct ScrapeSummary {
    pub games_processed: u32,
    pub metadata_updated: u32,
    pub media_linked: u32,
    pub warnings: Vec<String>,
}

#[derive(Debug, Error)]
pub enum ScraperError {
    #[error("Provider {0:?} is not configured (missing credentials)")]
    NotConfigured(ScraperProviderId),
    #[error("HTTP request error: {0}")]
    Http(#[from] reqwest::Error),
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Database error: {0}")]
    Db(#[from] DbError),
    #[error("Download exceeded safety size limit")]
    SizeLimitExceeded,
    #[error("Provider error: {0}")]
    Provider(String),
}

/// Reports the honest availability status of all zero-key and BYO-key scraper providers.
pub fn list_provider_statuses(
    secrets: &dyn SecretStore,
    launchbox_cache_ready: bool,
) -> Vec<ScraperProviderInfo> {
    let check_keys = |keys: &[SecretKey]| -> ProviderStatus {
        if keys.iter().all(|k| secrets.has_secret(*k)) {
            ProviderStatus::Ready
        } else {
            ProviderStatus::NotConfigured
        }
    };

    vec![
        ScraperProviderInfo {
            id: ScraperProviderId::LocalMedia,
            name: "Local Media & Steam Cache".to_owned(),
            requires_credentials: false,
            required_keys: vec![],
            status: ProviderStatus::Ready,
        },
        ScraperProviderInfo {
            id: ScraperProviderId::LaunchBoxDb,
            name: "LaunchBox GamesDB (Public XML)".to_owned(),
            requires_credentials: false,
            required_keys: vec![],
            status: if launchbox_cache_ready {
                ProviderStatus::Ready
            } else {
                ProviderStatus::NotConfigured
            },
        },
        ScraperProviderInfo {
            id: ScraperProviderId::SteamGridDb,
            name: "SteamGridDB".to_owned(),
            requires_credentials: true,
            required_keys: vec![SecretKey::SteamGridDbApiKey],
            status: check_keys(&[SecretKey::SteamGridDbApiKey]),
        },
        ScraperProviderInfo {
            id: ScraperProviderId::Igdb,
            name: "IGDB (Twitch API)".to_owned(),
            requires_credentials: true,
            required_keys: vec![SecretKey::IgdbClientId, SecretKey::IgdbClientSecret],
            status: check_keys(&[SecretKey::IgdbClientId, SecretKey::IgdbClientSecret]),
        },
        ScraperProviderInfo {
            id: ScraperProviderId::ScreenScraper,
            name: "ScreenScraper".to_owned(),
            requires_credentials: true,
            required_keys: vec![
                SecretKey::ScreenScraperDevId,
                SecretKey::ScreenScraperDevPassword,
                SecretKey::ScreenScraperUser,
                SecretKey::ScreenScraperPassword,
            ],
            status: check_keys(&[
                SecretKey::ScreenScraperDevId,
                SecretKey::ScreenScraperDevPassword,
                SecretKey::ScreenScraperUser,
                SecretKey::ScreenScraperPassword,
            ]),
        },
        ScraperProviderInfo {
            id: ScraperProviderId::EmuMovies,
            name: "EmuMovies".to_owned(),
            requires_credentials: true,
            required_keys: vec![SecretKey::EmuMoviesUser, SecretKey::EmuMoviesPassword],
            status: check_keys(&[SecretKey::EmuMoviesUser, SecretKey::EmuMoviesPassword]),
        },
        ScraperProviderInfo {
            id: ScraperProviderId::RetroAchievements,
            name: "RetroAchievements".to_owned(),
            requires_credentials: true,
            required_keys: vec![
                SecretKey::RetroAchievementsUser,
                SecretKey::RetroAchievementsApiKey,
            ],
            status: check_keys(&[
                SecretKey::RetroAchievementsUser,
                SecretKey::RetroAchievementsApiKey,
            ]),
        },
    ]
}

/// Downloads a remote media asset atomically (`.tmp` -> rename) into the predictable Media Root.
pub async fn download_media_asset(
    client: &reqwest::Client,
    media_root: &Path,
    platform_name: &str,
    game: &Game,
    candidate: &MediaDownloadCandidate,
) -> Result<String, ScraperError> {
    let dest = resolve_media_file(
        media_root,
        platform_name,
        candidate.kind,
        &game.id,
        &candidate.ext,
    );
    if let Some(parent) = dest.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }

    let response = client
        .get(&candidate.url)
        .send()
        .await?
        .error_for_status()?;
    let max_bytes = match candidate.kind {
        MediaAssetKind::VideoSnap => MAX_VIDEO_BYTES,
        _ => MAX_IMAGE_BYTES,
    };
    if let Some(len) = response.content_length() {
        if len as usize > max_bytes {
            return Err(ScraperError::SizeLimitExceeded);
        }
    }

    let bytes = response.bytes().await?;
    if bytes.is_empty() {
        return Err(ScraperError::Provider("empty media response".to_owned()));
    }
    if bytes.len() > max_bytes {
        return Err(ScraperError::SizeLimitExceeded);
    }

    let tmp_path = dest.with_extension(format!("{}.tmp", candidate.ext));
    tokio::fs::write(&tmp_path, &bytes).await?;
    tokio::fs::rename(&tmp_path, &dest).await?;
    Ok(dest.to_string_lossy().into_owned())
}

/// Applies scraped metadata and downloaded local asset paths while strictly honoring user locks.
pub fn apply_scrape_to_catalog(
    db: &CatalogDb,
    game_id: &str,
    metadata: Option<&ScrapedMetadata>,
    local_assets: &[(MediaAssetKind, String, String)],
) -> Result<(bool, u32), DbError> {
    let mut meta_changed = false;
    if let Some(meta) = metadata {
        let (_, wrote) = db.apply_scraped_metadata(game_id, meta)?;
        meta_changed = wrote;
    }
    let mut media_count = 0u32;
    for (kind, path, source) in local_assets {
        let asset = MediaAsset {
            game_id: game_id.to_owned(),
            kind: *kind,
            path: path.clone(),
            source: source.clone(),
            locked: false,
        };
        if db.upsert_media_asset(&asset, false)? {
            media_count += 1;
        }
    }
    Ok((meta_changed, media_count))
}
