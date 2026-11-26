//! Pure core domain primitives and platform-scoped path resolution for MegaBox.
//! Concrete storefront, scraper, and theme modules will be finalized via `/grill-me` and `/plan`.

use std::path::PathBuf;

/// Honest representation of a discovered game entry (missing metadata stays `None`, never fabricated).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GameRecord {
    pub id: String,
    pub title: String,
    pub platform: String,
    pub release_year: Option<u16>,
    pub developer: Option<String>,
}

impl GameRecord {
    /// Creates a record with normalized non-empty title/platform and honest `None` optional fields.
    pub fn new(raw_title: &str, raw_platform: &str) -> Option<Self> {
        let title = raw_title.trim();
        let platform = raw_platform.trim();
        if title.is_empty() || platform.is_empty() {
            return None;
        }
        let slug = slugify_id(platform, title);
        Some(Self {
            id: slug,
            title: title.to_owned(),
            platform: platform.to_owned(),
            release_year: None,
            developer: None,
        })
    }
}

/// Produces a deterministic, filesystem-safe lowercase ID across Windows and POSIX.
pub fn slugify_id(platform: &str, title: &str) -> String {
    let mut out = String::with_capacity(platform.len() + title.len() + 2);
    for part in [platform, title] {
        if !out.is_empty() && !out.ends_with(':') {
            out.push(':');
        }
        let mut prev_dash = true;
        for ch in part.chars() {
            if ch.is_ascii_alphanumeric() {
                out.push(ch.to_ascii_lowercase());
                prev_dash = false;
            } else if !prev_dash {
                out.push('-');
                prev_dash = true;
            }
        }
        if out.ends_with('-') {
            out.pop();
        }
    }
    out
}

/// Resolves the default user-local data directory (`%LOCALAPPDATA%\MegaBox` on Windows).
pub fn default_app_data_dir() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Some(appdata) =
            std::env::var_os("LOCALAPPDATA").or_else(|| std::env::var_os("APPDATA"))
        {
            return PathBuf::from(appdata).join("MegaBox");
        }
        PathBuf::from(".").join("MegaBox")
    }

    #[cfg(not(target_os = "windows"))]
    {
        if let Some(xdg) = std::env::var_os("XDG_DATA_HOME") {
            return PathBuf::from(xdg).join("megabox");
        }
        if let Some(home) = std::env::var_os("HOME") {
            return PathBuf::from(home)
                .join(".local")
                .join("share")
                .join("megabox");
        }
        PathBuf::from(".").join("megabox")
    }
}

/// Returns the compiled target OS/ABI label.
pub const fn target_platform_label() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows-x86_64-msvc"
    } else if cfg!(target_os = "linux") {
        "linux-devbox-host"
    } else {
        "other"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn game_record_preserves_honest_missing_fields() {
        let rec = GameRecord::new("  Chrono Trigger (USA) ", "SNES").expect("valid record");
        assert_eq!(rec.id, "snes:chrono-trigger-usa");
        assert_eq!(rec.title, "Chrono Trigger (USA)");
        assert_eq!(rec.platform, "SNES");
        assert_eq!(rec.release_year, None);
        assert_eq!(rec.developer, None);
    }

    #[test]
    fn rejects_blank_title_or_platform() {
        assert!(GameRecord::new("   ", "Steam").is_none());
        assert!(GameRecord::new("Hades", "").is_none());
    }

    #[test]
    fn resolves_app_data_dir() {
        let dir = default_app_data_dir();
        let name = dir.file_name().and_then(|s| s.to_str()).unwrap_or_default();
        assert!(name.eq_ignore_ascii_case("megabox"));
    }
}
