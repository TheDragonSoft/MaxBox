//! Platform credential backend: Windows Credential Manager on Windows,
//! ephemeral `MemorySecretStore` on Linux `devbox` tests (zero host keyring mutation).

#[cfg(not(windows))]
use megabox_core::secrets::MemorySecretStore;
use megabox_core::secrets::SecretStore;
use std::sync::Arc;

#[cfg(windows)]
mod win_cred {
    use megabox_core::secrets::{SecretError, SecretKey, SecretStore, KEYRING_SERVICE_NAME};

    pub struct WindowsCredentialStore;

    impl SecretStore for WindowsCredentialStore {
        fn get_secret(&self, key: SecretKey) -> Result<Option<String>, SecretError> {
            let entry = keyring::Entry::new(KEYRING_SERVICE_NAME, key.entry_name())
                .map_err(|e| SecretError::Backend(e.to_string()))?;
            match entry.get_password() {
                Ok(val) => Ok(Some(val)),
                Err(keyring::Error::NoEntry) => Ok(None),
                Err(e) => Err(SecretError::Backend(e.to_string())),
            }
        }

        fn set_secret(&self, key: SecretKey, value: &str) -> Result<(), SecretError> {
            let entry = keyring::Entry::new(KEYRING_SERVICE_NAME, key.entry_name())
                .map_err(|e| SecretError::Backend(e.to_string()))?;
            entry
                .set_password(value)
                .map_err(|e| SecretError::Backend(e.to_string()))
        }

        fn delete_secret(&self, key: SecretKey) -> Result<(), SecretError> {
            let entry = keyring::Entry::new(KEYRING_SERVICE_NAME, key.entry_name())
                .map_err(|e| SecretError::Backend(e.to_string()))?;
            match entry.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(e) => Err(SecretError::Backend(e.to_string())),
            }
        }
    }
}

pub fn create_platform_secret_store() -> Arc<dyn SecretStore> {
    #[cfg(windows)]
    {
        Arc::new(win_cred::WindowsCredentialStore)
    }
    #[cfg(not(windows))]
    {
        Arc::new(MemorySecretStore::new())
    }
}
