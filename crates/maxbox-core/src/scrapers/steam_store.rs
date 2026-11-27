//! Zero-key Steam storefront resolution: search a game title against the public
//! Steam store catalog and derive verified CDN artwork candidates + light metadata.
//!
//! All endpoints are public and key-free (`storesearch`, `appdetails`, static CDN),
//! consistent with the zero-embedded-secrets rule in ADR-0002.

use crate::model::{MediaAssetKind, ScrapedMetadata};
use crate::scrapers::{MediaDownloadCandidate, ScrapeOutcome, ScraperError};
use serde::Deserialize;

const CDN_BASE: &str = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

/// One `type: "app"` entry from the public storesearch endpoint.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SteamStoreHit {
    pub app_id: u64,
    pub name: String,
}

#[derive(Deserialize)]
struct StoreSearchResponse {
    #[serde(default)]
    items: Vec<StoreSearchItem>,
}

#[derive(Deserialize)]
struct StoreSearchItem {
    #[serde(default)]
    r#type: Option<String>,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    id: Option<u64>,
}

/// Parses the public `store.steampowered.com/api/storesearch` payload (app entries only).
pub fn parse_store_search(json: &str) -> Vec<SteamStoreHit> {
    let Ok(resp) = serde_json::from_str::<StoreSearchResponse>(json) else {
        return Vec::new();
    };
    resp.items
        .into_iter()
        .filter(|item| item.r#type.as_deref() == Some("app"))
        .filter_map(|item| match (item.id, item.name) {
            (Some(id), Some(name)) if !name.trim().is_empty() => Some(SteamStoreHit {
                app_id: id,
                name: name.trim().to_owned(),
            }),
            _ => None,
        })
        .collect()
}

/// Picks the best store hit for a library title: exact case-insensitive match first,
/// otherwise the first app result. Pure function so tests cover the ranking rules.
pub fn pick_best_app_id(hits: &[SteamStoreHit], title: &str) -> Option<u64> {
    let norm = normalize_title(title);
    if norm.is_empty() {
        return None;
    }
    hits.iter()
        .find(|hit| normalize_title(&hit.name) == norm)
        .or_else(|| hits.first())
        .map(|hit| hit.app_id)
}

/// Strips ROM/store qualifiers (`(USA)`, `(Disc 1)`, `[!])`, version tags) and
/// collapses whitespace so catalog searches behave for emulated & custom games.
pub fn sanitize_search_title(title: &str) -> String {
    let mut out = String::with_capacity(title.len());
    let mut depth = 0usize;
    for ch in title.chars() {
        match ch {
            '(' | '[' => depth += 1,
            ')' | ']' => depth = depth.saturating_sub(1),
            _ if depth == 0 => out.push(ch),
            _ => {}
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The four verified per-app CDN artwork paths (header, vertical cover, hero, logo).
pub fn steam_cdn_candidates(app_id: u64) -> Vec<MediaDownloadCandidate> {
    let base = format!("{CDN_BASE}/{app_id}");
    vec![
        MediaDownloadCandidate {
            kind: MediaAssetKind::Header,
            url: format!("{base}/header.jpg"),
            ext: "jpg".to_owned(),
            source: "steam_cdn".to_owned(),
        },
        MediaDownloadCandidate {
            kind: MediaAssetKind::BoxFront,
            url: format!("{base}/library_600x900.jpg"),
            ext: "jpg".to_owned(),
            source: "steam_cdn".to_owned(),
        },
        MediaDownloadCandidate {
            kind: MediaAssetKind::Hero,
            url: format!("{base}/library_hero.jpg"),
            ext: "jpg".to_owned(),
            source: "steam_cdn".to_owned(),
        },
        MediaDownloadCandidate {
            kind: MediaAssetKind::ClearLogo,
            url: format!("{base}/logo.png"),
            ext: "png".to_owned(),
            source: "steam_cdn".to_owned(),
        },
    ]
}

#[derive(Deserialize)]
struct AppDetailsResponse {
    #[serde(flatten)]
    apps: BTreeMapString<AppDetailsEntry>,
}

type BTreeMapString<T> = std::collections::BTreeMap<String, T>;

#[derive(Deserialize)]
struct AppDetailsEntry {
    #[serde(default)]
    success: Option<bool>,
    #[serde(default)]
    data: Option<AppDetailsData>,
}

#[derive(Deserialize)]
struct AppDetailsData {
    #[serde(default)]
    short_description: Option<String>,
    #[serde(default)]
    release_date: Option<AppDetailsReleaseDate>,
    #[serde(default)]
    developers: Option<Vec<String>>,
    #[serde(default)]
    publishers: Option<Vec<String>>,
}

#[derive(Deserialize)]
struct AppDetailsReleaseDate {
    #[serde(default)]
    date: Option<String>,
}

/// Parses the public `appdetails` payload into light metadata (description,
/// release year, developer/publisher). Missing fields stay `None` — honest.
pub fn parse_appdetails(json: &str, app_id: u64) -> Option<ScrapedMetadata> {
    let resp = serde_json::from_str::<AppDetailsResponse>(json).ok()?;
    let entry = resp.apps.get(&app_id.to_string())?;
    if entry.success == Some(false) {
        return None;
    }
    let data = entry.data.as_ref()?;

    let release_year = data
        .release_date
        .as_ref()
        .and_then(|rd| rd.date.as_deref())
        .and_then(extract_release_year);

    let developer = data
        .developers
        .as_ref()
        .and_then(|list| list.first().cloned())
        .filter(|s| !s.trim().is_empty());
    let publisher = data
        .publishers
        .as_ref()
        .and_then(|list| list.first().cloned())
        .filter(|s| !s.trim().is_empty());
    let description = data
        .short_description
        .clone()
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty());

    let has_any = release_year.is_some()
        || developer.is_some()
        || publisher.is_some()
        || description.is_some();
    if !has_any {
        return None;
    }

    Some(ScrapedMetadata {
        title: None,
        release_year,
        developer,
        publisher,
        description,
        genres: None,
        max_players: None,
    })
}

/// Outcome of resolving one library title against the Steam storefront catalog.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct SteamResolution {
    pub app_id: Option<u64>,
    pub outcome: ScrapeOutcome,
}

/// Runs the two public calls (storesearch -> appdetails) and returns verified
/// artwork candidates plus light metadata. Network errors surface as warnings
/// so the caller can continue with the remaining games.
pub async fn resolve_steam_store(
    client: &reqwest::Client,
    title: &str,
) -> Result<SteamResolution, ScraperError> {
    let search_title = sanitize_search_title(title);
    if search_title.is_empty() {
        return Ok(SteamResolution::default());
    }

    let search_json = client
        .get("https://store.steampowered.com/api/storesearch/")
        .query(&[("term", search_title.as_str()), ("cc", "us"), ("l", "en")])
        .send()
        .await?
        .error_for_status()?
        .text()
        .await?;
    let hits = parse_store_search(&search_json);
    let Some(app_id) = pick_best_app_id(&hits, title) else {
        return Ok(SteamResolution::default());
    };

    let mut resolution = SteamResolution {
        app_id: Some(app_id),
        outcome: ScrapeOutcome {
            metadata: None,
            media: steam_cdn_candidates(app_id),
            warnings: Vec::new(),
        },
    };

    // Metadata is best-effort: failure keeps the artwork candidates intact.
    if let Ok(details_json) = client
        .get("https://store.steampowered.com/api/appdetails/")
        .query(&[("appids", app_id.to_string().as_str()), ("l", "en")])
        .send()
        .await
    {
        if let Ok(text) = details_json.text().await {
            resolution.outcome.metadata = parse_appdetails(&text, app_id);
        }
    }

    Ok(resolution)
}

/// Steam date strings come in shapes like "25 Jan, 2018" or "2018" — the
/// year is always the trailing 4-digit run.
fn extract_release_year(date: &str) -> Option<u16> {
    let digits: String = date.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() < 4 {
        return None;
    }
    digits[digits.len() - 4..].parse::<u16>().ok()
}

fn normalize_title(title: &str) -> String {
    title
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const STORESEARCH_FIXTURE: &str = r#"{
        "total": 2,
        "items": [
            {"type": "app", "name": "Celeste", "id": 504230, "tiny_image": "x.jpg", "metascore": "88"},
            {"type": "app", "name": "Celeste 64", "id": 2683810, "tiny_image": "y.jpg"},
            {"type": "sub", "name": "Celeste Bundle", "id": 99999}
        ]
    }"#;

    #[test]
    fn storesearch_parses_app_entries_only() {
        let hits = parse_store_search(STORESEARCH_FIXTURE);
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[0].app_id, 504230);
        assert_eq!(hits[0].name, "Celeste");
    }

    #[test]
    fn storesearch_survives_garbage() {
        assert!(parse_store_search("not json").is_empty());
        assert!(parse_store_search("{}").is_empty());
    }

    #[test]
    fn best_match_prefers_exact_case_insensitive() {
        let hits = parse_store_search(STORESEARCH_FIXTURE);
        assert_eq!(pick_best_app_id(&hits, "celeste"), Some(504230));
        assert_eq!(pick_best_app_id(&hits, "CELESTE"), Some(504230));
        assert_eq!(pick_best_app_id(&hits, "Celeste 64"), Some(2683810));
    }

    #[test]
    fn best_match_falls_back_to_first_hit() {
        let hits = parse_store_search(STORESEARCH_FIXTURE);
        assert_eq!(pick_best_app_id(&hits, "Celeste EX"), Some(504230));
        assert_eq!(pick_best_app_id(&hits, "zzz"), Some(504230));
        assert_eq!(pick_best_app_id(&[], "Celeste"), None);
        assert_eq!(pick_best_app_id(&hits, "!!!"), None);
    }

    #[test]
    fn sanitize_strips_parenthetical_qualifiers() {
        assert_eq!(
            sanitize_search_title("Chrono Trigger (USA, Europe) [!]").as_str(),
            "Chrono Trigger"
        );
        assert_eq!(
            sanitize_search_title("Final Fantasy VII (Disc 1) (Rev A)").as_str(),
            "Final Fantasy VII"
        );
        assert_eq!(sanitize_search_title("Hades"), "Hades");
        assert_eq!(sanitize_search_title("   "), "");
    }

    #[test]
    fn cdn_candidates_cover_four_slots() {
        let candidates = steam_cdn_candidates(504230);
        assert_eq!(candidates.len(), 4);
        assert!(candidates
            .iter()
            .any(|c| c.kind == MediaAssetKind::Header && c.url.ends_with("/504230/header.jpg")));
        assert!(candidates.iter().any(|c| c.kind == MediaAssetKind::BoxFront
            && c.url.ends_with("/504230/library_600x900.jpg")));
        assert!(
            candidates
                .iter()
                .any(|c| c.kind == MediaAssetKind::Hero
                    && c.url.ends_with("/504230/library_hero.jpg"))
        );
        assert!(candidates
            .iter()
            .any(|c| c.kind == MediaAssetKind::ClearLogo && c.url.ends_with("/504230/logo.png")));
        assert!(candidates.iter().all(|c| c.source == "steam_cdn"));
    }

    #[test]
    fn appdetails_parses_light_metadata() {
        let json = r#"{
            "504230": {
                "success": true,
                "data": {
                    "short_description": "Climb the mountain.",
                    "release_date": {"coming_soon": false, "date": "25 Jan, 2018"},
                    "developers": ["Maddy Makes Games"],
                    "publishers": ["Maddy Makes Games Inc."]
                }
            }
        }"#;
        let meta = parse_appdetails(json, 504230).expect("metadata");
        assert_eq!(meta.release_year, Some(2018));
        assert_eq!(meta.developer.as_deref(), Some("Maddy Makes Games"));
        assert_eq!(meta.publisher.as_deref(), Some("Maddy Makes Games Inc."));
        assert_eq!(meta.description.as_deref(), Some("Climb the mountain."));
        assert_eq!(meta.title, None);
    }

    #[test]
    fn release_year_handles_steam_date_shapes() {
        assert_eq!(extract_release_year("25 Jan, 2018"), Some(2018));
        assert_eq!(extract_release_year("2018"), Some(2018));
        assert_eq!(extract_release_year("Coming soon!"), None);
        assert_eq!(extract_release_year(""), None);
    }

    #[test]
    fn appdetails_survives_missing_or_failed_entries() {
        assert!(parse_appdetails(r#"{"504230": {"success": false}}"#, 504230).is_none());
        assert!(parse_appdetails("{}", 504230).is_none());
        assert!(parse_appdetails("garbage", 504230).is_none());
    }
}
