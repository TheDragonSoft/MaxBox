//! Canonical domain types for MaxBox (ADR-0003).
//! Honesty invariant: unknown or absent metadata stays `None` and is never fabricated.

use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::BTreeMap;

/// Bitmask tracking which metadata fields have been explicitly locked by the user
/// so automated scrapers never overwrite manual edits.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, Type)]
#[serde(transparent)]
pub struct FieldLockMask(pub u32);

impl FieldLockMask {
    pub const NONE: u32 = 0;
    pub const TITLE: u32 = 1 << 0;
    pub const RELEASE_YEAR: u32 = 1 << 1;
    pub const DEVELOPER: u32 = 1 << 2;
    pub const PUBLISHER: u32 = 1 << 3;
    pub const DESCRIPTION: u32 = 1 << 4;
    pub const GENRES: u32 = 1 << 5;
    pub const MAX_PLAYERS: u32 = 1 << 6;

    pub const fn empty() -> Self {
        Self(0)
    }

    pub const fn contains(self, bit: u32) -> bool {
        (self.0 & bit) != 0
    }

    pub fn insert(&mut self, bit: u32) {
        self.0 |= bit;
    }

    pub fn remove(&mut self, bit: u32) {
        self.0 &= !bit;
    }
}

/// Platform-accurate 3D box geometry profile used by the Three.js 3D box renderer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum BoxGeometryProfile {
    DvdCase,
    JewelCase,
    CartridgeBox,
    SwitchCase,
    TallPcBox,
}

impl BoxGeometryProfile {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::DvdCase => "dvd_case",
            Self::JewelCase => "jewel_case",
            Self::CartridgeBox => "cartridge_box",
            Self::SwitchCase => "switch_case",
            Self::TallPcBox => "tall_pc_box",
        }
    }

    pub fn parse(raw: &str) -> Self {
        match raw {
            "jewel_case" => Self::JewelCase,
            "cartridge_box" => Self::CartridgeBox,
            "switch_case" => Self::SwitchCase,
            "tall_pc_box" => Self::TallPcBox,
            _ => Self::DvdCase,
        }
    }
}

/// Gaming platform (PC storefront or retro console/arcade system).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Platform {
    pub id: String,
    pub name: String,
    pub box_profile: BoxGeometryProfile,
    pub default_emulator_id: Option<String>,
    pub rom_dirs: Vec<String>,
}

/// Emulator category.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum EmulatorKind {
    RetroArch,
    Standalone,
    Custom,
}

impl EmulatorKind {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::RetroArch => "retroarch",
            Self::Standalone => "standalone",
            Self::Custom => "custom",
        }
    }

    pub fn parse(raw: &str) -> Self {
        match raw {
            "retroarch" => Self::RetroArch,
            "standalone" => Self::Standalone,
            _ => Self::Custom,
        }
    }
}

/// Configured emulator profile (RetroArch, built-in standalone, or custom).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct EmulatorProfile {
    pub id: String,
    pub name: String,
    pub kind: EmulatorKind,
    pub executable_path: Option<String>,
    pub default_args: String,
    pub core_name: Option<String>,
    pub supported_platforms: Vec<String>,
    pub supported_extensions: Vec<String>,
    pub built_in: bool,
}

/// Canonical playable launch source for a `LaunchTarget`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum LaunchSource {
    Steam {
        app_id: String,
        install_dir: Option<String>,
    },
    Epic {
        app_name: String,
        catalog_namespace: Option<String>,
        catalog_item_id: Option<String>,
        install_dir: Option<String>,
        executable: Option<String>,
    },
    Gog {
        product_id: String,
        install_dir: Option<String>,
        executable: Option<String>,
    },
    Xbox {
        aumid: String,
        install_dir: Option<String>,
        executable: Option<String>,
    },
    Emulator {
        emulator_id: String,
        core_name: Option<String>,
        rom_path: String,
        disc_paths: Vec<String>,
    },
    Standalone {
        exe_path: String,
        args: Vec<String>,
        working_dir: Option<String>,
    },
}

impl LaunchSource {
    pub const fn kind_str(&self) -> &'static str {
        match self {
            Self::Steam { .. } => "steam",
            Self::Epic { .. } => "epic",
            Self::Gog { .. } => "gog",
            Self::Xbox { .. } => "xbox",
            Self::Emulator { .. } => "emulator",
            Self::Standalone { .. } => "standalone",
        }
    }
}

/// Concrete playable version/source attached to a canonical `Game`.
/// Multi-disc sets, region revisions, and cross-storefront installs collapse under one `Game`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct LaunchTarget {
    pub id: String,
    pub game_id: String,
    pub source: LaunchSource,
    pub label: String,
    pub region: Option<String>,
    pub installed: bool,
    pub pre_launch_cmd: Option<String>,
    pub post_exit_cmd: Option<String>,
}

/// Media asset slots supported by MaxBox's predictable Media Root layout.
/// `Music` is preserved in the v1 schema so v1.1 background music lands without migrations.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, Type,
)]
#[serde(rename_all = "snake_case")]
pub enum MediaAssetKind {
    ClearLogo,
    BoxFront,
    Header,
    BoxBack,
    BoxSpine,
    Hero,
    VideoSnap,
    Music,
}

impl MediaAssetKind {
    pub const ALL: [Self; 8] = [
        Self::ClearLogo,
        Self::BoxFront,
        Self::Header,
        Self::BoxBack,
        Self::BoxSpine,
        Self::Hero,
        Self::VideoSnap,
        Self::Music,
    ];

    pub const fn as_str(self) -> &'static str {
        match self {
            Self::ClearLogo => "clear_logo",
            Self::BoxFront => "box_front",
            Self::Header => "header",
            Self::BoxBack => "box_back",
            Self::BoxSpine => "box_spine",
            Self::Hero => "hero",
            Self::VideoSnap => "video_snap",
            Self::Music => "music",
        }
    }

    pub fn parse(raw: &str) -> Option<Self> {
        match raw {
            "clear_logo" => Some(Self::ClearLogo),
            "box_front" => Some(Self::BoxFront),
            "header" => Some(Self::Header),
            "box_back" => Some(Self::BoxBack),
            "box_spine" => Some(Self::BoxSpine),
            "hero" => Some(Self::Hero),
            "video_snap" => Some(Self::VideoSnap),
            "music" => Some(Self::Music),
            _ => None,
        }
    }

    /// Predictable human-readable folder name inside `<media_root>/<Platform>/`.
    pub const fn folder_name(self) -> &'static str {
        match self {
            Self::ClearLogo => "Clear Logo",
            Self::BoxFront => "Box Front",
            Self::Header => "Header",
            Self::BoxBack => "Box Back",
            Self::BoxSpine => "Box Spine",
            Self::Hero => "Hero",
            Self::VideoSnap => "Video",
            Self::Music => "Music",
        }
    }
}

/// Stored artwork/video/music reference for a game.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct MediaAsset {
    pub game_id: String,
    pub kind: MediaAssetKind,
    pub path: String,
    pub source: String,
    pub locked: bool,
}

/// Canonical library game entry.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Game {
    pub id: String,
    pub title: String,
    pub sort_title: String,
    pub platform_id: String,
    pub release_year: Option<u16>,
    pub developer: Option<String>,
    pub publisher: Option<String>,
    pub description: Option<String>,
    pub genres: Vec<String>,
    pub max_players: Option<u8>,
    pub favorite: bool,
    pub hidden: bool,
    #[specta(type = f64)]
    pub playtime_secs: u64,
    #[specta(type = Option<f64>)]
    pub last_played_at: Option<i64>,
    pub default_target_id: Option<String>,
    pub locked_fields: FieldLockMask,
    /// RetroAchievements game ID mapping (migration 0002); `None` when unmapped.
    pub ra_game_id: Option<String>,
    #[specta(type = f64)]
    pub created_at: i64,
    #[specta(type = f64)]
    pub updated_at: i64,
}

impl Game {
    /// Creates a new honest `Game` record with normalized title and `None` optional metadata.
    pub fn new(raw_title: &str, platform_id: &str, now_ts: i64) -> Option<Self> {
        let title = raw_title.trim();
        let platform_id = platform_id.trim();
        if title.is_empty() || platform_id.is_empty() {
            return None;
        }
        let id = crate::slugify_id(platform_id, title);
        let sort_title = compute_sort_title(title);
        Some(Self {
            id,
            title: title.to_owned(),
            sort_title,
            platform_id: platform_id.to_owned(),
            release_year: None,
            developer: None,
            publisher: None,
            description: None,
            genres: Vec::new(),
            max_players: None,
            favorite: false,
            hidden: false,
            playtime_secs: 0,
            last_played_at: None,
            default_target_id: None,
            locked_fields: FieldLockMask::empty(),
            ra_game_id: None,
            created_at: now_ts,
            updated_at: now_ts,
        })
    }
}

/// Computes an article-stripped sort key (e.g., `"The Legend of Zelda"` -> `"Legend of Zelda"`).
pub fn compute_sort_title(title: &str) -> String {
    let trimmed = title.trim();
    for prefix in ["The ", "the ", "A ", "a ", "An ", "an "] {
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            let rest = rest.trim_start();
            if !rest.is_empty() {
                return rest.to_owned();
            }
        }
    }
    trimmed.to_owned()
}

/// Resolved artwork slots (local file paths or zero-key public Steam CDN URLs).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct GameArtwork {
    pub cover: Option<String>,
    pub header: Option<String>,
    pub hero: Option<String>,
    pub logo: Option<String>,
    pub video: Option<String>,
}

/// Catalog card record returned for Home shelves & Library grids (avoids N+1 artwork lookups).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct GameCard {
    pub game: Game,
    pub platform_name: String,
    pub artwork: GameArtwork,
    pub source_kinds: Vec<String>,
    pub target_count: u32,
}

/// Enriched catalog record returned to the 10-foot UI for Game Details & cards.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct GameDetails {
    pub game: Game,
    pub platform_name: String,
    pub box_profile: BoxGeometryProfile,
    pub artwork: GameArtwork,
    pub targets: Vec<LaunchTarget>,
    pub media: BTreeMap<String, MediaAsset>,
    pub collection_ids: Vec<String>,
}

/// User metadata edit request supporting optional field locking against future scrapes.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct GameMetadataPatch {
    pub title: Option<String>,
    pub release_year: Option<Option<u16>>,
    pub developer: Option<Option<String>>,
    pub publisher: Option<Option<String>>,
    pub description: Option<Option<String>>,
    pub genres: Option<Vec<String>>,
    pub max_players: Option<Option<u8>>,
    pub lock_edited_fields: bool,
}

/// Automated scraper metadata payload applied only to unlocked fields.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct ScrapedMetadata {
    pub title: Option<String>,
    pub release_year: Option<u16>,
    pub developer: Option<String>,
    pub publisher: Option<String>,
    pub description: Option<String>,
    pub genres: Option<Vec<String>>,
    pub max_players: Option<u8>,
}

/// Manual or declarative Smart Collection.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum CollectionKind {
    Manual,
    Smart,
}

impl CollectionKind {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Manual => "manual",
            Self::Smart => "smart",
        }
    }

    pub fn parse(raw: &str) -> Self {
        match raw {
            "smart" => Self::Smart,
            _ => Self::Manual,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct Collection {
    pub id: String,
    pub name: String,
    pub kind: CollectionKind,
    pub smart_rule: Option<crate::collections::SmartRule>,
    pub pinned: bool,
}

/// Honest play session log (`duration_secs = None` & `tracked = false` when OS tracking wasn't possible).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct PlaySession {
    #[specta(type = f64)]
    pub id: i64,
    pub game_id: String,
    pub target_id: String,
    #[specta(type = f64)]
    pub started_at: i64,
    #[specta(type = Option<f64>)]
    pub ended_at: Option<i64>,
    #[specta(type = Option<f64>)]
    pub duration_secs: Option<u64>,
    pub tracked: bool,
}

/// Sort ordering for library queries.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum GameSortBy {
    #[default]
    TitleAsc,
    TitleDesc,
    LastPlayedDesc,
    PlaytimeDesc,
    ReleaseYearDesc,
    RecentlyAddedDesc,
}

/// Parameterized catalog query parameters.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct GameQuery {
    pub platform_id: Option<String>,
    pub source_kind: Option<String>,
    pub favorites_only: bool,
    pub include_hidden: bool,
    pub installed_only: bool,
    pub search: Option<String>,
    pub sort_by: GameSortBy,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

/// Lightweight record preserved for core normalization & baseline perf sampler compatibility.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct GameRecord {
    pub id: String,
    pub title: String,
    pub platform: String,
    pub release_year: Option<u16>,
    pub developer: Option<String>,
}

impl GameRecord {
    /// Creates a record with normalized non-empty title/platform and honest `None` optional fields.
    pub fn new(raw_title: &str, raw_platform: &str) -> Option<Self> {
        let title = raw_title.trim();
        let platform = raw_platform.trim();
        if title.is_empty() || platform.is_empty() {
            return None;
        }
        let slug = crate::slugify_id(platform, title);
        Some(Self {
            id: slug,
            title: title.to_owned(),
            platform: platform.to_owned(),
            release_year: None,
            developer: None,
        })
    }
}
