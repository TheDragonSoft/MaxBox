// Hide the Win32 console window in release builds so the 10-foot UI launches cleanly.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let data_dir = megabox_core::default_app_data_dir();
    println!(
        "MegaBox v{} ready | target={} | data_dir={}",
        env!("CARGO_PKG_VERSION"),
        megabox_core::target_platform_label(),
        data_dir.display()
    );
}
