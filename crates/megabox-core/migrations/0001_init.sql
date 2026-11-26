-- MegaBox Core Catalog Schema v1 (SQLite WAL + FTS5)

CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS platforms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    box_profile TEXT NOT NULL DEFAULT 'dvd_case',
    default_emulator_id TEXT,
    rom_dirs_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS emulators (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL, -- 'retroarch' | 'standalone' | 'custom'
    executable_path TEXT,
    default_args TEXT NOT NULL DEFAULT '',
    core_name TEXT,
    supported_platforms_json TEXT NOT NULL DEFAULT '[]',
    supported_extensions_json TEXT NOT NULL DEFAULT '[]',
    built_in INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    sort_title TEXT NOT NULL,
    platform_id TEXT NOT NULL REFERENCES platforms(id) ON DELETE RESTRICT,
    release_year INTEGER,
    developer TEXT,
    publisher TEXT,
    description TEXT,
    genres_json TEXT NOT NULL DEFAULT '[]',
    max_players INTEGER,
    favorite INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    playtime_secs INTEGER NOT NULL DEFAULT 0,
    last_played_at INTEGER,
    default_target_id TEXT,
    locked_fields_mask INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_games_platform ON games(platform_id);
CREATE INDEX IF NOT EXISTS idx_games_last_played ON games(last_played_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_sort_title ON games(sort_title COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_games_favorite ON games(favorite) WHERE favorite = 1;

CREATE VIRTUAL TABLE IF NOT EXISTS games_fts USING fts5(
    game_id UNINDEXED,
    title,
    platform_id,
    developer,
    genres,
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS games_ai AFTER INSERT ON games BEGIN
    INSERT INTO games_fts(rowid, game_id, title, platform_id, developer, genres)
    VALUES (new.rowid, new.id, new.title, new.platform_id, COALESCE(new.developer, ''), new.genres_json);
END;

CREATE TRIGGER IF NOT EXISTS games_ad AFTER DELETE ON games BEGIN
    DELETE FROM games_fts WHERE rowid = old.rowid;
END;

CREATE TRIGGER IF NOT EXISTS games_au AFTER UPDATE ON games BEGIN
    DELETE FROM games_fts WHERE rowid = old.rowid;
    INSERT INTO games_fts(rowid, game_id, title, platform_id, developer, genres)
    VALUES (new.rowid, new.id, new.title, new.platform_id, COALESCE(new.developer, ''), new.genres_json);
END;

CREATE TABLE IF NOT EXISTS launch_targets (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    source_kind TEXT NOT NULL,
    source_payload_json TEXT NOT NULL,
    label TEXT NOT NULL,
    region TEXT,
    installed INTEGER NOT NULL DEFAULT 1,
    pre_launch_cmd TEXT,
    post_exit_cmd TEXT
);

CREATE INDEX IF NOT EXISTS idx_launch_targets_game ON launch_targets(game_id);
CREATE INDEX IF NOT EXISTS idx_launch_targets_source ON launch_targets(source_kind);

CREATE TABLE IF NOT EXISTS media_assets (
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    path TEXT NOT NULL,
    source TEXT NOT NULL,
    locked INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (game_id, kind)
);

CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL, -- 'manual' | 'smart'
    smart_rule_json TEXT,
    pinned INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS collection_games (
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    PRIMARY KEY (collection_id, game_id)
);

CREATE TABLE IF NOT EXISTS play_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    target_id TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    duration_secs INTEGER, -- NULL when tracking was unavailable (Honesty Doctrine)
    tracked INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_play_sessions_game ON play_sessions(game_id, started_at DESC);
