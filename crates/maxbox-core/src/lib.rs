//! Pure core domain primitives, SQLite WAL+FTS5 catalog, Smart Collections,
//! portable config/media paths, and Kiosk PIN security for MaxBox (ADR-0003).

pub mod collections;
pub mod config;
pub mod db;
pub mod emulators;
pub mod importers;
pub mod kiosk;
pub mod model;
pub mod retroachievements;
pub mod scrapers;
pub mod secrets;

pub use model::GameRecord;

use std::path::PathBuf;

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

/// Resolves the default user-local data directory (`%LOCALAPPDATA%\MaxBox` on Windows).
pub fn default_app_data_dir() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Some(appdata) =
            std::env::var_os("LOCALAPPDATA").or_else(|| std::env::var_os("APPDATA"))
        {
            return PathBuf::from(appdata).join("MaxBox");
        }
        PathBuf::from(".").join("MaxBox")
    }

    #[cfg(not(target_os = "windows"))]
    {
        if let Some(xdg) = std::env::var_os("XDG_DATA_HOME") {
            return PathBuf::from(xdg).join("maxbox");
        }
        if let Some(home) = std::env::var_os("HOME") {
            return PathBuf::from(home)
                .join(".local")
                .join("share")
                .join("maxbox");
        }
        PathBuf::from(".").join("maxbox")
    }
}

/// One-time rebrand migration (ADR-0005): moves the legacy `MegaBox` data
/// directory next to the new `MaxBox` one and rewrites any settings paths that
/// pointed into the old directory, so v0.x users keep their library, settings
/// and media without any manual step. Returns whether a migration happened.
pub fn migrate_legacy_brand_data_dir(new_data_dir: &std::path::Path) -> Result<bool, String> {
    let Some(parent) = new_data_dir.parent() else {
        return Ok(false);
    };
    let legacy = parent.join("MegaBox");
    if !legacy.is_dir() || new_data_dir.exists() {
        return Ok(false);
    }
    std::fs::rename(&legacy, new_data_dir)
        .map_err(|e| format!("legacy data-dir migration failed: {e}"))?;

    // settings.toml may hold absolute media paths under the legacy prefix.
    // TOML escapes backslashes on Windows (`\\` in file bytes), so both the
    // raw and the escaped forms of the legacy prefix must be handled.
    let settings = new_data_dir.join(config::SETTINGS_FILE_NAME);
    if let Ok(content) = std::fs::read_to_string(&settings) {
        let legacy_raw = legacy.to_string_lossy().into_owned();
        let legacy_escaped = legacy_raw.replace('\\', "\\\\");
        let modern_raw = new_data_dir.to_string_lossy().into_owned();
        let modern_escaped = modern_raw.replace('\\', "\\\\");

        let updated = if content.contains(&legacy_raw) {
            Some(content.replace(&legacy_raw, &modern_raw))
        } else if content.contains(&legacy_escaped) {
            Some(content.replace(&legacy_escaped, &modern_escaped))
        } else {
            None
        };
        if let Some(updated) = updated {
            if let Err(err) = std::fs::write(&settings, updated) {
                return Err(format!(
                    "settings.toml media-root rewrite failed after migration: {err}"
                ));
            }
        }
    }
    Ok(true)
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
    use crate::collections::SmartRule;
    use crate::config::{resolve_media_file, AppConfig, AppPaths, PORTABLE_MARKER_FILE};
    use crate::db::{build_fts_query, CatalogDb};
    use crate::kiosk::{hash_pin, require_unlocked, verify_pin, KioskAction, KioskError};

    #[test]
    fn legacy_brand_migration_moves_dir_and_rewrites_settings_prefix() {
        let base = tempfile::tempdir().expect("tempdir");
        let legacy = base.path().join("MegaBox");
        let modern = base.path().join("MaxBox");
        std::fs::create_dir_all(legacy.join("media")).expect("legacy dir");
        std::fs::write(
            legacy.join(crate::config::SETTINGS_FILE_NAME),
            format!(
                "[config]\nmedia_root = \"{}\\\\media\"\n",
                legacy.to_string_lossy().replace('\\', "\\\\")
            ),
        )
        .expect("settings");
        std::fs::write(legacy.join("catalog.db"), "db-bytes").expect("db");

        let migrated = migrate_legacy_brand_data_dir(&modern).expect("migration ok");
        assert!(migrated);
        assert!(modern.is_dir());
        assert!(!legacy.exists());
        assert!(modern.join("catalog.db").is_file());
        let settings =
            std::fs::read_to_string(modern.join(crate::config::SETTINGS_FILE_NAME)).expect("read");
        // The TOML-escaped modern prefix must be present and no legacy trace
        // may remain (covers the Windows backslash-escaping path).
        assert!(settings.contains(&modern.to_string_lossy().replace('\\', "\\\\")));
        assert!(!settings.contains("MegaBox"));
    }

    #[test]
    fn legacy_brand_migration_rewrites_raw_prefixed_settings() {
        let base = tempfile::tempdir().expect("tempdir");
        let legacy = base.path().join("MegaBox");
        let modern = base.path().join("MaxBox");
        std::fs::create_dir_all(&legacy).expect("legacy dir");
        // Raw (non-TOML-escaped) prefix, as stored on forward-slash platforms.
        std::fs::write(
            legacy.join(crate::config::SETTINGS_FILE_NAME),
            format!(
                "[config]\nmedia_root = \"{}/media\"\n",
                legacy.to_string_lossy()
            ),
        )
        .expect("settings");

        let migrated = migrate_legacy_brand_data_dir(&modern).expect("migration ok");
        assert!(migrated);
        let settings =
            std::fs::read_to_string(modern.join(crate::config::SETTINGS_FILE_NAME)).expect("read");
        assert!(settings.contains(modern.to_string_lossy().as_ref()));
        assert!(!settings.contains("MegaBox"));
    }

    #[test]
    fn legacy_brand_migration_is_noop_without_legacy_dir() {
        let base = tempfile::tempdir().expect("tempdir");
        let modern = base.path().join("MaxBox");
        let migrated = migrate_legacy_brand_data_dir(&modern).expect("migration ok");
        assert!(!migrated);
        assert!(!modern.exists());
    }

    use crate::model::{
        Collection, CollectionKind, FieldLockMask, Game, GameMetadataPatch, LaunchSource,
        LaunchTarget, MediaAsset, MediaAssetKind, ScrapedMetadata,
    };
    use proptest::prelude::*;
    use tempfile::tempdir;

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
        assert!(Game::new("   ", "windows", 0).is_none());
    }

    #[test]
    fn resolves_app_data_dir() {
        let dir = default_app_data_dir();
        let name = dir.file_name().and_then(|s| s.to_str()).unwrap_or_default();
        assert!(name.eq_ignore_ascii_case("maxbox"));
    }

    #[test]
    fn portable_marker_overrides_app_data_dir_and_persists_toml() {
        let tmp = tempdir().expect("tempdir");
        std::fs::write(tmp.path().join(PORTABLE_MARKER_FILE), "").expect("marker");
        let paths = AppPaths::resolve(Some(tmp.path()));
        assert!(paths.portable);
        assert!(paths.data_dir.ends_with("data"));
        paths.ensure_dirs().expect("dirs");

        let cfg = AppConfig {
            media_root: Some(tmp.path().join("MediaDrive").to_string_lossy().into_owned()),
            active_theme: "neon-arcade".to_owned(),
            ..AppConfig::default()
        };
        let settings_path = std::path::Path::new(&paths.settings_path);
        cfg.save(settings_path).expect("save toml");
        let loaded = AppConfig::load(settings_path).expect("load toml");
        assert_eq!(loaded, cfg);
        assert!(loaded.scrape_after_import);
        assert!(loaded.attract_mode_enabled);
        assert!(loaded.background_music_enabled);

        let media_file = resolve_media_file(
            &cfg.effective_media_root(&paths),
            "Super Nintendo",
            MediaAssetKind::BoxFront,
            "chrono-trigger",
            "png",
        );
        assert!(media_file.to_string_lossy().contains("Super Nintendo"));
        assert!(media_file.to_string_lossy().contains("Box Front"));
    }

    #[test]
    fn kiosk_pin_hashes_with_argon2_and_gates_actions() {
        assert_eq!(hash_pin("123").unwrap_err(), KioskError::InvalidPinFormat);
        assert_eq!(hash_pin("12Z4").unwrap_err(), KioskError::InvalidPinFormat);

        let hash = hash_pin("udlr").expect("valid controller pin");
        assert!(hash.starts_with("$argon2id$"));
        assert!(!hash.contains("UDLR"));
        assert!(verify_pin("UDLR", &hash).expect("verify"));
        assert!(!verify_pin("ABXY", &hash).expect("wrong pin"));

        assert_eq!(
            require_unlocked(true, KioskAction::OpenSettings),
            Err(KioskError::Locked)
        );
        assert!(require_unlocked(false, KioskAction::PowerShutdown).is_ok());
    }

    #[test]
    fn migration_0002_adds_ra_game_id_and_reopen_is_idempotent() {
        let dir = tempdir().expect("tempdir");
        let db_path = dir.path().join("catalog.db");

        // First open applies migration 0002 and the ra_game_id column is usable.
        {
            let db = CatalogDb::open(&db_path).expect("first open");
            let game = Game::new("Sonic the Hedgehog", "genesis", 1000).expect("game");
            db.upsert_game(&game).expect("insert");
            db.set_ra_game_id(&game.id, Some("14402"))
                .expect("set ra_game_id");
            let stored = db.get_game(&game.id).expect("get").expect("present");
            assert_eq!(stored.ra_game_id.as_deref(), Some("14402"));
        }

        // Re-opening the same database must not fail (the ALTER TABLE idempotency
        // case) and the stored mapping survives.
        let db = CatalogDb::open(&db_path).expect("reopen");
        let stored = db
            .get_game("genesis:sonic-the-hedgehog")
            .expect("get after reopen")
            .expect("present after reopen");
        assert_eq!(stored.ra_game_id.as_deref(), Some("14402"));
        db.set_ra_game_id("genesis:sonic-the-hedgehog", None)
            .expect("clear ra_game_id");
        let cleared = db
            .get_game("genesis:sonic-the-hedgehog")
            .expect("get cleared")
            .expect("present");
        assert_eq!(cleared.ra_game_id, None);
    }

    #[test]
    fn set_ra_game_id_errors_for_unknown_game() {
        let db = CatalogDb::open_in_memory().expect("in-memory db");
        let err = db
            .set_ra_game_id("nope:missing", Some("1"))
            .expect_err("not found");
        assert!(matches!(err, crate::db::DbError::NotFound(_)));
    }

    #[test]
    fn catalog_fts_field_locks_smart_collections_and_honest_sessions() {
        let db = CatalogDb::open_in_memory().expect("in-memory db");
        let mut g1 = Game::new("The Legend of Zelda: A Link to the Past", "snes", 1000).unwrap();
        g1.release_year = Some(1991);
        g1.developer = Some("Nintendo".to_owned());
        g1.genres = vec!["Action".to_owned(), "Adventure".to_owned()];
        g1.max_players = Some(1);
        db.upsert_game(&g1).expect("insert g1");

        let mut g2 = Game::new("Super Mario Kart", "snes", 1001).unwrap();
        g2.release_year = Some(1992);
        g2.developer = Some("Nintendo".to_owned());
        g2.genres = vec!["Racing".to_owned()];
        g2.max_players = Some(2);
        g2.favorite = true;
        db.upsert_game(&g2).expect("insert g2");

        let target = LaunchTarget {
            id: "t1".to_owned(),
            game_id: g1.id.clone(),
            source: LaunchSource::Emulator {
                emulator_id: "retroarch-snes9x".to_owned(),
                core_name: Some("snes9x".to_owned()),
                rom_path: "/roms/snes/zelda.sfc".to_owned(),
                disc_paths: vec![],
            },
            label: "USA".to_owned(),
            region: Some("USA".to_owned()),
            installed: true,
            pre_launch_cmd: None,
            post_exit_cmd: None,
        };
        db.upsert_launch_target(&target).expect("insert target");

        // FTS5 prefix search
        let found = db.search_games_fts("Zeld", false, 10).expect("fts search");
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].id, g1.id);

        // User edit locks title & release_year; subsequent scrape only fills unlocked fields
        let edited = db
            .apply_user_metadata_patch(
                &g1.id,
                &GameMetadataPatch {
                    title: Some("Zelda: ALttP (Custom)".to_owned()),
                    release_year: Some(Some(1992)),
                    lock_edited_fields: true,
                    ..GameMetadataPatch::default()
                },
            )
            .expect("patch");
        assert!(edited.locked_fields.contains(FieldLockMask::TITLE));
        assert!(edited.locked_fields.contains(FieldLockMask::RELEASE_YEAR));

        let (after_scrape, scrape_wrote) = db
            .apply_scraped_metadata(
                &g1.id,
                &ScrapedMetadata {
                    title: Some("Scraped Title Should Be Ignored".to_owned()),
                    release_year: Some(1991),
                    publisher: Some("Nintendo of America".to_owned()),
                    ..ScrapedMetadata::default()
                },
            )
            .expect("scrape merge");
        assert!(scrape_wrote, "unlocked publisher must count as a write");
        assert_eq!(after_scrape.title, "Zelda: ALttP (Custom)");
        assert_eq!(after_scrape.release_year, Some(1992));
        assert_eq!(
            after_scrape.publisher.as_deref(),
            Some("Nintendo of America")
        );

        // Locked media asset refuses overwrite from scraper
        let user_box = MediaAsset {
            game_id: g1.id.clone(),
            kind: MediaAssetKind::BoxFront,
            path: "SNES/Box Front/custom.png".to_owned(),
            source: "user".to_owned(),
            locked: true,
        };
        assert!(db.upsert_media_asset(&user_box, true).expect("user asset"));
        let scraped_box = MediaAsset {
            game_id: g1.id.clone(),
            kind: MediaAssetKind::BoxFront,
            path: "SNES/Box Front/scraped.png".to_owned(),
            source: "steamgriddb".to_owned(),
            locked: false,
        };
        assert!(!db.upsert_media_asset(&scraped_box, false).expect("blocked"));

        // Smart collection SQL vs in-memory parity
        let coop_col = Collection {
            id: "smart:snes-coop".to_owned(),
            name: "SNES Co-op".to_owned(),
            kind: CollectionKind::Smart,
            smart_rule: Some(SmartRule::All {
                rules: vec![
                    SmartRule::Platform {
                        platform_id: "snes".to_owned(),
                    },
                    SmartRule::MinPlayers { min: 2 },
                ],
            }),
            pinned: false,
        };
        db.upsert_collection(&coop_col).expect("upsert col");
        let sql_res = db
            .query_collection_games("smart:snes-coop", false)
            .expect("query smart");
        assert_eq!(sql_res.len(), 1);
        assert_eq!(sql_res[0].id, g2.id);

        // Honest play sessions: untracked session never fabricates playtime_secs
        let untracked = db
            .record_play_session(&g1.id, "t1", 2000, Some(2600), Some(600), false)
            .expect("untracked");
        assert_eq!(untracked.duration_secs, None);
        assert_eq!(db.get_game(&g1.id).unwrap().unwrap().playtime_secs, 0);

        let tracked = db
            .record_play_session(&g1.id, "t1", 3000, Some(3900), Some(900), true)
            .expect("tracked");
        assert_eq!(tracked.duration_secs, Some(900));
        let refreshed = db.get_game(&g1.id).unwrap().unwrap();
        assert_eq!(refreshed.playtime_secs, 900);
        assert_eq!(refreshed.last_played_at, Some(3000));
    }

    proptest! {
        #[test]
        fn slugify_and_fts_sanitizer_never_panic(a in ".*", b in ".*") {
            let slug = slugify_id(&a, &b);
            prop_assert!(!slug.contains('/'));
            prop_assert!(!slug.contains('\\'));
            let _ = build_fts_query(&a);
        }
    }
}
