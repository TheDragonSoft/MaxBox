//! Local zero-login Xbox / PC Game Pass importer (`MicrosoftGame.config` / `AppxManifest.xml`).

use crate::importers::DiscoveryCandidate;
use crate::model::LaunchSource;
use quick_xml::events::Event;
use quick_xml::Reader;
use std::fs;
use std::path::{Path, PathBuf};

/// Scans configured Xbox/Game Pass game root folders (e.g., `C:\XboxGames`, `D:\XboxGames`)
/// for `MicrosoftGame.config` or `AppxManifest.xml` manifests.
pub fn scan_xbox_roots(roots: &[PathBuf]) -> Vec<DiscoveryCandidate> {
    let mut out = Vec::new();
    for root in roots {
        let Ok(entries) = fs::read_dir(root) else {
            continue;
        };
        for entry in entries.flatten() {
            let game_dir = entry.path();
            if !game_dir.is_dir() {
                continue;
            }
            let candidates = [
                game_dir.join("Content").join("MicrosoftGame.config"),
                game_dir.join("MicrosoftGame.config"),
                game_dir.join("Content").join("AppxManifest.xml"),
                game_dir.join("AppxManifest.xml"),
            ];
            for manifest_path in candidates {
                if !manifest_path.is_file() {
                    continue;
                }
                let Ok(raw) = fs::read_to_string(&manifest_path) else {
                    continue;
                };
                if let Some(cand) = parse_xbox_manifest(&raw, &game_dir) {
                    out.push(cand);
                    break;
                }
            }
        }
    }
    out.sort_by(|a, b| a.canonical_title.cmp(&b.canonical_title));
    out
}

pub fn parse_xbox_manifest(raw_xml: &str, game_dir: &Path) -> Option<DiscoveryCandidate> {
    let mut reader = Reader::from_str(raw_xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();

    let mut identity_name: Option<String> = None;
    let mut display_name: Option<String> = None;
    let mut app_id: Option<String> = None;
    let mut executable: Option<String> = None;
    let mut in_display_name = false;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) | Ok(Event::Empty(e)) => {
                let local = String::from_utf8_lossy(e.local_name().as_ref()).to_string();
                match local.as_str() {
                    "Identity" => {
                        for attr in e.attributes().flatten() {
                            if attr.key.as_ref() == b"Name" {
                                identity_name = attr.unescape_value().ok().map(|v| v.into_owned());
                            }
                        }
                    }
                    "ShellVisuals" => {
                        for attr in e.attributes().flatten() {
                            if attr.key.as_ref() == b"DefaultDisplayName" {
                                display_name = attr.unescape_value().ok().map(|v| v.into_owned());
                            }
                        }
                    }
                    "Executable" => {
                        for attr in e.attributes().flatten() {
                            let key = attr.key.as_ref();
                            if key == b"Name" && executable.is_none() {
                                executable = attr.unescape_value().ok().map(|v| v.into_owned());
                            } else if key == b"Id" && app_id.is_none() {
                                app_id = attr.unescape_value().ok().map(|v| v.into_owned());
                            }
                        }
                    }
                    "Application" => {
                        for attr in e.attributes().flatten() {
                            let key = attr.key.as_ref();
                            if key == b"Id" && app_id.is_none() {
                                app_id = attr.unescape_value().ok().map(|v| v.into_owned());
                            } else if key == b"Executable" && executable.is_none() {
                                executable = attr.unescape_value().ok().map(|v| v.into_owned());
                            }
                        }
                    }
                    "DisplayName" => {
                        in_display_name = true;
                    }
                    _ => {}
                }
            }
            Ok(Event::Text(t)) if in_display_name => {
                let text = t.unescape().ok().map(|v| v.trim().to_owned());
                if let Some(val) = text {
                    if !val.is_empty() && !val.starts_with("ms-resource:") {
                        display_name = Some(val);
                    }
                }
            }
            Ok(Event::End(e)) => {
                if e.local_name().as_ref() == b"DisplayName" {
                    in_display_name = false;
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }

    let title = display_name
        .filter(|s| !s.trim().is_empty() && !s.starts_with("ms-resource:"))
        .or_else(|| {
            game_dir
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
        })?;
    let id_part = identity_name?;
    let app_part = app_id.unwrap_or_else(|| "App".to_owned());
    let aumid = format!("{id_part}!{app_part}");

    Some(DiscoveryCandidate {
        canonical_title: title,
        platform_id: "windows".to_owned(),
        target_id: format!("xbox:{}", crate::slugify_id("aumid", &aumid)),
        source: LaunchSource::Xbox {
            aumid,
            install_dir: Some(game_dir.to_string_lossy().into_owned()),
            executable,
        },
        label: "Xbox / Game Pass".to_owned(),
        region: None,
        installed: true,
        discovered_media: Vec::new(),
    })
}
