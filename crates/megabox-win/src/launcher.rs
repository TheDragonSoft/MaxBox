//! Game launch lifecycle, video/3D suspend signaling, honest playtime tracking & auto-refocus.

use crate::ipc::AppState;
use crate::os::platform as os_platform;
use chrono::Utc;
use megabox_core::emulators::profiles::build_emulator_args;
use megabox_core::model::{EmulatorProfile, LaunchSource, LaunchTarget};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::path::Path;
use std::process::Command;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

const STOREFRONT_GRACE_SECS: u64 = 25;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, Event)]
pub struct SessionStateEvent {
    pub status: String, // "idle" | "running"
    pub game_id: Option<String>,
    pub target_id: Option<String>,
    pub tracked: bool,
    pub message: Option<String>,
}

/// Launches a game target, pauses UI rendering/input, tracks session duration honestly,
/// and restores MegaBox to the foreground on exit.
pub fn spawn_game_session(
    app: AppHandle,
    game_id: String,
    target: LaunchTarget,
    emulator: Option<EmulatorProfile>,
) -> Result<(), String> {
    if let Some(ref pre_cmd) = target.pre_launch_cmd {
        run_hook_command(pre_cmd);
    }

    let state = app.state::<AppState>();
    state.input_paused.store(true, Ordering::Relaxed);

    let _ = SessionStateEvent {
        status: "running".to_owned(),
        game_id: Some(game_id.clone()),
        target_id: Some(target.id.clone()),
        tracked: true,
        message: None,
    }
    .emit(&app);

    if let Some(win) = app.get_webview_window("main") {
        let _ = win.minimize();
    }

    let started_at = Utc::now().timestamp();
    let timer = Instant::now();

    tokio::task::spawn_blocking(move || {
        let (tracked, err_msg) = execute_and_wait(&target, emulator.as_ref());
        let ended_at = Utc::now().timestamp();
        let duration_secs = if tracked {
            Some(timer.elapsed().as_secs())
        } else {
            None
        };

        if let Ok(db) = app.state::<AppState>().db.lock() {
            let _ = db.record_play_session(
                &game_id,
                &target.id,
                started_at,
                Some(ended_at),
                duration_secs,
                tracked,
            );
        }

        if let Some(ref post_cmd) = target.post_exit_cmd {
            run_hook_command(post_cmd);
        }

        app.state::<AppState>()
            .input_paused
            .store(false, Ordering::Relaxed);

        if let Some(win) = app.get_webview_window("main") {
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
        }

        let _ = SessionStateEvent {
            status: "idle".to_owned(),
            game_id: Some(game_id),
            target_id: Some(target.id),
            tracked,
            message: err_msg,
        }
        .emit(&app);
    });

    Ok(())
}

fn execute_and_wait(
    target: &LaunchTarget,
    emulator: Option<&EmulatorProfile>,
) -> (bool, Option<String>) {
    match &target.source {
        LaunchSource::Standalone {
            exe_path,
            args,
            working_dir,
        } => {
            let mut cmd = Command::new(exe_path);
            cmd.args(args);
            if let Some(dir) = working_dir {
                cmd.current_dir(dir);
            } else if let Some(parent) = Path::new(exe_path).parent() {
                cmd.current_dir(parent);
            }
            match cmd.spawn() {
                Ok(mut child) => {
                    let _ = child.wait();
                    (true, None)
                }
                Err(e) => (false, Some(format!("Failed to launch executable: {e}"))),
            }
        }
        LaunchSource::Emulator {
            core_name,
            rom_path,
            ..
        } => {
            let Some(emu) = emulator else {
                return (false, Some("Emulator profile not found".to_owned()));
            };
            let Some(ref exe_path) = emu.executable_path else {
                return (
                    false,
                    Some(format!(
                        "Configure the executable path for {} in Settings first",
                        emu.name
                    )),
                );
            };
            let argv = build_emulator_args(emu, rom_path, core_name.as_deref());
            let mut cmd = Command::new(exe_path);
            cmd.args(&argv);
            if let Some(parent) = Path::new(exe_path).parent() {
                cmd.current_dir(parent);
            }
            match cmd.spawn() {
                Ok(mut child) => {
                    let _ = child.wait();
                    (true, None)
                }
                Err(e) => (false, Some(format!("Failed to launch {}: {e}", emu.name))),
            }
        }
        LaunchSource::Steam { app_id, .. } => {
            let uri = format!("steam://rungameid/{app_id}");
            if let Err(e) = os_platform::open_shell_uri(&uri) {
                return (false, Some(e));
            }
            wait_for_condition_transition(
                || os_platform::is_steam_app_running(app_id) == Some(true),
                Duration::from_secs(STOREFRONT_GRACE_SECS),
            )
        }
        LaunchSource::Epic {
            app_name,
            catalog_namespace,
            catalog_item_id,
            install_dir,
            executable,
        } => {
            let uri = match (catalog_namespace, catalog_item_id) {
                (Some(ns), Some(item)) => format!(
                    "com.epicgames.launcher://apps/{ns}%3A{item}%3A{app_name}?action=launch&silent=true"
                ),
                _ => format!("com.epicgames.launcher://apps/{app_name}?action=launch&silent=true"),
            };
            if let Err(e) = os_platform::open_shell_uri(&uri) {
                return (false, Some(e));
            }
            let dir = install_dir.as_deref().unwrap_or_default();
            wait_for_condition_transition(
                || os_platform::any_process_running_in_dir(dir, executable.as_deref()),
                Duration::from_secs(STOREFRONT_GRACE_SECS),
            )
        }
        LaunchSource::Gog {
            install_dir,
            executable,
            ..
        } => {
            if let (Some(dir), Some(exe)) = (install_dir, executable) {
                let full_exe = Path::new(dir).join(exe);
                if let Ok(mut child) = Command::new(&full_exe).current_dir(dir).spawn() {
                    let _ = child.wait();
                    return (true, None);
                }
            }
            (
                false,
                Some("GOG executable could not be launched directly".to_owned()),
            )
        }
        LaunchSource::Xbox {
            aumid,
            install_dir,
            executable,
        } => {
            let uri = format!("shell:AppsFolder\\{aumid}");
            if let Err(e) = os_platform::open_shell_uri(&uri) {
                return (false, Some(e));
            }
            let dir = install_dir.as_deref().unwrap_or_default();
            wait_for_condition_transition(
                || os_platform::any_process_running_in_dir(dir, executable.as_deref()),
                Duration::from_secs(STOREFRONT_GRACE_SECS),
            )
        }
    }
}

/// Waits up to `grace` for a launcher-handed-off game to enter the running state,
/// then polls until exit. Returns `(false, ...)` honestly if detection never triggered.
fn wait_for_condition_transition<F: Fn() -> bool>(
    is_running: F,
    grace: Duration,
) -> (bool, Option<String>) {
    let start = Instant::now();
    let mut detected = false;
    while start.elapsed() < grace {
        if is_running() {
            detected = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(750));
    }
    if !detected {
        return (
            false,
            Some("Session handed off to launcher; playtime tracking unavailable".to_owned()),
        );
    }
    while is_running() {
        std::thread::sleep(Duration::from_secs(1));
    }
    (true, None)
}

fn run_hook_command(cmd_line: &str) {
    let trimmed = cmd_line.trim();
    if trimmed.is_empty() {
        return;
    }
    #[cfg(windows)]
    {
        let _ = Command::new("cmd").args(["/C", trimmed]).status();
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("sh").args(["-c", trimmed]).status();
    }
}
