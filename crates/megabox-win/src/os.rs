//! Unified OS adapter facade switching between native Win32 (`os_windows`) and `devbox` stubs.

use serde::{Deserialize, Serialize};
use specta::Type;

#[cfg(windows)]
pub(crate) use crate::os_windows as platform;

#[cfg(not(windows))]
pub(crate) use crate::os_stub as platform;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct MonitorInfo {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub primary: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type)]
pub struct VolumeState {
    pub level: f32,
    pub muted: bool,
    pub supported: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum PowerAction {
    Sleep,
    Restart,
    Shutdown,
    ExitApp,
}
