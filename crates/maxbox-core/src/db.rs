//! SQLite (`WAL` + `FTS5`) catalog repository for MaxBox.

use crate::collections::{default_smart_collections, SmartRule};
use crate::importers::steam::steam_public_cdn_artwork;
use crate::model::{
    compute_sort_title, BoxGeometryProfile, Collection, CollectionKind, EmulatorKind,
    EmulatorProfile, FieldLockMask, Game, GameArtwork, GameCard, GameDetails, GameMetadataPatch,
    GameQuery, GameSortBy, LaunchSource, LaunchTarget, MediaAsset, MediaAssetKind, Platform,
    PlaySession, ScrapedMetadata,
};
use chrono::Utc;
use rusqlite::{params, params_from_iter, types::Value as SqlValue, Connection, OptionalExtension};
use std::collections::BTreeMap;
use std::path::Path;
use thiserror::Error;

const MIGRATION_0001: &str = include_str!("../migrations/0001_init.sql");
const MIGRATION_0002: &str = include_str!("../migrations/0002_retroachievements.sql");

#[derive(Debug, Error)]
pub enum DbError {
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Entity not found: {0}")]
    NotFound(String),
    #[error("Invalid input: {0}")]
    InvalidInput(String),
}

pub struct CatalogDb {
    conn: Connection,
}

impl CatalogDb {
    /// Opens or creates a disk-backed SQLite catalog with WAL mode, foreign keys, and FTS5.
    pub fn open(path: &Path) -> Result<Self, DbError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| DbError::InvalidInput(format!("cannot create db dir: {e}")))?;
        }
        let conn = Connection::open(path)?;
        let db = Self { conn };
        db.init(true)?;
        Ok(db)
    }

    /// Opens an isolated in-memory SQLite catalog (used by unit, property & perf tests).
    pub fn open_in_memory() -> Result<Self, DbError> {
        let conn = Connection::open_in_memory()?;
        let db = Self { conn };
        db.init(false)?;
        Ok(db)
    }

    fn init(&self, enable_wal: bool) -> Result<(), DbError> {
        if enable_wal {
            self.conn.pragma_update(None, "journal_mode", "WAL")?;
            self.conn.pragma_update(None, "synchronous", "NORMAL")?;
        }
        self.conn.pragma_update(None, "foreign_keys", "ON")?;
        self.conn.execute_batch(MIGRATION_0001)?;

        let applied: Option<i64> = self
            .conn
            .query_row(
                "SELECT version FROM schema_migrations WHERE version = 1",
                [],
                |row| row.get(0),
            )
            .optional()?;
        if applied.is_none() {
            let now = Utc::now().timestamp();
            self.conn.execute(
                "INSERT INTO schema_migrations(version, applied_at) VALUES (1, ?1)",
                params![now],
            )?;
            self.seed_defaults()?;
        }

        // Migration 0002 (`games.ra_game_id` for RetroAchievements). `ALTER TABLE`
        // is not idempotent, so unlike MIGRATION_0001 this batch must only run when
        // its own version marker is absent.
        let ra_applied: Option<i64> = self
            .conn
            .query_row(
                "SELECT version FROM schema_migrations WHERE version = 2",
                [],
                |row| row.get(0),
            )
            .optional()?;
        if ra_applied.is_none() {
            // Single atomic batch: the ALTER and its version marker commit
            // together, so a crash between them can never leave the column
            // applied without the marker (which would brick every reopen).
            self.conn.execute_batch(&format!(
                "BEGIN IMMEDIATE;\n{MIGRATION_0002}\nINSERT INTO schema_migrations(version, applied_at) VALUES (2, strftime('%s','now'));\nCOMMIT;"
            ))?;
        }
        Ok(())
    }

    fn seed_defaults(&self) -> Result<(), DbError> {
        for platform in default_platforms() {
            self.upsert_platform(&platform)?;
        }
        for emu in crate::emulators::profiles::built_in_emulator_profiles() {
            self.upsert_emulator(&emu)?;
        }
        for col in default_smart_collections() {
            self.upsert_collection(&col)?;
        }
        Ok(())
    }

    pub fn upsert_platform(&self, platform: &Platform) -> Result<(), DbError> {
        let rom_dirs_json = serde_json::to_string(&platform.rom_dirs)?;
        self.conn.execute(
            "INSERT INTO platforms(id, name, box_profile, default_emulator_id, rom_dirs_json)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               box_profile = excluded.box_profile,
               default_emulator_id = excluded.default_emulator_id,
               rom_dirs_json = excluded.rom_dirs_json",
            params![
                platform.id,
                platform.name,
                platform.box_profile.as_str(),
                platform.default_emulator_id,
                rom_dirs_json,
            ],
        )?;
        Ok(())
    }

    pub fn list_platforms(&self) -> Result<Vec<Platform>, DbError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, name, box_profile, default_emulator_id, rom_dirs_json
             FROM platforms ORDER BY name COLLATE NOCASE",
        )?;
        let rows = stmt.query_map([], |row| {
            let box_str: String = row.get(2)?;
            let rom_dirs_json: String = row.get(4)?;
            Ok(Platform {
                id: row.get(0)?,
                name: row.get(1)?,
                box_profile: BoxGeometryProfile::parse(&box_str),
                default_emulator_id: row.get(3)?,
                rom_dirs: serde_json::from_str(&rom_dirs_json).unwrap_or_default(),
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn upsert_emulator(&self, emu: &EmulatorProfile) -> Result<(), DbError> {
        let platforms_json = serde_json::to_string(&emu.supported_platforms)?;
        let exts_json = serde_json::to_string(&emu.supported_extensions)?;
        self.conn.execute(
            "INSERT INTO emulators(
                id, name, kind, executable_path, default_args, core_name,
                supported_platforms_json, supported_extensions_json, built_in
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                kind = excluded.kind,
                executable_path = excluded.executable_path,
                default_args = excluded.default_args,
                core_name = excluded.core_name,
                supported_platforms_json = excluded.supported_platforms_json,
                supported_extensions_json = excluded.supported_extensions_json,
                built_in = excluded.built_in",
            params![
                emu.id,
                emu.name,
                emu.kind.as_str(),
                emu.executable_path,
                emu.default_args,
                emu.core_name,
                platforms_json,
                exts_json,
                i64::from(emu.built_in),
            ],
        )?;
        Ok(())
    }

    pub fn list_emulators(&self) -> Result<Vec<EmulatorProfile>, DbError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, name, kind, executable_path, default_args, core_name,
                    supported_platforms_json, supported_extensions_json, built_in
             FROM emulators ORDER BY name COLLATE NOCASE",
        )?;
        let rows = stmt.query_map([], |row| {
            let kind_str: String = row.get(2)?;
            let plats_json: String = row.get(6)?;
            let exts_json: String = row.get(7)?;
            let built_in: i64 = row.get(8)?;
            Ok(EmulatorProfile {
                id: row.get(0)?,
                name: row.get(1)?,
                kind: EmulatorKind::parse(&kind_str),
                executable_path: row.get(3)?,
                default_args: row.get(4)?,
                core_name: row.get(5)?,
                supported_platforms: serde_json::from_str(&plats_json).unwrap_or_default(),
                supported_extensions: serde_json::from_str(&exts_json).unwrap_or_default(),
                built_in: built_in != 0,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn delete_emulator(&self, emulator_id: &str) -> Result<bool, DbError> {
        let affected = self
            .conn
            .execute("DELETE FROM emulators WHERE id = ?1", params![emulator_id])?;
        Ok(affected > 0)
    }

    pub fn upsert_game(&self, game: &Game) -> Result<(), DbError> {
        let genres_json = serde_json::to_string(&game.genres)?;
        self.conn.execute(
            "INSERT INTO games(
                id, title, sort_title, platform_id, release_year, developer, publisher,
                description, genres_json, max_players, favorite, hidden, playtime_secs,
                last_played_at, default_target_id, locked_fields_mask, ra_game_id,
                created_at, updated_at
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19
             )
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                sort_title = excluded.sort_title,
                platform_id = excluded.platform_id,
                release_year = excluded.release_year,
                developer = excluded.developer,
                publisher = excluded.publisher,
                description = excluded.description,
                genres_json = excluded.genres_json,
                max_players = excluded.max_players,
                favorite = excluded.favorite,
                hidden = excluded.hidden,
                playtime_secs = excluded.playtime_secs,
                last_played_at = excluded.last_played_at,
                default_target_id = excluded.default_target_id,
                locked_fields_mask = excluded.locked_fields_mask,
                ra_game_id = excluded.ra_game_id,
                updated_at = excluded.updated_at",
            params![
                game.id,
                game.title,
                game.sort_title,
                game.platform_id,
                game.release_year.map(i64::from),
                game.developer,
                game.publisher,
                game.description,
                genres_json,
                game.max_players.map(i64::from),
                i64::from(game.favorite),
                i64::from(game.hidden),
                game.playtime_secs as i64,
                game.last_played_at,
                game.default_target_id,
                i64::from(game.locked_fields.0),
                game.ra_game_id,
                game.created_at,
                game.updated_at,
            ],
        )?;
        Ok(())
    }

    pub fn get_game(&self, game_id: &str) -> Result<Option<Game>, DbError> {
        self.conn
            .query_row(
                "SELECT id, title, sort_title, platform_id, release_year, developer, publisher,
                        description, genres_json, max_players, favorite, hidden, playtime_secs,
                        last_played_at, default_target_id, locked_fields_mask, ra_game_id,
                        created_at, updated_at
                 FROM games WHERE id = ?1",
                params![game_id],
                row_to_game,
            )
            .optional()
            .map_err(Into::into)
    }

    pub fn delete_game(&self, game_id: &str) -> Result<bool, DbError> {
        let affected = self
            .conn
            .execute("DELETE FROM games WHERE id = ?1", params![game_id])?;
        Ok(affected > 0)
    }

    pub fn upsert_launch_target(&self, target: &LaunchTarget) -> Result<(), DbError> {
        let payload_json = serde_json::to_string(&target.source)?;
        self.conn.execute(
            "INSERT INTO launch_targets(
                id, game_id, source_kind, source_payload_json, label, region,
                installed, pre_launch_cmd, post_exit_cmd
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET
                source_kind = excluded.source_kind,
                source_payload_json = excluded.source_payload_json,
                label = excluded.label,
                region = excluded.region,
                installed = excluded.installed,
                pre_launch_cmd = excluded.pre_launch_cmd,
                post_exit_cmd = excluded.post_exit_cmd",
            params![
                target.id,
                target.game_id,
                target.source.kind_str(),
                payload_json,
                target.label,
                target.region,
                i64::from(target.installed),
                target.pre_launch_cmd,
                target.post_exit_cmd,
            ],
        )?;
        // Set default target automatically if game has none yet.
        self.conn.execute(
            "UPDATE games SET default_target_id = ?2
             WHERE id = ?1 AND default_target_id IS NULL",
            params![target.game_id, target.id],
        )?;
        Ok(())
    }

    pub fn list_launch_targets(&self, game_id: &str) -> Result<Vec<LaunchTarget>, DbError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, game_id, source_payload_json, label, region, installed,
                    pre_launch_cmd, post_exit_cmd
             FROM launch_targets WHERE game_id = ?1 ORDER BY installed DESC, label COLLATE NOCASE",
        )?;
        let rows = stmt.query_map(params![game_id], |row| {
            let payload_json: String = row.get(2)?;
            let installed: i64 = row.get(5)?;
            let source: LaunchSource = serde_json::from_str(&payload_json).map_err(|e| {
                rusqlite::Error::FromSqlConversionFailure(
                    2,
                    rusqlite::types::Type::Text,
                    Box::new(e),
                )
            })?;
            Ok(LaunchTarget {
                id: row.get(0)?,
                game_id: row.get(1)?,
                source,
                label: row.get(3)?,
                region: row.get(4)?,
                installed: installed != 0,
                pre_launch_cmd: row.get(6)?,
                post_exit_cmd: row.get(7)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn set_default_target(&self, game_id: &str, target_id: &str) -> Result<(), DbError> {
        let exists: Option<String> = self
            .conn
            .query_row(
                "SELECT id FROM launch_targets WHERE id = ?1 AND game_id = ?2",
                params![target_id, game_id],
                |r| r.get(0),
            )
            .optional()?;
        if exists.is_none() {
            return Err(DbError::NotFound(format!(
                "launch target {target_id} for game {game_id}"
            )));
        }
        let now = Utc::now().timestamp();
        self.conn.execute(
            "UPDATE games SET default_target_id = ?2, updated_at = ?3 WHERE id = ?1",
            params![game_id, target_id, now],
        )?;
        Ok(())
    }

    /// Saves a media asset. If `force_user_override` is false, refuses to overwrite a locked asset.
    pub fn upsert_media_asset(
        &self,
        asset: &MediaAsset,
        force_user_override: bool,
    ) -> Result<bool, DbError> {
        if !force_user_override {
            let existing_locked: Option<i64> = self
                .conn
                .query_row(
                    "SELECT locked FROM media_assets WHERE game_id = ?1 AND kind = ?2",
                    params![asset.game_id, asset.kind.as_str()],
                    |r| r.get(0),
                )
                .optional()?;
            if existing_locked == Some(1) {
                return Ok(false);
            }
            // Unchanged bindings report false so callers never recount them.
            let existing: Option<(String, String)> = self
                .conn
                .query_row(
                    "SELECT path, source FROM media_assets WHERE game_id = ?1 AND kind = ?2",
                    params![asset.game_id, asset.kind.as_str()],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()?;
            let unchanged = existing
                .as_ref()
                .is_some_and(|(path, source)| path == &asset.path && source == &asset.source);
            if unchanged {
                return Ok(false);
            }
        }
        self.conn.execute(
            "INSERT INTO media_assets(game_id, kind, path, source, locked)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(game_id, kind) DO UPDATE SET
               path = excluded.path,
               source = excluded.source,
               locked = excluded.locked",
            params![
                asset.game_id,
                asset.kind.as_str(),
                asset.path,
                asset.source,
                i64::from(asset.locked),
            ],
        )?;
        Ok(true)
    }

    pub fn list_media_assets(
        &self,
        game_id: &str,
    ) -> Result<BTreeMap<String, MediaAsset>, DbError> {
        let mut stmt = self.conn.prepare(
            "SELECT game_id, kind, path, source, locked FROM media_assets WHERE game_id = ?1",
        )?;
        let rows = stmt.query_map(params![game_id], |row| {
            let kind_str: String = row.get(1)?;
            let locked: i64 = row.get(4)?;
            Ok((
                kind_str.clone(),
                MediaAssetKind::parse(&kind_str).map(|kind| MediaAsset {
                    game_id: row.get(0).unwrap_or_default(),
                    kind,
                    path: row.get(2).unwrap_or_default(),
                    source: row.get(3).unwrap_or_default(),
                    locked: locked != 0,
                }),
            ))
        })?;
        let mut map = BTreeMap::new();
        for item in rows {
            let (key, maybe_asset) = item?;
            if let Some(asset) = maybe_asset {
                map.insert(key, asset);
            }
        }
        Ok(map)
    }

    /// Applies an explicit user metadata edit and locks modified fields when requested.
    pub fn apply_user_metadata_patch(
        &self,
        game_id: &str,
        patch: &GameMetadataPatch,
    ) -> Result<Game, DbError> {
        let mut game = self
            .get_game(game_id)?
            .ok_or_else(|| DbError::NotFound(game_id.to_owned()))?;
        if let Some(ref title) = patch.title {
            let trimmed = title.trim();
            if trimmed.is_empty() {
                return Err(DbError::InvalidInput("title cannot be blank".to_owned()));
            }
            game.title = trimmed.to_owned();
            game.sort_title = compute_sort_title(trimmed);
            if patch.lock_edited_fields {
                game.locked_fields.insert(FieldLockMask::TITLE);
            }
        }
        if let Some(year) = patch.release_year {
            game.release_year = year;
            if patch.lock_edited_fields {
                game.locked_fields.insert(FieldLockMask::RELEASE_YEAR);
            }
        }
        if let Some(ref dev) = patch.developer {
            game.developer = dev
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_owned);
            if patch.lock_edited_fields {
                game.locked_fields.insert(FieldLockMask::DEVELOPER);
            }
        }
        if let Some(ref pub_name) = patch.publisher {
            game.publisher = pub_name
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_owned);
            if patch.lock_edited_fields {
                game.locked_fields.insert(FieldLockMask::PUBLISHER);
            }
        }
        if let Some(ref desc) = patch.description {
            game.description = desc
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_owned);
            if patch.lock_edited_fields {
                game.locked_fields.insert(FieldLockMask::DESCRIPTION);
            }
        }
        if let Some(ref genres) = patch.genres {
            game.genres = genres
                .iter()
                .map(|g| g.trim().to_owned())
                .filter(|g| !g.is_empty())
                .collect();
            if patch.lock_edited_fields {
                game.locked_fields.insert(FieldLockMask::GENRES);
            }
        }
        if let Some(players) = patch.max_players {
            game.max_players = players;
            if patch.lock_edited_fields {
                game.locked_fields.insert(FieldLockMask::MAX_PLAYERS);
            }
        }
        game.updated_at = Utc::now().timestamp();
        self.upsert_game(&game)?;
        Ok(game)
    }

    /// Merges scraped metadata into a game while strictly preserving user-locked
    /// fields. Returns the game plus whether any field actually changed — locked,
    /// empty, or identical scrape values count as no change (and skip the write).
    pub fn apply_scraped_metadata(
        &self,
        game_id: &str,
        scraped: &ScrapedMetadata,
    ) -> Result<(Game, bool), DbError> {
        let mut game = self
            .get_game(game_id)?
            .ok_or_else(|| DbError::NotFound(game_id.to_owned()))?;
        let mut changed = false;
        if !game.locked_fields.contains(FieldLockMask::TITLE) {
            if let Some(ref t) = scraped.title {
                let t = t.trim();
                if !t.is_empty() {
                    game.title = t.to_owned();
                    game.sort_title = compute_sort_title(t);
                    changed = true;
                }
            }
        }
        if !game.locked_fields.contains(FieldLockMask::RELEASE_YEAR)
            && scraped.release_year.is_some()
        {
            game.release_year = scraped.release_year;
            changed = true;
        }
        if !game.locked_fields.contains(FieldLockMask::DEVELOPER) {
            if let Some(ref d) = scraped.developer {
                let d = d.trim();
                if !d.is_empty() {
                    game.developer = Some(d.to_owned());
                    changed = true;
                }
            }
        }
        if !game.locked_fields.contains(FieldLockMask::PUBLISHER) {
            if let Some(ref p) = scraped.publisher {
                let p = p.trim();
                if !p.is_empty() {
                    game.publisher = Some(p.to_owned());
                    changed = true;
                }
            }
        }
        if !game.locked_fields.contains(FieldLockMask::DESCRIPTION) {
            if let Some(ref desc) = scraped.description {
                let desc = desc.trim();
                if !desc.is_empty() {
                    game.description = Some(desc.to_owned());
                    changed = true;
                }
            }
        }
        if !game.locked_fields.contains(FieldLockMask::GENRES) {
            if let Some(ref genres) = scraped.genres {
                let cleaned: Vec<String> = genres
                    .iter()
                    .map(|g| g.trim().to_owned())
                    .filter(|g| !g.is_empty())
                    .collect();
                if !cleaned.is_empty() {
                    game.genres = cleaned;
                    changed = true;
                }
            }
        }
        if !game.locked_fields.contains(FieldLockMask::MAX_PLAYERS) && scraped.max_players.is_some()
        {
            game.max_players = scraped.max_players;
            changed = true;
        }
        if changed {
            game.updated_at = Utc::now().timestamp();
            self.upsert_game(&game)?;
        }
        Ok((game, changed))
    }

    pub fn set_favorite(&self, game_id: &str, favorite: bool) -> Result<(), DbError> {
        let now = Utc::now().timestamp();
        let affected = self.conn.execute(
            "UPDATE games SET favorite = ?2, updated_at = ?3 WHERE id = ?1",
            params![game_id, i64::from(favorite), now],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(game_id.to_owned()));
        }
        Ok(())
    }

    pub fn set_hidden(&self, game_id: &str, hidden: bool) -> Result<(), DbError> {
        let now = Utc::now().timestamp();
        let affected = self.conn.execute(
            "UPDATE games SET hidden = ?2, updated_at = ?3 WHERE id = ?1",
            params![game_id, i64::from(hidden), now],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(game_id.to_owned()));
        }
        Ok(())
    }

    /// Stores or clears the RetroAchievements game mapping for a library game
    /// (migration 0002). Fails with `NotFound` when `game_id` is unknown.
    pub fn set_ra_game_id(&self, game_id: &str, ra_game_id: Option<&str>) -> Result<(), DbError> {
        let now = Utc::now().timestamp();
        let affected = self.conn.execute(
            "UPDATE games SET ra_game_id = ?2, updated_at = ?3 WHERE id = ?1",
            params![game_id, ra_game_id, now],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(game_id.to_owned()));
        }
        Ok(())
    }

    /// Games that currently have no media assets at all, newest first — the
    /// queue for the automatic zero-key artwork sync.
    pub fn list_games_without_media(&self, limit: usize) -> Result<Vec<Game>, DbError> {
        let mut stmt = self.conn.prepare(
            "SELECT g.id, g.title, g.sort_title, g.platform_id, g.release_year, g.developer,
                    g.publisher, g.description, g.genres_json, g.max_players, g.favorite,
                    g.hidden, g.playtime_secs, g.last_played_at, g.default_target_id,
                    g.locked_fields_mask, g.ra_game_id, g.created_at, g.updated_at
             FROM games g
             WHERE NOT EXISTS (SELECT 1 FROM media_assets m WHERE m.game_id = g.id)
             ORDER BY COALESCE(g.created_at, 0) DESC
             LIMIT ?1",
        )?;
        let games = stmt
            .query_map(params![limit.max(1) as i64], row_to_game)?
            .collect::<Result<Vec<Game>, _>>()?;
        Ok(games)
    }

    pub fn get_game_details(&self, game_id: &str) -> Result<Option<GameDetails>, DbError> {
        let Some(game) = self.get_game(game_id)? else {
            return Ok(None);
        };
        let (platform_name, box_profile): (String, BoxGeometryProfile) = self.conn.query_row(
            "SELECT name, box_profile FROM platforms WHERE id = ?1",
            params![game.platform_id],
            |r| {
                let name: String = r.get(0)?;
                let prof: String = r.get(1)?;
                Ok((name, BoxGeometryProfile::parse(&prof)))
            },
        )?;
        let targets = self.list_launch_targets(game_id)?;
        let media = self.list_media_assets(game_id)?;
        let artwork = resolve_game_artwork(&media, &targets);
        let mut stmt = self
            .conn
            .prepare("SELECT collection_id FROM collection_games WHERE game_id = ?1")?;
        let collection_ids = stmt
            .query_map(params![game_id], |r| r.get(0))?
            .collect::<Result<Vec<String>, _>>()?;
        Ok(Some(GameDetails {
            game,
            platform_name,
            box_profile,
            artwork,
            targets,
            media,
            collection_ids,
        }))
    }

    /// Enriches a list of games with resolved artwork (local cache + Steam CDN fallback),
    /// platform display names, and launch-source summaries in one pass.
    pub fn enrich_games_to_cards(&self, games: Vec<Game>) -> Result<Vec<GameCard>, DbError> {
        let platforms: BTreeMap<String, String> = self
            .list_platforms()?
            .into_iter()
            .map(|p| (p.id, p.name))
            .collect();
        let mut cards = Vec::with_capacity(games.len());
        for game in games {
            let platform_name = platforms
                .get(&game.platform_id)
                .cloned()
                .unwrap_or_else(|| game.platform_id.clone());
            let targets = self.list_launch_targets(&game.id)?;
            let media = self.list_media_assets(&game.id)?;
            let artwork = resolve_game_artwork(&media, &targets);
            let mut source_kinds: Vec<String> = targets
                .iter()
                .map(|t| t.source.kind_str().to_owned())
                .collect();
            source_kinds.sort();
            source_kinds.dedup();
            let target_count = u32::try_from(targets.len()).unwrap_or(u32::MAX);
            cards.push(GameCard {
                game,
                platform_name,
                artwork,
                source_kinds,
                target_count,
            });
        }
        Ok(cards)
    }

    /// Queries games using indexed filters and optional FTS5 prefix search.
    pub fn query_games(&self, query: &GameQuery) -> Result<Vec<Game>, DbError> {
        let mut sql = String::from(
            "SELECT g.id, g.title, g.sort_title, g.platform_id, g.release_year, g.developer,
                    g.publisher, g.description, g.genres_json, g.max_players, g.favorite,
                    g.hidden, g.playtime_secs, g.last_played_at, g.default_target_id,
                    g.locked_fields_mask, g.ra_game_id, g.created_at, g.updated_at
             FROM games g",
        );
        let mut wheres = Vec::new();
        let mut sql_params: Vec<SqlValue> = Vec::new();

        if let Some(ref raw_search) = query.search {
            if let Some(fts_expr) = build_fts_query(raw_search) {
                sql.push_str(" JOIN games_fts fts ON fts.rowid = g.rowid");
                wheres.push("games_fts MATCH ?".to_owned());
                sql_params.push(SqlValue::Text(fts_expr));
            }
        }
        if let Some(ref platform_id) = query.platform_id {
            wheres.push("g.platform_id = ?".to_owned());
            sql_params.push(SqlValue::Text(platform_id.to_owned()));
        }
        if let Some(ref source_kind) = query.source_kind {
            wheres.push(
                "EXISTS (SELECT 1 FROM launch_targets lt WHERE lt.game_id = g.id AND LOWER(lt.source_kind) = LOWER(?))"
                    .to_owned(),
            );
            sql_params.push(SqlValue::Text(source_kind.to_owned()));
        }
        if query.favorites_only {
            wheres.push("g.favorite = 1".to_owned());
        }
        if !query.include_hidden {
            wheres.push("g.hidden = 0".to_owned());
        }
        if query.installed_only {
            wheres.push(
                "EXISTS (SELECT 1 FROM launch_targets lt WHERE lt.game_id = g.id AND lt.installed = 1)"
                    .to_owned(),
            );
        }

        if !wheres.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&wheres.join(" AND "));
        }

        sql.push_str(" ORDER BY ");
        sql.push_str(match query.sort_by {
            GameSortBy::TitleAsc => "g.sort_title COLLATE NOCASE ASC",
            GameSortBy::TitleDesc => "g.sort_title COLLATE NOCASE DESC",
            GameSortBy::LastPlayedDesc => {
                "COALESCE(g.last_played_at, -1) DESC, g.sort_title COLLATE NOCASE ASC"
            }
            GameSortBy::PlaytimeDesc => "g.playtime_secs DESC, g.sort_title COLLATE NOCASE ASC",
            GameSortBy::ReleaseYearDesc => {
                "COALESCE(g.release_year, 0) DESC, g.sort_title COLLATE NOCASE ASC"
            }
            GameSortBy::RecentlyAddedDesc => "g.created_at DESC, g.sort_title COLLATE NOCASE ASC",
        });

        if let Some(limit) = query.limit {
            sql.push_str(" LIMIT ?");
            sql_params.push(SqlValue::Integer(i64::from(limit)));
            if let Some(offset) = query.offset {
                sql.push_str(" OFFSET ?");
                sql_params.push(SqlValue::Integer(i64::from(offset)));
            }
        }

        let mut stmt = self.conn.prepare(&sql)?;
        let rows = stmt.query_map(params_from_iter(sql_params), row_to_game)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn search_games_fts(
        &self,
        raw_query: &str,
        include_hidden: bool,
        limit: u32,
    ) -> Result<Vec<Game>, DbError> {
        self.query_games(&GameQuery {
            search: Some(raw_query.to_owned()),
            include_hidden,
            limit: Some(limit),
            ..GameQuery::default()
        })
    }

    pub fn upsert_collection(&self, col: &Collection) -> Result<(), DbError> {
        let rule_json = col
            .smart_rule
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;
        self.conn.execute(
            "INSERT INTO collections(id, name, kind, smart_rule_json, pinned)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               kind = excluded.kind,
               smart_rule_json = excluded.smart_rule_json,
               pinned = excluded.pinned",
            params![
                col.id,
                col.name,
                col.kind.as_str(),
                rule_json,
                i64::from(col.pinned),
            ],
        )?;
        Ok(())
    }

    pub fn list_collections(&self) -> Result<Vec<Collection>, DbError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, name, kind, smart_rule_json, pinned
             FROM collections ORDER BY pinned DESC, name COLLATE NOCASE ASC",
        )?;
        let rows = stmt.query_map([], |row| {
            let kind_str: String = row.get(2)?;
            let rule_json: Option<String> = row.get(3)?;
            let pinned: i64 = row.get(4)?;
            let smart_rule = match rule_json {
                Some(ref raw) => serde_json::from_str(raw).ok(),
                None => None,
            };
            Ok(Collection {
                id: row.get(0)?,
                name: row.get(1)?,
                kind: CollectionKind::parse(&kind_str),
                smart_rule,
                pinned: pinned != 0,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn delete_collection(&self, collection_id: &str) -> Result<bool, DbError> {
        let affected = self.conn.execute(
            "DELETE FROM collections WHERE id = ?1",
            params![collection_id],
        )?;
        Ok(affected > 0)
    }

    pub fn add_game_to_collection(
        &self,
        collection_id: &str,
        game_id: &str,
    ) -> Result<(), DbError> {
        self.conn.execute(
            "INSERT OR IGNORE INTO collection_games(collection_id, game_id) VALUES (?1, ?2)",
            params![collection_id, game_id],
        )?;
        Ok(())
    }

    pub fn remove_game_from_collection(
        &self,
        collection_id: &str,
        game_id: &str,
    ) -> Result<(), DbError> {
        self.conn.execute(
            "DELETE FROM collection_games WHERE collection_id = ?1 AND game_id = ?2",
            params![collection_id, game_id],
        )?;
        Ok(())
    }

    /// Evaluates either a Manual collection or a declarative Smart Collection directly in SQLite.
    pub fn query_collection_games(
        &self,
        collection_id: &str,
        include_hidden: bool,
    ) -> Result<Vec<Game>, DbError> {
        let col: Collection = self
            .conn
            .query_row(
                "SELECT id, name, kind, smart_rule_json, pinned FROM collections WHERE id = ?1",
                params![collection_id],
                |row| {
                    let kind_str: String = row.get(2)?;
                    let rule_json: Option<String> = row.get(3)?;
                    let pinned: i64 = row.get(4)?;
                    Ok(Collection {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        kind: CollectionKind::parse(&kind_str),
                        smart_rule: rule_json.and_then(|r| serde_json::from_str(&r).ok()),
                        pinned: pinned != 0,
                    })
                },
            )
            .optional()?
            .ok_or_else(|| DbError::NotFound(collection_id.to_owned()))?;

        match col.kind {
            CollectionKind::Manual => {
                let sql = if include_hidden {
                    "SELECT g.id, g.title, g.sort_title, g.platform_id, g.release_year, g.developer,
                            g.publisher, g.description, g.genres_json, g.max_players, g.favorite,
                            g.hidden, g.playtime_secs, g.last_played_at, g.default_target_id,
                            g.locked_fields_mask, g.ra_game_id, g.created_at, g.updated_at
                     FROM games g
                     JOIN collection_games cg ON cg.game_id = g.id
                     WHERE cg.collection_id = ?1
                     ORDER BY g.sort_title COLLATE NOCASE ASC"
                } else {
                    "SELECT g.id, g.title, g.sort_title, g.platform_id, g.release_year, g.developer,
                            g.publisher, g.description, g.genres_json, g.max_players, g.favorite,
                            g.hidden, g.playtime_secs, g.last_played_at, g.default_target_id,
                            g.locked_fields_mask, g.ra_game_id, g.created_at, g.updated_at
                     FROM games g
                     JOIN collection_games cg ON cg.game_id = g.id
                     WHERE cg.collection_id = ?1 AND g.hidden = 0
                     ORDER BY g.sort_title COLLATE NOCASE ASC"
                };
                let mut stmt = self.conn.prepare(sql)?;
                let rows = stmt.query_map(params![collection_id], row_to_game)?;
                rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
            }
            CollectionKind::Smart => {
                let rule = col.smart_rule.unwrap_or(SmartRule::All { rules: vec![] });
                self.query_smart_rule(&rule, include_hidden)
            }
        }
    }

    pub fn query_smart_rule(
        &self,
        rule: &SmartRule,
        include_hidden: bool,
    ) -> Result<Vec<Game>, DbError> {
        let mut sql_params = Vec::new();
        let clause = rule.to_sql(&mut sql_params);
        let hidden_guard = if include_hidden {
            ""
        } else {
            " AND g.hidden = 0"
        };
        let sql = format!(
            "SELECT g.id, g.title, g.sort_title, g.platform_id, g.release_year, g.developer,
                    g.publisher, g.description, g.genres_json, g.max_players, g.favorite,
                    g.hidden, g.playtime_secs, g.last_played_at, g.default_target_id,
                    g.locked_fields_mask, g.ra_game_id, g.created_at, g.updated_at
             FROM games g
             WHERE ({clause}){hidden_guard}
             ORDER BY g.sort_title COLLATE NOCASE ASC"
        );
        let mut stmt = self.conn.prepare(&sql)?;
        let rows = stmt.query_map(params_from_iter(sql_params), row_to_game)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    /// Logs a completed (or untracked) play session.
    /// Honesty invariant: `playtime_secs` increments only when `tracked` is true and duration is known.
    pub fn record_play_session(
        &self,
        game_id: &str,
        target_id: &str,
        started_at: i64,
        ended_at: Option<i64>,
        duration_secs: Option<u64>,
        tracked: bool,
    ) -> Result<PlaySession, DbError> {
        let effective_duration = if tracked { duration_secs } else { None };
        self.conn.execute(
            "INSERT INTO play_sessions(game_id, target_id, started_at, ended_at, duration_secs, tracked)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                game_id,
                target_id,
                started_at,
                ended_at,
                effective_duration.map(|d| d as i64),
                i64::from(tracked),
            ],
        )?;
        let session_id = self.conn.last_insert_rowid();
        let add_secs = effective_duration.unwrap_or(0) as i64;
        let now = Utc::now().timestamp();
        self.conn.execute(
            "UPDATE games
             SET playtime_secs = playtime_secs + ?2,
                 last_played_at = MAX(COALESCE(last_played_at, 0), ?3),
                 updated_at = ?4
             WHERE id = ?1",
            params![game_id, add_secs, started_at, now],
        )?;
        Ok(PlaySession {
            id: session_id,
            game_id: game_id.to_owned(),
            target_id: target_id.to_owned(),
            started_at,
            ended_at,
            duration_secs: effective_duration,
            tracked,
        })
    }

    pub fn count_games(&self) -> Result<u64, DbError> {
        let count: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM games", [], |r| r.get(0))?;
        Ok(count as u64)
    }

    /// Bulk-inserts games inside a single transaction (useful for imports & perf fixtures).
    pub fn bulk_upsert_games(&mut self, games: &[Game]) -> Result<(), DbError> {
        let tx = self.conn.transaction()?;
        {
            let mut stmt = tx.prepare(
                "INSERT INTO games(
                    id, title, sort_title, platform_id, release_year, developer, publisher,
                    description, genres_json, max_players, favorite, hidden, playtime_secs,
                    last_played_at, default_target_id, locked_fields_mask, ra_game_id,
                    created_at, updated_at
                 ) VALUES (
                    ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19
                 )
                 ON CONFLICT(id) DO UPDATE SET
                    title = excluded.title,
                    sort_title = excluded.sort_title,
                    platform_id = excluded.platform_id,
                    release_year = excluded.release_year,
                    developer = excluded.developer,
                    publisher = excluded.publisher,
                    description = excluded.description,
                    genres_json = excluded.genres_json,
                    max_players = excluded.max_players,
                    favorite = excluded.favorite,
                    hidden = excluded.hidden,
                    playtime_secs = excluded.playtime_secs,
                    last_played_at = excluded.last_played_at,
                    default_target_id = excluded.default_target_id,
                    locked_fields_mask = excluded.locked_fields_mask,
                    ra_game_id = excluded.ra_game_id,
                    updated_at = excluded.updated_at",
            )?;
            for game in games {
                let genres_json = serde_json::to_string(&game.genres)?;
                stmt.execute(params![
                    game.id,
                    game.title,
                    game.sort_title,
                    game.platform_id,
                    game.release_year.map(i64::from),
                    game.developer,
                    game.publisher,
                    game.description,
                    genres_json,
                    game.max_players.map(i64::from),
                    i64::from(game.favorite),
                    i64::from(game.hidden),
                    game.playtime_secs as i64,
                    game.last_played_at,
                    game.default_target_id,
                    i64::from(game.locked_fields.0),
                    game.ra_game_id,
                    game.created_at,
                    game.updated_at,
                ])?;
            }
        }
        tx.commit()?;
        Ok(())
    }
}

fn resolve_game_artwork(
    media: &BTreeMap<String, MediaAsset>,
    targets: &[LaunchTarget],
) -> GameArtwork {
    let mut art = GameArtwork {
        cover: media
            .get(MediaAssetKind::BoxFront.as_str())
            .map(|a| a.path.clone()),
        header: media
            .get(MediaAssetKind::Header.as_str())
            .map(|a| a.path.clone()),
        hero: media
            .get(MediaAssetKind::Hero.as_str())
            .map(|a| a.path.clone()),
        logo: media
            .get(MediaAssetKind::ClearLogo.as_str())
            .map(|a| a.path.clone()),
        video: media
            .get(MediaAssetKind::VideoSnap.as_str())
            .map(|a| a.path.clone()),
    };

    // For Steam games, automatically populate any missing local cache slot from Steam's public CDN.
    let steam_app_id = targets.iter().find_map(|t| match &t.source {
        LaunchSource::Steam { app_id, .. } => Some(app_id.as_str()),
        _ => None,
    });
    if let Some(app_id) = steam_app_id {
        let cdn = steam_public_cdn_artwork(app_id);
        if art.cover.is_none() {
            art.cover = cdn.cover;
        }
        if art.header.is_none() {
            art.header = cdn.header;
        }
        if art.hero.is_none() {
            art.hero = cdn.hero;
        }
        if art.logo.is_none() {
            art.logo = cdn.logo;
        }
    }
    art
}

fn row_to_game(row: &rusqlite::Row<'_>) -> rusqlite::Result<Game> {
    let release_year: Option<i64> = row.get(4)?;
    let genres_json: String = row.get(8)?;
    let max_players: Option<i64> = row.get(9)?;
    let favorite: i64 = row.get(10)?;
    let hidden: i64 = row.get(11)?;
    let playtime_secs: i64 = row.get(12)?;
    let locked_mask: i64 = row.get(15)?;
    Ok(Game {
        id: row.get(0)?,
        title: row.get(1)?,
        sort_title: row.get(2)?,
        platform_id: row.get(3)?,
        release_year: release_year.and_then(|y| u16::try_from(y).ok()),
        developer: row.get(5)?,
        publisher: row.get(6)?,
        description: row.get(7)?,
        genres: serde_json::from_str(&genres_json).unwrap_or_default(),
        max_players: max_players.and_then(|p| u8::try_from(p).ok()),
        favorite: favorite != 0,
        hidden: hidden != 0,
        playtime_secs: playtime_secs.max(0) as u64,
        last_played_at: row.get(13)?,
        default_target_id: row.get(14)?,
        locked_fields: FieldLockMask(locked_mask.max(0) as u32),
        ra_game_id: row.get(16)?,
        created_at: row.get(17)?,
        updated_at: row.get(18)?,
    })
}

/// Sanitizes arbitrary user search text into a safe FTS5 prefix-match expression.
pub fn build_fts_query(raw: &str) -> Option<String> {
    let tokens: Vec<String> = raw
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| !t.is_empty())
        .map(|t| format!("\"{}\"*", t.replace('"', "")))
        .collect();
    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" AND "))
    }
}

/// Built-in platform catalog with accurate 3D box geometry profiles.
pub fn default_platforms() -> Vec<Platform> {
    let defs: &[(&str, &str, BoxGeometryProfile)] = &[
        ("windows", "Windows PC", BoxGeometryProfile::TallPcBox),
        (
            "nes",
            "Nintendo Entertainment System",
            BoxGeometryProfile::CartridgeBox,
        ),
        ("snes", "Super Nintendo", BoxGeometryProfile::CartridgeBox),
        ("n64", "Nintendo 64", BoxGeometryProfile::CartridgeBox),
        ("gamecube", "Nintendo GameCube", BoxGeometryProfile::DvdCase),
        ("wii", "Nintendo Wii", BoxGeometryProfile::DvdCase),
        ("wiiu", "Nintendo Wii U", BoxGeometryProfile::DvdCase),
        ("switch", "Nintendo Switch", BoxGeometryProfile::SwitchCase),
        ("gba", "Game Boy Advance", BoxGeometryProfile::CartridgeBox),
        ("nds", "Nintendo DS", BoxGeometryProfile::JewelCase),
        ("genesis", "Sega Genesis", BoxGeometryProfile::CartridgeBox),
        ("dreamcast", "Sega Dreamcast", BoxGeometryProfile::JewelCase),
        ("ps1", "Sony PlayStation", BoxGeometryProfile::JewelCase),
        ("ps2", "Sony PlayStation 2", BoxGeometryProfile::DvdCase),
        ("ps3", "Sony PlayStation 3", BoxGeometryProfile::DvdCase),
        ("psp", "Sony PSP", BoxGeometryProfile::DvdCase),
        ("arcade", "Arcade (MAME)", BoxGeometryProfile::TallPcBox),
    ];
    defs.iter()
        .map(|(id, name, profile)| Platform {
            id: (*id).to_owned(),
            name: (*name).to_owned(),
            box_profile: *profile,
            default_emulator_id: None,
            rom_dirs: Vec::new(),
        })
        .collect()
}
