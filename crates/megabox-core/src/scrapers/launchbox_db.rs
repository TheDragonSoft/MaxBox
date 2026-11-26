//! Zero-key LaunchBox GamesDB public `Metadata.xml` / `Metadata.zip` offline lookup index.

use crate::model::ScrapedMetadata;
use quick_xml::events::Event;
use quick_xml::Reader;
use rusqlite::{params, Connection, OptionalExtension};
use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum LaunchBoxDbError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("ZIP error: {0}")]
    Zip(#[from] zip::result::ZipError),
    #[error("XML parse error: {0}")]
    Xml(#[from] quick_xml::Error),
    #[error("SQLite cache error: {0}")]
    Sqlite(#[from] rusqlite::Error),
}

/// Local indexed SQLite cache built from the free public LaunchBox GamesDB `Metadata.zip` / `.xml`.
pub struct LaunchBoxMetadataCache {
    conn: Connection,
}

impl LaunchBoxMetadataCache {
    pub fn open(path: &Path) -> Result<Self, LaunchBoxDbError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        let cache = Self { conn };
        cache.init()?;
        Ok(cache)
    }

    pub fn open_in_memory() -> Result<Self, LaunchBoxDbError> {
        let conn = Connection::open_in_memory()?;
        let cache = Self { conn };
        cache.init()?;
        Ok(cache)
    }

    fn init(&self) -> Result<(), LaunchBoxDbError> {
        self.conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS lb_games (
                norm_key TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                platform TEXT NOT NULL,
                release_year INTEGER,
                developer TEXT,
                publisher TEXT,
                overview TEXT,
                genres_json TEXT NOT NULL DEFAULT '[]',
                max_players INTEGER
            );",
        )?;
        Ok(())
    }

    /// Imports either a plain `Metadata.xml` or zipped `Metadata.zip` archive into the cache.
    pub fn import_from_path(&mut self, path: &Path) -> Result<u64, LaunchBoxDbError> {
        let is_zip = path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("zip"));
        if is_zip {
            let file = File::open(path)?;
            let mut archive = zip::ZipArchive::new(file)?;
            for idx in 0..archive.len() {
                let entry = archive.by_index(idx)?;
                if entry.name().eq_ignore_ascii_case("Metadata.xml")
                    || entry.name().ends_with("/Metadata.xml")
                {
                    return self.import_xml_reader(BufReader::new(entry));
                }
            }
            Ok(0)
        } else {
            let file = File::open(path)?;
            self.import_xml_reader(BufReader::new(file))
        }
    }

    /// Streams `<Game>` elements from LaunchBox GamesDB XML without loading the full file into RAM.
    pub fn import_xml_reader<R: Read>(&mut self, reader: R) -> Result<u64, LaunchBoxDbError> {
        let mut xml = Reader::from_reader(BufReader::new(reader));
        xml.config_mut().trim_text(true);
        let mut buf = Vec::new();

        let tx = self.conn.transaction()?;
        let mut stmt = tx.prepare(
            "INSERT INTO lb_games(
                norm_key, title, platform, release_year, developer, publisher,
                overview, genres_json, max_players
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(norm_key) DO UPDATE SET
                title = excluded.title,
                release_year = excluded.release_year,
                developer = excluded.developer,
                publisher = excluded.publisher,
                overview = excluded.overview,
                genres_json = excluded.genres_json,
                max_players = excluded.max_players",
        )?;

        let mut in_game = false;
        let mut active_tag = String::new();
        let mut cur = RawLbGame::default();
        let mut count = 0u64;

        loop {
            match xml.read_event_into(&mut buf) {
                Ok(Event::Start(e)) => {
                    let tag = String::from_utf8_lossy(e.local_name().as_ref()).into_owned();
                    if tag == "Game" {
                        in_game = true;
                        cur = RawLbGame::default();
                    } else if in_game {
                        active_tag = tag;
                    }
                }
                Ok(Event::Text(t)) if in_game && !active_tag.is_empty() => {
                    if let Ok(val) = t.unescape() {
                        let text = val.trim();
                        if !text.is_empty() {
                            cur.set_field(&active_tag, text);
                        }
                    }
                }
                Ok(Event::End(e)) => {
                    let tag = e.local_name();
                    if tag.as_ref() == b"Game" && in_game {
                        if let (Some(title), Some(platform)) = (&cur.name, &cur.platform) {
                            let key = make_lookup_key(platform, title);
                            let genres_json =
                                serde_json::to_string(&cur.genres).unwrap_or_else(|_| "[]".into());
                            stmt.execute(params![
                                key,
                                title,
                                platform,
                                cur.release_year.map(i64::from),
                                cur.developer,
                                cur.publisher,
                                cur.overview,
                                genres_json,
                                cur.max_players.map(i64::from),
                            ])?;
                            count += 1;
                        }
                        in_game = false;
                        active_tag.clear();
                    } else if in_game {
                        active_tag.clear();
                    }
                }
                Ok(Event::Eof) => break,
                Err(e) => return Err(LaunchBoxDbError::Xml(e)),
                _ => {}
            }
            buf.clear();
        }
        drop(stmt);
        tx.commit()?;
        Ok(count)
    }

    /// Looks up honest scraped metadata by MegaBox platform ID/name and game title.
    pub fn lookup(
        &self,
        platform_id_or_name: &str,
        title: &str,
    ) -> Result<Option<ScrapedMetadata>, LaunchBoxDbError> {
        let mut keys = vec![make_lookup_key(platform_id_or_name, title)];
        for alias in platform_aliases(platform_id_or_name) {
            keys.push(make_lookup_key(alias, title));
        }
        for key in keys {
            let found = self
                .conn
                .query_row(
                    "SELECT title, release_year, developer, publisher, overview, genres_json, max_players
                     FROM lb_games WHERE norm_key = ?1",
                    params![key],
                    |row| {
                        let year: Option<i64> = row.get(1)?;
                        let genres_json: String = row.get(5)?;
                        let max_p: Option<i64> = row.get(6)?;
                        let genres: Vec<String> =
                            serde_json::from_str(&genres_json).unwrap_or_default();
                        Ok(ScrapedMetadata {
                            title: row.get(0)?,
                            release_year: year.and_then(|y| u16::try_from(y).ok()),
                            developer: row.get(2)?,
                            publisher: row.get(3)?,
                            description: row.get(4)?,
                            genres: if genres.is_empty() { None } else { Some(genres) },
                            max_players: max_p.and_then(|p| u8::try_from(p).ok()),
                        })
                    },
                )
                .optional()?;
            if found.is_some() {
                return Ok(found);
            }
        }
        Ok(None)
    }
}

#[derive(Default)]
struct RawLbGame {
    name: Option<String>,
    platform: Option<String>,
    release_year: Option<u16>,
    developer: Option<String>,
    publisher: Option<String>,
    overview: Option<String>,
    genres: Vec<String>,
    max_players: Option<u8>,
}

impl RawLbGame {
    fn set_field(&mut self, tag: &str, value: &str) {
        match tag {
            "Name" => self.name = Some(value.to_owned()),
            "Platform" => self.platform = Some(value.to_owned()),
            "ReleaseYear" => self.release_year = value.parse().ok(),
            "ReleaseDate" if self.release_year.is_none() => {
                if let Some(year_str) = value.get(0..4) {
                    self.release_year = year_str.parse().ok();
                }
            }
            "Developer" => self.developer = Some(value.to_owned()),
            "Publisher" => self.publisher = Some(value.to_owned()),
            "Overview" => self.overview = Some(value.to_owned()),
            "Genres" => {
                self.genres = value
                    .split(';')
                    .map(|g| g.trim().to_owned())
                    .filter(|g| !g.is_empty())
                    .collect();
            }
            "MaxPlayers" => self.max_players = value.parse().ok(),
            _ => {}
        }
    }
}

fn make_lookup_key(platform: &str, title: &str) -> String {
    let norm = |s: &str| -> String {
        s.chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .map(|c| c.to_ascii_lowercase())
            .collect()
    };
    format!("{}:{}", norm(platform), norm(title))
}

fn platform_aliases(platform_id: &str) -> &'static [&'static str] {
    match platform_id {
        "windows" => &["Windows", "MS-DOS"],
        "snes" => &["Super Nintendo Entertainment System", "SNES"],
        "nes" => &["Nintendo Entertainment System", "NES"],
        "n64" => &["Nintendo 64"],
        "gamecube" => &["Nintendo GameCube"],
        "wii" => &["Nintendo Wii"],
        "wiiu" => &["Nintendo Wii U"],
        "switch" => &["Nintendo Switch"],
        "ps1" => &["Sony Playstation"],
        "ps2" => &["Sony Playstation 2"],
        "ps3" => &["Sony Playstation 3"],
        "psp" => &["Sony PSP"],
        "genesis" => &["Sega Genesis"],
        "dreamcast" => &["Sega Dreamcast"],
        "gba" => &["Nintendo Game Boy Advance"],
        "nds" => &["Nintendo DS"],
        "arcade" => &["Arcade"],
        _ => &[],
    }
}
