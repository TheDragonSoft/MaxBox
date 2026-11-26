//! Built-in emulator profiles (RetroArch + major standalone emulators) and CLI builder.

use crate::importers::standalone::split_shell_args;
use crate::model::{EmulatorKind, EmulatorProfile};
use std::fs;
use std::path::Path;

/// Returns MegaBox's built-in emulator catalog covering RetroArch and major standalone emulators.
pub fn built_in_emulator_profiles() -> Vec<EmulatorProfile> {
    vec![
        EmulatorProfile {
            id: "retroarch".to_owned(),
            name: "RetroArch".to_owned(),
            kind: EmulatorKind::RetroArch,
            executable_path: None,
            default_args: "-f -L \"{core}\" \"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec![
                "nes",
                "snes",
                "n64",
                "gba",
                "nds",
                "genesis",
                "dreamcast",
                "ps1",
                "psp",
                "arcade",
            ]
            .into_iter()
            .map(str::to_owned)
            .collect(),
            supported_extensions: vec![
                "nes", "sfc", "smc", "z64", "n64", "v64", "gba", "nds", "md", "gen", "bin", "chd",
                "cue", "iso", "cso", "m3u", "zip", "7z",
            ]
            .into_iter()
            .map(str::to_owned)
            .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "dolphin".to_owned(),
            name: "Dolphin".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "-b -e \"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["gamecube".to_owned(), "wii".to_owned()],
            supported_extensions: vec!["rvz", "iso", "gcz", "wbfs", "ciso", "dol", "m3u"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "pcsx2".to_owned(),
            name: "PCSX2".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "-batch -fullscreen \"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["ps2".to_owned()],
            supported_extensions: vec!["chd", "iso", "cso", "bin", "gz"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "duckstation".to_owned(),
            name: "DuckStation".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "-batch -fullscreen \"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["ps1".to_owned()],
            supported_extensions: vec!["m3u", "chd", "cue", "pbp", "iso"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "rpcs3".to_owned(),
            name: "RPCS3".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "--no-gui \"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["ps3".to_owned()],
            supported_extensions: vec!["bin", "iso", "pkg"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "cemu".to_owned(),
            name: "Cemu".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "-f -g \"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["wiiu".to_owned()],
            supported_extensions: vec!["wua", "wux", "wud", "rpx"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "ppsspp".to_owned(),
            name: "PPSSPP".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "--fullscreen \"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["psp".to_owned()],
            supported_extensions: vec!["iso", "cso", "chd", "pbp"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "mame".to_owned(),
            name: "MAME".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "\"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["arcade".to_owned()],
            supported_extensions: vec!["zip", "7z", "chd"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "ryujinx".to_owned(),
            name: "Ryujinx / Eden".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "\"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["switch".to_owned()],
            supported_extensions: vec!["nsp", "xci", "nro"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "flycast".to_owned(),
            name: "Flycast".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "\"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["dreamcast".to_owned()],
            supported_extensions: vec!["chd", "gdi", "cdi", "cue", "m3u"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
        EmulatorProfile {
            id: "melonds".to_owned(),
            name: "melonDS".to_owned(),
            kind: EmulatorKind::Standalone,
            executable_path: None,
            default_args: "-f \"{rom}\"".to_owned(),
            core_name: None,
            supported_platforms: vec!["nds".to_owned()],
            supported_extensions: vec!["nds", "zip", "7z"]
                .into_iter()
                .map(str::to_owned)
                .collect(),
            built_in: true,
        },
    ]
}

/// Recommended RetroArch libretro core stem per built-in platform ID.
pub fn recommended_retroarch_core(platform_id: &str) -> Option<&'static str> {
    match platform_id {
        "nes" => Some("mesen_libretro"),
        "snes" => Some("snes9x_libretro"),
        "n64" => Some("mupen64plus_next_libretro"),
        "gba" => Some("mgba_libretro"),
        "nds" => Some("melondsds_libretro"),
        "genesis" => Some("genesis_plus_gx_libretro"),
        "dreamcast" => Some("flycast_libretro"),
        "ps1" => Some("beetle_psx_hw_libretro"),
        "psp" => Some("ppsspp_libretro"),
        "arcade" => Some("fbneo_libretro"),
        _ => None,
    }
}

/// Discovers installed RetroArch core filenames inside `<retroarch_dir>/cores/`.
pub fn discover_retroarch_cores(retroarch_dir: &Path) -> Vec<String> {
    let cores_dir = retroarch_dir.join("cores");
    let Ok(entries) = fs::read_dir(&cores_dir) else {
        return Vec::new();
    };
    let mut cores = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase());
        if matches!(ext.as_deref(), Some("dll" | "so" | "dylib")) {
            if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                cores.push(stem.to_owned());
            }
        }
    }
    cores.sort();
    cores
}

/// Expands an emulator profile's argument template (`{rom}`, `{core}`) into safe argv tokens.
pub fn build_emulator_args(
    profile: &EmulatorProfile,
    rom_path: &str,
    core_override: Option<&str>,
) -> Vec<String> {
    let core = core_override
        .or(profile.core_name.as_deref())
        .unwrap_or_default();
    let template_tokens = split_shell_args(&profile.default_args);
    if template_tokens.is_empty() {
        return vec![rom_path.to_owned()];
    }
    template_tokens
        .into_iter()
        .map(|tok| tok.replace("{rom}", rom_path).replace("{core}", core))
        .collect()
}
