mod config;
mod guard;
mod history;
mod installed;
mod schedule;
mod watcher;

use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

fn show_main(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .manage(Mutex::new(guard::Grants::load()))
        .manage(watcher::PendingLock::default())
        .invoke_handler(tauri::generate_handler![
            config::get_config,
            config::save_config,
            history::get_history,
            watcher::list_apps,
            watcher::grant_unlock,
            watcher::lock_now,
            watcher::claim_reward,
            watcher::pending_lock,
            watcher::dismiss_overlay
        ])
        .setup(|app| {
            // launch at login so the watcher is always running
            let _ = app.autolaunch().enable();

            // system tray: open / quit; left-click opens the window
            let open = MenuItem::with_id(app, "open", "Open LockIn", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("LockIn")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, .. } = event {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;

            watcher::spawn_watcher(app.handle());
            Ok(())
        })
        // closing the window hides to tray; the watcher keeps running
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
