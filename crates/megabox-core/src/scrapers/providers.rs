//! Optional BYO-key external scraper clients (SteamGridDB, IGDB, ScreenScraper, EmuMovies).
//! Zero embedded keys (ADR-0002): every provider reads user credentials from `SecretStore`.

use crate::model::{MediaAssetKind, ScrapedMetadata};
use crate::scrapers::{MediaDownloadCandidate, ScrapeOutcome, ScraperError, ScraperProviderId};
use crate::secrets::{SecretKey, SecretStore};
use serde::Deserialize;

fn require_secret(
    secrets: &dyn SecretStore,
    provider: ScraperProviderId,
    key: SecretKey,
) -> Result<String, ScraperError> {
    secrets
        .get_secret(key)
        .map_err(|e| ScraperError::Provider(e.to_string()))?
        .filter(|v| !v.trim().is_empty())
        .ok_or(ScraperError::NotConfigured(provider))
}

// ---------- SteamGridDB ----------

#[derive(Deserialize)]
struct SgdbSearchResp {
    data: Vec<SgdbGameItem>,
}

#[derive(Deserialize)]
struct SgdbGameItem {
    id: u64,
}

#[derive(Deserialize)]
struct SgdbAssetResp {
    data: Vec<SgdbAssetItem>,
}

#[derive(Deserialize)]
struct SgdbAssetItem {
    url: String,
}

/// Queries SteamGridDB for Box Front (vertical grid), Hero, and Clear Logo artwork.
pub async fn scrape_steamgriddb(
    client: &reqwest::Client,
    secrets: &dyn SecretStore,
    title: &str,
) -> Result<ScrapeOutcome, ScraperError> {
    let api_key = require_secret(
        secrets,
        ScraperProviderId::SteamGridDb,
        SecretKey::SteamGridDbApiKey,
    )?;
    let auth = format!("Bearer {api_key}");
    let encoded_title: String = title
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();

    let search_url =
        format!("https://www.steamgriddb.com/api/v2/search/autocomplete/{encoded_title}");
    let search: SgdbSearchResp = client
        .get(&search_url)
        .header("Authorization", &auth)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let Some(first) = search.data.first() else {
        return Ok(ScrapeOutcome::default());
    };
    let gid = first.id;
    let mut media = Vec::new();

    for (endpoint, kind) in [
        ("grids", MediaAssetKind::BoxFront),
        ("heroes", MediaAssetKind::Hero),
        ("logos", MediaAssetKind::ClearLogo),
    ] {
        let url = format!("https://www.steamgriddb.com/api/v2/{endpoint}/game/{gid}");
        if let Ok(resp) = client.get(&url).header("Authorization", &auth).send().await {
            if let Ok(parsed) = resp.json::<SgdbAssetResp>().await {
                if let Some(asset) = parsed.data.first() {
                    let ext = infer_ext(&asset.url, "png");
                    media.push(MediaDownloadCandidate {
                        kind,
                        url: asset.url.clone(),
                        ext,
                        source: "steamgriddb".to_owned(),
                    });
                }
            }
        }
    }

    Ok(ScrapeOutcome {
        metadata: None,
        media,
        warnings: Vec::new(),
    })
}

// ---------- IGDB (Twitch OAuth) ----------

#[derive(Deserialize)]
struct TwitchTokenResp {
    access_token: String,
}

#[derive(Deserialize)]
struct IgdbGameItem {
    name: Option<String>,
    summary: Option<String>,
    first_release_date: Option<i64>,
    #[serde(default)]
    genres: Vec<IgdbNamed>,
    #[serde(default)]
    involved_companies: Vec<IgdbInvolvedCompany>,
}

#[derive(Deserialize)]
struct IgdbNamed {
    name: String,
}

#[derive(Deserialize)]
struct IgdbInvolvedCompany {
    #[serde(default)]
    developer: bool,
    #[serde(default)]
    publisher: bool,
    company: Option<IgdbNamed>,
}

/// Queries IGDB via user-supplied Twitch Client ID & Secret for rich game metadata.
pub async fn scrape_igdb(
    client: &reqwest::Client,
    secrets: &dyn SecretStore,
    title: &str,
) -> Result<ScrapeOutcome, ScraperError> {
    let client_id = require_secret(secrets, ScraperProviderId::Igdb, SecretKey::IgdbClientId)?;
    let client_secret = require_secret(
        secrets,
        ScraperProviderId::Igdb,
        SecretKey::IgdbClientSecret,
    )?;

    let token: TwitchTokenResp = client
        .post("https://id.twitch.tv/oauth2/token")
        .query(&[
            ("client_id", client_id.as_str()),
            ("client_secret", client_secret.as_str()),
            ("grant_type", "client_credentials"),
        ])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let escaped = title.replace('"', "");
    let query_body = format!(
        "search \"{escaped}\"; fields name,summary,first_release_date,genres.name,involved_companies.developer,involved_companies.publisher,involved_companies.company.name; limit 1;"
    );

    let items: Vec<IgdbGameItem> = client
        .post("https://api.igdb.com/v4/games")
        .header("Client-ID", &client_id)
        .header("Authorization", format!("Bearer {}", token.access_token))
        .body(query_body)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let Some(item) = items.into_iter().next() else {
        return Ok(ScrapeOutcome::default());
    };

    let release_year = item.first_release_date.and_then(|ts| {
        chrono::DateTime::from_timestamp(ts, 0)
            .map(|dt| dt.format("%Y").to_string())
            .and_then(|s| s.parse::<u16>().ok())
    });
    let developer = item
        .involved_companies
        .iter()
        .find(|c| c.developer)
        .and_then(|c| c.company.as_ref().map(|co| co.name.clone()));
    let publisher = item
        .involved_companies
        .iter()
        .find(|c| c.publisher)
        .and_then(|c| c.company.as_ref().map(|co| co.name.clone()));
    let genres: Vec<String> = item.genres.into_iter().map(|g| g.name).collect();

    Ok(ScrapeOutcome {
        metadata: Some(ScrapedMetadata {
            title: item.name,
            release_year,
            developer,
            publisher,
            description: item.summary,
            genres: if genres.is_empty() {
                None
            } else {
                Some(genres)
            },
            max_players: None,
        }),
        media: Vec::new(),
        warnings: Vec::new(),
    })
}

// ---------- ScreenScraper ----------

#[derive(Deserialize)]
struct ScreenScraperResp {
    response: Option<ScreenScraperInner>,
}

#[derive(Deserialize)]
struct ScreenScraperInner {
    jeu: Option<ScreenScraperGame>,
}

#[derive(Deserialize)]
struct ScreenScraperGame {
    #[serde(default)]
    medias: Vec<ScreenScraperMedia>,
}

#[derive(Deserialize)]
struct ScreenScraperMedia {
    #[serde(rename = "type")]
    media_type: Option<String>,
    url: Option<String>,
    format: Option<String>,
}

/// Queries ScreenScraper for retro box art (front/back/spine), clear logo wheel, and video snaps.
pub async fn scrape_screenscraper(
    client: &reqwest::Client,
    secrets: &dyn SecretStore,
    rom_filename: &str,
) -> Result<ScrapeOutcome, ScraperError> {
    let dev_id = require_secret(
        secrets,
        ScraperProviderId::ScreenScraper,
        SecretKey::ScreenScraperDevId,
    )?;
    let dev_pw = require_secret(
        secrets,
        ScraperProviderId::ScreenScraper,
        SecretKey::ScreenScraperDevPassword,
    )?;
    let user = require_secret(
        secrets,
        ScraperProviderId::ScreenScraper,
        SecretKey::ScreenScraperUser,
    )?;
    let pass = require_secret(
        secrets,
        ScraperProviderId::ScreenScraper,
        SecretKey::ScreenScraperPassword,
    )?;

    let resp: ScreenScraperResp = client
        .get("https://api.screenscraper.fr/api2/jeuInfos.php")
        .query(&[
            ("devid", dev_id.as_str()),
            ("devpassword", dev_pw.as_str()),
            ("softname", "MegaBox"),
            ("output", "json"),
            ("ssid", user.as_str()),
            ("sspassword", pass.as_str()),
            ("romnom", rom_filename),
        ])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let mut media = Vec::new();
    if let Some(jeu) = resp.response.and_then(|r| r.jeu) {
        for m in jeu.medias {
            let (Some(mtype), Some(url)) = (m.media_type.as_deref(), m.url) else {
                continue;
            };
            let kind = match mtype {
                "wheel" | "wheel-hd" => Some(MediaAssetKind::ClearLogo),
                "box-2D" => Some(MediaAssetKind::BoxFront),
                "box-2D-back" => Some(MediaAssetKind::BoxBack),
                "box-2D-side" => Some(MediaAssetKind::BoxSpine),
                "fanart" => Some(MediaAssetKind::Hero),
                "video" | "video-normalized" => Some(MediaAssetKind::VideoSnap),
                _ => None,
            };
            if let Some(k) = kind {
                let default_ext = if k == MediaAssetKind::VideoSnap {
                    "mp4"
                } else {
                    "png"
                };
                let ext = m.format.unwrap_or_else(|| infer_ext(&url, default_ext));
                media.push(MediaDownloadCandidate {
                    kind: k,
                    url,
                    ext,
                    source: "screenscraper".to_owned(),
                });
            }
        }
    }

    Ok(ScrapeOutcome {
        metadata: None,
        media,
        warnings: Vec::new(),
    })
}

// ---------- EmuMovies ----------

/// Validates EmuMovies user credentials and queries video snap / artwork media endpoint.
pub async fn scrape_emumovies(
    client: &reqwest::Client,
    secrets: &dyn SecretStore,
    platform_name: &str,
    title: &str,
) -> Result<ScrapeOutcome, ScraperError> {
    let user = require_secret(
        secrets,
        ScraperProviderId::EmuMovies,
        SecretKey::EmuMoviesUser,
    )?;
    let password = require_secret(
        secrets,
        ScraperProviderId::EmuMovies,
        SecretKey::EmuMoviesPassword,
    )?;

    #[derive(Deserialize)]
    struct EmuLogin {
        #[serde(rename = "Session")]
        session: Option<String>,
    }
    #[derive(Deserialize)]
    struct EmuMediaResult {
        #[serde(rename = "URL")]
        url: Option<String>,
    }

    let login: EmuLogin = client
        .post("https://api3.emumovies.com/api/User/authenticate")
        .json(&serde_json::json!({ "username": user, "password": password }))
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;

    let Some(session) = login.session else {
        return Err(ScraperError::Provider(
            "EmuMovies authentication returned no session token".to_owned(),
        ));
    };

    let mut media = Vec::new();
    if let Ok(resp) = client
        .get("https://api3.emumovies.com/api/Media/Video_MP4_HI_QUAL")
        .header("Authorization", format!("Bearer {session}"))
        .query(&[("system", platform_name), ("search", title)])
        .send()
        .await
    {
        if let Ok(found) = resp.json::<EmuMediaResult>().await {
            if let Some(url) = found.url {
                media.push(MediaDownloadCandidate {
                    kind: MediaAssetKind::VideoSnap,
                    url,
                    ext: "mp4".to_owned(),
                    source: "emumovies".to_owned(),
                });
            }
        }
    }

    Ok(ScrapeOutcome {
        metadata: None,
        media,
        warnings: Vec::new(),
    })
}

fn infer_ext(url: &str, fallback: &str) -> String {
    let path_part = url.split('?').next().unwrap_or(url);
    path_part
        .rsplit('.')
        .next()
        .filter(|e| e.len() <= 5 && e.chars().all(|c| c.is_ascii_alphanumeric()))
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_else(|| fallback.to_owned())
}
