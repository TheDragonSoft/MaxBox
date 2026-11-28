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

            // Platform-default music: a Music file whose stem normalizes to the
            // platform name or id (e.g. `Super Nintendo.mp3` or `snes.ogg`) is the
            // fallback track for every game on the platform without its own music.
            let platform_default = if kind == MediaAssetKind::Music {
                [
                    normalize_media_key(&platform.name),
                    normalize_media_key(&platform.id),
                ]
                .iter()
                .find_map(|key| file_map.get(key).cloned())
            } else {
                None
            };

            for game in &games {
                let found = match match_game_media(game, &file_map) {
                    Some(path) => Some((path, "local_media")),
                    None => platform_default
                        .as_ref()
                        .map(|path| (path.clone(), "platform_music")),
                };
                if let Some((found_path, source)) = found {
                    let asset = MediaAsset {
                        game_id: game.id.clone(),
                        kind,
                        path: found_path,
                        source: source.to_owned(),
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{BoxGeometryProfile, Game, Platform};
    use tempfile::tempdir;

    fn seed_platform(db: &CatalogDb, id: &str, name: &str) {
        db.upsert_platform(&Platform {
            id: id.to_owned(),
            name: name.to_owned(),
            box_profile: BoxGeometryProfile::CartridgeBox,
            default_emulator_id: None,
            rom_dirs: Vec::new(),
        })
        .expect("upsert platform");
    }

    #[test]
    fn platform_default_music_fallback_yields_to_per_game_match_on_reindex() {
        let dir = tempdir().expect("tempdir");
        let db = CatalogDb::open(&dir.path().join("catalog.db")).expect("db");
        seed_platform(&db, "snes", "Super Nintendo");
        // No per-game music for this title yet.
        let mario = Game::new("Super Mario World", "snes", 0).expect("game");
        db.upsert_game(&mario).expect("upsert game");

        let music_dir = dir.path().join("Super Nintendo").join("Music");
        fs::create_dir_all(&music_dir).expect("music dir");
        fs::write(music_dir.join("Super Nintendo.mp3"), b"").expect("platform track");

        let linked = index_local_media_root(&db, dir.path()).expect("first index");
        assert!(linked >= 1, "platform-default music must count as linked");
        let mario_assets = db.list_media_assets(&mario.id).expect("assets");
        let mario_music = mario_assets.get("music").expect("platform music bound");
        assert_eq!(mario_music.kind, MediaAssetKind::Music);
        assert_eq!(mario_music.source, "platform_music");
        assert!(!mario_music.locked);
        assert!(mario_music.path.ends_with("Super Nintendo.mp3"));

        // A second game gets its own per-game track; re-index must prefer it
        // over the platform default.
        let chrono = Game::new("Chrono Trigger", "snes", 0).expect("game");
        db.upsert_game(&chrono).expect("upsert second game");
        fs::write(music_dir.join("Chrono Trigger.mp3"), b"").expect("per-game track");

        let relinked = index_local_media_root(&db, dir.path()).expect("re-index");
        assert!(relinked >= 1);
        let chrono_assets = db.list_media_assets(&chrono.id).expect("assets");
        let chrono_music = chrono_assets.get("music").expect("per-game music bound");
        assert_eq!(chrono_music.kind, MediaAssetKind::Music);
        assert_eq!(chrono_music.source, "local_media");
        assert!(chrono_music.path.ends_with("Chrono Trigger.mp3"));
        // The game without its own track keeps the platform-default fallback.
        let mario_assets = db.list_media_assets(&mario.id).expect("assets");
        let mario_music = mario_assets.get("music").expect("fallback still bound");
        assert_eq!(mario_music.source, "platform_music");
    }
}
