// Enumerate installed desktop apps from Start Menu shortcuts, so a user can lock
// an app that isn't running right now. Matches the watcher's exe-name matching.
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

fn start_menu_dirs() -> Vec<PathBuf> {
    let mut v = Vec::new();
    if let Ok(pd) = std::env::var("ProgramData") {
        v.push(PathBuf::from(pd).join("Microsoft\\Windows\\Start Menu\\Programs"));
    }
    if let Ok(ad) = std::env::var("APPDATA") {
        v.push(PathBuf::from(ad).join("Microsoft\\Windows\\Start Menu\\Programs"));
    }
    v
}

// Shortcut targets that aren't apps the user means to lock.
const JUNK: &[&str] = &[
    "unins", "setup", "uninstall", "install", "update", "crashpad", "helper",
    "report", "readme", "license", "repair", "modify", "node.exe", "python.exe",
    "cmd.exe", "powershell", "wscript", "regedit", "msiexec", "appcert",
    "appverif", "rundll32", "control.exe",
];

fn resolve_exe(path: &Path) -> Option<String> {
    let lnk = parselnk::Lnk::try_from(path).ok()?;
    let target: PathBuf = lnk
        .link_info
        .local_base_path
        .map(PathBuf::from)
        .or(lnk.string_data.relative_path)?;
    let name = target.file_name()?.to_str()?.to_string();
    let lc = name.to_lowercase();
    if !lc.ends_with(".exe") || JUNK.iter().any(|j| lc.contains(j)) {
        return None;
    }
    Some(name)
}

fn collect(dir: &Path, out: &mut BTreeMap<String, (String, String)>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for e in entries.flatten() {
        let p = e.path();
        if p.is_dir() {
            collect(&p, out);
            continue;
        }
        if p.extension().and_then(|x| x.to_str()).map(|x| x.to_lowercase()) != Some("lnk".into()) {
            continue;
        }
        if let Some(exe) = resolve_exe(&p) {
            let name = p
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or(&exe)
                .to_string();
            out.entry(exe.to_lowercase()).or_insert((name, exe));
        }
    }
}

/// (display name, exe basename) for installed apps, deduped by exe.
pub fn list_installed() -> Vec<(String, String)> {
    let mut out: BTreeMap<String, (String, String)> = BTreeMap::new();
    for dir in start_menu_dirs() {
        collect(&dir, &mut out);
    }
    out.into_values().collect()
}

#[cfg(test)]
mod tests {
    #[test]
    fn resolves_real_start_menu_apps() {
        // On a Windows dev box the Start Menu has apps; proves the .lnk parse works.
        let apps = super::list_installed();
        assert!(!apps.is_empty(), "expected Start Menu apps, got none");
        assert!(apps.iter().all(|(_, exe)| exe.to_lowercase().ends_with(".exe")));
    }
}
