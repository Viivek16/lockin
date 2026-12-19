mod config;
mod guard;
mod schedule;
mod watcher;

use std::sync::Mutex;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(Mutex::new(guard::Grants::load()))
        .invoke_handler(tauri::generate_handler![
            config::get_config,
            config::save_config,
            watcher::list_running_processes,
            watcher::grant_unlock,
            watcher::lock_now
        ])
        .setup(|app| {
            watcher::spawn_watcher(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
