//! Optional 4-digit Controller PIN Lock (Big Box Kiosk Mode).
//! PINs are stored exclusively as salted Argon2id PHC hashes — never plaintext.

use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use rand_core::OsRng;
use serde::{Deserialize, Serialize};
use specta::Type;
use thiserror::Error;

/// Privileged actions gated when Kiosk Mode is locked.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum KioskAction {
    OpenSettings,
    EditGame,
    PowerShutdown,
    RevealHidden,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum KioskError {
    #[error(
        "PIN must be exactly 4 valid digits or controller symbols (0-9, U, D, L, R, A, B, X, Y)"
    )]
    InvalidPinFormat,
    #[error("No kiosk PIN is configured")]
    PinNotConfigured,
    #[error("Kiosk mode is locked; unlock with PIN before performing this action")]
    Locked,
    #[error("Cryptographic PIN hashing error: {0}")]
    Crypto(String),
}

/// Validates and normalizes a 4-symbol controller/digit PIN.
pub fn normalize_pin(raw: &str) -> Result<String, KioskError> {
    let normalized: String = raw.trim().chars().map(|c| c.to_ascii_uppercase()).collect();
    if normalized.len() != 4 {
        return Err(KioskError::InvalidPinFormat);
    }
    let valid = normalized
        .chars()
        .all(|c| c.is_ascii_digit() || matches!(c, 'U' | 'D' | 'L' | 'R' | 'A' | 'B' | 'X' | 'Y'));
    if !valid {
        return Err(KioskError::InvalidPinFormat);
    }
    Ok(normalized)
}

/// Produces a salted Argon2id PHC hash string for storage in `settings.toml`.
pub fn hash_pin(raw_pin: &str) -> Result<String, KioskError> {
    let normalized = normalize_pin(raw_pin)?;
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    argon2
        .hash_password(normalized.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| KioskError::Crypto(e.to_string()))
}

/// Verifies a candidate PIN in constant time against a stored Argon2id PHC hash.
pub fn verify_pin(raw_pin: &str, stored_hash: &str) -> Result<bool, KioskError> {
    let normalized = normalize_pin(raw_pin)?;
    let parsed = PasswordHash::new(stored_hash).map_err(|e| KioskError::Crypto(e.to_string()))?;
    Ok(Argon2::default()
        .verify_password(normalized.as_bytes(), &parsed)
        .is_ok())
}

/// Snapshot of Kiosk Lock state exposed to the UI.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct KioskStatus {
    pub pin_configured: bool,
    pub locked: bool,
}

/// Enforces Kiosk Mode capability checks.
pub fn require_unlocked(locked: bool, _action: KioskAction) -> Result<(), KioskError> {
    if locked {
        Err(KioskError::Locked)
    } else {
        Ok(())
    }
}
