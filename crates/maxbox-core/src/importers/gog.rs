//! Local zero-login GOG Galaxy importer (`goggame-*.info` manifests & optional `galaxy-2.0.db`).

use crate::importers::DiscoveryCandidate;
use crate::model::LaunchSource;
use rusqlite::{Connection, OpenFlags};
use serde::Deserialize;
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GogGameInfo {
    game_id: Option<String>,
    root_game_id: Option<String>,
    name: Option<String>,
    #[serde(default)]
    play_tasks: Vec<GogPlayTask>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GogPlayTask {
    #[serde(default)]
    is_primary: bool,
    path: Option<String>,
}

pub fn default_gog_galaxy_db() -> PathBuf {
    if let Some(pd) = std::env::var_os("ProgramData") {
        PathBuf::from(pd)
            .join("GOG.com")
            .join("Galaxy")
            .join("storage")
            .join("galaxy-2.0.db")
    } else {
        PathBuf::from(r"C:\ProgramData\GOG.com\Galaxy\storage\galaxy-2.0.db")
    }
}

/// Scans game directories (depth <= 2) for `goggame-*.info` manifests.
pub fn scan_gog_install_roots(roots: &[PathBuf]) -> Vec<DiscoveryCandidate> {
    let mut out = Vec::new();
    let mut seen = BTreeSet::new();

    for root in roots {
        scan_dir_for_gog_info(root, 0, &mut seen, &mut out);
    }

    out.sort_by(|a, b| a.canonical_title.cmp(&b.canonical_title));
    out
}

fn scan_dir_for_gog_info(
    dir: &Path,
    depth: usize,
    seen: &mut BTreeSet<String>,
    out: &mut Vec<DiscoveryCandidate>,
) {
    if depth > 2 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            scan_dir_for_gog_info(&path, depth + 1, seen, out);
            continue;
        }
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        if !name_str.starts_with("goggame-") || !name_str.ends_with(".info") {
            continue;
        }
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        let Ok(info) = serde_json::from_str::<GogGameInfo>(&raw) else {
            continue;
        };
        let Some(game_id) = info
            .game_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        // Skip DLC info files referencing a different base game.
        if let Some(ref root_id) = info.root_game_id {
            if !root_id.trim().is_empty() && root_id.trim() != game_id {
                continue;
            }
        }
        let Some(title) = info
            .name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        if !seen.insert(game_id.to_owned()) {
            continue;
        }
        let executable = info
            .play_tasks
            .iter()
            .find(|t| t.is_primary)
            .or_else(|| info.play_tasks.first())
            .and_then(|t| t.path.clone());

        out.push(DiscoveryCandidate {
            canonical_title: title.to_owned(),
            platform_id: "windows".to_owned(),
            target_id: format!("gog:{game_id}"),
            source: LaunchSource::Gog {
                product_id: game_id.to_owned(),
                install_dir: Some(dir.to_string_lossy().into_owned()),
                executable,
            },
            label: "GOG".to_owned(),
            region: None,
            installed: true,
            discovered_media: Vec::new(),
        });
    }
}

/// Reads installed GOG products directly from GOG Galaxy's local `galaxy-2.0.db` (read-only).
pub fn scan_gog_galaxy_db(db_path: &Path) -> Vec<DiscoveryCandidate> {
    if !db_path.is_file() {
        return Vec::new();
    }
    let Ok(conn) = Connection::open_with_flags(db_path, OpenFlags::SQLITE_OPEN_READ_ONLY) else {
        return Vec::new();
    };
    let Ok(mut stmt) = conn.prepare(
        "SELECT ibp.productId, ibp.installationPath
         FROM InstalledBaseProducts ibp",
    ) else {
        return Vec::new();
    };
    let Ok(rows) = stmt.query_map([], |row| {
        let pid: i64 = row.get(0)?;
        let install_path: String = row.get(1)?;
        Ok((pid.to_string(), PathBuf::from(install_path)))
    }) else {
        return Vec::new();
    };
    let mut dirs = Vec::new();
    for item in rows.flatten() {
        if item.1.is_dir() {
            dirs.push(item.1);
        }
    }
    scan_gog_install_roots(&dirs)
}
