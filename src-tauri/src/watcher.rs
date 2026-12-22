use crate::config;
use crate::guard::{apps_to_kill, Grants};
use chrono::Local;
use serde::Serialize;
use std::sync::Mutex;
use std::time::Duration;
use sysinfo::{ProcessesToUpdate, System};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl,
    WebviewWindowBuilder,
};

#[derive(Serialize)]
pub struct ProcessInfo {
    pub name: String,
    pub exe: String,
}

/// App id of the lock that triggered the overlay, so the overlay window can paint
/// it on first mount (before the `lock-triggered` event lands).
#[derive(Default)]
pub struct PendingLock(pub Mutex<Option<String>>);

#[tauri::command]
pub fn pending_lock(state: State<'_, PendingLock>) -> Option<String> {
    state.0.lock().ok().and_then(|g| g.clone())
}

/// Apps the user can lock: installed apps (Start Menu shortcuts, friendly names)
/// merged with currently-running processes, deduped by exe.
#[tauri::command]
pub fn list_apps() -> Vec<ProcessInfo> {
    let mut seen = std::collections::BTreeSet::new();
    let mut out = Vec::new();
    for (name, exe) in crate::installed::list_installed() {
        if seen.insert(exe.to_lowercase()) {
            out.push(ProcessInfo { name, exe });
        }
    }
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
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

/// Grant access to a locked app after the user passes its wall. Records the unlock.
#[tauri::command]
pub fn grant_unlock(app_id: String, grants: State<'_, Mutex<Grants>>) -> Result<(), String> {
    let cfg = config::load_config();
    let now = Local::now();
    let mut g = grants.lock().map_err(|e| e.to_string())?;
    if let Some(app) = cfg.apps.iter().find(|a| a.id == app_id) {
        g.grant(app, now);
        crate::history::record(&app_id);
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

/// Streak reward: grant every locked app a fixed early-release window. Not an unlock,
/// so it never breaks the streak.
#[tauri::command]
pub fn claim_reward(minutes: i64, grants: State<'_, Mutex<Grants>>) -> Result<(), String> {
    let cfg = config::load_config();
    let now = Local::now();
    let mut g = grants.lock().map_err(|e| e.to_string())?;
    for app in &cfg.apps {
        g.grant_for(&app.id, now, minutes);
    }
    g.save()
}

/// Hide the drop-down overlay window.
#[tauri::command]
pub fn dismiss_overlay(app: AppHandle) {
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.hide();
    }
}

/// Show (creating if needed) the top-center, always-on-top drop-down window.
pub fn show_overlay(app: &AppHandle, app_id: &str) {
    if let Some(state) = app.try_state::<PendingLock>() {
        if let Ok(mut p) = state.0.lock() {
            *p = Some(app_id.to_string());
        }
    }
    let win = match app.get_webview_window("overlay") {
        Some(w) => w,
        None => match WebviewWindowBuilder::new(
            app,
            "overlay",
            WebviewUrl::App("index.html".into()),
        )
        .title("LockIn")
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .inner_size(800.0, 600.0)
        .visible(false)
        .build()
        {
            Ok(w) => w,
            Err(_) => return,
        },
    };
    // cover the primary monitor — a full-screen dimmed modal pull-down
    if let Ok(Some(mon)) = win.primary_monitor() {
        let sz = *mon.size();
        let _ = win.set_position(PhysicalPosition::new(0, 0));
        let _ = win.set_size(PhysicalSize::new(sz.width, sz.height));
    }
    let _ = win.show();
    let _ = win.set_focus();
    let _ = win.emit("lock-triggered", app_id);
}

/// Background loop: every ~2s, close any locked app running inside its blocked
/// window without a current grant, and drop the overlay down to challenge the user.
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
            // Drop the overlay for the first triggered app (one at a time).
            if let Some(app_cfg) = cfg
                .apps
                .iter()
                .find(|a| kill.iter().any(|k| k.eq_ignore_ascii_case(&a.exe)))
            {
                show_overlay(&handle, &app_cfg.id);
            }
        }
    });
}
