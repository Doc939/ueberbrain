//! Live-Aktualisierung: meldet der Oberfläche, wenn eine KI (oder ein anderes Programm) Vault-Dateien ändert.
//! Ereignis „vault-changed“ mit den geänderten Pfaden (relativ, „/“ als Trenner; leer = unbekannt, alles neu laden).
use notify::{EventKind, RecursiveMode, Watcher};
use std::collections::BTreeSet;
use std::path::Path;
use std::sync::mpsc::{channel, RecvTimeoutError};
use std::time::{Duration, Instant};
use tauri::Emitter;

const QUIET: Duration = Duration::from_millis(400); // so lange Ruhe, dann melden
const MAX_WAIT: Duration = Duration::from_secs(2); // bei Dauerschreiben spätestens melden
const SKIP: &[&str] = &["node_modules", "target", "dist", "venv", "__pycache__"];

/// Nur Notizen und Ordos Daten; versteckte Ordner (.git, .obsidian …) und Bau-Ordner zählen nicht.
fn relevant(root: &Path, p: &Path) -> Option<String> {
    let rel = p.strip_prefix(root).ok()?;
    let ext = rel.extension()?.to_str()?;
    if !ext.eq_ignore_ascii_case("md") && !ext.eq_ignore_ascii_case("json") {
        return None;
    }
    let parts: Vec<String> = rel.components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
    if parts.iter().any(|s| s.starts_with('.') || SKIP.contains(&s.as_str())) {
        return None;
    }
    Some(parts.join("/"))
}

/// Beobachtet `root`, bis `stop` wahr wird. `emit` bekommt die gesammelten Pfade.
fn watch(root: &Path, mut emit: impl FnMut(Vec<String>), mut stop: impl FnMut() -> bool) -> Result<(), String> {
    let (tx, rx) = channel();
    let mut w = notify::recommended_watcher(tx).map_err(|e| e.to_string())?;
    w.watch(root, RecursiveMode::Recursive).map_err(|e| e.to_string())?;
    let (mut paths, mut all) = (BTreeSet::new(), false);
    let (mut first, mut last): (Option<Instant>, Instant) = (None, Instant::now());
    let mut checked = Instant::now();
    loop {
        match rx.recv_timeout(Duration::from_millis(200)) {
            Ok(Ok(ev)) => {
                let before = paths.len();
                let mut hit = false;
                if ev.need_rescan() {
                    all = true;
                    hit = true;
                } else if !matches!(ev.kind, EventKind::Access(_)) {
                    for p in ev.paths.iter().filter_map(|p| relevant(root, p)) {
                        paths.insert(p);
                        hit = true;
                    }
                }
                if hit || paths.len() > before {
                    last = Instant::now();
                    first.get_or_insert(last);
                }
            }
            Ok(Err(e)) => return Err(e.to_string()),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return Err("Beobachter beendet".into()),
        }
        if first.is_some_and(|f| last.elapsed() >= QUIET || f.elapsed() >= MAX_WAIT) {
            emit(if all { vec![] } else { paths.iter().cloned().collect() });
            paths.clear();
            all = false;
            first = None;
        }
        if checked.elapsed() >= Duration::from_secs(3) {
            checked = Instant::now();
            if stop() {
                return Ok(());
            }
        }
    }
}

/// Läuft im Hintergrund, folgt einem Wechsel des Vaults und startet nach Fehlern neu.
pub fn start(app: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        if let Ok(root) = crate::vault_root() {
            let r = watch(
                &root,
                |p| {
                    let _ = app.emit("vault-changed", p);
                },
                || crate::vault_root().map(|r| r != root).unwrap_or(true),
            );
            if let Err(e) = r {
                crate::app_log(&format!("Live-Aktualisierung unterbrochen: {e}"));
            }
        }
        std::thread::sleep(Duration::from_secs(5));
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn nur_notizen_zaehlen() {
        let r = Path::new("/v");
        assert_eq!(relevant(r, Path::new("/v/Projects/A/TASKS.md")).as_deref(), Some("Projects/A/TASKS.md"));
        assert_eq!(relevant(r, Path::new("/v/Hub/SYNC-PROBLEM.json")).as_deref(), Some("Hub/SYNC-PROBLEM.json"));
        for p in ["/v/.git/x.md", "/v/a/node_modules/b/README.md", "/v/bild.png", "/v/a.ueberbrain-tmp", "/x/a.md"] {
            assert!(relevant(r, Path::new(p)).is_none(), "{p}");
        }
    }

    #[test]
    fn meldet_fremde_aenderung_gebuendelt() {
        let dir = std::env::temp_dir().join("ueberbrain-watch-test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("Projects/A")).unwrap();
        let dir = crate::plain(dir.canonicalize().unwrap());
        let d2 = dir.clone();
        let t = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(700));
            for i in 0..5 {
                fs::write(d2.join("Projects/A/TASKS.md"), format!("- [ ] {i}\n")).unwrap();
            }
            fs::write(d2.join("bild.png"), "x").unwrap();
        });
        let got = std::cell::RefCell::new(Vec::new());
        let start = Instant::now();
        watch(&dir, |p| got.borrow_mut().push(p), || !got.borrow().is_empty() || start.elapsed().as_secs() > 9).unwrap();
        t.join().unwrap();
        let got = got.into_inner();
        assert!(!got.is_empty(), "keine Meldung");
        assert!(got.len() <= 2, "nicht gebündelt: {got:?}");
        assert!(got.iter().flatten().all(|p| p == "Projects/A/TASKS.md"), "{got:?}");
    }
}
