//! Standalone / DRM-free Windows game scanner (`.exe` and pure-Rust MS-SHLLINK `.lnk` shortcuts).

use crate::importers::DiscoveryCandidate;
use crate::model::LaunchSource;
use std::fs;
use std::path::{Path, PathBuf};

const IGNORED_EXE_SUBSTRINGS: &[&str] = &[
    "unins",
    "uninstall",
    "setup",
    "vcredist",
    "dxsetup",
    "directx",
    "crashreport",
    "crashhandler",
    "unitycrashhandler",
    "ue4prereq",
    "ueprereq",
    "redist",
    "updater",
    "launcher_helper",
];

/// Parsed Windows `.lnk` (MS-SHLLINK) target info.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedShortcut {
    pub target_path: String,
    pub working_dir: Option<String>,
    pub args: Vec<String>,
}

/// Scans a standalone games folder (depth <= 2) for `.lnk` shortcuts and launchable `.exe` files.
pub fn scan_standalone_dir(root: &Path) -> Vec<DiscoveryCandidate> {
    let mut out = Vec::new();
    scan_recursive(root, 0, &mut out);
    out.sort_by(|a, b| a.canonical_title.cmp(&b.canonical_title));
    out
}

fn scan_recursive(dir: &Path, depth: usize, out: &mut Vec<DiscoveryCandidate>) {
    if depth > 2 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let mut subdirs = Vec::new();
    let mut found_in_dir = false;

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            subdirs.push(path);
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase());
        match ext.as_deref() {
            Some("lnk") => {
                if let Ok(bytes) = fs::read(&path) {
                    if let Some(sc) = parse_lnk_bytes(&bytes) {
                        let title = path
                            .file_stem()
                            .map(|s| s.to_string_lossy().into_owned())
                            .unwrap_or_else(|| "Shortcut".to_owned());
                        let target_id =
                            format!("standalone:{}", crate::slugify_id("lnk", &sc.target_path));
                        out.push(DiscoveryCandidate {
                            canonical_title: title,
                            platform_id: "windows".to_owned(),
                            target_id,
                            source: LaunchSource::Standalone {
                                exe_path: sc.target_path,
                                args: sc.args,
                                working_dir: sc.working_dir,
                            },
                            label: "Standalone".to_owned(),
                            region: None,
                            installed: true,
                            discovered_media: Vec::new(),
                        });
                        found_in_dir = true;
                    }
                }
            }
            Some("exe") => {
                let stem = path
                    .file_stem()
                    .map(|s| s.to_string_lossy().into_owned())
                    .unwrap_or_default();
                let lower = stem.to_ascii_lowercase();
                if stem.is_empty() || IGNORED_EXE_SUBSTRINGS.iter().any(|bad| lower.contains(bad)) {
                    continue;
                }
                let title = if depth >= 1 {
                    dir.file_name()
                        .map(|n| n.to_string_lossy().into_owned())
                        .filter(|n| !n.trim().is_empty())
                        .unwrap_or(stem)
                } else {
                    stem
                };
                let exe_str = path.to_string_lossy().into_owned();
                let target_id = format!("standalone:{}", crate::slugify_id("exe", &exe_str));
                out.push(DiscoveryCandidate {
                    canonical_title: title,
                    platform_id: "windows".to_owned(),
                    target_id,
                    source: LaunchSource::Standalone {
                        exe_path: exe_str,
                        args: Vec::new(),
                        working_dir: Some(dir.to_string_lossy().into_owned()),
                    },
                    label: "Standalone".to_owned(),
                    region: None,
                    installed: true,
                    discovered_media: Vec::new(),
                });
                found_in_dir = true;
            }
            _ => {}
        }
    }

    // Avoid descending into engine/data subdirectories once a game dir yielded an executable.
    if !found_in_dir || depth == 0 {
        for sub in subdirs {
            scan_recursive(&sub, depth + 1, out);
        }
    }
}

/// Pure-Rust parser for Windows Shell Link (`.lnk`, MS-SHLLINK) files extracting
/// `LocalBasePath`, optional `WorkingDir`, and `CommandLineArguments`.
pub fn parse_lnk_bytes(data: &[u8]) -> Option<ParsedShortcut> {
    // ShellLinkHeader is exactly 76 (0x4C) bytes.
    if data.len() < 76 {
        return None;
    }
    let header_size = u32::from_le_bytes(data[0..4].try_into().ok()?);
    if header_size != 0x4C {
        return None;
    }
    let link_flags = u32::from_le_bytes(data[20..24].try_into().ok()?);
    let has_id_list = (link_flags & 0x01) != 0;
    let has_link_info = (link_flags & 0x02) != 0;
    let has_name = (link_flags & 0x04) != 0;
    let has_relative_path = (link_flags & 0x08) != 0;
    let has_working_dir = (link_flags & 0x10) != 0;
    let has_arguments = (link_flags & 0x20) != 0;
    let is_unicode = (link_flags & 0x80) != 0;

    let mut pos = 76usize;
    if has_id_list {
        let id_list_size = usize::from(read_u16(data, pos)?);
        pos = pos.checked_add(2)?.checked_add(id_list_size)?;
    }

    let mut target_path: Option<String> = None;
    if has_link_info {
        let info_size = usize::try_from(read_u32(data, pos)?).ok()?;
        let info_end = pos.checked_add(info_size)?;
        if info_end > data.len() || info_size < 28 {
            return None;
        }
        let link_info_flags = read_u32(data, pos + 8)?;
        if (link_info_flags & 0x01) != 0 {
            let local_base_off = usize::try_from(read_u32(data, pos + 16)?).ok()?;
            let suffix_off = usize::try_from(read_u32(data, pos + 24)?).ok()?;
            let base = read_c_string(data, pos.checked_add(local_base_off)?, info_end)?;
            let suffix =
                read_c_string(data, pos.checked_add(suffix_off)?, info_end).unwrap_or_default();
            let full = format!("{base}{suffix}");
            if !full.is_empty() {
                target_path = Some(full);
            }
        }
        pos = info_end;
    }

    if has_name {
        let (_, next) = read_counted_string(data, pos, is_unicode)?;
        pos = next;
    }
    let mut relative_path = None;
    if has_relative_path {
        let (s, next) = read_counted_string(data, pos, is_unicode)?;
        relative_path = Some(s);
        pos = next;
    }
    let mut working_dir = None;
    if has_working_dir {
        let (s, next) = read_counted_string(data, pos, is_unicode)?;
        if !s.trim().is_empty() {
            working_dir = Some(s);
        }
        pos = next;
    }
    let mut args = Vec::new();
    if has_arguments {
        let (s, _next) = read_counted_string(data, pos, is_unicode)?;
        args = split_shell_args(&s);
    }

    let resolved = target_path.or(relative_path)?;
    if resolved.trim().is_empty() {
        return None;
    }
    let working_dir = working_dir.or_else(|| {
        PathBuf::from(&resolved)
            .parent()
            .map(|p| p.to_string_lossy().into_owned())
            .filter(|s| !s.is_empty())
    });

    Some(ParsedShortcut {
        target_path: resolved,
        working_dir,
        args,
    })
}

fn read_u16(data: &[u8], off: usize) -> Option<u16> {
    let slice = data.get(off..off.checked_add(2)?)?;
    Some(u16::from_le_bytes([slice[0], slice[1]]))
}

fn read_u32(data: &[u8], off: usize) -> Option<u32> {
    let slice = data.get(off..off.checked_add(4)?)?;
    Some(u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

fn read_c_string(data: &[u8], start: usize, end: usize) -> Option<String> {
    let slice = data.get(start..end)?;
    let nul = slice.iter().position(|&b| b == 0).unwrap_or(slice.len());
    Some(String::from_utf8_lossy(&slice[..nul]).into_owned())
}

fn read_counted_string(data: &[u8], pos: usize, is_unicode: bool) -> Option<(String, usize)> {
    let count = usize::from(read_u16(data, pos)?);
    let start = pos.checked_add(2)?;
    if is_unicode {
        let byte_len = count.checked_mul(2)?;
        let slice = data.get(start..start.checked_add(byte_len)?)?;
        let units: Vec<u16> = slice
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        Some((String::from_utf16_lossy(&units), start + byte_len))
    } else {
        let slice = data.get(start..start.checked_add(count)?)?;
        Some((String::from_utf8_lossy(slice).into_owned(), start + count))
    }
}

pub fn split_shell_args(raw: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut cur = String::new();
    let mut in_quotes = false;
    for ch in raw.chars() {
        match ch {
            '"' => in_quotes = !in_quotes,
            c if c.is_whitespace() && !in_quotes => {
                if !cur.is_empty() {
                    args.push(std::mem::take(&mut cur));
                }
            }
            other => cur.push(other),
        }
    }
    if !cur.is_empty() {
        args.push(cur);
    }
    args
}
