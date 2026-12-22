use crate::config::{AppLock, Config};
use crate::schedule::{active_range, is_blocked};
use chrono::{DateTime, Duration, Local, Timelike};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Temporary unlock grants: appId -> time the grant expires (end of today's window).
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct Grants {
    until: HashMap<String, DateTime<Local>>,
}

fn window_end_today(now: DateTime<Local>, end: &str) -> Option<DateTime<Local>> {
    let (h, m) = end.split_once(':')?;
    let h: u32 = h.parse().ok()?;
    let m: u32 = m.parse().ok()?;
    now.with_hour(h)?
        .with_minute(m)?
        .with_second(0)?
        .with_nanosecond(0)
}

impl Grants {
    /// Grant access to `app` until the end of the blocked window active at `now`.
    pub fn grant(&mut self, app: &AppLock, now: DateTime<Local>) {
        if let Some(r) = active_range(app, now) {
            if let Some(end) = window_end_today(now, &r.end) {
                self.until.insert(app.id.clone(), end);
            }
        }
    }

    /// Grant access for a fixed number of minutes from `now` (streak reward / early release).
    pub fn grant_for(&mut self, id: &str, now: DateTime<Local>, minutes: i64) {
        self.until.insert(id.to_string(), now + Duration::minutes(minutes));
    }

    pub fn is_granted(&self, id: &str, now: DateTime<Local>) -> bool {
        self.until.get(id).map(|t| now < *t).unwrap_or(false)
    }

    /// Drop any grant for `id` (force the app to re-lock).
    pub fn revoke(&mut self, id: &str) {
        self.until.remove(id);
    }

    pub fn grants_path() -> PathBuf {
        let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".into());
        PathBuf::from(base).join("LockIn").join("grants.json")
    }

    pub fn load() -> Self {
        Self::load_at(&Self::grants_path())
    }

    pub fn load_at(path: &Path) -> Self {
        std::fs::read_to_string(path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default()
    }

    pub fn save(&self) -> Result<(), String> {
        self.save_at(&Self::grants_path())
    }

    pub fn save_at(&self, path: &Path) -> Result<(), String> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let json = serde_json::to_string_pretty(self).map_err(|e| e.to_string())?;
        std::fs::write(path, json).map_err(|e| e.to_string())
    }
}

/// Running process names (matched case-insensitively against locked exes) that
/// should be terminated right now: blocked window active and no current grant.
pub fn apps_to_kill(
    cfg: &Config,
    running: &[String],
    grants: &Grants,
    now: DateTime<Local>,
) -> Vec<String> {
    let mut out = Vec::new();
    for app in &cfg.apps {
        if is_blocked(app, now) && !grants.is_granted(&app.id, now) {
            let exe_lc = app.exe.to_lowercase();
            for name in running {
                if name.to_lowercase() == exe_lc {
                    out.push(name.clone());
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{AppLock, BlockedRange, Config, Unlock};
    use chrono::{Local, TimeZone};

    fn cfg() -> Config {
        Config {
            version: 1,
            onboarded: true,
            unlock: Unlock::default(),
            apps: vec![AppLock {
                id: "valorant".into(),
                name: "Valorant".into(),
                exe: "VALORANT-Win64-Shipping.exe".into(),
                reason: "work".into(),
                blocked: vec![BlockedRange {
                    days: vec!["Mon".into(), "Tue".into(), "Wed".into(), "Thu".into(), "Fri".into()],
                    start: "00:00".into(),
                    end: "15:00".into(),
                }],
            }],
            started: None,
        }
    }

    fn mon(h: u32, m: u32) -> chrono::DateTime<Local> {
        Local.with_ymd_and_hms(2026, 12, 21, h, m, 0).unwrap() // Monday
    }

    #[test]
    fn matches_exe_case_insensitively() {
        let running = vec!["valorant-win64-shipping.exe".to_string(), "chrome.exe".to_string()];
        let kill = apps_to_kill(&cfg(), &running, &Grants::default(), mon(14, 0));
        assert_eq!(kill, vec!["valorant-win64-shipping.exe".to_string()]);
    }

    #[test]
    fn granted_app_not_killed() {
        let mut g = Grants::default();
        g.grant(&cfg().apps[0], mon(14, 0));
        let running = vec!["valorant-win64-shipping.exe".to_string()];
        let kill = apps_to_kill(&cfg(), &running, &g, mon(14, 1));
        assert!(kill.is_empty());
    }

    #[test]
    fn grant_expires_at_window_end() {
        let mut g = Grants::default();
        g.grant(&cfg().apps[0], mon(14, 0));
        assert!(g.is_granted("valorant", mon(14, 30)));
        assert!(!g.is_granted("valorant", mon(15, 0)));
    }

    #[test]
    fn not_blocked_app_ignored() {
        let sat = Local.with_ymd_and_hms(2026, 12, 19, 10, 0, 0).unwrap(); // Saturday
        let running = vec!["valorant-win64-shipping.exe".to_string()];
        let kill = apps_to_kill(&cfg(), &running, &Grants::default(), sat);
        assert!(kill.is_empty());
    }

    #[test]
    fn revoke_removes_grant() {
        let mut g = Grants::default();
        g.grant(&cfg().apps[0], mon(14, 0));
        assert!(g.is_granted("valorant", mon(14, 30)));
        g.revoke("valorant");
        assert!(!g.is_granted("valorant", mon(14, 30)));
    }

    #[test]
    fn grants_persist_roundtrip() {
        let p = std::env::temp_dir().join(format!("lockin-grants-{}.json", std::process::id()));
        let mut g = Grants::default();
        g.grant(&cfg().apps[0], mon(14, 0));
        g.save_at(&p).unwrap();
        let loaded = Grants::load_at(&p);
        assert!(loaded.is_granted("valorant", mon(14, 30)));
        let _ = std::fs::remove_file(&p);
    }
}
