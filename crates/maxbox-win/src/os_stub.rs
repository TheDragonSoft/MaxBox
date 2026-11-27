//! Non-Windows stub OS adapters allowing Linux `devbox` compilation & hermetic testing.

use crate::os::{PowerAction, VolumeState};
use std::path::Path;

pub fn get_master_volume() -> VolumeState {
    VolumeState {
        level: 0.75,
        muted: false,
        supported: false,
    }
}

pub fn set_master_volume(level: f32, muted: bool) -> Result<VolumeState, String> {
    Ok(VolumeState {
        level: level.clamp(0.0, 1.0),
        muted,
        supported: false,
    })
}

pub fn set_launch_on_startup(_enabled: bool, _exe_path: &Path) -> Result<(), String> {
    Ok(())
}

pub fn is_steam_app_running(_app_id: &str) -> Option<bool> {
    None
}

pub fn any_process_running_in_dir(_install_dir: &str, _exe_hint: Option<&str>) -> bool {
    false
}

pub fn open_shell_uri(uri: &str) -> Result<(), String> {
    let _ = uri;
    Ok(())
}

pub fn execute_power_action(_action: PowerAction) -> Result<(), String> {
    Ok(())
}

pub fn detect_steam_path_from_registry() -> Option<String> {
    None
}

pub fn pick_file_dialog(_kind: &str) -> Option<String> {
    None
}
