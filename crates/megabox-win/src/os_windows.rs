//! Native Windows OS adapters: WASAPI master volume, Power Menu, HKCU startup registry,
//! Steam `Running` registry tracking, and install-dir process monitoring.
//!
//! `#[allow(unsafe_code)]` is strictly scoped to this Win32 FFI boundary module (ADR-0002).

#![allow(unsafe_code)]

use crate::os::{PowerAction, VolumeState};
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use windows::core::{PCWSTR, PWSTR};
use windows::Win32::Foundation::{CloseHandle, MAX_PATH};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::Power::SetSuspendState;
use windows::Win32::System::Registry::{
    RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
    HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_SET_VALUE, REG_DWORD, REG_SZ,
    REG_VALUE_TYPE,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

fn to_wide(s: &str) -> Vec<u16> {
    OsStr::new(s)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

pub fn get_master_volume() -> VolumeState {
    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let res = (|| -> windows::core::Result<VolumeState> {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
            let endpoint: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None)?;
            let level = endpoint.GetMasterVolumeLevelScalar()?;
            let muted = endpoint.GetMute()?.as_bool();
            Ok(VolumeState {
                level: level.clamp(0.0, 1.0),
                muted,
                supported: true,
            })
        })();
        if com_ok {
            CoUninitialize();
        }
        res.unwrap_or(VolumeState {
            level: 1.0,
            muted: false,
            supported: false,
        })
    }
}

pub fn set_master_volume(level: f32, muted: bool) -> Result<VolumeState, String> {
    let clamped = level.clamp(0.0, 1.0);
    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let res = (|| -> windows::core::Result<()> {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
            let endpoint: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None)?;
            endpoint.SetMasterVolumeLevelScalar(clamped, std::ptr::null())?;
            endpoint.SetMute(muted, std::ptr::null())?;
            Ok(())
        })();
        if com_ok {
            CoUninitialize();
        }
        res.map_err(|e| e.to_string())?;
        Ok(VolumeState {
            level: clamped,
            muted,
            supported: true,
        })
    }
}

/// Configures `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\MegaBox` (user-scoped, safe).
pub fn set_launch_on_startup(enabled: bool, exe_path: &Path) -> Result<(), String> {
    let subkey = to_wide(r"Software\Microsoft\Windows\CurrentVersion\Run");
    let value_name = to_wide("MegaBox");
    unsafe {
        let mut hkey = HKEY::default();
        let status = RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_SET_VALUE,
            &mut hkey,
        );
        if status.is_err() {
            return Err(format!("RegOpenKeyExW failed: {status:?}"));
        }
        let op = if enabled {
            let quoted = format!("\"{}\"", exe_path.to_string_lossy());
            let wide_val = to_wide(&quoted);
            let bytes = std::slice::from_raw_parts(
                wide_val.as_ptr().cast::<u8>(),
                wide_val.len() * std::mem::size_of::<u16>(),
            );
            RegSetValueExW(hkey, PCWSTR(value_name.as_ptr()), 0, REG_SZ, Some(bytes))
        } else {
            let _ = RegDeleteValueW(hkey, PCWSTR(value_name.as_ptr()));
            windows::Win32::Foundation::ERROR_SUCCESS
        };
        let _ = RegCloseKey(hkey);
        if op.is_err() {
            Err(format!("registry update failed: {op:?}"))
        } else {
            Ok(())
        }
    }
}

/// Reads `HKCU\Software\Valve\Steam\Apps\<appid>\Running` (DWORD `1` = running, `0` = stopped).
pub fn is_steam_app_running(app_id: &str) -> Option<bool> {
    let subkey = to_wide(&format!(r"Software\Valve\Steam\Apps\{app_id}"));
    let value_name = to_wide("Running");
    unsafe {
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_READ,
            &mut hkey,
        )
        .is_err()
        {
            return None;
        }
        let mut data: u32 = 0;
        let mut data_len = std::mem::size_of::<u32>() as u32;
        let mut kind = REG_VALUE_TYPE::default();
        let status = RegQueryValueExW(
            hkey,
            PCWSTR(value_name.as_ptr()),
            None,
            Some(&mut kind),
            Some((&mut data as *mut u32).cast::<u8>()),
            Some(&mut data_len),
        );
        let _ = RegCloseKey(hkey);
        if status.is_ok() && kind == REG_DWORD {
            Some(data != 0)
        } else {
            None
        }
    }
}

/// Checks whether any active Windows process image resides inside `install_dir` (or matches `exe_hint`).
pub fn any_process_running_in_dir(install_dir: &str, exe_hint: Option<&str>) -> bool {
    let norm_dir = install_dir.trim().to_ascii_lowercase().replace('/', "\\");
    let norm_hint = exe_hint
        .and_then(|h| Path::new(h).file_name())
        .map(|n| n.to_string_lossy().to_ascii_lowercase());

    unsafe {
        let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return false;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut found = false;
        if Process32FirstW(snapshot, &mut entry).is_ok() {
            loop {
                let exe_name_len = entry
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szExeFile.len());
                let exe_name =
                    String::from_utf16_lossy(&entry.szExeFile[..exe_name_len]).to_ascii_lowercase();

                if let Some(ref hint) = norm_hint {
                    if &exe_name == hint {
                        found = true;
                        break;
                    }
                }
                if !norm_dir.is_empty() {
                    if let Ok(proc_handle) = OpenProcess(
                        PROCESS_QUERY_LIMITED_INFORMATION,
                        false,
                        entry.th32ProcessID,
                    ) {
                        let mut buf = vec![0u16; MAX_PATH as usize * 4];
                        let mut len = buf.len() as u32;
                        let ok = QueryFullProcessImageNameW(
                            proc_handle,
                            PROCESS_NAME_FORMAT(0),
                            PWSTR(buf.as_mut_ptr()),
                            &mut len,
                        )
                        .is_ok();
                        let _ = CloseHandle(proc_handle);
                        if ok {
                            let full =
                                String::from_utf16_lossy(&buf[..len as usize]).to_ascii_lowercase();
                            if full.starts_with(&norm_dir) {
                                found = true;
                                break;
                            }
                        }
                    }
                }
                if Process32NextW(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snapshot);
        found
    }
}

/// Launches a URI (`steam://`, `com.epicgames.launcher://`, `shell:AppsFolder\...`) via `ShellExecuteW`.
pub fn open_shell_uri(uri: &str) -> Result<(), String> {
    let verb = to_wide("open");
    let target = to_wide(uri);
    unsafe {
        let res = ShellExecuteW(
            None,
            PCWSTR(verb.as_ptr()),
            PCWSTR(target.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        );
        if (res.0 as isize) <= 32 {
            Err(format!("ShellExecuteW failed with code {}", res.0 as isize))
        } else {
            Ok(())
        }
    }
}

/// Executes a confirmed Windows power action.
pub fn execute_power_action(action: PowerAction) -> Result<(), String> {
    match action {
        PowerAction::Sleep => unsafe {
            if SetSuspendState(false, false, false).as_bool() {
                Ok(())
            } else {
                Err("SetSuspendState failed".to_owned())
            }
        },
        PowerAction::Restart => std::process::Command::new("shutdown")
            .args(["/r", "/t", "0"])
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string()),
        PowerAction::Shutdown => std::process::Command::new("shutdown")
            .args(["/s", "/t", "0"])
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string()),
        PowerAction::ExitApp => Ok(()),
    }
}

fn read_registry_string(root: HKEY, subkey: &str, value_name: &str) -> Option<String> {
    let wide_subkey = to_wide(subkey);
    let wide_val = to_wide(value_name);
    unsafe {
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(root, PCWSTR(wide_subkey.as_ptr()), 0, KEY_READ, &mut hkey).is_err() {
            return None;
        }
        let mut byte_len: u32 = 0;
        let mut kind = REG_VALUE_TYPE::default();
        let probe = RegQueryValueExW(
            hkey,
            PCWSTR(wide_val.as_ptr()),
            None,
            Some(&mut kind),
            None,
            Some(&mut byte_len),
        );
        if probe.is_err() || kind != REG_SZ || byte_len < 2 {
            let _ = RegCloseKey(hkey);
            return None;
        }
        let word_len = (byte_len as usize).div_ceil(2);
        let mut buf = vec![0u16; word_len];
        let mut actual_len = byte_len;
        let status = RegQueryValueExW(
            hkey,
            PCWSTR(wide_val.as_ptr()),
            None,
            Some(&mut kind),
            Some(buf.as_mut_ptr().cast::<u8>()),
            Some(&mut actual_len),
        );
        let _ = RegCloseKey(hkey);
        if status.is_err() {
            return None;
        }
        let nul_pos = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let raw = String::from_utf16_lossy(&buf[..nul_pos]).trim().to_owned();
        if raw.is_empty() {
            None
        } else {
            Some(raw.replace('/', "\\"))
        }
    }
}

/// Detects the user's real Steam install directory from Windows Registry (`HKCU` / `HKLM`).
pub fn detect_steam_path_from_registry() -> Option<String> {
    let candidates = [
        (HKEY_CURRENT_USER, r"Software\Valve\Steam", "SteamPath"),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Valve\Steam",
            "InstallPath",
        ),
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\Valve\Steam", "InstallPath"),
    ];
    for (root, subkey, val) in candidates {
        if let Some(found) = read_registry_string(root, subkey, val) {
            if Path::new(&found).is_dir() {
                return Some(found);
            }
        }
    }
    None
}

/// Opens a native Windows file/folder dialog (`IFileOpenDialog` via `rfd`) for adding custom games or artwork.
pub fn pick_file_dialog(kind: &str) -> Option<String> {
    let picked = match kind {
        "folder" => rfd::FileDialog::new()
            .set_title("Select Folder")
            .pick_folder(),
        "executable" => rfd::FileDialog::new()
            .set_title("Select Game Executable or Shortcut")
            .add_filter(
                "Games & Executables",
                &["exe", "lnk", "bat", "cmd", "url", "ps1"],
            )
            .add_filter("All Files", &["*"])
            .pick_file(),
        "image" => rfd::FileDialog::new()
            .set_title("Select Game Artwork Image")
            .add_filter("Images", &["png", "jpg", "jpeg", "webp", "gif", "bmp"])
            .pick_file(),
        "rom" => rfd::FileDialog::new()
            .set_title("Select ROM or Disc Image")
            .add_filter(
                "ROMs & Discs",
                &[
                    "iso", "chd", "cue", "m3u", "rvz", "wbfs", "nsp", "xci", "sfc", "smc", "nes",
                    "gba", "nds", "n64", "z64", "bin", "zip", "7z", "cso", "pbp",
                ],
            )
            .add_filter("All Files", &["*"])
            .pick_file(),
        _ => rfd::FileDialog::new().pick_file(),
    };
    picked.map(|p| p.to_string_lossy().into_owned())
}
