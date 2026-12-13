// Ordo Mobil: Link zur Handy-Version und Prüfung der Verbindung.
// Weg der Daten: Ordo schreibt in den Vault → automatischer Abgleich mit GitHub → Ordo Mobil liest GitHub (und umgekehrt).
use crate::{check, config_get, config_set, curl, no_window, open_in_browser, vault_root, Check, BROWSER_UA};
use serde::Serialize;
use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

/// So lange darf der letzte Abgleich mit GitHub her sein, bevor Ordo warnt.
const SYNC_MAX_MIN: u64 = 30;

#[derive(Serialize)]
pub struct MobilState {
    url: Option<String>,
    checks: Vec<Check>,
    ready: bool,
}

/// Nur vollständige https-Adressen ohne Zeichen, die eine Shell deuten könnte (Link wird an den Browser übergeben).
pub(crate) fn valid_url(u: &str) -> bool {
    u.starts_with("https://")
        && u.len() > 12
        && u.len() <= 200
        && !u.chars().any(|c| c.is_whitespace() || c.is_control() || matches!(c, '"' | '\'' | '&' | '|' | '^' | '<' | '>' | '`' | '\\' | '%'))
}

/// "https://github.com/a/b.git" oder "git@github.com:a/b.git" → "a/b"
pub(crate) fn github_repo(remote: &str) -> Option<String> {
    let (_, rest) = remote.trim().split_once("github.com")?;
    let r = rest.trim_start_matches([':', '/']).trim_end_matches('/').trim_end_matches(".git");
    let parts: Vec<&str> = r.split('/').collect();
    (parts.len() == 2 && parts.iter().all(|p| !p.is_empty()) && !r.contains(char::is_whitespace)).then(|| r.to_string())
}

pub(crate) fn ago_text(min: u64) -> String {
    match min {
        0..=1 => "gerade eben".into(),
        2..=59 => format!("vor {min} Min"),
        60..=2879 => format!("vor {} Std", min / 60),
        _ => format!("vor {} Tagen", min / 1440),
    }
}

fn git(root: &Path, args: &[&str]) -> Option<String> {
    let mut cmd = std::process::Command::new("git");
    cmd.arg("-C").arg(root).args(args);
    no_window(&mut cmd);
    let out = cmd.output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim().to_string())
}

fn secs(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn check_github(root: &Path) -> Check {
    const L: &str = "Vault bei GitHub";
    if !root.join(".git").exists() {
        return check(L, Some(false), "Der Vault ist noch nicht mit GitHub verbunden – Schritt 1");
    }
    match git(root, &["remote", "get-url", "origin"]).as_deref().and_then(github_repo) {
        Some(repo) => check(L, Some(true), repo),
        None => check(L, Some(false), "Kein GitHub-Repository verbunden – Schritt 1"),
    }
}

fn check_sync(root: &Path) -> Check {
    const L: &str = "Automatischer Abgleich";
    // FETCH_HEAD ändert sich bei jedem Holen von GitHub (git pull/fetch).
    let Some(last) = fs::metadata(root.join(".git").join("FETCH_HEAD")).and_then(|m| m.modified()).ok() else {
        return check(L, Some(false), "Noch nie mit GitHub abgeglichen – Schritt 2");
    };
    let min = secs(SystemTime::now()).saturating_sub(secs(last)) / 60;
    let changed = git(root, &["status", "--porcelain"]).map(|s| s.lines().count()).unwrap_or(0);
    let ahead: usize = git(root, &["rev-list", "--count", "@{u}..HEAD"]).and_then(|s| s.parse().ok()).unwrap_or(0);
    let mut hint = format!("zuletzt {}", ago_text(min));
    if changed > 0 {
        hint += &format!(" · {changed} Änderung{} warten auf den nächsten Abgleich", if changed == 1 { "" } else { "en" });
    } else if ahead > 0 {
        hint += " · Änderungen warten auf das Hochladen";
    }
    if min > SYNC_MAX_MIN {
        return check(L, Some(false), hint + " – läuft der automatische Abgleich? Schritt 2");
    }
    check(L, Some(true), hint)
}

fn check_site(url: Option<&str>) -> Check {
    const L: &str = "Ordo Mobil erreichbar";
    let Some(url) = url else {
        return check(L, Some(false), "Noch keine Adresse eingetragen – Schritt 4");
    };
    let raw = match curl(&["-o", "-", "-w", "\n%{http_code}", url], BROWSER_UA) {
        Ok(r) => r,
        Err(e) => return check(L, Some(false), format!("Keine Antwort ({e}) – Internet und Adresse prüfen")),
    };
    let s = String::from_utf8_lossy(&raw);
    let (body, code) = s.rsplit_once('\n').unwrap_or(("", &s));
    match code.trim() {
        "200" if body.contains("Ordo") => check(L, Some(true), "antwortet"),
        "200" => check(L, Some(false), "Die Seite antwortet, ist aber nicht Ordo Mobil – Adresse prüfen"),
        c => check(L, Some(false), format!("Die Seite meldet Fehler {c} – Schritt 3 prüfen")),
    }
}

/// Optional: Mitteilungen aufs Handy, wenn eine KI wartet (Absender liegt im Vault unter Setup/Ordo-Push).
fn check_push(root: &Path) -> Check {
    const L: &str = "Mitteilungen aufs Handy";
    if !root.join("Setup").join("Ordo-Push").is_dir() {
        return check(L, None, "optional – Schritt 6");
    }
    let phones = fs::read_to_string(root.join("Privat").join("Command-Center").join("push-abos.json"))
        .map(|s| s.matches("\"endpoint\"").count())
        .unwrap_or(0);
    let key = push_key_set();
    match (phones, key) {
        (0, _) => check(L, None, "Noch kein Handy angemeldet – in Ordo Mobil unter KI „Einschalten“"),
        (_, false) => check(L, Some(false), "Schlüssel fehlt auf diesem PC – siehe Setup/Ordo-Push/README.md"),
        (1, true) => check(L, Some(true), "1 Handy angemeldet"),
        (n, true) => check(L, Some(true), format!("{n} Handys angemeldet")),
    }
}

/// Ist der Schlüssel für Mitteilungen gesetzt? Nur das Vorhandensein, der Wert wird nicht gelesen oder ausgegeben.
/// Windows: auch die Benutzer-Variable in der Registry, falls Ordo vor dem Setzen gestartet wurde.
fn push_key_set() -> bool {
    if std::env::var_os("ORDO_VAPID_PRIVATE").is_some_and(|v| !v.is_empty()) {
        return true;
    }
    if !cfg!(windows) {
        return false;
    }
    let mut cmd = std::process::Command::new("reg");
    cmd.args(["query", "HKCU\\Environment", "/v", "ORDO_VAPID_PRIVATE"]);
    no_window(&mut cmd);
    cmd.stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
    cmd.status().is_ok_and(|s| s.success())
}

/// Adresse und Prüfung der ganzen Kette. Mitteilungen sind optional und zählen nicht für „verbunden“.
#[tauri::command(async)]
pub fn mobil_check() -> Result<MobilState, String> {
    let root = vault_root()?;
    let url = config_get("mobil").filter(|u| valid_url(u));
    let checks = vec![check_github(&root), check_sync(&root), check_site(url.as_deref()), check_push(&root)];
    let ready = checks.iter().take(3).all(|c| c.ok == Some(true));
    Ok(MobilState { url, checks, ready })
}

/// Nur die gespeicherte Adresse (schnell, ohne Netz).
#[tauri::command(async)]
pub fn mobil_url() -> Option<String> {
    config_get("mobil").filter(|u| valid_url(u))
}

#[tauri::command(async)]
pub fn mobil_save(url: String) -> Result<(), String> {
    let url = url.trim().trim_end_matches('/').to_string();
    if !url.is_empty() && !valid_url(&url) {
        return Err("Bitte die vollständige Adresse angeben, z. B. https://mein-ordo.vercel.app".into());
    }
    config_set("mobil", &url)
}

/// Öffnet nur die gespeicherte Adresse im Browser.
#[tauri::command(async)]
pub fn mobil_open() -> Result<(), String> {
    let url = mobil_url().ok_or("Noch keine Adresse eingetragen")?;
    open_in_browser(&url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn repo_from_remote() {
        assert_eq!(github_repo("https://github.com/Doc939/AI-Workspace.git").as_deref(), Some("Doc939/AI-Workspace"));
        assert_eq!(github_repo("git@github.com:alex/vault.git").as_deref(), Some("alex/vault"));
        assert_eq!(github_repo("https://github.com/alex/vault/").as_deref(), Some("alex/vault"));
        assert_eq!(github_repo("https://gitlab.com/alex/vault.git"), None);
        assert_eq!(github_repo("https://github.com/alex"), None);
    }

    #[test]
    fn url_rules() {
        assert!(valid_url("https://ai-workspace-command-center.vercel.app"));
        assert!(valid_url("https://ordo.example.com/app"));
        assert!(!valid_url("http://ordo.example.com"));
        assert!(!valid_url("https://x.de\" & calc"));
        assert!(!valid_url("https://a.de/?a=1&b=2"));
        assert!(!valid_url("https://"));
    }

    /// Echte Prüfung gegen den eigenen Vault und eine Adresse: ORDO_MOBIL_URL=… cargo test live_mobil -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_mobil() {
        let root = std::path::PathBuf::from(std::env::var("UEBERBRAIN_VAULT").expect("UEBERBRAIN_VAULT setzen"));
        let url = std::env::var("ORDO_MOBIL_URL").ok();
        for c in [check_github(&root), check_sync(&root), check_site(url.as_deref()), check_push(&root)] {
            println!("{:?}", c);
        }
    }

    #[test]
    fn ago() {
        assert_eq!(ago_text(0), "gerade eben");
        assert_eq!(ago_text(5), "vor 5 Min");
        assert_eq!(ago_text(125), "vor 2 Std");
        assert_eq!(ago_text(3000), "vor 2 Tagen");
    }
}
