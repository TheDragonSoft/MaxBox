//! Local zero-login Steam importer (`libraryfolders.vdf`, `appmanifest_*.acf`, `librarycache`).

use crate::importers::DiscoveryCandidate;
use crate::model::{LaunchSource, MediaAssetKind};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

/// Parsed Valve KeyValues (VDF/ACF) AST node.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum VdfValue {
    Str(String),
    Map(BTreeMap<String, VdfValue>),
}

impl VdfValue {
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Self::Str(s) => Some(s.as_str()),
            Self::Map(_) => None,
        }
    }

    pub fn as_map(&self) -> Option<&BTreeMap<String, VdfValue>> {
        match self {
            Self::Map(m) => Some(m),
            Self::Str(_) => None,
        }
    }

    pub fn get_ci(&self, key: &str) -> Option<&VdfValue> {
        self.as_map()?.iter().find_map(|(k, v)| {
            if k.eq_ignore_ascii_case(key) {
                Some(v)
            } else {
                None
            }
        })
    }
}

/// Parses Valve KeyValues (`*.vdf` / `*.acf`) text safely without panicking on malformed input.
pub fn parse_vdf(input: &str) -> Option<VdfValue> {
    let tokens = tokenize_vdf(input);
    let mut idx = 0usize;
    let map = parse_vdf_map(&tokens, &mut idx);
    if map.is_empty() {
        None
    } else {
        Some(VdfValue::Map(map))
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum VdfToken {
    Str(String),
    LBrace,
    RBrace,
}

fn tokenize_vdf(input: &str) -> Vec<VdfToken> {
    let mut tokens = Vec::new();
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let ch = chars[i];
        if ch.is_whitespace() {
            i += 1;
            continue;
        }
        if ch == '/' && i + 1 < chars.len() && chars[i + 1] == '/' {
            while i < chars.len() && chars[i] != '\n' {
                i += 1;
            }
            continue;
        }
        if ch == '{' {
            tokens.push(VdfToken::LBrace);
            i += 1;
            continue;
        }
        if ch == '}' {
            tokens.push(VdfToken::RBrace);
            i += 1;
            continue;
        }
        if ch == '"' {
            i += 1;
            let mut s = String::new();
            while i < chars.len() {
                if chars[i] == '\\' && i + 1 < chars.len() {
                    let next = chars[i + 1];
                    match next {
                        'n' => s.push('\n'),
                        't' => s.push('\t'),
                        '\\' => s.push('\\'),
                        '"' => s.push('"'),
                        other => s.push(other),
                    }
                    i += 2;
                } else if chars[i] == '"' {
                    i += 1;
                    break;
                } else {
                    s.push(chars[i]);
                    i += 1;
                }
            }
            tokens.push(VdfToken::Str(s));
            continue;
        }
        // Unquoted bare token
        let mut s = String::new();
        while i < chars.len() && !chars[i].is_whitespace() && chars[i] != '{' && chars[i] != '}' {
            s.push(chars[i]);
            i += 1;
        }
        if !s.is_empty() {
            tokens.push(VdfToken::Str(s));
        }
    }
    tokens
}

fn parse_vdf_map(tokens: &[VdfToken], idx: &mut usize) -> BTreeMap<String, VdfValue> {
    let mut map = BTreeMap::new();
    while *idx < tokens.len() {
        match &tokens[*idx] {
            VdfToken::RBrace => {
                *idx += 1;
                break;
            }
            VdfToken::Str(key) => {
                let key = key.clone();
                *idx += 1;
                if *idx >= tokens.len() {
                    break;
                }
                match &tokens[*idx] {
                    VdfToken::Str(val) => {
                        map.insert(key, VdfValue::Str(val.clone()));
                        *idx += 1;
                    }
                    VdfToken::LBrace => {
                        *idx += 1;
                        let child = parse_vdf_map(tokens, idx);
                        map.insert(key, VdfValue::Map(child));
                    }
                    VdfToken::RBrace => {
                        *idx += 1;
                        break;
                    }
                }
            }
            VdfToken::LBrace => {
                *idx += 1;
            }
        }
    }
    map
}

/// Returns standard Windows Steam installation roots to probe.
pub fn default_steam_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Some(pf86) = std::env::var_os("ProgramFiles(x86)") {
        roots.push(PathBuf::from(pf86).join("Steam"));
    }
    if let Some(pf) = std::env::var_os("ProgramFiles") {
        roots.push(PathBuf::from(pf).join("Steam"));
    }
    roots.push(PathBuf::from(r"C:\Program Files (x86)\Steam"));
    roots
}

/// Discovers installed Steam games from `libraryfolders.vdf`, `appmanifest_*.acf`,
/// and local `appcache/librarycache` artwork.
pub fn scan_steam_root(steam_root: &Path) -> Vec<DiscoveryCandidate> {
    let mut library_paths = vec![steam_root.to_path_buf()];
    let vdf_path = steam_root.join("steamapps").join("libraryfolders.vdf");
    if let Ok(raw) = fs::read_to_string(&vdf_path) {
        if let Some(parsed) = parse_vdf(&raw) {
            if let Some(folders) = parsed.get_ci("libraryfolders").and_then(VdfValue::as_map) {
                for (k, v) in folders {
                    if !k.chars().all(|c| c.is_ascii_digit()) {
                        continue;
                    }
                    let maybe_path = match v {
                        VdfValue::Str(s) => Some(PathBuf::from(s)),
                        VdfValue::Map(_) => v
                            .get_ci("path")
                            .and_then(VdfValue::as_str)
                            .map(PathBuf::from),
                    };
                    if let Some(p) = maybe_path {
                        if !library_paths.iter().any(|existing| existing == &p) {
                            library_paths.push(p);
                        }
                    }
                }
            }
        }
    }

    let library_cache = steam_root.join("appcache").join("librarycache");
    let mut out = Vec::new();
    let mut seen_app_ids = std::collections::BTreeSet::new();

    for lib in library_paths {
        let steamapps = lib.join("steamapps");
        let Ok(entries) = fs::read_dir(&steamapps) else {
            continue;
        };
        for entry in entries.flatten() {
            let file_name = entry.file_name();
            let name_str = file_name.to_string_lossy();
            if !name_str.starts_with("appmanifest_") || !name_str.ends_with(".acf") {
                continue;
            }
            let Ok(raw) = fs::read_to_string(entry.path()) else {
                continue;
            };
            if let Some(cand) = parse_app_manifest(&raw, &steamapps, &library_cache) {
                if let LaunchSource::Steam { ref app_id, .. } = cand.source {
                    if seen_app_ids.insert(app_id.clone()) {
                        out.push(cand);
                    }
                }
            }
        }
    }

    out.sort_by(|a, b| a.canonical_title.cmp(&b.canonical_title));
    out
}

fn parse_app_manifest(
    raw: &str,
    steamapps: &Path,
    library_cache: &Path,
) -> Option<DiscoveryCandidate> {
    let parsed = parse_vdf(raw)?;
    let state = parsed.get_ci("AppState")?;
    let app_id = state.get_ci("appid")?.as_str()?.trim().to_owned();
    let name = state.get_ci("name")?.as_str()?.trim().to_owned();
    if app_id.is_empty() || name.is_empty() || is_steam_runtime_tool(&app_id, &name) {
        return None;
    }

    let state_flags: u32 = state
        .get_ci("StateFlags")
        .and_then(VdfValue::as_str)
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);
    let installed = (state_flags & 4) != 0;

    let install_dir = state
        .get_ci("installdir")
        .and_then(VdfValue::as_str)
        .filter(|s| !s.trim().is_empty())
        .map(|sub| {
            steamapps
                .join("common")
                .join(sub)
                .to_string_lossy()
                .into_owned()
        });

    let discovered_media = discover_steam_librarycache_media(library_cache, &app_id);

    Some(DiscoveryCandidate {
        canonical_title: name,
        platform_id: "windows".to_owned(),
        target_id: format!("steam:{app_id}"),
        source: LaunchSource::Steam {
            app_id,
            install_dir,
        },
        label: "Steam".to_owned(),
        region: None,
        installed,
        discovered_media,
    })
}

fn is_steam_runtime_tool(app_id: &str, name: &str) -> bool {
    if app_id == "228980" {
        return true; // Steamworks Common Redistributables
    }
    let lower = name.to_ascii_lowercase();
    lower.starts_with("proton ")
        || lower.starts_with("steam linux runtime")
        || lower.contains("redistributables")
}

/// Zero-key official Steam static CDN URLs used only as fallback when local `librarycache` files miss.
pub fn steam_public_cdn_artwork(app_id: &str) -> crate::model::GameArtwork {
    let base =
        format!("https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{app_id}");
    crate::model::GameArtwork {
        cover: Some(format!("{base}/library_600x900.jpg")),
        header: Some(format!("{base}/header.jpg")),
        hero: Some(format!("{base}/library_hero.jpg")),
        logo: Some(format!("{base}/logo.png")),
        video: None,
    }
}

/// Scans Steam's local `appcache/librarycache` across flat (`<appid>_*.jpg`),
/// direct subfolder (`<appid>/*.jpg`), and modern 2025+ hashed subfolder (`<appid>/<hash>/*.jpg`) layouts.
pub fn discover_steam_librarycache_media(
    library_cache: &Path,
    app_id: &str,
) -> Vec<(MediaAssetKind, String, String)> {
    let mut found = Vec::new();
    let probes: &[(MediaAssetKind, &[&str])] = &[
        (
            MediaAssetKind::BoxFront,
            &[
                "library_600x900_2x.jpg",
                "library_600x900.jpg",
                "library_600x900.png",
                "library_capsule_2x.jpg",
                "library_capsule.jpg",
                "library_capsule.png",
            ],
        ),
        (
            MediaAssetKind::Header,
            &["header.jpg", "header.png", "capsule_616x353.jpg"],
        ),
        (
            MediaAssetKind::Hero,
            &[
                "library_hero_2x.jpg",
                "library_hero.jpg",
                "library_hero.png",
            ],
        ),
        (
            MediaAssetKind::ClearLogo,
            &["logo_2x.png", "logo.png", "logo.webp"],
        ),
    ];

    // Pre-collect any modern hashed subdirectories inside `librarycache/<appid>/`
    let app_dir = library_cache.join(app_id);
    let mut subdirs = Vec::new();
    if app_dir.is_dir() {
        subdirs.push(app_dir.clone());
        if let Ok(entries) = fs::read_dir(&app_dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() {
                    subdirs.push(p);
                }
            }
        }
    }

    for (kind, suffixes) in probes {
        let mut matched: Option<PathBuf> = None;
        'search: for suffix in *suffixes {
            let flat = library_cache.join(format!("{app_id}_{suffix}"));
            if flat.is_file() {
                matched = Some(flat);
                break 'search;
            }
            for dir in &subdirs {
                let candidate = dir.join(suffix);
                if candidate.is_file() {
                    matched = Some(candidate);
                    break 'search;
                }
            }
        }
        if let Some(path) = matched {
            found.push((
                *kind,
                path.to_string_lossy().into_owned(),
                "steam_librarycache".to_owned(),
            ));
        }
    }
    found
}
