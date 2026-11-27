//! Folder-per-platform ROM scanner with `.m3u` / `.cue` multi-disc collapsing & tag extraction.

use crate::importers::DiscoveryCandidate;
use crate::model::LaunchSource;
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

/// Parsed ROM filename metadata extracted without fabricating missing fields.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedRomName {
    pub canonical_title: String,
    pub region: Option<String>,
    pub revision: Option<String>,
    pub disc: Option<String>,
}

/// Extracts canonical title, region, revision, and disc number from standard No-Intro/Redump filenames.
pub fn parse_rom_filename(stem: &str) -> ParsedRomName {
    let mut title_parts = Vec::new();
    let mut region = None;
    let mut revision = None;
    let mut disc = None;

    let chars: Vec<char> = stem.chars().collect();
    let mut i = 0;
    let mut cur = String::new();

    while i < chars.len() {
        let ch = chars[i];
        if ch == '(' || ch == '[' {
            if !cur.trim().is_empty() {
                title_parts.push(cur.trim().to_owned());
            }
            cur.clear();
            let close = if ch == '(' { ')' } else { ']' };
            i += 1;
            let mut tag = String::new();
            while i < chars.len() && chars[i] != close {
                tag.push(chars[i]);
                i += 1;
            }
            if i < chars.len() && chars[i] == close {
                i += 1;
            }
            let tag_trim = tag.trim();
            if ch == '(' && !tag_trim.is_empty() {
                classify_paren_tag(tag_trim, &mut region, &mut revision, &mut disc);
            }
        } else {
            cur.push(ch);
            i += 1;
        }
    }
    if !cur.trim().is_empty() {
        title_parts.push(cur.trim().to_owned());
    }

    let canonical_title = if title_parts.is_empty() {
        stem.trim().to_owned()
    } else {
        title_parts.join(" ")
    };

    ParsedRomName {
        canonical_title,
        region,
        revision,
        disc,
    }
}

fn classify_paren_tag(
    tag: &str,
    region: &mut Option<String>,
    revision: &mut Option<String>,
    disc: &mut Option<String>,
) {
    let lower = tag.to_ascii_lowercase();
    if lower.starts_with("disc ") || lower.starts_with("cd ") || lower.starts_with("disk ") {
        *disc = Some(tag.to_owned());
    } else if lower.starts_with("rev ")
        || lower.starts_with("v1.")
        || lower.starts_with("v2.")
        || lower == "beta"
        || lower == "proto"
    {
        *revision = Some(tag.to_owned());
    } else if region.is_none() && is_known_region(&lower) {
        *region = Some(tag.to_owned());
    }
}

fn is_known_region(lower: &str) -> bool {
    const REGIONS: &[&str] = &[
        "usa",
        "europe",
        "japan",
        "world",
        "uk",
        "france",
        "germany",
        "spain",
        "italy",
        "australia",
        "korea",
        "china",
        "brazil",
        "canada",
        "asia",
        "ntsc",
        "pal",
    ];
    lower
        .split(',')
        .map(str::trim)
        .any(|part| REGIONS.contains(&part))
}

/// Scans a platform's ROM directory, honoring `.m3u` multi-disc playlists and `.cue` track references
/// so constituent discs/tracks never spawn duplicate entries.
pub fn scan_rom_directory(
    rom_dir: &Path,
    platform_id: &str,
    emulator_id: &str,
    core_name: Option<&str>,
    allowed_extensions: &[String],
) -> Vec<DiscoveryCandidate> {
    let ext_set: BTreeSet<String> = allowed_extensions
        .iter()
        .map(|e| e.trim().trim_start_matches('.').to_ascii_lowercase())
        .filter(|e| !e.is_empty())
        .collect();

    let mut all_files = Vec::new();
    collect_files(rom_dir, 0, &mut all_files);
    all_files.sort();

    let mut claimed: BTreeSet<PathBuf> = BTreeSet::new();
    let mut candidates = Vec::new();

    // Pass 1: Process `.m3u` multi-disc playlists first and claim all listed disc files.
    for path in &all_files {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase());
        if ext.as_deref() != Some("m3u") {
            continue;
        }
        let Ok(raw) = fs::read_to_string(path) else {
            continue;
        };
        let parent = path.parent().unwrap_or(rom_dir);
        let mut discs = Vec::new();
        for line in raw.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') {
                continue;
            }
            let disc_path = parent.join(trimmed);
            claimed.insert(canonical_key(&disc_path));
            // If an m3u points to a `.cue`, also claim its referenced `.bin`/`.img` tracks.
            if disc_path
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|e| e.eq_ignore_ascii_case("cue"))
            {
                for track in parse_cue_referenced_files(&disc_path) {
                    claimed.insert(canonical_key(&track));
                }
            }
            discs.push(disc_path.to_string_lossy().into_owned());
        }
        claimed.insert(canonical_key(path));

        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default();
        let parsed = parse_rom_filename(&stem);
        let label = format_target_label(
            parsed.region.as_deref(),
            parsed.revision.as_deref(),
            None,
            Some(discs.len()),
        );
        let rom_str = path.to_string_lossy().into_owned();
        candidates.push(DiscoveryCandidate {
            canonical_title: parsed.canonical_title,
            platform_id: platform_id.to_owned(),
            target_id: format!("rom:{}", crate::slugify_id(platform_id, &rom_str)),
            source: LaunchSource::Emulator {
                emulator_id: emulator_id.to_owned(),
                core_name: core_name.map(str::to_owned),
                rom_path: rom_str,
                disc_paths: discs,
            },
            label,
            region: parsed.region,
            installed: true,
            discovered_media: Vec::new(),
        });
    }

    // Pass 2: Mark tracks referenced by standalone `.cue` files so `.bin` tracks aren't duplicated.
    for path in &all_files {
        if claimed.contains(&canonical_key(path)) {
            continue;
        }
        if path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("cue"))
        {
            for track in parse_cue_referenced_files(path) {
                claimed.insert(canonical_key(&track));
            }
        }
    }

    // Pass 3: Remaining unclaimed matching ROM files.
    for path in &all_files {
        if claimed.contains(&canonical_key(path)) {
            continue;
        }
        let Some(ext) = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
        else {
            continue;
        };
        if !ext_set.is_empty() && !ext_set.contains(&ext) {
            continue;
        }
        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default();
        if stem.trim().is_empty() {
            continue;
        }
        let parsed = parse_rom_filename(&stem);
        let label = format_target_label(
            parsed.region.as_deref(),
            parsed.revision.as_deref(),
            parsed.disc.as_deref(),
            None,
        );
        let rom_str = path.to_string_lossy().into_owned();
        candidates.push(DiscoveryCandidate {
            canonical_title: parsed.canonical_title,
            platform_id: platform_id.to_owned(),
            target_id: format!("rom:{}", crate::slugify_id(platform_id, &rom_str)),
            source: LaunchSource::Emulator {
                emulator_id: emulator_id.to_owned(),
                core_name: core_name.map(str::to_owned),
                rom_path: rom_str,
                disc_paths: Vec::new(),
            },
            label,
            region: parsed.region,
            installed: true,
            discovered_media: Vec::new(),
        });
    }

    candidates.sort_by(|a, b| {
        a.canonical_title
            .cmp(&b.canonical_title)
            .then_with(|| a.label.cmp(&b.label))
    });
    candidates
}

fn collect_files(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > 3 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            collect_files(&p, depth + 1, out);
        } else if p.is_file() {
            out.push(p);
        }
    }
}

fn canonical_key(path: &Path) -> PathBuf {
    fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

/// Extracts `FILE "..."` targets referenced inside a `.cue` sheet.
pub fn parse_cue_referenced_files(cue_path: &Path) -> Vec<PathBuf> {
    let Ok(raw) = fs::read_to_string(cue_path) else {
        return Vec::new();
    };
    let parent = cue_path.parent().unwrap_or_else(|| Path::new("."));
    let mut files = Vec::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        let rest = if let Some(r) = trimmed
            .strip_prefix("FILE ")
            .or_else(|| trimmed.strip_prefix("file "))
        {
            r.trim()
        } else {
            continue;
        };
        let target = if let Some(after_quote) = rest.strip_prefix('"') {
            after_quote.split('"').next().unwrap_or_default()
        } else {
            rest.split_whitespace().next().unwrap_or_default()
        };
        if !target.is_empty() {
            files.push(parent.join(target));
        }
    }
    files
}

fn format_target_label(
    region: Option<&str>,
    revision: Option<&str>,
    disc: Option<&str>,
    m3u_disc_count: Option<usize>,
) -> String {
    let mut parts = Vec::new();
    if let Some(r) = region {
        parts.push(r.to_owned());
    }
    if let Some(rev) = revision {
        parts.push(rev.to_owned());
    }
    if let Some(d) = disc {
        parts.push(d.to_owned());
    }
    if let Some(n) = m3u_disc_count {
        parts.push(format!("{n}-Disc (.m3u)"));
    }
    if parts.is_empty() {
        "ROM".to_owned()
    } else {
        parts.join(" · ")
    }
}
