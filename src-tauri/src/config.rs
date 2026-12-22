use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BlockedRange {
    pub days: Vec<String>, // "Mon".."Sun"
    pub start: String,     // "HH:MM"
    pub end: String,       // "HH:MM"
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AppLock {
    pub id: String,
    pub name: String,
    pub exe: String,
    pub reason: String,
    pub blocked: Vec<BlockedRange>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Unlock {
    pub wall: String, // password | riddle | trivia | math | minigame
    #[serde(default)]
    pub password_hash: Option<String>,
    #[serde(default)]
    pub math_difficulty: Option<String>,
}

impl Default for Unlock {
    fn default() -> Self {
        Unlock {
            wall: "password".into(),
            password_hash: None,
            math_difficulty: None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Config {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub onboarded: bool,
    #[serde(default)]
    pub unlock: Unlock,
    #[serde(default)]
    pub apps: Vec<AppLock>,
    /// epoch ms when tracking began (onboarding) — anchors the focus streak.
    #[serde(default)]
    pub started: Option<i64>,
}

fn default_version() -> u32 {
    1
}

impl Default for Config {
    fn default() -> Self {
        Config {
            version: 1,
            onboarded: false,
            unlock: Unlock::default(),
            apps: Vec::new(),
            started: None,
        }
    }
}

/// `%APPDATA%\LockIn\config.json`
pub fn config_path() -> PathBuf {
    let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join("LockIn").join("config.json")
}

/// Load from an explicit path; any error (missing / corrupt) → defaults.
pub fn load_config_at(path: &Path) -> Config {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

/// Save to an explicit path, creating the parent directory.
pub fn save_config_at(path: &Path, cfg: &Config) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    std::fs::write(path, json).map_err(|e| e.to_string())
}

pub fn load_config() -> Config {
    load_config_at(&config_path())
}

#[tauri::command]
pub fn get_config() -> Config {
    load_config()
}

#[tauri::command]
pub fn save_config(cfg: Config) -> Result<(), String> {
    save_config_at(&config_path(), &cfg)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    fn tmp(name: &str) -> std::path::PathBuf {
        env::temp_dir().join(format!("lockin-test-{}-{}.json", name, std::process::id()))
    }

    fn sample() -> Config {
        Config {
            version: 1,
            onboarded: true,
            unlock: Unlock {
                wall: "math".into(),
                password_hash: None,
                math_difficulty: Some("medium".into()),
            },
            apps: vec![AppLock {
                id: "valorant".into(),
                name: "Valorant".into(),
                exe: "VALORANT-Win64-Shipping.exe".into(),
                reason: "Finish work first.".into(),
                blocked: vec![BlockedRange {
                    days: vec!["Mon".into(), "Tue".into()],
                    start: "00:00".into(),
                    end: "15:00".into(),
                }],
            }],
            started: None,
        }
    }

    #[test]
    fn load_returns_default_when_missing() {
        let p = tmp("missing");
        let _ = std::fs::remove_file(&p);
        let cfg = load_config_at(&p);
        assert!(!cfg.onboarded);
        assert!(cfg.apps.is_empty());
    }

    #[test]
    fn save_then_load_roundtrips() {
        let p = tmp("roundtrip");
        let original = sample();
        save_config_at(&p, &original).unwrap();
        let loaded = load_config_at(&p);
        assert_eq!(original, loaded);
        let _ = std::fs::remove_file(&p);
    }

    #[test]
    fn load_returns_default_on_corrupt_json() {
        let p = tmp("corrupt");
        std::fs::write(&p, "{ not valid json").unwrap();
        let cfg = load_config_at(&p);
        assert!(!cfg.onboarded);
        assert!(cfg.apps.is_empty());
        let _ = std::fs::remove_file(&p);
    }
}
