use crate::config;
use crate::guard::{apps_to_kill, Grants};
use chrono::Local;
use serde::Serialize;
use std::sync::Mutex;
use std::time::Duration;
use sysinfo::{ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Serialize)]
pub struct ProcessInfo {
    pub name: String,
    pub exe: String,
}

/// Unique running process names, for the onboarding app picker.
#[tauri::command]
pub fn list_running_processes() -> Vec<ProcessInfo> {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let mut seen = std::collections::BTreeSet::new();
    let mut out = Vec::new();
    for p in sys.processes().values() {
        let name = p.name().to_string_lossy().to_string();
        if name.is_empty() {
            continue;
        }
        if seen.insert(name.to_lowercase()) {
            out.push(ProcessInfo { exe: name.clone(), name });
        }
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

/// Grant access to a locked app after the user passes its wall.
#[tauri::command]
pub fn grant_unlock(app_id: String, grants: State<'_, Mutex<Grants>>) -> Result<(), String> {
    let cfg = config::load_config();
    let now = Local::now();
    let mut g = grants.lock().map_err(|e| e.to_string())?;
    if let Some(app) = cfg.apps.iter().find(|a| a.id == app_id) {
        g.grant(app, now);
    }
    g.save()
}

/// Force an app to re-lock now (drop its grant).
#[tauri::command]
pub fn lock_now(app_id: String, grants: State<'_, Mutex<Grants>>) -> Result<(), String> {
    let mut g = grants.lock().map_err(|e| e.to_string())?;
    g.revoke(&app_id);
    g.save()
}

/// Background loop: every ~2s, close any locked app running inside its blocked
/// window without a current grant, and notify the UI to show the unlock overlay.
pub fn spawn_watcher(app: &AppHandle) {
    let handle = app.clone();
    std::thread::spawn(move || {
        let mut sys = System::new();
        loop {
            std::thread::sleep(Duration::from_secs(2));
            sys.refresh_processes(ProcessesToUpdate::All, true);
            let cfg = config::load_config();
            if cfg.apps.is_empty() {
                continue;
            }
            let names: Vec<String> = sys
                .processes()
                .values()
                .map(|p| p.name().to_string_lossy().to_string())
                .collect();
            let now = Local::now();
            let kill = {
                let state: State<'_, Mutex<Grants>> = handle.state();
                let g = state.lock().unwrap();
                apps_to_kill(&cfg, &names, &g, now)
            };
            if kill.is_empty() {
                continue;
            }
            for p in sys.processes().values() {
                let pname = p.name().to_string_lossy();
                if kill.iter().any(|k| k.eq_ignore_ascii_case(&pname)) {
                    p.kill();
                }
            }
            // Notify the UI about the first triggered app (one overlay at a time).
            if let Some(app_cfg) = cfg
                .apps
                .iter()
                .find(|a| kill.iter().any(|k| k.eq_ignore_ascii_case(&a.exe)))
            {
                let _ = handle.emit("locked-app-triggered", &app_cfg.id);
            }
        }
    });
}
