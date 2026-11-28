-- MegaBox Core Catalog Schema v2 (RetroAchievements game mapping)
-- ALTER TABLE is not idempotent; db.rs gates this batch behind a
-- schema_migrations version = 2 check before executing it.

ALTER TABLE games ADD COLUMN ra_game_id TEXT;
