//! RetroAchievements Web API client (BYO credentials, secrets stay in `SecretStore`).
//!
//! Wire shapes and endpoints are pinned against the official API documentation
//! (<https://api-docs.retroachievements.org>) and cross-checked against the RAWeb
//! server sources (2026-11):
//! - Auth: RAWeb's `HeaderTokenGuard` accepts the `X-API-Key` header (checked
//!   first), `Authorization: Bearer`, or the legacy `y` query parameter
//!   (`config/auth.php`). We send ONLY the `X-API-Key` header so the API key
//!   never appears in a URL — reqwest error text embeds request URLs, and
//!   those surface in user-visible diagnostics.
//! - Game discovery uses `API_GetGameList.php` (`i` console id, `f=1` only games
//!   with achievements) — the endpoint has no search filter, so title matching
//!   happens locally, case-insensitively on trimmed exact equality. The docs
//!   flag this endpoint for aggressive caching, so callers pass a session cache.
//! - Progress uses `API_GetGameInfoAndUserProgress.php` (`g` game id, `u` user):
//!   plain `API_GetUserProgress.php` only returns summary counters and no
//!   per-achievement detail. Achievement entries carry `Title`, `Description`,
//!   `Points`, `BadgeName`, and — only when the user unlocked them — `DateEarned`
//!   / `DateEarnedHardcore` (verified in RAWeb's endpoint source).
//! - Badge images live at `https://media.retroachievements.org/Badge/{BadgeName}.png`
//!   (pattern used by the official `api-js` client; verified serving HTTP 200).
//! - Console IDs are the seeded `systems` table behind `API_GetConsoleIDs.php`
//!   (RAWeb `config/systems.php`, cross-checked with `SystemsTableSeeder.php`).

use serde::{Deserialize, Serialize};
use serde_json::Value;
use specta::Type;
use std::collections::{BTreeMap, HashMap};
use thiserror::Error;

const RA_API_BASE: &str = "https://retroachievements.org/API";
const RA_MEDIA_BASE: &str = "https://media.retroachievements.org";

#[derive(Debug, Error)]
pub enum RaError {
    #[error("HTTP request error: {0}")]
    Http(#[from] reqwest::Error),
    #[error("Provider error: {0}")]
    Provider(String),
}

/// One achievement rendered for the UI ("chip" on the game details page).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct RaAchievementChip {
    pub id: u32,
    pub title: String,
    pub description: String,
    pub points: u32,
    pub earned: bool,
    pub date_earned: Option<String>,
    pub badge_url: Option<String>,
}

/// A game's achievement set plus the mapped user's progress over it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct RaGameProgress {
    pub game_id: u32,
    pub title: String,
    pub total_achievements: u32,
    pub earned_achievements: u32,
    pub chips: Vec<RaAchievementChip>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum RaProgressState {
    NotConfigured,
    NoMatch,
    Progress,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct RaProgressResult {
    pub state: RaProgressState,
    pub message: Option<String>,
    pub progress: Option<RaGameProgress>,
}

/// Maps a MaxBox platform display name (see `default_platforms`) to the
/// RetroAchievements console (system) ID. Unmatched platforms — including
/// `Windows PC`, `Nintendo Switch` and `Sony PlayStation 3`, for which
/// RetroAchievements hosts no achievement systems — return `None` honestly.
pub fn console_id_for_platform(platform_name: &str) -> Option<u32> {
    match platform_name.trim() {
        "Nintendo Entertainment System" => Some(7),
        "Super Nintendo" => Some(3),
        "Nintendo 64" => Some(2),
        "Nintendo GameCube" => Some(16),
        "Nintendo Wii" => Some(19),
        "Nintendo Wii U" => Some(20),
        "Game Boy Advance" => Some(5),
        "Nintendo DS" => Some(18),
        "Sega Genesis" => Some(1),
        "Sega Dreamcast" => Some(40),
        "Sony PlayStation" => Some(12),
        "Sony PlayStation 2" => Some(21),
        "Sony PSP" => Some(41),
        "Arcade (MAME)" => Some(27),
        _ => None,
    }
}

/// One cached `API_GetGameList.php` entry (callers hold a session-scoped
/// `HashMap<u32, Vec<RaGameListEntry>>` keyed by console id — the docs flag
/// this endpoint for aggressive caching).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct RaGameListEntry {
    #[serde(rename = "ID")]
    pub id: u32,
    #[serde(rename = "Title")]
    pub title: String,
}

/// Raw `API_GetGameInfoAndUserProgress.php` achievement entry. `DateEarned` /
/// `DateEarnedHardcore` only exist when the mapped user unlocked the achievement.
#[derive(Debug, Deserialize)]
struct RaApiAchievement {
    #[serde(rename = "ID")]
    id: u32,
    #[serde(rename = "Title")]
    title: String,
    #[serde(rename = "Description")]
    description: String,
    #[serde(rename = "Points")]
    points: u32,
    #[serde(rename = "BadgeName", default)]
    badge_name: Option<String>,
    #[serde(rename = "DateEarned", default)]
    date_earned: Option<String>,
    #[serde(rename = "DateEarnedHardcore", default)]
    date_earned_hardcore: Option<String>,
}

/// Raw `API_GetGameInfoAndUserProgress.php` game payload.
#[derive(Debug, Deserialize)]
struct RaApiGameInfo {
    #[serde(rename = "ID")]
    id: u32,
    #[serde(rename = "Title")]
    title: String,
    #[serde(rename = "NumAchievements", default)]
    num_achievements: u32,
    #[serde(rename = "Achievements", default)]
    achievements: BTreeMap<String, RaApiAchievement>,
}

/// Builds the canonical badge image URL for an achievement's `BadgeName`.
fn badge_url(badge_name: &str) -> String {
    format!("{RA_MEDIA_BASE}/Badge/{badge_name}.png")
}

/// Resolves a RetroAchievements game ID for `title` on `platform_name`'s console.
/// Unmatched platform or title (case-insensitive, trimmed, exact) → `Ok(None)`.
/// `list_cache` is the caller's session cache keyed by console id — the game
/// list endpoint is per-console and flagged for aggressive caching, so each
/// console is fetched at most once per session.
pub async fn resolve_ra_game_id(
    http: &reqwest::Client,
    api_key: &str,
    platform_name: &str,
    title: &str,
    list_cache: &mut HashMap<u32, Vec<RaGameListEntry>>,
) -> Result<Option<u32>, RaError> {
    let Some(console_id) = console_id_for_platform(platform_name) else {
        return Ok(None);
    };
    let games = match list_cache.get(&console_id) {
        Some(cached) => cached.clone(),
        None => {
            let entries = fetch_games_list(http, api_key, console_id).await?;
            list_cache.insert(console_id, entries.clone());
            entries
        }
    };
    Ok(find_exact_title(&games, title))
}

/// Fetches one console's `API_GetGameList.php` (games with achievements only).
pub async fn fetch_games_list(
    http: &reqwest::Client,
    api_key: &str,
    console_id: u32,
) -> Result<Vec<RaGameListEntry>, RaError> {
    let url = format!("{RA_API_BASE}/API_GetGameList.php");
    let response = http
        .get(url)
        .header("X-API-Key", api_key)
        .query(&[("i", console_id.to_string()), ("f", "1".to_owned())])
        .send()
        .await?
        .error_for_status()?;
    let body = response.text().await?;
    parse_games_list_json(&body).ok_or_else(|| {
        RaError::Provider("RetroAchievements returned an unreadable game list".to_owned())
    })
}

/// Fetches the mapped user's progress over a RetroAchievements game set.
pub async fn get_user_game_progress(
    http: &reqwest::Client,
    user: &str,
    api_key: &str,
    ra_game_id: u32,
) -> Result<RaGameProgress, RaError> {
    let url = format!("{RA_API_BASE}/API_GetGameInfoAndUserProgress.php");
    let response = http
        .get(url)
        .header("X-API-Key", api_key)
        .query(&[("g", ra_game_id.to_string()), ("u", user.to_owned())])
        .send()
        .await?
        .error_for_status()?;
    let body = response.text().await?;
    parse_progress_json(&body)
}

/// Returns the ID of the first entry whose `Title` equals `title`
/// (case-insensitive, trimmed). No match → `None`.
pub fn find_exact_title(games: &[RaGameListEntry], title: &str) -> Option<u32> {
    let wanted = title.trim().to_lowercase();
    if wanted.is_empty() {
        return None;
    }
    games
        .iter()
        .find(|game| game.title.trim().to_lowercase() == wanted)
        .map(|game| game.id)
}

/// Parses a `API_GetGameList.php` response into cacheable entries. Malformed
/// JSON → `None`.
fn parse_games_list_json(body: &str) -> Option<Vec<RaGameListEntry>> {
    serde_json::from_str(body).ok()
}

/// Parses a `API_GetGameInfoAndUserProgress.php` response into the pinned
/// `RaGameProgress` wire type. Chips are ordered earned-first, then by ID.
fn parse_progress_json(body: &str) -> Result<RaGameProgress, RaError> {
    let raw: Value = serde_json::from_str(body)
        .map_err(|e| RaError::Provider(format!("RetroAchievements returned invalid JSON: {e}")))?;
    let info: RaApiGameInfo = serde_json::from_value(raw).map_err(|_| {
        RaError::Provider("RetroAchievements returned no data for this game/user".to_owned())
    })?;

    let mut chips: Vec<RaAchievementChip> = info
        .achievements
        .into_values()
        .map(|a| {
            let earned = a.date_earned.is_some() || a.date_earned_hardcore.is_some();
            let date_earned = a.date_earned.or(a.date_earned_hardcore);
            RaAchievementChip {
                id: a.id,
                title: a.title,
                description: a.description,
                points: a.points,
                earned,
                date_earned,
                badge_url: a.badge_name.as_deref().map(badge_url),
            }
        })
        .collect();
    chips.sort_by(|a, b| b.earned.cmp(&a.earned).then_with(|| a.id.cmp(&b.id)));
    let earned_achievements = chips.iter().filter(|chip| chip.earned).count() as u32;

    Ok(RaGameProgress {
        game_id: info.id,
        title: info.title,
        total_achievements: if info.num_achievements > 0 {
            info.num_achievements
        } else {
            chips.len() as u32
        },
        earned_achievements,
        chips,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn console_id_map_matches_verified_ra_systems() {
        assert_eq!(console_id_for_platform("Sega Genesis"), Some(1));
        assert_eq!(console_id_for_platform("Nintendo 64"), Some(2));
        assert_eq!(console_id_for_platform("Super Nintendo"), Some(3));
        assert_eq!(console_id_for_platform("Game Boy Advance"), Some(5));
        assert_eq!(
            console_id_for_platform("Nintendo Entertainment System"),
            Some(7)
        );
        assert_eq!(console_id_for_platform("Sony PlayStation"), Some(12));
        assert_eq!(console_id_for_platform("Nintendo DS"), Some(18));
        assert_eq!(console_id_for_platform("Nintendo GameCube"), Some(16));
        assert_eq!(console_id_for_platform("Nintendo Wii"), Some(19));
        assert_eq!(console_id_for_platform("Nintendo Wii U"), Some(20));
        assert_eq!(console_id_for_platform("Sony PlayStation 2"), Some(21));
        assert_eq!(console_id_for_platform("Arcade (MAME)"), Some(27));
        assert_eq!(console_id_for_platform("Sega Dreamcast"), Some(40));
        assert_eq!(console_id_for_platform("Sony PSP"), Some(41));
        // RetroAchievements hosts no systems for these MaxBox platforms.
        assert_eq!(console_id_for_platform("Windows PC"), None);
        assert_eq!(console_id_for_platform("Nintendo Switch"), None);
        assert_eq!(console_id_for_platform("Sony PlayStation 3"), None);
        assert_eq!(console_id_for_platform("Unknown Platform"), None);
        assert_eq!(console_id_for_platform(""), None);
        // Trimming is tolerated but matching stays exact otherwise.
        assert_eq!(console_id_for_platform("  Sony PSP  "), Some(41));
    }

    #[test]
    fn parse_progress_maps_earned_and_unearned_chips() {
        // Verbatim shape from the official docs response example
        // (https://api-docs.retroachievements.org/v1/get-game-info-and-user-progress.md),
        // extended with an unearned achievement that omits `DateEarned`.
        let body = r#"{
          "ID": 1,
          "Title": "Sonic the Hedgehog",
          "ConsoleID": 1,
          "ConsoleName": "Mega Drive",
          "NumAchievements": 2,
          "NumAwardedToUser": 1,
          "Achievements": {
            "9": {
              "ID": 9,
              "NumAwarded": 24273,
              "NumAwardedHardcore": 10831,
              "Title": "That Was Easy",
              "Description": "Complete the first act in Green Hill Zone",
              "Points": 3,
              "TrueRatio": 3,
              "BadgeName": "250336",
              "DisplayOrder": 1,
              "DateEarnedHardcore": "2016-03-12 17:47:29",
              "DateEarned": "2016-03-12 17:47:29"
            },
            "10": {
              "ID": 10,
              "NumAwarded": 18275,
              "NumAwardedHardcore": 9012,
              "Title": "Ring Ring",
              "Description": "Collect 100 rings",
              "Points": 5,
              "TrueRatio": 5,
              "BadgeName": "250337",
              "DisplayOrder": 2
            }
          }
        }"#;

        let progress = parse_progress_json(body).expect("parses");
        assert_eq!(progress.game_id, 1);
        assert_eq!(progress.title, "Sonic the Hedgehog");
        assert_eq!(progress.total_achievements, 2);
        assert_eq!(progress.earned_achievements, 1);
        assert_eq!(progress.chips.len(), 2);

        // Earned chip: badge URL built from BadgeName on the verified media host.
        let earned = &progress.chips[0];
        assert_eq!(earned.id, 9);
        assert!(earned.earned);
        assert_eq!(earned.date_earned.as_deref(), Some("2016-03-12 17:47:29"));
        assert_eq!(
            earned.badge_url.as_deref(),
            Some("https://media.retroachievements.org/Badge/250336.png")
        );

        // Unearned chip: no DateEarned key in the response stays honest `None`.
        let unearned = &progress.chips[1];
        assert_eq!(unearned.id, 10);
        assert!(!unearned.earned);
        assert_eq!(unearned.date_earned, None);
        assert_eq!(
            unearned.badge_url.as_deref(),
            Some("https://media.retroachievements.org/Badge/250337.png")
        );
    }

    #[test]
    fn parse_progress_sorts_earned_first_then_by_id() {
        let body = r#"{
          "ID": 42,
          "Title": "Fixture Game",
          "NumAchievements": 4,
          "Achievements": {
            "30": { "ID": 30, "Title": "c", "Description": "d", "Points": 1, "BadgeName": "b30" },
            "8": { "ID": 8, "Title": "b", "Description": "d", "Points": 2, "BadgeName": "b8" },
            "5": { "ID": 5, "Title": "a2", "Description": "d", "Points": 3, "BadgeName": "b5",
                   "DateEarned": "2020-01-02 03:04:05" },
            "2": { "ID": 2, "Title": "a1", "Description": "d", "Points": 4, "BadgeName": "b2",
                   "DateEarned": "2019-06-07 08:09:10" }
          }
        }"#;
        let progress = parse_progress_json(body).expect("parses");
        let ids: Vec<u32> = progress.chips.iter().map(|c| c.id).collect();
        // Earned first (2, 5), then unearned by ascending ID (8, 30).
        assert_eq!(ids, vec![2, 5, 8, 30]);
        assert_eq!(progress.earned_achievements, 2);
        assert_eq!(progress.total_achievements, 4);
    }

    #[test]
    fn parse_progress_rejects_unknown_shapes_honestly() {
        // RAWeb answers `[]` (PHP empty array) for unknown user/game IDs.
        assert!(parse_progress_json("[]").is_err());
        assert!(parse_progress_json("{}").is_err());
        assert!(parse_progress_json("not json").is_err());
    }

    #[test]
    fn parse_games_list_matches_title_case_insensitively_and_trims() {
        let body = r#"[
          {
            "Title": "Advanced Busterhawk: Gley Lancer",
            "ID": 3684,
            "ConsoleID": 1,
            "ConsoleName": "Mega Drive",
            "ImageIcon": "/Images/020895.png",
            "NumAchievements": 44,
            "NumLeaderboards": 33,
            "Points": 595,
            "DateModified": "2022-11-20 03:44:12",
            "ForumTopicID": 1936
          },
          {
            "Title": "Elemental Master",
            "ID": 4247,
            "ConsoleID": 1,
            "ConsoleName": "Mega Drive",
            "ImageIcon": "/Images/048245.png",
            "NumAchievements": 44,
            "NumLeaderboards": 0,
            "Points": 500,
            "DateModified": "2021-12-09 17:05:39",
            "ForumTopicID": 1972
          }
        ]"#;
        assert_eq!(
            parse_games_list_json(body)
                .as_deref()
                .and_then(|games| find_exact_title(games, "  ADVANCED BUSTERHAWK: GLEY LANCER  ")),
            Some(3684)
        );
        assert_eq!(
            parse_games_list_json(body)
                .as_deref()
                .and_then(|games| find_exact_title(games, "elemental master")),
            Some(4247)
        );
        assert_eq!(
            parse_games_list_json(body)
                .as_deref()
                .and_then(|games| find_exact_title(games, "Elemental Masters")),
            None
        );
        assert_eq!(
            parse_games_list_json(body)
                .as_deref()
                .and_then(|games| find_exact_title(games, "")),
            None
        );
        assert_eq!(parse_games_list_json("[]"), Some(Vec::new()));
        assert_eq!(parse_games_list_json("not json"), None);
    }

    #[test]
    fn wire_types_serialize_with_pinned_snake_case_contract() {
        // The TS contract the UI builds against:
        // { id, title, description, points, earned, date_earned, badge_url }
        let chip = RaAchievementChip {
            id: 9,
            title: "That Was Easy".to_owned(),
            description: "Complete the first act in Green Hill Zone".to_owned(),
            points: 3,
            earned: true,
            date_earned: Some("2016-03-12 17:47:29".to_owned()),
            badge_url: Some("https://media.retroachievements.org/Badge/250336.png".to_owned()),
        };
        assert_eq!(
            serde_json::to_string(&chip).unwrap(),
            r#"{"id":9,"title":"That Was Easy","description":"Complete the first act in Green Hill Zone","points":3,"earned":true,"date_earned":"2016-03-12 17:47:29","badge_url":"https://media.retroachievements.org/Badge/250336.png"}"#
        );

        let progress = RaGameProgress {
            game_id: 1,
            title: "Sonic the Hedgehog".to_owned(),
            total_achievements: 2,
            earned_achievements: 1,
            chips: vec![chip],
        };
        assert_eq!(
            serde_json::to_string(&progress).unwrap(),
            r#"{"game_id":1,"title":"Sonic the Hedgehog","total_achievements":2,"earned_achievements":1,"chips":[{"id":9,"title":"That Was Easy","description":"Complete the first act in Green Hill Zone","points":3,"earned":true,"date_earned":"2016-03-12 17:47:29","badge_url":"https://media.retroachievements.org/Badge/250336.png"}]}"#
        );

        // Every state serializes snake_case; nulls stay null.
        for (state, expected) in [
            (RaProgressState::NotConfigured, "not_configured"),
            (RaProgressState::NoMatch, "no_match"),
            (RaProgressState::Progress, "progress"),
            (RaProgressState::Error, "error"),
        ] {
            let result = RaProgressResult {
                state,
                message: None,
                progress: None,
            };
            assert_eq!(
                serde_json::to_string(&result).unwrap(),
                format!(r#"{{"state":"{expected}","message":null,"progress":null}}"#)
            );
        }

        // And deserializes back (UI → core round trip safety).
        let round_trip: RaProgressResult =
            serde_json::from_str(r#"{"state":"no_match","message":"hm","progress":null}"#).unwrap();
        assert_eq!(round_trip.state, RaProgressState::NoMatch);
        assert_eq!(round_trip.message.as_deref(), Some("hm"));
        assert_eq!(round_trip.progress, None);
    }
}
