//! Zero-login PC storefront importers and unified Game + LaunchTarget catalog merger.

pub mod epic;
pub mod gog;
pub mod standalone;
pub mod steam;
pub mod xbox;

use crate::db::{CatalogDb, DbError};
use crate::model::{Game, LaunchSource, LaunchTarget, MediaAsset, MediaAssetKind};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use specta::Type;

/// Raw discovered playable game emitted by any storefront or ROM scanner.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DiscoveryCandidate {
    pub canonical_title: String,
    pub platform_id: String,
    pub target_id: String,
    pub source: LaunchSource,
    pub label: String,
    pub region: Option<String>,
    pub installed: bool,
    pub discovered_media: Vec<(MediaAssetKind, String, String)>,
}

/// Honest summary of a library scan/merge pass.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct ImportReport {
    pub games_added: u32,
    pub games_updated: u32,
    pub targets_linked: u32,
    pub media_linked: u32,
    pub warnings: Vec<String>,
}

/// Merges discovered candidates into SQLite, collapsing cross-storefront copies,
/// multi-disc sets, and region revisions into one canonical `Game` with multiple `LaunchTarget`s.
pub fn merge_candidates(
    db: &CatalogDb,
    candidates: &[DiscoveryCandidate],
) -> Result<ImportReport, DbError> {
    let mut report = ImportReport::default();
    let now = Utc::now().timestamp();

    for cand in candidates {
        let Some(fresh_game) = Game::new(&cand.canonical_title, &cand.platform_id, now) else {
            report.warnings.push(format!(
                "skipped blank discovery candidate for target {}",
                cand.target_id
            ));
            continue;
        };

        let existing = db.get_game(&fresh_game.id)?;
        let game_id = if existing.is_some() {
            report.games_updated += 1;
            fresh_game.id
        } else {
            db.upsert_game(&fresh_game)?;
            report.games_added += 1;
            fresh_game.id
        };

        let target = LaunchTarget {
            id: cand.target_id.clone(),
            game_id: game_id.clone(),
            source: cand.source.clone(),
            label: cand.label.clone(),
            region: cand.region.clone(),
            installed: cand.installed,
            pre_launch_cmd: None,
            post_exit_cmd: None,
        };
        db.upsert_launch_target(&target)?;
        report.targets_linked += 1;

        for (kind, path, source) in &cand.discovered_media {
            let asset = MediaAsset {
                game_id: game_id.clone(),
                kind: *kind,
                path: path.clone(),
                source: source.clone(),
                locked: false,
            };
            if db.upsert_media_asset(&asset, false)? {
                report.media_linked += 1;
            }
        }
    }

    Ok(report)
}
