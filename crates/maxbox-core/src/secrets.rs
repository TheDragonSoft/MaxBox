//! Credential abstraction (ADR-0002: zero embedded scraper keys; OS keyring on Windows).

use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::HashMap;
use std::sync::RwLock;
use thiserror::Error;

pub const KEYRING_SERVICE_NAME: &str = "org.thedragonsoft.maxbox";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum SecretKey {
    SteamGridDbApiKey,
    IgdbClientId,
    IgdbClientSecret,
    ScreenScraperDevId,
    ScreenScraperDevPassword,
    ScreenScraperUser,
    ScreenScraperPassword,
    EmuMoviesUser,
    EmuMoviesPassword,
    RetroAchievementsUser,
    RetroAchievementsApiKey,
}

impl SecretKey {
    pub const fn entry_name(self) -> &'static str {
        match self {
            Self::SteamGridDbApiKey => "steamgriddb_api_key",
            Self::IgdbClientId => "igdb_client_id",
            Self::IgdbClientSecret => "igdb_client_secret",
            Self::ScreenScraperDevId => "screenscraper_dev_id",
            Self::ScreenScraperDevPassword => "screenscraper_dev_password",
            Self::ScreenScraperUser => "screenscraper_user",
            Self::ScreenScraperPassword => "screenscraper_password",
            Self::EmuMoviesUser => "emumovies_user",
            Self::EmuMoviesPassword => "emumovies_password",
            Self::RetroAchievementsUser => "retroachievements_user",
            Self::RetroAchievementsApiKey => "retroachievements_api_key",
        }
    }
}

#[derive(Debug, Error)]
pub enum SecretError {
    #[error("Secret store backend error: {0}")]
    Backend(String),
}

/// Platform-agnostic credential store backed by Windows Credential Manager in `maxbox-win`
/// and by `MemorySecretStore` in hermetic tests.
pub trait SecretStore: Send + Sync {
    fn get_secret(&self, key: SecretKey) -> Result<Option<String>, SecretError>;
    fn set_secret(&self, key: SecretKey, value: &str) -> Result<(), SecretError>;
    fn delete_secret(&self, key: SecretKey) -> Result<(), SecretError>;

    fn has_secret(&self, key: SecretKey) -> bool {
        self.get_secret(key)
            .ok()
            .flatten()
            .is_some_and(|v| !v.trim().is_empty())
    }
}

/// Ephemeral in-memory `SecretStore` used in unit/integration tests (zero OS keyring mutation).
#[derive(Debug, Default)]
pub struct MemorySecretStore {
    inner: RwLock<HashMap<SecretKey, String>>,
}

impl MemorySecretStore {
    pub fn new() -> Self {
        Self::default()
    }
}

impl SecretStore for MemorySecretStore {
    fn get_secret(&self, key: SecretKey) -> Result<Option<String>, SecretError> {
        let guard = self
            .inner
            .read()
            .map_err(|e| SecretError::Backend(e.to_string()))?;
        Ok(guard.get(&key).cloned())
    }

    fn set_secret(&self, key: SecretKey, value: &str) -> Result<(), SecretError> {
        let mut guard = self
            .inner
            .write()
            .map_err(|e| SecretError::Backend(e.to_string()))?;
        guard.insert(key, value.to_owned());
        Ok(())
    }

    fn delete_secret(&self, key: SecretKey) -> Result<(), SecretError> {
        let mut guard = self
            .inner
            .write()
            .map_err(|e| SecretError::Backend(e.to_string()))?;
        guard.remove(&key);
        Ok(())
    }
}
