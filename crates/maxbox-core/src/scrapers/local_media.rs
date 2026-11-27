//! Zero-key local user drop-in media indexer for `<media_root>/<Platform>/<AssetFolder>/`.

use crate::config::{resolve_media_dir, sanitize_path_segment};
use crate::db::{CatalogDb, DbError};
use crate::model::{Game, MediaAsset, MediaAssetKind};
use std::collections::HashMap;
use std::fs;
use std::path::Path;

const IMAGE_EXTS: &[&str] = &["png", "jpg", "jpeg", "webp"];
const VIDEO_EXTS: &[&str] = &["mp4", "webm", "mkv"];
const AUDIO_EXTS: &[&str] = &["mp3", "ogg", "flac", "wav"];

fn allowed_exts(kind: MediaAssetKind) -> &'static [&'static str] {
    match kind {
        MediaAssetKind::VideoSnap => VIDEO_EXTS,
        MediaAssetKind::Music => AUDIO_EXTS,
        _ => IMAGE_EXTS,
    }
}

/// Scans `<media_root>/<Platform>/<AssetFolder>/` and binds matching media files to games
/// without overwriting any user-locked assets.
pub fn index_local_media_root(db: &CatalogDb, media_root: &Path) -> Result<u32, DbError> {
    if !media_root.is_dir() {
        return Ok(0);
    }

    let platforms = db.list_platforms()?;
    let mut linked = 0u32;

    for platform in platforms {
        let games = db.query_games(&crate::model::GameQuery {
            platform_id: Some(platform.id.clone()),
            include_hidden: true,
            ..crate::model::GameQuery::default()
        })?;
        if games.is_empty() {
            continue;
        }

        for kind in MediaAssetKind::ALL {
            let folder = resolve_media_dir(media_root, &platform.name, kind);
            let alt_folder = resolve_media_dir(media_root, &platform.id, kind);
            let mut file_map: HashMap<String, String> = HashMap::new();
            for candidate_dir in [folder, alt_folder] {
                collect_media_stems(&candidate_dir, allowed_exts(kind), &mut file_map);
            }
            if file_map.is_empty() {
                continue;
            }

            for game in &games {
                if let Some(found_path) = match_game_media(game, &file_map) {
                    let asset = MediaAsset {
                        game_id: game.id.clone(),
                        kind,
                        path: found_path,
                        source: "local_media".to_owned(),
                        locked: false,
                    };
                    if db.upsert_media_asset(&asset, false)? {
                        linked += 1;
                    }
                }
            }
        }
    }

    Ok(linked)
}

fn collect_media_stems(dir: &Path, exts: &[&str], out: &mut HashMap<String, String>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(ext) = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
        else {
            continue;
        };
        if !exts.contains(&ext.as_str()) {
            continue;
        }
        if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
            let key = normalize_media_key(stem);
            out.entry(key)
                .or_insert_with(|| path.to_string_lossy().into_owned());
        }
    }
}

fn match_game_media(game: &Game, file_map: &HashMap<String, String>) -> Option<String> {
    let keys = [
        normalize_media_key(&game.id),
        normalize_media_key(&sanitize_path_segment(&game.id)),
        normalize_media_key(&game.title),
        normalize_media_key(game.id.split(':').nth(1).unwrap_or(&game.id)),
    ];
    for key in keys {
        if let Some(path) = file_map.get(&key) {
            return Some(path.clone());
        }
    }
    None
}

fn normalize_media_key(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_lowercase())
        .collect()
}
