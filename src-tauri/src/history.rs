use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnlockEvent {
    pub app_id: String,
    pub ts: i64, // epoch ms
}

/// `%APPDATA%\LockIn\history.json`
fn history_path() -> PathBuf {
    let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join("LockIn").join("history.json")
}

pub fn load() -> Vec<UnlockEvent> {
    std::fs::read_to_string(history_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save(events: &[UnlockEvent]) {
    let path = history_path();
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(json) = serde_json::to_string(events) {
        let _ = std::fs::write(path, json);
    }
}

/// Record a wall-solved unlock (not rewards — those don't break the streak).
pub fn record(app_id: &str) {
    let mut events = load();
    let ts = chrono::Local::now().timestamp_millis();
    events.push(UnlockEvent {
        app_id: app_id.to_string(),
        ts,
    });
    // keep it bounded — 500 most recent is plenty for streaks + reflection
    let len = events.len();
    if len > 500 {
        events.drain(0..len - 500);
    }
    save(&events);
}

#[tauri::command]
pub fn get_history() -> Vec<UnlockEvent> {
    load()
}
