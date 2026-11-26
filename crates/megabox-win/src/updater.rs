//! Passive GitHub Releases version check (no silent downloads or installs).

use serde::{Deserialize, Serialize};
use specta::Type;
use std::time::Duration;

const RELEASES_LATEST_URL: &str =
    "https://api.github.com/repos/TheDragonSoft/MegaBox/releases/latest";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: Option<String>,
    pub update_available: bool,
    pub release_url: Option<String>,
}

#[derive(Deserialize)]
struct GithubRelease {
    tag_name: Option<String>,
    html_url: Option<String>,
}

/// Checks GitHub Releases passively with a short timeout; returns honest `update_available: false` offline.
pub async fn check_github_release(client: &reqwest::Client) -> UpdateCheckResult {
    let current = env!("CARGO_PKG_VERSION").to_owned();
    let resp = client
        .get(RELEASES_LATEST_URL)
        .header("User-Agent", format!("MegaBox/{current}"))
        .timeout(Duration::from_secs(5))
        .send()
        .await;

    let Ok(ok_resp) = resp else {
        return UpdateCheckResult {
            current_version: current,
            latest_version: None,
            update_available: false,
            release_url: None,
        };
    };

    let Ok(parsed) = ok_resp.json::<GithubRelease>().await else {
        return UpdateCheckResult {
            current_version: current,
            latest_version: None,
            update_available: false,
            release_url: None,
        };
    };

    let latest = parsed
        .tag_name
        .as_deref()
        .map(|t| t.trim_start_matches('v').to_owned())
        .filter(|t| !t.is_empty());

    let update_available = latest
        .as_deref()
        .is_some_and(|lat| is_newer_semver(&current, lat));

    UpdateCheckResult {
        current_version: current,
        latest_version: latest,
        update_available,
        release_url: parsed.html_url,
    }
}

pub fn is_newer_semver(current: &str, candidate: &str) -> bool {
    let parse = |s: &str| -> Option<(u64, u64, u64)> {
        let clean = s.trim().trim_start_matches('v').split('-').next()?;
        let mut parts = clean.split('.');
        let maj = parts.next()?.parse().ok()?;
        let min = parts.next()?.parse().ok()?;
        let pat = parts.next().unwrap_or("0").parse().ok()?;
        Some((maj, min, pat))
    };
    match (parse(current), parse(candidate)) {
        (Some(cur), Some(cand)) => cand > cur,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::is_newer_semver;

    #[test]
    fn compares_semver_tags_accurately() {
        assert!(is_newer_semver("0.1.0", "v0.2.0"));
        assert!(is_newer_semver("0.1.0", "1.0.0"));
        assert!(!is_newer_semver("0.2.0", "0.2.0"));
        assert!(!is_newer_semver("1.0.0", "0.9.9"));
    }
}
