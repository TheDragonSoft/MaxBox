//! Declarative Smart Collection AST, in-memory evaluator, and parameterized SQLite compiler.

use crate::model::{Collection, CollectionKind, Game, LaunchTarget};
use rusqlite::types::Value as SqlValue;
use serde::{Deserialize, Serialize};
use specta::Type;

/// Recursive declarative predicate tree for Smart Collections.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum SmartRule {
    All {
        rules: Vec<SmartRule>,
    },
    Any {
        rules: Vec<SmartRule>,
    },
    Not {
        rule: Box<SmartRule>,
    },
    Platform {
        platform_id: String,
    },
    GenreContains {
        genre: String,
    },
    ReleaseYearRange {
        min: Option<u16>,
        max: Option<u16>,
    },
    MinPlayers {
        min: u8,
    },
    PlaytimeRange {
        #[specta(type = Option<f64>)]
        min_secs: Option<u64>,
        #[specta(type = Option<f64>)]
        max_secs: Option<u64>,
    },
    NeverPlayed,
    SourceKind {
        source_kind: String,
    },
    Favorite {
        value: bool,
    },
    Installed {
        value: bool,
    },
    Hidden {
        value: bool,
    },
}

impl SmartRule {
    /// Pure in-memory evaluation used by unit/property tests and cross-verification against SQL.
    pub fn matches(&self, game: &Game, targets: &[LaunchTarget]) -> bool {
        match self {
            Self::All { rules } => rules.iter().all(|r| r.matches(game, targets)),
            Self::Any { rules } => {
                if rules.is_empty() {
                    return true;
                }
                rules.iter().any(|r| r.matches(game, targets))
            }
            Self::Not { rule } => !rule.matches(game, targets),
            Self::Platform { platform_id } => game.platform_id.eq_ignore_ascii_case(platform_id),
            Self::GenreContains { genre } => {
                let needle = genre.trim().to_ascii_lowercase();
                if needle.is_empty() {
                    return true;
                }
                game.genres
                    .iter()
                    .any(|g| g.to_ascii_lowercase().contains(&needle))
            }
            Self::ReleaseYearRange { min, max } => match game.release_year {
                None => false,
                Some(year) => {
                    let min_ok = match min {
                        Some(m) => year >= *m,
                        None => true,
                    };
                    let max_ok = match max {
                        Some(m) => year <= *m,
                        None => true,
                    };
                    min_ok && max_ok
                }
            },
            Self::MinPlayers { min } => game.max_players.is_some_and(|p| p >= *min),
            Self::PlaytimeRange { min_secs, max_secs } => {
                let min_ok = match min_secs {
                    Some(m) => game.playtime_secs >= *m,
                    None => true,
                };
                let max_ok = match max_secs {
                    Some(m) => game.playtime_secs <= *m,
                    None => true,
                };
                min_ok && max_ok
            }
            Self::NeverPlayed => game.playtime_secs == 0 && game.last_played_at.is_none(),
            Self::SourceKind { source_kind } => targets
                .iter()
                .any(|t| t.source.kind_str().eq_ignore_ascii_case(source_kind)),
            Self::Favorite { value } => game.favorite == *value,
            Self::Installed { value } => {
                let has_installed = targets.iter().any(|t| t.installed);
                has_installed == *value
            }
            Self::Hidden { value } => game.hidden == *value,
        }
    }

    /// Compiles this predicate tree into a strictly parameterized SQLite `WHERE` fragment
    /// referencing the `games` table aliased as `g`.
    pub fn to_sql(&self, params: &mut Vec<SqlValue>) -> String {
        match self {
            Self::All { rules } => {
                if rules.is_empty() {
                    return "1 = 1".to_owned();
                }
                let parts: Vec<String> = rules.iter().map(|r| r.to_sql(params)).collect();
                format!("({})", parts.join(" AND "))
            }
            Self::Any { rules } => {
                if rules.is_empty() {
                    return "1 = 1".to_owned();
                }
                let parts: Vec<String> = rules.iter().map(|r| r.to_sql(params)).collect();
                format!("({})", parts.join(" OR "))
            }
            Self::Not { rule } => format!("(NOT ({}))", rule.to_sql(params)),
            Self::Platform { platform_id } => {
                params.push(SqlValue::Text(platform_id.to_owned()));
                "LOWER(g.platform_id) = LOWER(?)".to_owned()
            }
            Self::GenreContains { genre } => {
                let needle = genre.trim();
                if needle.is_empty() {
                    return "1 = 1".to_owned();
                }
                let escaped = escape_like(needle);
                params.push(SqlValue::Text(format!("%{escaped}%")));
                "EXISTS (SELECT 1 FROM json_each(g.genres_json) je WHERE LOWER(je.value) LIKE LOWER(?) ESCAPE '\\')"
                    .to_owned()
            }
            Self::ReleaseYearRange { min, max } => {
                let mut clauses = vec!["g.release_year IS NOT NULL".to_owned()];
                if let Some(min_y) = min {
                    params.push(SqlValue::Integer(i64::from(*min_y)));
                    clauses.push("g.release_year >= ?".to_owned());
                }
                if let Some(max_y) = max {
                    params.push(SqlValue::Integer(i64::from(*max_y)));
                    clauses.push("g.release_year <= ?".to_owned());
                }
                format!("({})", clauses.join(" AND "))
            }
            Self::MinPlayers { min } => {
                params.push(SqlValue::Integer(i64::from(*min)));
                "(g.max_players IS NOT NULL AND g.max_players >= ?)".to_owned()
            }
            Self::PlaytimeRange { min_secs, max_secs } => {
                let mut clauses = Vec::new();
                if let Some(min_s) = min_secs {
                    params.push(SqlValue::Integer(*min_s as i64));
                    clauses.push("g.playtime_secs >= ?".to_owned());
                }
                if let Some(max_s) = max_secs {
                    params.push(SqlValue::Integer(*max_s as i64));
                    clauses.push("g.playtime_secs <= ?".to_owned());
                }
                if clauses.is_empty() {
                    "1 = 1".to_owned()
                } else {
                    format!("({})", clauses.join(" AND "))
                }
            }
            Self::NeverPlayed => "(g.playtime_secs = 0 AND g.last_played_at IS NULL)".to_owned(),
            Self::SourceKind { source_kind } => {
                params.push(SqlValue::Text(source_kind.to_owned()));
                "EXISTS (SELECT 1 FROM launch_targets lt WHERE lt.game_id = g.id AND LOWER(lt.source_kind) = LOWER(?))"
                    .to_owned()
            }
            Self::Favorite { value } => {
                params.push(SqlValue::Integer(i64::from(*value)));
                "g.favorite = ?".to_owned()
            }
            Self::Installed { value } => {
                if *value {
                    "EXISTS (SELECT 1 FROM launch_targets lt WHERE lt.game_id = g.id AND lt.installed = 1)"
                        .to_owned()
                } else {
                    "NOT EXISTS (SELECT 1 FROM launch_targets lt WHERE lt.game_id = g.id AND lt.installed = 1)"
                        .to_owned()
                }
            }
            Self::Hidden { value } => {
                params.push(SqlValue::Integer(i64::from(*value)));
                "g.hidden = ?".to_owned()
            }
        }
    }
}

fn escape_like(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '\\' | '%' | '_' => {
                out.push('\\');
                out.push(ch);
            }
            _ => out.push(ch),
        }
    }
    out
}

/// Default pinned Smart Collections seeded for a fresh MegaBox install.
pub fn default_smart_collections() -> Vec<Collection> {
    vec![
        Collection {
            id: "smart:favorites".to_owned(),
            name: "Favorites".to_owned(),
            kind: CollectionKind::Smart,
            smart_rule: Some(SmartRule::Favorite { value: true }),
            pinned: true,
        },
        Collection {
            id: "smart:never-played".to_owned(),
            name: "Backlog (Never Played)".to_owned(),
            kind: CollectionKind::Smart,
            smart_rule: Some(SmartRule::NeverPlayed),
            pinned: true,
        },
        Collection {
            id: "smart:couch-coop".to_owned(),
            name: "Couch Co-op (2+ Players)".to_owned(),
            kind: CollectionKind::Smart,
            smart_rule: Some(SmartRule::MinPlayers { min: 2 }),
            pinned: true,
        },
    ]
}
