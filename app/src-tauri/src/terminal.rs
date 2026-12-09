// Phase 16: KI-Terminal (klassisch). Echte Terminals (PTY) für Claude, Codex, Gemini, Shell und eigene KIs.
// Ausgabe geht per Channel an xterm.js; eine Mitschrift ohne Steuerzeichen liegt in <hub>/Terminal/<Name>.md,
// damit andere KIs nachlesen können (nicht im Git-Sync). Übergabe = <hub>/Terminal/UEBERGABE.md.
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::ipc::Channel;

struct Sess {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
}

fn sessions() -> &'static Mutex<HashMap<String, Sess>> {
    static S: OnceLock<Mutex<HashMap<String, Sess>>> = OnceLock::new();
    S.get_or_init(Default::default)
}

#[derive(Serialize, Clone)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum TermEvent {
    Data { data: String },
    Quota,
    Exit { code: Option<u32> },
    Usage { line: String },
    Login { hint: String },
    Limits { items: Vec<Limit> },
}

/// Ein Kontingent-Fenster (z. B. „5 Std“ 87 % verbraucht, Reset 18:50).
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Limit {
    pub label: String,
    pub used: u8,           // Prozent verbraucht
    pub reset: String,      // Reset als Text aus der CLI (z. B. „6:50pm“), sonst leer
    pub reset_at: Option<i64>, // Reset als Unix-Sekunden, falls bekannt
}

/// Fenster-Name aus Minuten bzw. Kennung (Claude: five_hour/seven_day…, Codex: window_minutes).
pub fn window_label(key: &str, minutes: Option<i64>) -> String {
    match (key, minutes) {
        (_, Some(300)) | ("five_hour", _) => "5 Std".into(),
        (_, Some(10080)) | ("seven_day", _) => "Woche".into(),
        ("seven_day_opus", _) => "Woche Opus".into(),
        ("seven_day_sonnet", _) => "Woche Sonnet".into(),
        (_, Some(m)) if m % 1440 == 0 => format!("{} Tage", m / 1440),
        (_, Some(m)) if m % 60 == 0 => format!("{} Std", m / 60),
        (_, Some(m)) => format!("{m} Min"),
        (k, None) => k.replace('_', " "),
    }
}

/// Claude-Fenster „/usage“ (klassisch): „Current session ███ 82% used Resets 6:50pm (Europe/Berlin)“.
/// Die TUI zeichnet mit Cursor-Sprüngen, daher wird im Fließtext gesucht; je Fenster zählt der letzte Treffer.
pub fn parse_claude_usage(text: &str) -> Vec<Limit> {
    let mut found: Vec<(usize, Limit)> = Vec::new();
    let mut i = 0;
    while let Some(off) = text[i..].find("Current ") {
        let start = i + off;
        i = start + 8;
        let rest = &text[i..];
        let (label, after) = if let Some(r) = rest.strip_prefix("session") {
            ("5 Std".to_string(), r)
        } else if let Some(r) = rest.strip_prefix("week (") {
            let Some(end) = r.find(')') else { continue };
            let inner = r[..end].to_lowercase();
            let l = if inner.contains("all") { "Woche".to_string() } else if inner.contains("opus") { "Woche Opus".into() } else if inner.contains("sonnet") { "Woche Sonnet".into() } else { format!("Woche ({})", &r[..end]) };
            (l, &r[end + 1..])
        } else {
            continue;
        };
        // Balken und Leerzeichen überspringen, dann „NN%“ + „used“
        let skip = after.char_indices().find(|(_, c)| !"█▉▊▋▌▍▎▏░▒▓ \t".contains(*c)).map(|(k, _)| k).unwrap_or(after.len());
        if skip > 400 {
            continue;
        }
        let num = &after[skip..];
        let digits: String = num.chars().take_while(|c| c.is_ascii_digit()).collect();
        let Ok(used) = digits.parse::<u8>() else { continue };
        let Some(r) = num[digits.len()..].strip_prefix('%') else { continue };
        let Some(r) = r.trim_start().strip_prefix("used") else { continue };
        let r = r.trim_start();
        let mut reset = r
            .strip_prefix("Resets")
            .map(|x| x.trim_start().split(" (").next().unwrap_or("").chars().take(30).collect::<String>().trim().to_string())
            .unwrap_or_default();
        if reset.is_empty() {
            // halb gezeichneter Rahmen: Reset vom früheren Treffer behalten
            reset = found.iter().find(|(_, l)| l.label == label).map(|(_, l)| l.reset.clone()).unwrap_or_default();
        }
        found.retain(|(_, l)| l.label != label);
        found.push((start, Limit { label, used: used.min(100), reset, reset_at: None }));
    }
    found.sort_by_key(|(s, _)| *s);
    let mut out: Vec<Limit> = found.into_iter().map(|(_, l)| l).collect();
    out.sort_by_key(|l| if l.label == "5 Std" { 0 } else { 1 });
    out
}

/// Codex schreibt seine Kontingente in die Sitzungsdateien (~/.codex/sessions/JJJJ/MM/TT/rollout-*.jsonl).
/// Liefert die zuletzt gemeldeten Fenster und den Zeitpunkt der Datei (Unix-ms). Liest nur das Ende der Datei.
pub fn codex_limits_from(sessions: &Path) -> Option<(Vec<Limit>, i64)> {
    let newest_dir = |p: &Path| -> Option<PathBuf> {
        let mut v: Vec<PathBuf> = fs::read_dir(p).ok()?.filter_map(|e| e.ok()).map(|e| e.path()).filter(|p| p.is_dir()).collect();
        v.sort();
        v.pop()
    };
    let day = newest_dir(&newest_dir(&newest_dir(sessions)?)?)?;
    let file = fs::read_dir(&day).ok()?.filter_map(|e| e.ok()).filter(|e| e.path().extension().is_some_and(|x| x == "jsonl")).max_by_key(|e| e.metadata().and_then(|m| m.modified()).ok())?.path();
    let at = fs::metadata(&file).ok()?.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis() as i64;
    let mut f = fs::File::open(&file).ok()?;
    let len = f.metadata().ok()?.len();
    use std::io::Seek;
    f.seek(std::io::SeekFrom::Start(len.saturating_sub(512 * 1024))).ok()?;
    let mut buf = Vec::new();
    f.read_to_end(&mut buf).ok()?;
    let s = String::from_utf8_lossy(&buf);
    let idx = s.rfind("\"rate_limits\":")?;
    let v: serde_json::Value = serde_json::Deserializer::from_str(&s[idx + 14..]).into_iter().next()?.ok()?;
    let mut out = Vec::new();
    for k in ["primary", "secondary"] {
        let w = &v[k];
        let Some(p) = w.get("used_percent").and_then(|x| x.as_f64()) else { continue };
        out.push(Limit {
            label: window_label("", w.get("window_minutes").and_then(|x| x.as_i64())),
            used: p.round().clamp(0.0, 100.0) as u8,
            reset: String::new(),
            reset_at: w.get("resets_at").and_then(|x| x.as_i64()),
        });
    }
    (!out.is_empty()).then_some((out, at))
}

/// „2026-12-07T16:51:19.245Z“ → Unix-ms (UTC).
pub fn iso_ms(s: &str) -> Option<i64> {
    let n = |a: usize, b: usize| s.get(a..b)?.parse::<i64>().ok();
    let (y, m, d, hh, mm, ss) = (n(0, 4)?, n(5, 7)?, n(8, 10)?, n(11, 13)?, n(14, 16)?, n(17, 19)?);
    let ms = s.get(19..).and_then(|r| r.strip_prefix('.')).map(|r| r.chars().take_while(|c| c.is_ascii_digit()).take(3).collect::<String>()).and_then(|r| format!("{r:0<3}").parse::<i64>().ok()).unwrap_or(0);
    // Tage seit 1970 (Algorithmus „days from civil“)
    let y2 = if m <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    Some(((days * 24 + hh) * 60 + mm) * 60_000 + ss * 1000 + ms)
}

#[derive(Serialize, Default, Clone, Copy, Debug, PartialEq)]
pub struct Tok {
    pub n: u64, // Antworten (API-Anfragen)
    pub i: u64, // Input-Tokens
    pub o: u64, // Output-Tokens
}

#[derive(Serialize, Debug)]
pub struct GeminiUsage {
    pub day: Tok,          // alle Gemini-Sitzungen seit `since`
    pub chat: Option<Tok>, // aktuelle Sitzung (Modern: per ID, Klassisch: zuletzt geänderte)
    pub at: i64,           // letzte Änderung (Unix-ms)
}

/// Gemini schreibt jede Sitzung (klassisch und modern) nach ~/.gemini/tmp/<Projekt>/chats/session-*.jsonl,
/// je Antwort eine Zeile mit "tokens" (dieselbe ID kann mehrfach stehen → letzter Stand zählt).
pub fn gemini_usage_from(tmp: &Path, since: i64, session: Option<&str>) -> Option<GeminiUsage> {
    let mtime = |p: &Path| fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0);
    let mut files: Vec<(PathBuf, i64)> = Vec::new();
    for proj in fs::read_dir(tmp).ok()?.filter_map(|e| e.ok()) {
        let Ok(rd) = fs::read_dir(proj.path().join("chats")) else { continue };
        for f in rd.filter_map(|e| e.ok()).map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "jsonl")) {
            let t = mtime(&f);
            files.push((f, t));
        }
    }
    let short = session.map(|s| s.chars().take(8).collect::<String>()).filter(|s| s.len() == 8);
    let chat_file = match &short {
        Some(s) => files.iter().find(|(p, _)| p.file_name().is_some_and(|n| n.to_string_lossy().contains(s.as_str()))).map(|(p, _)| p.clone()),
        None => files.iter().max_by_key(|(_, t)| *t).map(|(p, _)| p.clone()),
    };
    let (mut day, mut chat, mut at) = (Tok::default(), None, 0);
    for (f, t) in &files {
        let is_chat = chat_file.as_ref() == Some(f);
        if *t < since && !is_chat {
            continue;
        }
        at = at.max(*t);
        let Ok(text) = fs::read_to_string(f) else { continue };
        let mut msgs: HashMap<String, (i64, u64, u64)> = HashMap::new();
        for line in text.lines().filter(|l| l.contains("\"tokens\"")) {
            let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else { continue };
            let (Some(id), Some(tk)) = (v.get("id").and_then(|x| x.as_str()), v.get("tokens")) else { continue };
            let ts = v.get("timestamp").and_then(|x| x.as_str()).and_then(iso_ms).unwrap_or(0);
            let g = |k: &str| tk.get(k).and_then(|x| x.as_u64()).unwrap_or(0);
            msgs.insert(id.to_string(), (ts, g("input"), g("output")));
        }
        let mut c = Tok::default();
        for (ts, i, o) in msgs.values() {
            c.n += 1;
            c.i += i;
            c.o += o;
            if *ts >= since {
                day.n += 1;
                day.i += i;
                day.o += o;
            }
        }
        if is_chat {
            chat = Some(c);
        }
    }
    Some(GeminiUsage { day, chat, at })
}

/// Gemini-Verbrauch heute (ab `since`, Unix-ms, lokale Mitternacht aus der Oberfläche) und der aktuellen Sitzung.
#[tauri::command(async)]
pub fn gemini_usage(since: i64, session: Option<String>) -> Option<GeminiUsage> {
    let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"))?;
    gemini_usage_from(&PathBuf::from(home).join(".gemini").join("tmp"), since, session.as_deref())
}

#[derive(Serialize)]
pub struct CodexLimits {
    items: Vec<Limit>,
    at: i64,
}

/// Kontingent von Codex (automatisch, ohne /status). None, wenn Codex noch keine Sitzung geschrieben hat.
#[tauri::command(async)]
pub fn codex_limits() -> Option<CodexLimits> {
    let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"))?;
    let base = std::env::var_os("CODEX_HOME").map(PathBuf::from).unwrap_or_else(|| PathBuf::from(home).join(".codex"));
    codex_limits_from(&base.join("sessions")).map(|(items, at)| CodexLimits { items, at })
}

const LOG_KEEP: usize = 60_000; // Zeichen je Mitschrift

fn safe_id(s: &str, max: usize) -> bool {
    !s.is_empty() && s.chars().count() <= max && s.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_')
}

fn term_dir(root: &Path) -> PathBuf {
    root.join(crate::lay(root).hub).join("Terminal")
}

/// Mitschriften nicht mitsynchronisieren: Eintrag in .gitignore des Vaults (nur wenn es ein Git-Repo ist).
fn ensure_ignored(root: &Path) {
    if !root.join(".git").exists() {
        return;
    }
    let line = format!("/{}/Terminal/", crate::lay(root).hub.trim_matches('/'));
    let gi = root.join(".gitignore");
    let cur = fs::read_to_string(&gi).unwrap_or_default();
    if cur.lines().any(|l| l.trim() == line) {
        return;
    }
    let sep = if cur.is_empty() || cur.ends_with('\n') { "" } else { "\n" };
    let _ = fs::write(&gi, format!("{cur}{sep}# Überbrain: Terminal-Mitschriften bleiben lokal\n{line}\n"));
}

/// Steuerzeichen (ANSI) entfernen, damit die Mitschrift lesbar bleibt.
pub fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut it = s.chars().peekable();
    while let Some(c) = it.next() {
        match c {
            '\x1b' => match it.next() {
                Some('[') => {
                    while let Some(&n) = it.peek() {
                        it.next();
                        if ('@'..='~').contains(&n) {
                            break;
                        }
                    }
                }
                Some(']') => {
                    while let Some(n) = it.next() {
                        if n == '\x07' {
                            break;
                        }
                        if n == '\x1b' {
                            it.next();
                            break;
                        }
                    }
                }
                _ => {}
            },
            '\r' => {
                if it.peek() != Some(&'\n') {
                    out.push('\n');
                }
            }
            '\n' | '\t' => out.push(c),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    out
}

/// Startbefehl in Argumente zerlegen: Leerzeichen trennen, "…" hält zusammen (Anführungszeichen fallen weg).
pub fn split_cmd(s: &str) -> Vec<String> {
    let (mut out, mut cur, mut quoted, mut any) = (Vec::new(), String::new(), false, false);
    for c in s.chars() {
        match c {
            '"' => { quoted = !quoted; any = true; }
            c if c.is_whitespace() && !quoted => {
                if any { out.push(std::mem::take(&mut cur)); any = false; }
            }
            c => { cur.push(c); any = true; }
        }
    }
    if any { out.push(cur); }
    out
}

/// Für chat.rs: Startordner prüfen.
pub fn start_dir_pub(root: &Path, dir: Option<&str>) -> Result<PathBuf, String> {
    start_dir(root, dir)
}

/// Startordner: leer = Vault, relativ = im Vault, sonst absoluter Pfad (muss ein Ordner sein).
fn start_dir(root: &Path, dir: Option<&str>) -> Result<PathBuf, String> {
    let d = match dir.map(str::trim) {
        None | Some("") => return Ok(root.to_path_buf()),
        Some(d) => PathBuf::from(d),
    };
    let p = if d.is_absolute() { d } else { root.join(d) };
    if p.is_dir() { Ok(p) } else { Err(format!("Ordner nicht gefunden: {}", p.display())) }
}

/// Zeilen, in denen eine CLI ihren Verbrauch meldet (z. B. „5h limit: 42% used“, „Tokens: 12.345“).
pub fn usage_lines(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    for l in text.lines() {
        let t = l.trim().trim_matches(|c: char| "│┃|".contains(c)).trim();
        if t.len() < 6 || t.len() > 160 {
            continue;
        }
        let low = t.to_lowercase();
        let has_num = low.chars().any(|c| c.is_ascii_digit());
        let pct = low.contains('%') && ["limit", "used", "left", "remaining", "verbraucht", "übrig", "usage", "session", "week", "context"].iter().any(|k| low.contains(k));
        let tok = has_num && (low.contains("tokens") || low.contains("requests")) && !low.contains("http");
        if pct || tok {
            out.push(t.to_string());
        }
        if out.len() >= 6 {
            break;
        }
    }
    out
}

#[derive(Serialize)]
pub struct TermDir {
    label: String,
    path: String,  // leer = Vault
    project: bool,
    code: bool,    // Code-Ordner außerhalb des Vaults (Zeile „code: …“ in der Projektnotiz)
}

/// „code: D:…“ (auch „- code: …“ oder „**code:** …“) aus einer Projektnotiz.
pub fn code_line(note: &str) -> Option<String> {
    note.lines().find_map(|l| {
        let t = l.trim().trim_start_matches(['-', '*', ' ']).replace("**", "");
        let low = t.to_lowercase();
        low.starts_with("code:").then(|| t[5..].trim().trim_matches('`').to_string()).filter(|s| !s.is_empty())
    })
}

/// Auswahl für den Startordner: Workspace, jedes Projekt (Code-Ordner, falls angegeben).
#[tauri::command(async)]
pub fn term_dirs() -> Result<Vec<TermDir>, String> {
    let root = crate::vault_root()?;
    let pdir = crate::lay(&root).projects;
    let mut out = vec![TermDir { label: "Workspace".into(), path: String::new(), project: false, code: false }];
    let mut names: Vec<String> = fs::read_dir(root.join(&pdir))
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_dir())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|n| !n.starts_with('.') && !n.starts_with('_'))
        .collect();
    names.sort_by_key(|n| n.to_lowercase());
    for n in names {
        let code = crate::main_note(&root, &n).and_then(|p| fs::read_to_string(p).ok()).and_then(|t| code_line(&t)).filter(|c| Path::new(c).is_dir());
        match code {
            Some(c) => out.push(TermDir { label: n, path: c, project: true, code: true }),
            None => out.push(TermDir { label: n.clone(), path: format!("{pdir}/{n}"), project: true, code: false }),
        }
    }
    Ok(out)
}

/// Meldungen, dass das Kontingent leer ist (Claude, Codex, Gemini und andere).
pub fn is_quota(text: &str) -> bool {
    let t = text.to_lowercase();
    ["quota exceeded", "usage limit", "rate limit reached", "limit reached", "resource_exhausted", "insufficient_quota", "out of credits", "you've hit your", "you have hit your", "credit balance is too low"]
        .iter()
        .any(|p| t.contains(p))
}

/// Meldungen, dass die Anmeldung der CLI abgelaufen oder ungültig ist (z. B. Claude: „OAuth session expired“).
pub fn is_login_error(text: &str) -> bool {
    let t = text.to_lowercase();
    ["failed to authenticate", "oauth session expired", "oauth token has expired", "authentication_error", "please run /login", "invalid api key"]
        .iter()
        .any(|p| t.contains(p))
}

/// Wo man sich neu anmeldet (außerhalb des Überbrain-Terminals).
const LOGIN_PLACE: &str = if cfg!(windows) { "PowerShell (Startmenü)" } else { "Terminal-App" };

/// Hinweis, wie man sich neu anmeldet (in PowerShell bzw. Terminal, nicht im Überbrain-Terminal).
pub fn login_hint(name: &str) -> String {
    let cmd = match name {
        "Claude" => "claude auth login",
        "Codex" => "codex login",
        "Gemini" => "gemini (dann /auth)",
        _ => return format!("Anmeldung von {name} abgelaufen: in {LOGIN_PLACE} neu anmelden, dann hier neu starten."),
    };
    format!("Anmeldung von {name} abgelaufen: {LOGIN_PLACE} öffnen → {cmd} → danach hier neu starten bzw. nochmal senden.")
}

fn tail(s: &str, max: usize) -> &str {
    if s.len() <= max {
        return s;
    }
    let mut i = s.len() - max;
    while !s.is_char_boundary(i) {
        i += 1;
    }
    &s[i..]
}

struct Log {
    path: PathBuf,
    name: String,
    text: String,
    dirty: bool,
    last: Instant,
}

impl Log {
    fn open(root: &Path, name: &str) -> Log {
        let dir = term_dir(root);
        let _ = fs::create_dir_all(&dir);
        ensure_ignored(root);
        let path = dir.join(format!("{name}.md"));
        let old = fs::read_to_string(&path).unwrap_or_default();
        let body = old.split_once("\n```\n").map(|(_, b)| b.trim_end_matches("```\n").to_string()).unwrap_or_default();
        Log { path, name: name.to_string(), text: body, dirty: false, last: Instant::now() }
    }
    fn push(&mut self, s: &str) {
        self.text.push_str(s);
        if self.text.len() > LOG_KEEP * 2 {
            self.text = tail(&self.text, LOG_KEEP).to_string();
        }
        self.dirty = true;
    }
    fn flush(&mut self, force: bool) {
        if !self.dirty || (!force && self.last.elapsed() < Duration::from_secs(2)) {
            return;
        }
        let body = tail(&self.text, LOG_KEEP).replace("```", "'''");
        let doc = format!(
            "# Terminal-Mitschrift: {}\n\nVon Überbrain laufend geschrieben (neueste Ausgabe unten, ältere wird gekürzt). Nur lesen.\n\n```\n{}\n```\n",
            self.name, body
        );
        let _ = crate::write_atomic(&self.path, &doc);
        self.dirty = false;
        self.last = Instant::now();
    }
}

/// Mitschrift für die moderne Ansicht (gleiche Datei wie das klassische Terminal der KI).
pub struct ChatLog(Log);
impl ChatLog {
    pub fn open(root: &Path, name: &str) -> ChatLog {
        ChatLog(Log::open(root, name))
    }
    pub fn push(&mut self, s: &str) {
        self.0.push(s);
        self.0.flush(false);
    }
    pub fn flush_now(&mut self) {
        self.0.flush(true);
    }
}

/// Terminal starten. `cmd` = Startbefehl ("claude", "codex", "gemini", "powershell" oder eigener Befehl).
#[tauri::command]
pub fn term_open(id: String, name: String, cmd: String, dir: Option<String>, cols: u16, rows: u16, on: Channel<TermEvent>) -> Result<(), String> {
    open_inner(id, name, cmd, dir, cols, rows, move |ev| on.send(ev).is_ok())
}

fn open_inner(id: String, name: String, cmd: String, dir: Option<String>, cols: u16, rows: u16, send: impl Fn(TermEvent) -> bool + Send + 'static) -> Result<(), String> {
    if !safe_id(&id, 40) || !safe_id(&name, 40) {
        return Err("Ungültiger Name für das Terminal".into());
    }
    let cmd = cmd.trim().to_string();
    if cmd.is_empty() || cmd.len() > 300 || cmd.contains('\n') {
        return Err("Ungültiger Startbefehl".into());
    }
    let root = crate::vault_root()?;
    if sessions().lock().map_err(|e| e.to_string())?.contains_key(&id) {
        return Err("Dieses Terminal läuft schon".into());
    }
    let pair = native_pty_system()
        .openpty(PtySize { rows: rows.max(5), cols: cols.max(20), pixel_width: 0, pixel_height: 0 })
        .map_err(|e| format!("Terminal konnte nicht geöffnet werden: {e}"))?;
    let cwd = start_dir(&root, dir.as_deref())?;
    let mut cb = if cmd.eq_ignore_ascii_case("powershell") || cmd.eq_ignore_ascii_case("shell") {
        // Normale Shell: Windows PowerShell, macOS/Linux die Login-Shell des Nutzers
        #[cfg(windows)]
        let c = {
            let mut c = CommandBuilder::new("powershell.exe");
            c.arg("-NoLogo");
            c
        };
        #[cfg(not(windows))]
        let c = {
            let mut c = CommandBuilder::new(crate::login_shell());
            c.arg("-l");
            c
        };
        c
    } else {
        #[cfg(windows)]
        let mut c = {
            let mut c = CommandBuilder::new("cmd.exe");
            c.arg("/C");
            c
        };
        #[cfg(not(windows))]
        let mut c = {
            // Login-Shell für PATH wie im Terminal; "exec \"$@\"" wertet die Argumente nicht aus
            let mut c = CommandBuilder::new(crate::login_shell());
            c.args(["-lc", "exec \"$@\"", "ueberbrain"]);
            c
        };
        let args = split_cmd(&cmd); // einzeln übergeben, sonst kommen Anführungszeichen als \" bei cmd.exe an
        let gemini = args.first().is_some_and(|a| a.eq_ignore_ascii_case("gemini"));
        c.args(args);
        // Gemini darf nur im Startordner lesen: außerhalb des Vaults den Vault zusätzlich freigeben (Übergabe, Mitschriften)
        if gemini && !cwd.starts_with(&root) {
            c.arg("--include-directories");
            c.arg(root.as_os_str());
        }
        c
    };
    cb.cwd(&cwd);
    cb.env("TERM", "xterm-256color");
    cb.env("COLORTERM", "truecolor");
    cb.env("GEMINI_CLI_TRUST_WORKSPACE", "true");
    let child = pair.slave.spawn_command(cb).map_err(|e| format!("{cmd} konnte nicht starten: {e}"))?;
    drop(pair.slave);
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    sessions().lock().map_err(|e| e.to_string())?.insert(id.clone(), Sess { master: pair.master, writer, child });
    crate::app_log(&format!("Terminal {name} gestartet: {cmd}"));

    // Wächter: Unter Windows meldet das PTY kein Dateiende, solange die Sitzung offen ist. Ist das Programm
    // beendet, wird die Sitzung geschlossen – dann endet auch das Lesen unten.
    let exit_code: std::sync::Arc<Mutex<Option<u32>>> = Default::default();
    {
        let (id, exit_code) = (id.clone(), exit_code.clone());
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_millis(300));
            let Ok(mut m) = sessions().lock() else { break };
            let Some(s) = m.get_mut(&id) else { break };
            if let Ok(Some(st)) = s.child.try_wait() {
                *exit_code.lock().unwrap() = Some(st.exit_code());
                m.remove(&id);
                break;
            }
        });
    }
    std::thread::spawn(move || {
        let mut log = Log::open(&root, &name);
        log.push(&format!("\n----- Start: {cmd} -----\n"));
        let mut buf = [0u8; 8192];
        let mut rest: Vec<u8> = Vec::new();
        let (mut quota_sent, mut login_sent) = (false, false);
        // Bekannte KIs liefern Balken (Claude über /usage, Codex aus den Sitzungsdateien, Gemini Kurzzeile aus „Modern“);
        // nur eigene KIs nutzen die allgemeine Zeilen-Erkennung.
        let first = split_cmd(&cmd).first().map(|a| a.to_lowercase()).unwrap_or_default();
        let known = ["claude", "codex", "gemini"].contains(&first.as_str());
        let claude = first == "claude";
        let mut recent = String::new(); // Ende der letzten Ausgabe, damit Meldungen über Blockgrenzen erkannt werden
        let (mut ubuf, mut last_limits) = (String::new(), Vec::<Limit>::new());
        loop {
            let n = match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => n,
            };
            rest.extend_from_slice(&buf[..n]);
            // nur vollständige UTF-8-Zeichen weitergeben, Rest bleibt für den nächsten Block
            let upto = match std::str::from_utf8(&rest) {
                Ok(_) => rest.len(),
                Err(e) if e.error_len().is_none() => e.valid_up_to(),
                Err(_) => rest.len(),
            };
            let chunk: Vec<u8> = rest.drain(..upto).collect();
            let text = String::from_utf8_lossy(&chunk).into_owned();
            if text.is_empty() {
                continue;
            }
            let plain = strip_ansi(&text);
            if !known {
                for line in usage_lines(&plain) {
                    send(TermEvent::Usage { line });
                }
            }
            if claude {
                ubuf.push_str(&plain);
                ubuf = tail(&ubuf, 4000).to_string();
                if plain.contains('%') {
                    let l = parse_claude_usage(&ubuf);
                    if !l.is_empty() && l != last_limits {
                        last_limits = l.clone();
                        send(TermEvent::Limits { items: l });
                    }
                }
            }
            recent.push_str(&plain);
            recent = tail(&recent, 400).to_string();
            if !login_sent && is_login_error(&recent) {
                login_sent = true;
                send(TermEvent::Login { hint: login_hint(&name) });
            }
            if !quota_sent && is_quota(&plain) {
                quota_sent = true;
                send(TermEvent::Quota);
            }
            log.push(&plain);
            log.flush(false);
            if !send(TermEvent::Data { data: text }) {
                break;
            }
        }
        if let Some(mut s) = sessions().lock().ok().and_then(|mut m| m.remove(&id)) {
            let _ = s.child.kill();
        }
        let code = *exit_code.lock().unwrap();
        log.push("\n----- beendet -----\n");
        log.flush(true);
        send(TermEvent::Exit { code });
    });
    Ok(())
}

#[tauri::command]
pub fn term_write(id: String, data: String) -> Result<(), String> {
    let mut m = sessions().lock().map_err(|e| e.to_string())?;
    let s = m.get_mut(&id).ok_or("Terminal läuft nicht")?;
    s.writer.write_all(data.as_bytes()).map_err(|e| e.to_string())?;
    s.writer.flush().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn term_resize(id: String, cols: u16, rows: u16) -> Result<(), String> {
    let m = sessions().lock().map_err(|e| e.to_string())?;
    if let Some(s) = m.get(&id) {
        s.master
            .resize(PtySize { rows: rows.max(5), cols: cols.max(20), pixel_width: 0, pixel_height: 0 })
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn term_close(id: String) -> Result<(), String> {
    let s = sessions().lock().map_err(|e| e.to_string())?.remove(&id);
    if let Some(mut s) = s {
        let _ = s.child.kill();
    }
    Ok(())
}

fn git_out(root: &Path, args: &[&str]) -> String {
    let mut c = std::process::Command::new("git");
    c.arg("-C").arg(root).args(args);
    crate::no_window(&mut c);
    c.output().map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default()
}

/// Übergabe schreiben: letzter Verlauf von `from`, geänderte Dateien, Hinweis. Liefert den Pfad (relativ zum Vault).
#[tauri::command(async)]
pub fn term_handoff(from: String, to: String, note: String, date: String) -> Result<String, String> {
    if !safe_id(&from, 40) || !safe_id(&to, 40) {
        return Err("Ungültiger Name".into());
    }
    let root = crate::vault_root()?;
    let hub = crate::lay(&root).hub;
    let log = fs::read_to_string(term_dir(&root).join(format!("{from}.md"))).unwrap_or_default();
    let body = log.split_once("\n```\n").map(|(_, b)| b.trim_end_matches("```\n")).unwrap_or("");
    let status = git_out(&root, &["status", "--short"]);
    let stat = git_out(&root, &["diff", "--stat"]);
    let note = crate::cut(note.trim(), 1500);
    let doc = format!(
        "# Übergabe von {from} an {to} ({date})\n\n{from} hat aufgehört (z. B. Kontingent leer). {to}: Lies das hier, prüf den Stand und mach dort weiter. \
Freigaben (Commit, Push, Deploy, Löschen, Geld, Konten) weiterhin nur nach Rückfrage.\n\n{note_block}\
## Letzter Verlauf von {from}\n\n```\n{verlauf}\n```\n\nVolle Mitschrift: `{hub}/Terminal/{from}.md`\n\n## Geänderte Dateien (git)\n\n```\n{status}{stat}```\n",
        note_block = if note.is_empty() { String::new() } else { format!("## Hinweis\n\n{note}\n\n") },
        verlauf = tail(body, 6000).trim(),
        status = if status.trim().is_empty() { "(keine Änderungen oder kein Git)\n".to_string() } else { status },
    );
    let dir = term_dir(&root);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    ensure_ignored(&root);
    crate::write_atomic(&dir.join("UEBERGABE.md"), &doc)?;
    // voller Pfad: die KI kann in einem Projekt- oder Code-Ordner laufen
    Ok(dir.join("UEBERGABE.md").to_string_lossy().replace('\\', "/"))
}

/// Ende des Programms: alle Terminals schließen.
pub fn close_all() {
    if let Ok(mut m) = sessions().lock() {
        for (_, mut s) in m.drain() {
            let _ = s.child.kill();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn terminal_helfer() {
        assert_eq!(strip_ansi("\x1b[1;32mgrün\x1b[0m ok\r\n"), "grün ok\n");
        assert_eq!(strip_ansi("\x1b]0;Titel\x07Text"), "Text");
        assert!(is_quota("Error: Quota exceeded for model"));
        assert!(is_quota("You've hit your usage limit"));
        assert!(!is_quota("Alles gut"));
        assert!(is_login_error("API Error: 401 · OAuth session expired · Please run /login"));
        assert!(is_login_error("Failed to authenticate. API Error: 401"));
        assert!(!is_login_error("Login erfolgreich"));
        // echte, verwürfelte /usage-Ausgabe aus der Mitschrift 07.12.
        let u = "Current session█████████        82%used Resets 6:50pm (Europe/Berlin)                Current week (all models)███████62%used Current session███        82%used Resets 6:50pm (Europe/Berlin)\nCurrent week (all models)███████62%used Resets Dec 10, 4am (Europe/Berlin)  76%Startfreshwhenyouswitchtasks";
        let l = parse_claude_usage(u);
        assert_eq!(l.len(), 2, "{l:?}");
        assert_eq!((l[0].label.as_str(), l[0].used, l[0].reset.as_str()), ("5 Std", 82, "6:50pm"));
        assert_eq!((l[1].label.as_str(), l[1].used, l[1].reset.as_str()), ("Woche", 62, "Dec 10, 4am"));
        assert_eq!(window_label("", Some(300)), "5 Std");
        assert_eq!(window_label("seven_day", None), "Woche");
        // Codex-Sitzungsdatei (echtes Format 07.12.)
        let base = std::env::temp_dir().join(format!("ub-codex-{}", std::process::id()));
        let day = base.join("2026").join("12").join("07");
        fs::create_dir_all(&day).unwrap();
        fs::write(day.join("rollout-x.jsonl"), "{\"type\":\"event_msg\",\"payload\":{\"type\":\"token_count\",\"rate_limits\":{\"limit_id\":\"codex\",\"primary\":{\"used_percent\":0.0,\"window_minutes\":300,\"resets_at\":1796672823},\"secondary\":{\"used_percent\":8.0,\"window_minutes\":10080,\"resets_at\":1796909089},\"credits\":{\"has_credits\":false}}}}\n").unwrap();
        let (items, _) = codex_limits_from(&base).expect("Limits");
        assert_eq!(items[0], Limit { label: "5 Std".into(), used: 0, reset: String::new(), reset_at: Some(1796672823) });
        assert_eq!((items[1].label.as_str(), items[1].used), ("Woche", 8));
        let _ = fs::remove_dir_all(&base);
        // Gemini-Sitzungsdateien: doppelte ID zählt einmal, Tag ab `since`
        assert_eq!(iso_ms("1970-01-02T00:00:01.5Z"), Some(86_401_500));
        assert_eq!(iso_ms("2026-12-07T16:51:19.245Z"), Some(1_796_662_279_245));
        let gt = std::env::temp_dir().join(format!("ub-gem-{}", std::process::id()));
        fs::create_dir_all(gt.join("proj").join("chats")).unwrap();
        fs::write(
            gt.join("proj").join("chats").join("session-2026-12-07T16-51-60d3359b.jsonl"),
            "{\"sessionId\":\"60d3359b-1ef2\"}\n{\"id\":\"a\",\"timestamp\":\"2026-12-06T10:00:00.000Z\",\"type\":\"gemini\",\"tokens\":{\"input\":100,\"output\":5}}\n{\"id\":\"b\",\"timestamp\":\"2026-12-07T16:51:19.245Z\",\"type\":\"gemini\",\"tokens\":{\"input\":8000,\"output\":1}}\n{\"$set\":{\"lastUpdated\":\"x\"}}\n{\"id\":\"b\",\"timestamp\":\"2026-12-07T16:51:19.245Z\",\"type\":\"gemini\",\"tokens\":{\"input\":8456,\"output\":1}}\n",
        )
        .unwrap();
        let since = iso_ms("2026-12-07T00:00:00Z").unwrap();
        let g = gemini_usage_from(&gt, since, Some("60d3359b-1ef2-40ee")).unwrap();
        assert_eq!(g.day, Tok { n: 1, i: 8456, o: 1 });
        assert_eq!(g.chat, Some(Tok { n: 2, i: 8556, o: 6 }));
        let _ = fs::remove_dir_all(&gt);
        assert!(login_hint("Claude").contains("claude auth login") && login_hint("Claude").contains(LOGIN_PLACE));
        assert_eq!(split_cmd(r#"codex "Lies Hub/X.md und mach weiter.""#), vec!["codex", "Lies Hub/X.md und mach weiter."]);
        assert_eq!(split_cmd("ollama  run llama3"), vec!["ollama", "run", "llama3"]);
        assert_eq!(tail("abcdef", 3), "def");
        assert_eq!(usage_lines("Hallo\n│ 5h limit: [████  ] 42% used │\nTokens: 12,345 input\nnichts 50%\n").len(), 2);
        assert_eq!(code_line("# X\n- **code:** `D:\\Projekte\\x`\n").as_deref(), Some(r"D:\Projekte\x"));
        assert_eq!(code_line("kein code hier"), None);
        let tmp = std::env::temp_dir();
        assert_eq!(start_dir(&tmp, None).unwrap(), tmp);
        assert!(start_dir(&tmp, Some("gibt-es-sicher-nicht-123")).is_err());
        assert_eq!(tail("ääää", 3), "ä"); // nicht mitten im Zeichen schneiden
        assert!(safe_id("Gemini", 40) && safe_id("my-ai_2", 40) && !safe_id("a b", 40) && !safe_id("../x", 40));
    }

    /// Echte Codex-Sitzungsdateien dieses Rechners (nur von Hand: cargo test codex_limits_echt -- --ignored --nocapture)
    #[test]
    #[ignore]
    fn codex_limits_echt() {
        let l = codex_limits().expect("keine Codex-Sitzung gefunden");
        println!("{:?} @ {}", l.items, l.at);
        assert!(!l.items.is_empty());
        let g = gemini_usage(iso_ms("2026-12-07T00:00:00Z").unwrap(), None).expect("kein ~/.gemini/tmp");
        println!("Gemini: {g:?}");
    }

    /// Echtes PTY: cmd /C echo, Ausgabe und Ende kommen an, Mitschrift wird geschrieben.
    #[test]
    fn terminal_pty_echo() {
        let dir = std::env::temp_dir().join(format!("ub-term-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        std::env::set_var("UEBERBRAIN_VAULT", &dir);
        let (tx, rx) = std::sync::mpsc::channel::<TermEvent>();
        open_inner("t1".into(), "Test".into(), "echo hallo-terminal".into(), None, 80, 24, move |e| tx.send(e).is_ok()).unwrap();
        let (mut out, mut exited) = (String::new(), false);
        while let Ok(e) = rx.recv_timeout(Duration::from_secs(15)) {
            match e {
                TermEvent::Data { data } => {
                    if data.contains("\x1b[6n") {
                        term_write("t1".into(), "\x1b[1;1R".into()).unwrap(); // wie xterm.js: Cursor-Position melden
                    }
                    out.push_str(&data)
                }
                TermEvent::Exit { .. } => { exited = true; break; }
                _ => {}
            }
        }
        assert!(strip_ansi(&out).contains("hallo-terminal"), "Ausgabe: {out:?}");
        assert!(exited);
        let log = fs::read_to_string(term_dir(&dir).join("Test.md")).unwrap();
        assert!(log.contains("hallo-terminal"));
        let _ = fs::remove_dir_all(&dir);
    }
}
