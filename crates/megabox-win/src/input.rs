//! Rust-native gamepad daemon (`gilrs` on Windows covering XInput, DualSense/DS4, Switch Pro,
//! DirectInput) with live glyph family detection, deadzone, accelerated hold-to-scroll,
//! right-stick 3D spin, pause-during-game toggle, and optional Guide-chord foreground refocus.

use serde::{Deserialize, Serialize};
use specta::Type;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use tauri::AppHandle;
use tauri_specta::Event;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum ControllerFamily {
    Xbox,
    PlayStation,
    Nintendo,
    KeyboardMouse,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum InputAction {
    Up,
    Down,
    Left,
    Right,
    Confirm,
    Back,
    ViewSwitch,
    Favorite,
    Menu,
    QuickAccess,
    PagePrev,
    PageNext,
    GuideChord,
}

/// Typed Tauri event emitted from the native Rust gamepad daemon to the 10-foot UI.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type, Event)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum GamepadEvent {
    Action {
        action: InputAction,
        family: ControllerFamily,
    },
    RightStick {
        dx: f32,
        dy: f32,
        family: ControllerFamily,
    },
    ControllerChanged {
        family: ControllerFamily,
        name: String,
    },
}

/// Classifies USB vendor ID and device name into Xbox, PlayStation, or Nintendo button glyphs.
#[cfg(any(windows, test))]
pub fn classify_controller_family(vendor_id: Option<u16>, name: &str) -> ControllerFamily {
    match vendor_id {
        Some(0x054C) => return ControllerFamily::PlayStation, // Sony
        Some(0x057E) => return ControllerFamily::Nintendo,    // Nintendo
        Some(0x045E) => return ControllerFamily::Xbox,        // Microsoft
        _ => {}
    }
    let lower = name.to_ascii_lowercase();
    if lower.contains("dualsense")
        || lower.contains("dualshock")
        || lower.contains("playstation")
        || lower.contains("ps4")
        || lower.contains("ps5")
        || lower.contains("sony")
    {
        ControllerFamily::PlayStation
    } else if lower.contains("nintendo")
        || lower.contains("switch")
        || lower.contains("pro controller")
        || lower.contains("joy-con")
    {
        ControllerFamily::Nintendo
    } else {
        ControllerFamily::Xbox
    }
}

/// Spawns the native Windows `gilrs` gamepad polling thread linked to `input_paused` & `guide_chord_enabled`.
#[cfg(windows)]
pub fn spawn_gamepad_daemon(
    app: AppHandle,
    input_paused: Arc<AtomicBool>,
    guide_chord_enabled: Arc<AtomicBool>,
) {
    use std::sync::atomic::Ordering;
    use std::time::{Duration, Instant};
    use tauri::Manager;

    const STICK_DEADZONE: f32 = 0.30;
    const RIGHT_STICK_DEADZONE: f32 = 0.18;
    const INITIAL_REPEAT_MS: u64 = 380;
    const FAST_REPEAT_MS: u64 = 65;

    let _ = std::thread::Builder::new()
        .name("megabox-gamepad".to_owned())
        .spawn(move || {
            let Ok(mut gilrs) = gilrs::Gilrs::new() else {
                return;
            };

            let mut held_dir: Option<InputAction> = None;
            let mut held_since = Instant::now();
            let mut last_repeat = Instant::now();
            let mut active_family = ControllerFamily::Xbox;
            let mut left_x = 0.0f32;
            let mut left_y = 0.0f32;
            let mut right_x = 0.0f32;
            let mut right_y = 0.0f32;

            loop {
                let paused = input_paused.load(Ordering::Relaxed);

                while let Some(ev) = gilrs.next_event() {
                    let gp = gilrs.gamepad(ev.id);
                    let family = classify_controller_family(gp.vendor_id(), gp.name());
                    if family != active_family {
                        active_family = family;
                        let _ = GamepadEvent::ControllerChanged {
                            family,
                            name: gp.name().to_owned(),
                        }
                        .emit(&app);
                    }

                    match ev.event {
                        gilrs::EventType::ButtonPressed(btn, _) => {
                            if btn == gilrs::Button::Mode
                                && guide_chord_enabled.load(Ordering::Relaxed)
                            {
                                if let Some(win) = app.get_webview_window("main") {
                                    let _ = win.unminimize();
                                    let _ = win.show();
                                    let _ = win.set_focus();
                                }
                                let _ = GamepadEvent::Action {
                                    action: InputAction::GuideChord,
                                    family,
                                }
                                .emit(&app);
                                continue;
                            }
                            if paused {
                                continue;
                            }
                            if let Some(action) = map_button(btn, family) {
                                if is_directional(action) {
                                    held_dir = Some(action);
                                    held_since = Instant::now();
                                    last_repeat = Instant::now();
                                }
                                let _ = GamepadEvent::Action { action, family }.emit(&app);
                            }
                        }
                        gilrs::EventType::ButtonReleased(btn, _) => {
                            if let Some(action) = map_button(btn, family) {
                                if held_dir == Some(action) {
                                    held_dir = None;
                                }
                            }
                        }
                        gilrs::EventType::AxisChanged(axis, val, _) => match axis {
                            gilrs::Axis::LeftStickX => left_x = val,
                            gilrs::Axis::LeftStickY => left_y = val,
                            gilrs::Axis::RightStickX => right_x = val,
                            gilrs::Axis::RightStickY => right_y = val,
                            _ => {}
                        },
                        _ => {}
                    }
                }

                if !paused {
                    let stick_dir = if left_x.abs() > left_y.abs() && left_x.abs() > STICK_DEADZONE
                    {
                        Some(if left_x > 0.0 {
                            InputAction::Right
                        } else {
                            InputAction::Left
                        })
                    } else if left_y.abs() > STICK_DEADZONE {
                        Some(if left_y > 0.0 {
                            InputAction::Up
                        } else {
                            InputAction::Down
                        })
                    } else {
                        None
                    };

                    if let Some(dir) = stick_dir {
                        if held_dir != Some(dir) {
                            held_dir = Some(dir);
                            held_since = Instant::now();
                            last_repeat = Instant::now();
                            let _ = GamepadEvent::Action {
                                action: dir,
                                family: active_family,
                            }
                            .emit(&app);
                        }
                    } else if matches!(
                        held_dir,
                        Some(
                            InputAction::Up
                                | InputAction::Down
                                | InputAction::Left
                                | InputAction::Right
                        )
                    ) && left_x.abs() < STICK_DEADZONE * 0.6
                        && left_y.abs() < STICK_DEADZONE * 0.6
                    {
                        let dpad_held = gilrs.gamepads().any(|(_, g)| {
                            g.is_pressed(gilrs::Button::DPadUp)
                                || g.is_pressed(gilrs::Button::DPadDown)
                                || g.is_pressed(gilrs::Button::DPadLeft)
                                || g.is_pressed(gilrs::Button::DPadRight)
                        });
                        if !dpad_held {
                            held_dir = None;
                        }
                    }

                    if let Some(dir) = held_dir {
                        let held_ms = held_since.elapsed().as_millis() as u64;
                        let interval = if held_ms > 900 {
                            FAST_REPEAT_MS
                        } else if held_ms > INITIAL_REPEAT_MS {
                            140
                        } else {
                            INITIAL_REPEAT_MS
                        };
                        if last_repeat.elapsed().as_millis() as u64 >= interval {
                            last_repeat = Instant::now();
                            let _ = GamepadEvent::Action {
                                action: dir,
                                family: active_family,
                            }
                            .emit(&app);
                        }
                    }

                    if right_x.abs() > RIGHT_STICK_DEADZONE || right_y.abs() > RIGHT_STICK_DEADZONE
                    {
                        let _ = GamepadEvent::RightStick {
                            dx: right_x,
                            dy: right_y,
                            family: active_family,
                        }
                        .emit(&app);
                    }
                }

                let sleep_ms = if paused { 100 } else { 16 };
                std::thread::sleep(Duration::from_millis(sleep_ms));
            }
        });
}

#[cfg(not(windows))]
pub fn spawn_gamepad_daemon(
    _app: AppHandle,
    _input_paused: Arc<AtomicBool>,
    _guide_chord_enabled: Arc<AtomicBool>,
) {
    // Non-Windows host builds rely on the WebView/browser keyboard & HTML5 Gamepad fallback.
}

#[cfg(windows)]
fn map_button(btn: gilrs::Button, family: ControllerFamily) -> Option<InputAction> {
    match btn {
        gilrs::Button::DPadUp => Some(InputAction::Up),
        gilrs::Button::DPadDown => Some(InputAction::Down),
        gilrs::Button::DPadLeft => Some(InputAction::Left),
        gilrs::Button::DPadRight => Some(InputAction::Right),
        gilrs::Button::South => Some(if family == ControllerFamily::Nintendo {
            InputAction::Back
        } else {
            InputAction::Confirm
        }),
        gilrs::Button::East => Some(if family == ControllerFamily::Nintendo {
            InputAction::Confirm
        } else {
            InputAction::Back
        }),
        gilrs::Button::North => Some(InputAction::ViewSwitch),
        gilrs::Button::West => Some(InputAction::Favorite),
        gilrs::Button::Start => Some(InputAction::Menu),
        gilrs::Button::Select => Some(InputAction::QuickAccess),
        gilrs::Button::LeftTrigger | gilrs::Button::LeftTrigger2 => Some(InputAction::PagePrev),
        gilrs::Button::RightTrigger | gilrs::Button::RightTrigger2 => Some(InputAction::PageNext),
        _ => None,
    }
}

#[cfg(windows)]
fn is_directional(action: InputAction) -> bool {
    matches!(
        action,
        InputAction::Up | InputAction::Down | InputAction::Left | InputAction::Right
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_xbox_playstation_and_nintendo_controllers() {
        assert_eq!(
            classify_controller_family(Some(0x054C), "Wireless Controller"),
            ControllerFamily::PlayStation
        );
        assert_eq!(
            classify_controller_family(Some(0x057E), "Pro Controller"),
            ControllerFamily::Nintendo
        );
        assert_eq!(
            classify_controller_family(Some(0x045E), "Controller (XBOX 360)"),
            ControllerFamily::Xbox
        );
        assert_eq!(
            classify_controller_family(None, "Sony DualSense Wireless"),
            ControllerFamily::PlayStation
        );
    }
}
