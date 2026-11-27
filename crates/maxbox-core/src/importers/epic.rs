//! Local zero-login Epic Games Store manifest scanner (`*.item`).

use crate::importers::DiscoveryCandidate;
use crate::model::LaunchSource;
use serde::Deserialize;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct EpicItemManifest {
    display_name: Option<String>,
    app_name: Option<String>,
    main_game_app_name: Option<String>,
    catalog_namespace: Option<String>,
    catalog_item_id: Option<String>,
    install_location: Option<String>,
    launch_executable: Option<String>,
    #[serde(rename = "bIsIncompleteInstall", default)]
    is_incomplete_install: bool,
    #[serde(default)]
    app_categories: Vec<String>,
}

pub fn default_epic_manifests_dir() -> PathBuf {
    if let Some(pd) = std::env::var_os("ProgramData") {
        PathBuf::from(pd)
            .join("Epic")
            .join("EpicGamesLauncher")
            .join("Data")
            .join("Manifests")
    } else {
        PathBuf::from(r"C:\ProgramData\Epic\EpicGamesLauncher\Data\Manifests")
    }
}

/// Scans an Epic Games `Manifests` directory for installed base games (skipping DLC & engines).
pub fn scan_epic_manifests_dir(manifests_dir: &Path) -> Vec<DiscoveryCandidate> {
    let Ok(entries) = fs::read_dir(manifests_dir) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("item") {
            continue;
        }
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        let Ok(manifest) = serde_json::from_str::<EpicItemManifest>(&raw) else {
            continue;
        };
        if manifest.is_incomplete_install {
            continue;
        }
        let Some(display_name) = manifest
            .display_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        let Some(app_name) = manifest
            .app_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            continue;
        };
        // Skip add-ons / DLC manifests that point at a different main game.
        if let Some(ref main_app) = manifest.main_game_app_name {
            if !main_app.trim().is_empty() && main_app.trim() != app_name {
                continue;
            }
        }
        if manifest
            .app_categories
            .iter()
            .any(|c| c.eq_ignore_ascii_case("engines") || c.eq_ignore_ascii_case("plugins"))
        {
            continue;
        }

        out.push(DiscoveryCandidate {
            canonical_title: display_name.to_owned(),
            platform_id: "windows".to_owned(),
            target_id: format!("epic:{app_name}"),
            source: LaunchSource::Epic {
                app_name: app_name.to_owned(),
                catalog_namespace: manifest.catalog_namespace,
                catalog_item_id: manifest.catalog_item_id,
                install_dir: manifest.install_location,
                executable: manifest.launch_executable,
            },
            label: "Epic Games".to_owned(),
            region: None,
            installed: true,
            discovered_media: Vec::new(),
        });
    }
    out.sort_by(|a, b| a.canonical_title.cmp(&b.canonical_title));
    out
}
