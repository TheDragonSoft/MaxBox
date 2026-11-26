//! Declarative design-token theme loader (built-in themes + safe user JSON packs in `themes/`).
//! Strictly rejects arbitrary JavaScript, external `url()`, and CSS injection directives.

use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct ThemeLayout {
    pub wheel_curve: String, // "subtle" | "arcade" | "flat"
    pub card_radius_px: u16,
    pub blur_strength_px: u16,
    pub show_video_backdrop: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct ThemeManifest {
    pub id: String,
    pub name: String,
    pub description: String,
    pub built_in: bool,
    pub tokens: BTreeMap<String, String>,
    pub layout: ThemeLayout,
}

/// Validates a declarative theme pack: only `--mb-*` custom properties with safe values allowed.
pub fn sanitize_theme_tokens(raw: &BTreeMap<String, String>) -> BTreeMap<String, String> {
    let mut clean = BTreeMap::new();
    for (k, v) in raw {
        let key = k.trim();
        let val = v.trim();
        let lower_val = val.to_ascii_lowercase();
        let safe_key = key.starts_with("--mb-")
            && key
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        let safe_val = !val.is_empty()
            && val.len() <= 160
            && !lower_val.contains("url(")
            && !lower_val.contains("expression(")
            && !lower_val.contains("@import")
            && !lower_val.contains("<script")
            && !lower_val.contains("javascript:")
            && !val.contains(';')
            && !val.contains('{')
            && !val.contains('}');
        if safe_key && safe_val {
            clean.insert(key.to_owned(), val.to_owned());
        }
    }
    clean
}

pub fn built_in_themes() -> Vec<ThemeManifest> {
    vec![
        ThemeManifest {
            id: "steam-dark".to_owned(),
            name: "Steam Dark".to_owned(),
            description: "Crisp Steam Big Picture slate with electric blue focus rings.".to_owned(),
            built_in: true,
            tokens: BTreeMap::from([
                ("--mb-bg".into(), "#0b111c".into()),
                ("--mb-surface".into(), "#141d2e".into()),
                ("--mb-surface-elevated".into(), "#1c283d".into()),
                ("--mb-accent".into(), "#38bdf8".into()),
                ("--mb-accent-soft".into(), "rgba(56, 189, 248, 0.22)".into()),
                ("--mb-text".into(), "#f1f5f9".into()),
                ("--mb-text-muted".into(), "#94a3b8".into()),
                ("--mb-border".into(), "rgba(148, 163, 184, 0.18)".into()),
                (
                    "--mb-glow".into(),
                    "0 0 28px rgba(56, 189, 248, 0.45)".into(),
                ),
            ]),
            layout: ThemeLayout {
                wheel_curve: "subtle".to_owned(),
                card_radius_px: 12,
                blur_strength_px: 18,
                show_video_backdrop: true,
            },
        },
        ThemeManifest {
            id: "neon-arcade".to_owned(),
            name: "Neon Arcade".to_owned(),
            description: "Obsidian cabinet contrast with cyan & magenta Big Box wheel curvature."
                .to_owned(),
            built_in: true,
            tokens: BTreeMap::from([
                ("--mb-bg".into(), "#090612".into()),
                ("--mb-surface".into(), "#150e26".into()),
                ("--mb-surface-elevated".into(), "#21163a".into()),
                ("--mb-accent".into(), "#f43f5e".into()),
                ("--mb-accent-soft".into(), "rgba(244, 63, 94, 0.25)".into()),
                ("--mb-text".into(), "#fafafa".into()),
                ("--mb-text-muted".into(), "#c4b5fd".into()),
                ("--mb-border".into(), "rgba(34, 211, 238, 0.28)".into()),
                (
                    "--mb-glow".into(),
                    "0 0 32px rgba(244, 63, 94, 0.55)".into(),
                ),
            ]),
            layout: ThemeLayout {
                wheel_curve: "arcade".to_owned(),
                card_radius_px: 16,
                blur_strength_px: 12,
                show_video_backdrop: true,
            },
        },
        ThemeManifest {
            id: "clean-glass".to_owned(),
            name: "Clean Glass".to_owned(),
            description: "Minimal frosted glass panels letting game hero art & video snaps shine."
                .to_owned(),
            built_in: true,
            tokens: BTreeMap::from([
                ("--mb-bg".into(), "#0f1419".into()),
                ("--mb-surface".into(), "rgba(22, 28, 36, 0.72)".into()),
                (
                    "--mb-surface-elevated".into(),
                    "rgba(36, 46, 58, 0.82)".into(),
                ),
                ("--mb-accent".into(), "#34d399".into()),
                ("--mb-accent-soft".into(), "rgba(52, 211, 153, 0.22)".into()),
                ("--mb-text".into(), "#f8fafc".into()),
                ("--mb-text-muted".into(), "#cbd5e1".into()),
                ("--mb-border".into(), "rgba(255, 255, 255, 0.14)".into()),
                (
                    "--mb-glow".into(),
                    "0 0 24px rgba(52, 211, 153, 0.40)".into(),
                ),
            ]),
            layout: ThemeLayout {
                wheel_curve: "flat".to_owned(),
                card_radius_px: 18,
                blur_strength_px: 26,
                show_video_backdrop: true,
            },
        },
    ]
}

/// Lists built-in themes plus any valid custom declarative JSON theme packs inside `themes_dir`.
pub fn load_all_themes(themes_dir: &Path) -> Vec<ThemeManifest> {
    let mut themes = built_in_themes();
    let Ok(entries) = fs::read_dir(themes_dir) else {
        return themes;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let json_path = if path.is_dir() {
            path.join("theme.json")
        } else if path.extension().and_then(|e| e.to_str()) == Some("json") {
            path
        } else {
            continue;
        };
        let Ok(raw) = fs::read_to_string(&json_path) else {
            continue;
        };
        let Ok(mut parsed) = serde_json::from_str::<ThemeManifest>(&raw) else {
            continue;
        };
        if parsed.id.trim().is_empty() || parsed.name.trim().is_empty() {
            continue;
        }
        parsed.built_in = false;
        parsed.tokens = sanitize_theme_tokens(&parsed.tokens);
        if let Some(slot) = themes.iter_mut().find(|t| t.id == parsed.id) {
            *slot = parsed;
        } else {
            themes.push(parsed);
        }
    }
    themes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn theme_sanitizer_blocks_injection_and_keeps_safe_mb_tokens() {
        let mut raw = BTreeMap::new();
        raw.insert("--mb-accent".into(), "#38bdf8".into());
        raw.insert("--mb-bad-url".into(), "url(https://evil.test/x.png)".into());
        raw.insert("--mb-bad-semi".into(), "#fff; background: red".into());
        raw.insert("color".into(), "red".into());

        let clean = sanitize_theme_tokens(&raw);
        assert_eq!(clean.len(), 1);
        assert_eq!(
            clean.get("--mb-accent").map(String::as_str),
            Some("#38bdf8")
        );
    }
}
