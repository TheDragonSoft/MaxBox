//! Per-game orchestration of the optional BYO-key providers (SteamGridDB, IGDB,
//! ScreenScraper, EmuMovies). Stage A (`collect_keyed_outcome`) is pure network
//! and merges every configured provider into one `ScrapeOutcome`; callers own
//! the DB side (downloads + `apply_scrape_to_catalog`) so they can keep their
//! own lock discipline around await points.

use crate::scrapers::providers::{
    scrape_emumovies, scrape_igdb, scrape_screenscraper, scrape_steamgriddb,
};
use crate::scrapers::{ScrapeOutcome, ScraperProviderId};
use crate::secrets::{SecretKey, SecretStore};

/// The BYO-key providers in the deterministic order they are consulted.
pub const KEYED_PROVIDERS: [ScraperProviderId; 4] = [
    ScraperProviderId::SteamGridDb,
    ScraperProviderId::Igdb,
    ScraperProviderId::ScreenScraper,
    ScraperProviderId::EmuMovies,
];

/// Whether every credential `id` needs is present in `secrets`. Zero-key
/// providers (`LocalMedia`, `LaunchBoxDb`) never count as keyed providers.
pub fn provider_is_configured(secrets: &dyn SecretStore, id: ScraperProviderId) -> bool {
    let keys: &[SecretKey] = match id {
        ScraperProviderId::SteamGridDb => &[SecretKey::SteamGridDbApiKey],
        ScraperProviderId::Igdb => &[SecretKey::IgdbClientId, SecretKey::IgdbClientSecret],
        ScraperProviderId::ScreenScraper => &[
            SecretKey::ScreenScraperDevId,
            SecretKey::ScreenScraperDevPassword,
            SecretKey::ScreenScraperUser,
            SecretKey::ScreenScraperPassword,
        ],
        ScraperProviderId::EmuMovies => &[SecretKey::EmuMoviesUser, SecretKey::EmuMoviesPassword],
        ScraperProviderId::RetroAchievements => &[
            SecretKey::RetroAchievementsUser,
            SecretKey::RetroAchievementsApiKey,
        ],
        // Zero-key providers run unconditionally; they are not key-gated.
        ScraperProviderId::LocalMedia | ScraperProviderId::LaunchBoxDb => return false,
    };
    keys.iter().all(|key| secrets.has_secret(*key))
}

/// Human-readable provider name for warnings (same providers and key lists as
/// `list_provider_statuses`; display names may differ slightly).
const fn display_name(id: ScraperProviderId) -> &'static str {
    match id {
        ScraperProviderId::SteamGridDb => "SteamGridDB",
        ScraperProviderId::Igdb => "IGDB",
        ScraperProviderId::ScreenScraper => "ScreenScraper",
        ScraperProviderId::EmuMovies => "EmuMovies",
        ScraperProviderId::RetroAchievements => "RetroAchievements",
        ScraperProviderId::LocalMedia => "Local Media & Steam Cache",
        ScraperProviderId::LaunchBoxDb => "LaunchBox GamesDB",
    }
}

/// Stage-A output of one keyed scrape pass: the merged network outcome plus the
/// IDs of every provider that was configured and answered `Ok`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct KeyedScrapeOutcome {
    /// Merged metadata, media candidates, and provider warnings.
    pub outcome: ScrapeOutcome,
    /// Providers that ran and returned `Ok`, in consultation order.
    pub providers_used: Vec<ScraperProviderId>,
}

/// Stage A of a keyed scrape pass (pure network, no DB): consults every
/// configured BYO-key provider in `KEYED_PROVIDERS` order and merges their
/// results. Providers whose credentials are missing are silently skipped; one
/// provider failing only appends a warning and never aborts the rest.
///
/// `rom_filename` should be the bare file name of the game's ROM (ScreenScraper
/// matches on it); providers that do not use it ignore it, and `None` falls
/// back to the title for the filename-matching provider.
pub async fn collect_keyed_outcome(
    http: &reqwest::Client,
    secrets: &dyn SecretStore,
    title: &str,
    rom_filename: Option<&str>,
    platform_name: &str,
) -> KeyedScrapeOutcome {
    let mut merged = KeyedScrapeOutcome::default();

    for id in KEYED_PROVIDERS {
        if !provider_is_configured(secrets, id) {
            continue; // keyed providers only run when fully configured
        }
        let result = match id {
            ScraperProviderId::SteamGridDb => scrape_steamgriddb(http, secrets, title).await,
            ScraperProviderId::Igdb => scrape_igdb(http, secrets, title).await,
            ScraperProviderId::ScreenScraper => {
                scrape_screenscraper(http, secrets, rom_filename.unwrap_or(title)).await
            }
            ScraperProviderId::EmuMovies => {
                scrape_emumovies(http, secrets, platform_name, title).await
            }
            // Zero-key providers are not part of a keyed pass; RetroAchievements
            // is a progress provider with no metadata/media scrape outcome.
            ScraperProviderId::RetroAchievements
            | ScraperProviderId::LocalMedia
            | ScraperProviderId::LaunchBoxDb => continue,
        };
        match result {
            Ok(part) => {
                if merged.outcome.metadata.is_none() {
                    merged.outcome.metadata = part.metadata;
                }
                merged.outcome.media.extend(part.media);
                merged.outcome.warnings.extend(part.warnings);
                merged.providers_used.push(id);
            }
            Err(err) => merged
                .outcome
                .warnings
                .push(format!("{}: {err}", display_name(id))),
        }
    }

    merged
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::secrets::MemorySecretStore;

    #[test]
    fn provider_is_configured_requires_every_key() {
        let store = MemorySecretStore::new();
        let keyed_key_sets: [(ScraperProviderId, &[SecretKey]); 4] = [
            (
                ScraperProviderId::SteamGridDb,
                &[SecretKey::SteamGridDbApiKey],
            ),
            (
                ScraperProviderId::Igdb,
                &[SecretKey::IgdbClientId, SecretKey::IgdbClientSecret],
            ),
            (
                ScraperProviderId::ScreenScraper,
                &[
                    SecretKey::ScreenScraperDevId,
                    SecretKey::ScreenScraperDevPassword,
                    SecretKey::ScreenScraperUser,
                    SecretKey::ScreenScraperPassword,
                ],
            ),
            (
                ScraperProviderId::EmuMovies,
                &[SecretKey::EmuMoviesUser, SecretKey::EmuMoviesPassword],
            ),
        ];

        // Nothing configured: every keyed provider is off.
        for (id, _) in keyed_key_sets {
            assert!(!provider_is_configured(&store, id));
        }

        for (id, keys) in keyed_key_sets {
            // All but one key present is still not configured.
            for skip in 0..keys.len() {
                for (idx, key) in keys.iter().enumerate() {
                    if idx != skip {
                        store.set_secret(*key, "user-supplied-value").unwrap();
                    }
                }
                assert!(
                    !provider_is_configured(&store, id),
                    "{id:?} must need every one of its keys"
                );
                for key in keys {
                    store.delete_secret(*key).unwrap();
                }
            }
            // All keys present flips it on.
            for key in keys {
                store.set_secret(*key, "user-supplied-value").unwrap();
            }
            assert!(provider_is_configured(&store, id));
            for key in keys {
                store.delete_secret(*key).unwrap();
            }
            assert!(!provider_is_configured(&store, id));
        }
    }

    #[test]
    fn zero_key_providers_are_never_key_gated_providers() {
        let store = MemorySecretStore::new();
        assert!(!provider_is_configured(
            &store,
            ScraperProviderId::LocalMedia
        ));
        assert!(!provider_is_configured(
            &store,
            ScraperProviderId::LaunchBoxDb
        ));
    }

    #[tokio::test]
    async fn collect_keyed_outcome_with_empty_store_skips_providers_without_network() {
        let store = MemorySecretStore::new();
        let http = reqwest::Client::new();
        let merged = collect_keyed_outcome(
            &http,
            &store,
            "Chrono Trigger",
            Some("Chrono Trigger (USA).sfc"),
            "Super Nintendo",
        )
        .await;
        assert!(merged.outcome.metadata.is_none());
        assert!(merged.outcome.media.is_empty());
        assert!(merged.outcome.warnings.is_empty());
        assert!(merged.providers_used.is_empty());
    }
}
