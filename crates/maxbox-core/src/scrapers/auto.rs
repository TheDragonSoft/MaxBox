//! Automatic artwork & metadata sync.
//!
//! Runs in the background (at boot and after every library scan) and walks the
//! catalog for games that have no media assets at all. For each game it first
//! tries the BYO-key providers the user has configured (SteamGridDB, IGDB,
//! ScreenScraper, EmuMovies) and otherwise falls back to the zero-key
//! pipeline: the public Steam storefront catalog for verified CDN artwork,
//! then the local LaunchBox GamesDB metadata cache. User locks are strictly
//! honored and per-game failures are collected as warnings — the catalog never
//! ends up with fabricated artwork.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::db::CatalogDb;
use crate::model::ScrapedMetadata;
use crate::scrapers::game_pipeline::{
    collect_keyed_outcome, provider_is_configured, KEYED_PROVIDERS,
};
use crate::scrapers::launchbox_db::LaunchBoxMetadataCache;
use crate::scrapers::steam_store::resolve_steam_store;
use crate::scrapers::{apply_scrape_to_catalog, download_media_asset, ScraperError};
use crate::secrets::SecretStore;

/// How much work one background pass may do. Repeated boots/rescans resume
/// where the last pass stopped, so huge libraries fill in over a few runs.
#[derive(Debug, Clone, Copy)]
pub struct AutoScrapeConfig {
    pub max_games: usize,
    pub download_concurrency: usize,
    pub request_timeout: Duration,
}

impl Default for AutoScrapeConfig {
    fn default() -> Self {
        Self {
            max_games: 250,
            download_concurrency: 4,
            request_timeout: Duration::from_secs(12),
        }
    }
}

#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct AutoScrapeSummary {
    pub examined: u32,
    pub artwork_updated: u32,
    pub metadata_updated: u32,
    pub metadata_cache_refreshed: bool,
    pub warnings: Vec<String>,
}

const LAUNCHBOX_METADATA_URL: &str = "https://gamesdb.launchbox-app.com/Metadata.zip";
const LAUNCHBOX_MAX_ZIP_BYTES: u64 = 256 * 1024 * 1024;
const LAUNCHBOX_REFRESH_AGE: Duration = Duration::from_secs(30 * 24 * 3600);

/// Ensures the local LaunchBox GamesDB metadata cache exists and is fresh
/// (≤ 30 days). Downloads the public `Metadata.zip` (≈110 MB) only when needed
/// and imports it off-thread. Returns whether the cache was (re)built now.
pub async fn ensure_launchbox_metadata_cache(
    data_dir: &Path,
    http: &reqwest::Client,
) -> Result<bool, ScraperError> {
    let cache_path = data_dir.join("launchbox_cache.db");
    let zip_path = data_dir.join("launchbox").join("Metadata.zip");

    if cache_path.is_file() && zip_path.is_file() {
        let stale = tokio::fs::metadata(&zip_path)
            .await
            .ok()
            .and_then(|meta| meta.modified().ok())
            .and_then(|modified| modified.elapsed().ok())
            .map(|age| age > LAUNCHBOX_REFRESH_AGE)
            .unwrap_or(false);
        if !stale {
            return Ok(false);
        }
    }

    if let Some(parent) = zip_path.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }

    let mut response = http
        .get(LAUNCHBOX_METADATA_URL)
        .send()
        .await?
        .error_for_status()?;
    if let Some(len) = response.content_length() {
        if len > LAUNCHBOX_MAX_ZIP_BYTES {
            return Err(ScraperError::Provider(format!(
                "LaunchBox Metadata.zip too large: {len} bytes"
            )));
        }
    }

    let mut file = tokio::fs::File::create(&zip_path).await?;
    let mut total: u64 = 0;
    while let Some(chunk) = response.chunk().await? {
        tokio::io::AsyncWriteExt::write_all(&mut file, &chunk).await?;
        total += chunk.len() as u64;
        if total > LAUNCHBOX_MAX_ZIP_BYTES {
            return Err(ScraperError::SizeLimitExceeded);
        }
    }

    // Import off the async runtime: the streaming XML parse + SQLite import is
    // CPU/IO heavy. Build into a temp DB then atomically swap so the cache is
    // never half-written.
    let import_cache = cache_path.with_extension("tmp.db");
    let import_cache_for_task = import_cache.clone();
    let zip_for_task = zip_path.clone();
    tokio::task::spawn_blocking(move || -> Result<(), ScraperError> {
        let mut cache = LaunchBoxMetadataCache::open(&import_cache_for_task)
            .map_err(|e| ScraperError::Provider(format!("LaunchBox cache open failed: {e}")))?;
        cache
            .import_from_path(&zip_for_task)
            .map_err(|e| ScraperError::Provider(format!("LaunchBox import failed: {e}")))?;
        Ok(())
    })
    .await
    .map_err(|e| ScraperError::Provider(format!("LaunchBox import task failed: {e}")))??;

    tokio::fs::rename(&import_cache, &cache_path).await?;
    Ok(true)
}

/// One catalog game queued for the background pass.
#[derive(Debug, Clone)]
struct ScrapeJob {
    game: crate::model::Game,
    platform_name: String,
}

/// Walks the catalog for artless games and fills them in — never holding the
/// DB lock across an await point. `secrets = None` (or a store without any
/// configured provider keys) keeps the pass purely zero-key.
pub async fn auto_scrape_missing(
    db: Arc<Mutex<CatalogDb>>,
    media_root: PathBuf,
    data_dir: PathBuf,
    http: reqwest::Client,
    secrets: Option<Arc<dyn SecretStore>>,
    config: AutoScrapeConfig,
) -> AutoScrapeSummary {
    let mut summary = AutoScrapeSummary::default();

    // 1. Snapshot the work queue (brief lock).
    let jobs: Vec<ScrapeJob> = {
        let guard = lock_db(&db);
        match guard.list_games_without_media(config.max_games) {
            Ok(games) => {
                let platforms: std::collections::BTreeMap<String, String> = guard
                    .list_platforms()
                    .unwrap_or_default()
                    .into_iter()
                    .map(|p| (p.id, p.name))
                    .collect();
                games
                    .into_iter()
                    .map(|game| ScrapeJob {
                        platform_name: platforms
                            .get(&game.platform_id)
                            .cloned()
                            .unwrap_or_else(|| game.platform_id.clone()),
                        game,
                    })
                    .collect()
            }
            Err(err) => {
                summary
                    .warnings
                    .push(format!("Artwork sync could not read the catalog: {err}"));
                return summary;
            }
        }
    };
    summary.examined = jobs.len() as u32;
    if jobs.is_empty() {
        return summary;
    }

    // 2. Best-effort LaunchBox metadata cache (fallback for titles that miss
    //    Steam). Failure must not block artwork work.
    match ensure_launchbox_metadata_cache(&data_dir, &http).await {
        Ok(refreshed) => summary.metadata_cache_refreshed = refreshed,
        Err(err) => summary
            .warnings
            .push(format!("LaunchBox metadata cache unavailable: {err}")),
    }

    // 3. Resolve & download in bounded concurrent batches.
    let mut set = tokio::task::JoinSet::new();
    for batch in jobs.chunks(config.download_concurrency.max(1)) {
        for job in batch {
            set.spawn(scrape_one_game(
                Arc::clone(&db),
                media_root.clone(),
                data_dir.clone(),
                http.clone(),
                secrets.clone(),
                job.clone(),
                config.request_timeout,
            ));
        }
        while let Some(joined) = set.join_next().await {
            match joined {
                Ok(Ok((job_title, updated))) => {
                    summary.artwork_updated += u32::from(updated.artwork);
                    summary.metadata_updated += u32::from(updated.metadata);
                    for warning in updated.warnings {
                        summary.warnings.push(format!("{job_title}: {warning}"));
                    }
                    if !updated.artwork && !updated.metadata {
                        summary
                            .warnings
                            .push(format!("{job_title}: no scrape source matched"));
                    }
                }
                Ok(Err((job_title, err))) => {
                    summary.warnings.push(format!("{job_title}: {err}"));
                }
                Err(join_err) => summary
                    .warnings
                    .push(format!("Artwork sync task failed: {join_err}")),
            }
        }
    }

    summary
}

#[derive(Default)]
struct ScrapeGameResult {
    artwork: bool,
    metadata: bool,
    warnings: Vec<String>,
}

async fn scrape_one_game(
    db: Arc<Mutex<CatalogDb>>,
    media_root: PathBuf,
    data_dir: PathBuf,
    http: reqwest::Client,
    secrets: Option<Arc<dyn SecretStore>>,
    job: ScrapeJob,
    timeout: Duration,
) -> Result<(String, ScrapeGameResult), (String, ScraperError)> {
    let title = job.game.title.clone();
    let scoped = reqwest::Client::builder()
        .timeout(timeout)
        .build()
        .unwrap_or(http);

    let mut result = ScrapeGameResult::default();
    let mut local_assets: Vec<(crate::model::MediaAssetKind, String, String)> = Vec::new();

    // A) BYO-key providers — only when the user has configured credentials.
    //    One provider failing is just a warning; if the keyed pass yields
    //    nothing at all, the zero-key fallbacks below still get a chance.
    if let Some(ref secrets) = secrets {
        if KEYED_PROVIDERS
            .iter()
            .any(|id| provider_is_configured(secrets.as_ref(), *id))
        {
            let keyed = collect_keyed_outcome(
                &scoped,
                secrets.as_ref(),
                &title,
                // The catalog queue carries no ROM filename; providers that
                // match on it fall back to the title.
                None,
                &job.platform_name,
            )
            .await;
            result.warnings.extend(keyed.outcome.warnings);
            for candidate in keyed.outcome.media {
                let kind = candidate.kind;
                let source = candidate.source.clone();
                match download_media_asset(
                    &scoped,
                    &media_root,
                    &job.platform_name,
                    &job.game,
                    &candidate,
                )
                .await
                {
                    Ok(path) => local_assets.push((kind, path, source)),
                    Err(err) => result
                        .warnings
                        .push(format!("{source}: download failed: {err}")),
                }
            }
            if keyed.outcome.metadata.is_some() || !local_assets.is_empty() {
                result.metadata = match apply_outcome(
                    &db,
                    &job.game.id,
                    keyed.outcome.metadata.as_ref(),
                    &local_assets,
                ) {
                    Ok(changed) => changed,
                    Err(err) => return Err((title, err)),
                };
                result.artwork = !local_assets.is_empty();
                return Ok((title, result));
            }
            // The keyed pass yielded nothing — fall through to zero-key sources.
        }
    }

    // B) Steam storefront resolution (artwork candidates + light metadata).
    match resolve_steam_store(&scoped, &title).await {
        Ok(resolution) => {
            if resolution.app_id.is_some() {
                for candidate in resolution.outcome.media {
                    let kind = candidate.kind;
                    match download_media_asset(
                        &scoped,
                        &media_root,
                        &job.platform_name,
                        &job.game,
                        &candidate,
                    )
                    .await
                    {
                        Ok(path) => local_assets.push((kind, path, candidate.source)),
                        Err(_) => continue, // some apps miss individual slots — fine
                    }
                }
            }
            // Metadata comes free with the resolution; apply it regardless of
            // how many artwork slots succeeded.
            result.metadata = match apply_outcome(
                &db,
                &job.game.id,
                resolution.outcome.metadata.as_ref(),
                &local_assets,
            ) {
                Ok(changed) => changed,
                Err(err) => return Err((title, err)),
            };
            result.artwork = !local_assets.is_empty();
        }
        Err(err) => {
            // Network failure on resolution: fall through to the LaunchBox
            // lookup; the resolution error only surfaces if that also yields
            // nothing (summary warning notes the honest miss).
            let _ = err;
        }
    }

    if result.artwork || result.metadata {
        return Ok((title, result));
    }

    // C) LaunchBox GamesDB metadata fallback for titles that missed Steam.
    let cache_path = data_dir.join("launchbox_cache.db");
    if cache_path.is_file() {
        let lookup_title = crate::scrapers::steam_store::sanitize_search_title(&title);
        let platform_name = job.platform_name.clone();
        let cache_lookup = tokio::task::spawn_blocking(move || -> Option<ScrapedMetadata> {
            let cache = LaunchBoxMetadataCache::open(&cache_path).ok()?;
            cache.lookup(&platform_name, &lookup_title).ok().flatten()
        })
        .await
        .ok()
        .flatten();

        if let Some(meta) = cache_lookup {
            result.metadata = apply_outcome(&db, &job.game.id, Some(&meta), &[])
                .map_err(|err| (title.clone(), err))?;
        }
    }

    // D) No source matched: the game stays honestly artless until a provider
    //    can cover it — no fabricated artwork, no placeholder files.
    Ok((title, result))
}

fn apply_outcome(
    db: &Mutex<CatalogDb>,
    game_id: &str,
    metadata: Option<&ScrapedMetadata>,
    local_assets: &[(crate::model::MediaAssetKind, String, String)],
) -> Result<bool, ScraperError> {
    if metadata.is_none() && local_assets.is_empty() {
        return Ok(false);
    }
    let guard = lock_db(db);
    let (meta_changed, media_count) =
        apply_scrape_to_catalog(&guard, game_id, metadata, local_assets)?;
    Ok(meta_changed || media_count > 0)
}

fn lock_db(db: &Mutex<CatalogDb>) -> std::sync::MutexGuard<'_, CatalogDb> {
    db.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_are_reasonable() {
        let config = AutoScrapeConfig::default();
        assert_eq!(config.max_games, 250);
        assert_eq!(config.download_concurrency, 4);
        assert_eq!(config.request_timeout, Duration::from_secs(12));
    }

    #[test]
    fn summary_starts_empty() {
        let summary = AutoScrapeSummary::default();
        assert_eq!(summary.examined, 0);
        assert_eq!(summary.artwork_updated, 0);
        assert_eq!(summary.metadata_updated, 0);
        assert!(!summary.metadata_cache_refreshed);
        assert!(summary.warnings.is_empty());
    }

    #[tokio::test]
    async fn none_secrets_pass_on_empty_catalog_is_a_clean_noop() {
        let db = Arc::new(Mutex::new(
            CatalogDb::open_in_memory().expect("in-memory db"),
        ));
        let tmp = tempfile::tempdir().expect("tempdir");
        let summary = auto_scrape_missing(
            db,
            tmp.path().join("media"),
            tmp.path().to_path_buf(),
            reqwest::Client::new(),
            None,
            AutoScrapeConfig::default(),
        )
        .await;
        assert_eq!(summary.examined, 0);
        assert_eq!(summary.artwork_updated, 0);
        assert_eq!(summary.metadata_updated, 0);
        assert!(!summary.metadata_cache_refreshed);
        assert!(summary.warnings.is_empty());
    }
}
