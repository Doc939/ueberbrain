// Phase 16, Ansicht „Modern“: Chat mit Claude, Codex, Gemini über deren JSON-Ausgabe.
// Jede Nachricht = eine Runde (eigener Prozess, Nachricht über stdin), die Sitzung wird per ID fortgesetzt.
// Die Ausgaben der drei CLIs werden in einheitliche Ereignisse übersetzt (Text, Werkzeug, Ergebnis, Freigabe, Verbrauch).
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::{Child, Stdio};
use std::sync::{Mutex, OnceLock};
use tauri::ipc::Channel;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ChatEvent {
    Session { id: String },
    Text { text: String, delta: bool },
    Tool { id: String, name: String, detail: String },
    Result { id: String, ok: bool, output: String },
    /// `ok`: im Chat freigebbar; sonst nur im Terminal (siehe `rule_ok`)
    Denied { tool: String, detail: String, rule: String, ok: bool },
    Usage { line: String, context: u64, output: u64 },
    Error { text: String },
    Quota,
    Login { hint: String },
    Limits { items: Vec<crate::terminal::Limit> },
    Done { code: Option<i32> },
}

fn runs() -> &'static Mutex<HashMap<String, Child>> {
    static R: OnceLock<Mutex<HashMap<String, Child>>> = OnceLock::new();
    R.get_or_init(Default::default)
}

const KIS: &[&str] = &["Claude", "Codex", "Gemini"];

/// Darf diese Freigabe-Regel an die CLI gehen?
pub fn rule_ok(ki: &str, r: &str) -> bool {
    rule_ok_on(cfg!(windows), ki, r)
}

/// Windows startet die CLI über cmd.exe: dort keine Zeichen, die cmd auswerten würde (sonst wäre es eine Hintertür).
/// macOS/Linux übergeben jedes Argument unverändert (`exec "$@"`), Claude vergleicht den ganzen Befehl (geprüft 27.12.2026).
/// Für Gemini ist das nicht geprüft, dort gilt überall die strenge Regel.
fn rule_ok_on(windows: bool, ki: &str, r: &str) -> bool {
    if !windows && ki == "Claude" {
        return !r.is_empty() && r.len() <= MAX_RULE && !r.chars().any(|c| c.is_control() && c != '\n' && c != '\t');
    }
    !r.is_empty() && r.len() <= 200 && !r.chars().any(|c| "&|<>^%!\"\r\n\0`".contains(c))
}

const MAX_RULE: usize = 4000;

/// Freigabe-Karte. Der Befehl steht ungekürzt darin, damit man sieht, was man erlaubt.
fn denied(ki: &str, tool: String, input: &Value, rule: String) -> ChatEvent {
    let detail = match input.get("command") {
        Some(c) => short(c, MAX_RULE),
        None => tool_detail(input),
    };
    ChatEvent::Denied { detail, ok: rule_ok(ki, &rule), rule, tool }
}

fn fmt_num(n: u64) -> String {
    let s = n.to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 {
            out.push('.');
        }
        out.push(c);
    }
    out
}

fn short(v: &Value, max: usize) -> String {
    let s = match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        v => v.to_string(),
    };
    crate::cut(s.trim(), max)
}

/// Kurzbeschreibung eines Werkzeugaufrufs: Befehl, Datei oder Muster.
fn tool_detail(input: &Value) -> String {
    for k in ["command", "file_path", "path", "absolute_path", "pattern", "url", "query", "description", "prompt"] {
        if let Some(v) = input.get(k) {
            return short(v, 300);
        }
    }
    short(input, 300)
}

/// Freigabe-Regel für einen abgelehnten Aufruf (Claude: Bash(befehl) bzw. Werkzeugname; Gemini: run_shell_command(befehl)).
fn claude_rule(tool: &str, input: &Value) -> String {
    match (tool, input.get("command").and_then(|c| c.as_str())) {
        ("Bash", Some(c)) => format!("Bash({})", c.trim()),
        _ => tool.to_string(),
    }
}

/// Übersetzt eine JSON-Zeile der jeweiligen CLI. `tools` merkt sich Gemini-Aufrufe (für abgelehnte Befehle).
pub fn parse_line(ki: &str, line: &str, tools: &mut HashMap<String, (String, Value)>) -> Vec<ChatEvent> {
    let Ok(v) = serde_json::from_str::<Value>(line.trim()) else { return vec![] };
    let t = v.get("type").and_then(|t| t.as_str()).unwrap_or("");
    let mut out = Vec::new();
    match ki {
        "Claude" => match t {
            "system" if v.get("subtype").and_then(|s| s.as_str()) == Some("init") => {
                if let Some(id) = v.get("session_id").and_then(|s| s.as_str()) {
                    out.push(ChatEvent::Session { id: id.into() });
                }
            }
            "assistant" => {
                for b in v.pointer("/message/content").and_then(|c| c.as_array()).into_iter().flatten() {
                    match b.get("type").and_then(|t| t.as_str()) {
                        Some("text") => out.push(ChatEvent::Text { text: short(&b["text"], 20000), delta: false }),
                        Some("tool_use") => out.push(ChatEvent::Tool { id: short(&b["id"], 100), name: short(&b["name"], 60), detail: tool_detail(&b["input"]) }),
                        _ => {}
                    }
                }
            }
            "user" => {
                for b in v.pointer("/message/content").and_then(|c| c.as_array()).into_iter().flatten() {
                    if b.get("type").and_then(|t| t.as_str()) == Some("tool_result") {
                        let content = match &b["content"] {
                            Value::Array(a) => a.iter().filter_map(|x| x.get("text").and_then(|t| t.as_str())).collect::<Vec<_>>().join("\n"),
                            other => short(other, 4000),
                        };
                        let ok = !b.get("is_error").and_then(|e| e.as_bool()).unwrap_or(false);
                        out.push(ChatEvent::Result { id: short(&b["tool_use_id"], 100), ok, output: crate::cut(&content, 2000) });
                    }
                }
            }
            // Kontingent je Fenster (kommt bei jeder Runde mit): unifiedWindows.five_hour.utilization = 0.87 …
            "rate_limit_event" => {
                let info = &v["rate_limit_info"];
                let mut items = Vec::new();
                if let Some(w) = info.get("unifiedWindows").and_then(|w| w.as_object()) {
                    for (k, x) in w {
                        if let Some(u) = x.get("utilization").and_then(|u| u.as_f64()) {
                            items.push(crate::terminal::Limit {
                                label: crate::terminal::window_label(k, None),
                                used: (u * 100.0).round().clamp(0.0, 100.0) as u8,
                                reset: String::new(),
                                reset_at: x.get("resetsAt").and_then(|r| r.as_i64()),
                            });
                        }
                    }
                }
                items.sort_by_key(|l| if l.label == "5 Std" { 0 } else { 1 });
                if !items.is_empty() {
                    out.push(ChatEvent::Limits { items });
                }
            }
            "result" => {
                for d in v.get("permission_denials").and_then(|d| d.as_array()).into_iter().flatten() {
                    let tool = short(&d["tool_name"], 60);
                    let rule = claude_rule(&tool, &d["tool_input"]);
                    out.push(denied(ki, tool, &d["tool_input"], rule));
                }
                if v.get("is_error").and_then(|e| e.as_bool()).unwrap_or(false) {
                    out.push(ChatEvent::Error { text: short(&v["result"], 600) });
                }
                if let Some(u) = v.get("usage") {
                    let input = ["input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"].iter().filter_map(|k| u.get(*k).and_then(|x| x.as_u64())).sum::<u64>();
                    let outp = u.get("output_tokens").and_then(|x| x.as_u64()).unwrap_or(0);
                    if input + outp > 0 {
                        out.push(ChatEvent::Usage { line: format!("Letzte Runde: {} Tokens Kontext, {} Antwort", fmt_num(input), fmt_num(outp)), context: input, output: outp });
                    }
                }
            }
            _ => {}
        },
        "Codex" => match t {
            "thread.started" => {
                if let Some(id) = v.get("thread_id").and_then(|s| s.as_str()) {
                    out.push(ChatEvent::Session { id: id.into() });
                }
            }
            "item.started" | "item.completed" => {
                let it = &v["item"];
                let id = short(&it["id"], 100);
                match it.get("type").and_then(|t| t.as_str()) {
                    Some("agent_message") if t == "item.completed" => out.push(ChatEvent::Text { text: short(&it["text"], 20000), delta: false }),
                    Some("command_execution") => {
                        if t == "item.started" {
                            out.push(ChatEvent::Tool { id, name: "Befehl".into(), detail: short(&it["command"], 300) });
                        } else {
                            let ok = it.get("exit_code").and_then(|c| c.as_i64()).map(|c| c == 0).unwrap_or(it.get("status").and_then(|s| s.as_str()) != Some("failed"));
                            out.push(ChatEvent::Result { id, ok, output: crate::cut(&short(&it["aggregated_output"], 4000), 2000) });
                        }
                    }
                    Some("file_change") if t == "item.completed" => {
                        let files: Vec<String> = it["changes"].as_array().into_iter().flatten().map(|c| format!("{} {}", short(&c["kind"], 10), short(&c["path"], 200))).collect();
                        out.push(ChatEvent::Tool { id, name: "Dateien geändert".into(), detail: files.join(", ") });
                    }
                    Some("web_search") if t == "item.completed" => out.push(ChatEvent::Tool { id, name: "Websuche".into(), detail: short(&it["query"], 200) }),
                    Some("error") => out.push(ChatEvent::Error { text: short(&it["message"], 600) }),
                    _ => {}
                }
            }
            "turn.completed" => {
                let u = &v["usage"];
                let input = u.get("input_tokens").and_then(|x| x.as_u64()).unwrap_or(0);
                let outp = u.get("output_tokens").and_then(|x| x.as_u64()).unwrap_or(0);
                out.push(ChatEvent::Usage { line: format!("Letzte Runde: {} Tokens Kontext, {} Antwort", fmt_num(input), fmt_num(outp)), context: input, output: outp });
            }
            "turn.failed" | "error" => out.push(ChatEvent::Error { text: short(v.pointer("/error/message").unwrap_or(&v["message"]), 600) }),
            _ => {}
        },
        "Gemini" => match t {
            "init" => {
                if let Some(id) = v.get("session_id").and_then(|s| s.as_str()) {
                    out.push(ChatEvent::Session { id: id.into() });
                }
            }
            "message" if v.get("role").and_then(|r| r.as_str()) == Some("assistant") => {
                out.push(ChatEvent::Text { text: short(&v["content"], 20000), delta: v.get("delta").and_then(|d| d.as_bool()).unwrap_or(false) })
            }
            "tool_use" => {
                let (id, name) = (short(&v["tool_id"], 120), short(&v["tool_name"], 60));
                tools.insert(id.clone(), (name.clone(), v["parameters"].clone()));
                out.push(ChatEvent::Tool { id, name, detail: tool_detail(&v["parameters"]) });
            }
            "tool_result" => {
                let id = short(&v["tool_id"], 120);
                let ok = v.get("status").and_then(|s| s.as_str()) == Some("success");
                out.push(ChatEvent::Result { id: id.clone(), ok, output: crate::cut(&short(&v["output"], 4000), 2000) });
                // nicht freigegebenes Werkzeug (z. B. Shell im Modus auto_edit) → Freigabe anbieten
                let etype = v.pointer("/error/type").and_then(|s| s.as_str()).unwrap_or("");
                if !ok && (etype == "tool_not_registered" || etype.contains("permission") || etype.contains("denied")) {
                    if let Some((name, params)) = tools.get(&id) {
                        let rule = match params.get("command").and_then(|c| c.as_str()) {
                            Some(c) => format!("{name}({})", c.trim()),
                            None => name.clone(),
                        };
                        out.push(denied(ki, name.clone(), params, rule));
                    }
                }
            }
            "result" => {
                if let Some(s) = v.get("stats") {
                    let input = s.get("input_tokens").and_then(|x| x.as_u64()).unwrap_or(0);
                    let outp = s.get("output_tokens").and_then(|x| x.as_u64()).unwrap_or(0);
                    out.push(ChatEvent::Usage { line: format!("Letzte Runde: {} Tokens Kontext, {} Antwort", fmt_num(input), fmt_num(outp)), context: input, output: outp });
                }
                if v.get("status").and_then(|s| s.as_str()) == Some("error") {
                    out.push(ChatEvent::Error { text: short(v.pointer("/error/message").unwrap_or(&Value::Null), 600) });
                }
            }
            "error" => out.push(ChatEvent::Error { text: short(&v["message"], 600) }),
            _ => {}
        },
        _ => {}
    }
    out
}

/// Startargumente je KI (Nachricht kommt über stdin).
pub fn chat_args(ki: &str, session: Option<&str>, allow: &[String], extra_dir: Option<&Path>) -> Vec<String> {
    let s = |x: &str| x.to_string();
    let mut a: Vec<String> = Vec::new();
    match ki {
        "Claude" => {
            a.extend([s("claude"), s("-p"), s("--output-format"), s("stream-json"), s("--verbose"), s("--permission-mode"), s("acceptEdits")]);
            if let Some(id) = session {
                a.extend([s("--resume"), s(id)]);
            }
            if !allow.is_empty() {
                a.push(s("--allowedTools"));
                a.extend(allow.iter().cloned());
            }
            if let Some(d) = extra_dir {
                a.extend([s("--add-dir"), d.to_string_lossy().into_owned()]);
            }
        }
        "Codex" => {
            a.extend([s("codex"), s("exec"), s("--json"), s("--skip-git-repo-check"), s("-s"), s("workspace-write")]);
            if let Some(d) = extra_dir {
                a.extend([s("--add-dir"), d.to_string_lossy().into_owned()]);
            }
            if let Some(id) = session {
                a.extend([s("resume"), s(id)]);
            }
            a.push(s("-"));
        }
        "Gemini" => {
            a.extend([s("gemini"), s("-p"), s(""), s("-o"), s("stream-json"), s("--approval-mode"), s("auto_edit")]);
            if let Some(id) = session {
                a.extend([s("--resume"), s(id)]);
            }
            if !allow.is_empty() {
                a.push(s("--allowed-tools"));
                a.extend(allow.iter().cloned());
            }
            if let Some(d) = extra_dir {
                a.extend([s("--include-directories"), d.to_string_lossy().into_owned()]);
            }
        }
        _ => {}
    }
    a
}

/// Eine Chat-Runde: Nachricht senden, Ereignisse streamen. Liefert die Lauf-ID (zum Abbrechen).
#[tauri::command]
pub fn chat_turn(ki: String, session: Option<String>, dir: Option<String>, text: String, allow: Vec<String>, on: Channel<ChatEvent>) -> Result<String, String> {
    turn_inner(ki, session, dir, text, allow, move |e| {
        let _ = on.send(e);
    })
}

fn turn_inner(ki: String, session: Option<String>, dir: Option<String>, text: String, allow: Vec<String>, send: impl Fn(ChatEvent) + Send + 'static) -> Result<String, String> {
    if !KIS.contains(&ki.as_str()) {
        return Err("Die moderne Ansicht gibt es für Claude, Codex und Gemini".into());
    }
    if text.trim().is_empty() || text.len() > 100_000 {
        return Err("Nachricht ist leer oder zu lang".into());
    }
    if let Some(s) = &session {
        if !s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') || s.len() > 80 {
            return Err("Ungültige Sitzung".into());
        }
    }
    // Unzulässige Freigaben weglassen statt abbrechen: eine früher gespeicherte Regel blockierte sonst jede Nachricht.
    // Der Befehl wird dann einfach wieder abgelehnt und erscheint als Karte.
    let allow: Vec<String> = allow.into_iter().filter(|r| rule_ok(&ki, r)).collect();
    let root = crate::vault_root()?;
    let cwd = crate::terminal::start_dir_pub(&root, dir.as_deref())?;
    let outside = !cwd.starts_with(&root);
    let args = chat_args(&ki, session.as_deref(), &allow, outside.then_some(root.as_path()));
    let (prog, rest) = args.split_first().ok_or("Keine Startargumente")?;
    let mut cmd = crate::cli_command(prog);
    cmd.args(rest).current_dir(&cwd).env("GEMINI_CLI_TRUST_WORKSPACE", "true").env("NO_COLOR", "1");
    cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    crate::no_window(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("{ki} konnte nicht starten: {e}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        let t = text.clone();
        std::thread::spawn(move || {
            let _ = stdin.write_all(t.as_bytes());
        });
    }
    let stdout = child.stdout.take().ok_or("keine Ausgabe")?;
    let mut stderr = child.stderr.take().ok_or("keine Fehlerausgabe")?;
    let run_id = format!("{ki}-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0));
    runs().lock().map_err(|e| e.to_string())?.insert(run_id.clone(), child);
    let err_buf = std::sync::Arc::new(Mutex::new(String::new()));
    {
        let err_buf = err_buf.clone();
        std::thread::spawn(move || {
            let mut s = String::new();
            let _ = stderr.read_to_string(&mut s);
            *err_buf.lock().unwrap() = s;
        });
    }
    crate::app_log(&format!("Chat-Runde {ki} gestartet"));
    let rid = run_id.clone();
    std::thread::spawn(move || {
        let mut log = crate::terminal::ChatLog::open(&root, &ki);
        log.push(&format!("\nDu: {}\n", crate::cut(text.trim(), 2000)));
        let mut tools = HashMap::new();
        let (mut any_text, mut quota, mut login) = (false, false, false);
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            for ev in parse_line(&ki, &line, &mut tools) {
                match &ev {
                    ChatEvent::Text { text, delta } => {
                        any_text = true;
                        // Claude meldet abgelaufene Anmeldung teils als kurze Antwort („Failed to authenticate. API Error: 401 …“)
                        if !login && text.len() < 600 && crate::terminal::is_login_error(text) && (text.contains("API Error") || text.trim_start().starts_with("Failed to authenticate") || text.trim_start().starts_with("OAuth")) {
                            login = true;
                            send(ChatEvent::Login { hint: crate::terminal::login_hint(&ki) });
                        }
                        log.push(&if *delta { text.clone() } else { format!("\n{ki}: {text}\n") });
                    }
                    ChatEvent::Tool { name, detail, .. } => log.push(&format!("\n[{name}] {detail}\n")),
                    ChatEvent::Denied { detail, .. } => log.push(&format!("\n[Freigabe nötig] {detail}\n")),
                    ChatEvent::Error { text } => {
                        log.push(&format!("\n[Fehler] {text}\n"));
                        if !quota && crate::terminal::is_quota(text) {
                            quota = true;
                            send(ChatEvent::Quota);
                        }
                        if !login && crate::terminal::is_login_error(text) {
                            login = true;
                            send(ChatEvent::Login { hint: crate::terminal::login_hint(&ki) });
                        }
                    }
                    _ => {}
                }
                send(ev);
            }
        }
        let code = runs().lock().ok().and_then(|mut m| m.remove(&rid)).and_then(|mut c| c.wait().ok()).and_then(|s| s.code());
        std::thread::sleep(std::time::Duration::from_millis(100));
        let err = err_buf.lock().map(|e| e.clone()).unwrap_or_default();
        if code.unwrap_or(1) != 0 || !any_text {
            let useful: Vec<&str> = err.lines().filter(|l| !l.contains("True color") && !l.contains("Ripgrep is not available") && !l.trim().is_empty()).collect();
            let tail = useful[useful.len().saturating_sub(6)..].join("\n");
            if !tail.is_empty() {
                if !quota && crate::terminal::is_quota(&tail) {
                    send(ChatEvent::Quota);
                }
                log.push(&format!("\n[Fehler] {tail}\n"));
                send(ChatEvent::Error { text: crate::cut(&tail, 800) });
                if !login && crate::terminal::is_login_error(&tail) {
                    send(ChatEvent::Login { hint: crate::terminal::login_hint(&ki) });
                }
            }
        }
        log.flush_now();
        send(ChatEvent::Done { code });
    });
    Ok(run_id)
}

/// Laufende Runde abbrechen.
/// W18 (Rami 21.12.): Datei in den Chat ziehen → landet in <Arbeitsordner>/uploads/, die KI bekommt den Pfad.
#[tauri::command]
pub fn chat_upload(dir: Option<String>, name: String, data: Vec<u8>) -> Result<String, String> {
    if data.is_empty() || data.len() > 50 * 1024 * 1024 {
        return Err("Datei ist leer oder größer als 50 MB".into());
    }
    let clean: String = name.chars().map(|c| if c.is_alphanumeric() || "._- ()".contains(c) { c } else { '_' }).collect();
    let clean = clean.trim().trim_start_matches('.').to_string();
    if clean.is_empty() || clean.len() > 120 {
        return Err("Ungültiger Dateiname".into());
    }
    let root = crate::vault_root()?;
    let base = crate::terminal::start_dir_pub(&root, dir.as_deref())?.join("uploads");
    std::fs::create_dir_all(&base).map_err(|e| e.to_string())?;
    let (stem, ext) = match clean.rfind('.') { Some(i) if i > 0 => (clean[..i].to_string(), clean[i..].to_string()), _ => (clean.clone(), String::new()) };
    let mut path = base.join(&clean);
    let mut n = 1;
    while path.exists() {
        path = base.join(format!("{stem}-{n}{ext}"));
        n += 1;
    }
    std::fs::write(&path, &data).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().replace('\\', "/"))
}

#[tauri::command]
pub fn chat_cancel(run: String) -> Result<(), String> {
    if let Some(mut c) = runs().lock().map_err(|e| e.to_string())?.remove(&run) {
        let pid = c.id();
        crate::kill_tree(pid);
        let _ = c.kill();
    }
    Ok(())
}

pub fn cancel_all() {
    let ids: Vec<String> = runs().lock().map(|m| m.keys().cloned().collect()).unwrap_or_default();
    for id in ids {
        let _ = chat_cancel(id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chat_parser() {
        let mut t = HashMap::new();
        // Codex (echte Zeilen, 07.12.2026)
        assert_eq!(parse_line("Codex", r#"{"type":"thread.started","thread_id":"01a2"}"#, &mut t), vec![ChatEvent::Session { id: "01a2".into() }]);
        assert_eq!(parse_line("Codex", r#"{"type":"item.completed","item":{"id":"item_0","type":"agent_message","text":"ok"}}"#, &mut t), vec![ChatEvent::Text { text: "ok".into(), delta: false }]);
        let u = parse_line("Codex", r#"{"type":"turn.completed","usage":{"input_tokens":20787,"output_tokens":5}}"#, &mut t);
        assert_eq!(u, vec![ChatEvent::Usage { line: "Letzte Runde: 20.787 Tokens Kontext, 5 Antwort".into(), context: 20787, output: 5 }]);
        // Gemini (echte Zeilen): Shell nicht freigegeben → Freigabe-Karte
        parse_line("Gemini", r#"{"type":"tool_use","tool_name":"run_shell_command","tool_id":"rs1","parameters":{"command":"echo hi"}}"#, &mut t);
        let r = parse_line("Gemini", r#"{"type":"tool_result","tool_id":"rs1","status":"error","output":"Tool not found","error":{"type":"tool_not_registered"}}"#, &mut t);
        assert_eq!(r[1], ChatEvent::Denied { tool: "run_shell_command".into(), detail: "echo hi".into(), rule: "run_shell_command(echo hi)".into(), ok: true });
        assert_eq!(parse_line("Gemini", r#"{"type":"message","role":"assistant","content":"ok","delta":true}"#, &mut t), vec![ChatEvent::Text { text: "ok".into(), delta: true }]);
        assert!(parse_line("Gemini", r#"{"type":"message","role":"user","content":"x"}"#, &mut t).is_empty());
        // Claude: Werkzeug, abgelehnter Befehl, Anmeldefehler
        let a = parse_line("Claude", r#"{"type":"assistant","message":{"content":[{"type":"text","text":"Ich teste."},{"type":"tool_use","id":"tu1","name":"Bash","input":{"command":"cargo test"}}]}}"#, &mut t);
        assert_eq!(a[1], ChatEvent::Tool { id: "tu1".into(), name: "Bash".into(), detail: "cargo test".into() });
        let res = parse_line("Claude", r#"{"type":"result","is_error":true,"result":"Failed to authenticate","permission_denials":[{"tool_name":"Bash","tool_use_id":"tu1","tool_input":{"command":"cargo test"}}],"usage":{"input_tokens":10,"cache_read_input_tokens":90,"output_tokens":3}}"#, &mut t);
        assert_eq!(res[0], ChatEvent::Denied { tool: "Bash".into(), detail: "cargo test".into(), rule: "Bash(cargo test)".into(), ok: true });
        assert_eq!(res[1], ChatEvent::Error { text: "Failed to authenticate".into() });
        assert!(matches!(res[2], ChatEvent::Usage { context: 100, .. }));
        assert!(parse_line("Claude", "kein json", &mut t).is_empty());
        // Claude-Kontingent (echte Zeile 07.12.)
        let rl = parse_line("Claude", r#"{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","resetsAt":1796665800,"rateLimitType":"five_hour","unifiedWindows":{"five_hour":{"utilization":0.87,"resetsAt":1796665800,"status":"allowed"},"seven_day":{"utilization":0.62,"resetsAt":1796871600,"status":"allowed"}}}}"#, &mut t);
        let ChatEvent::Limits { items } = &rl[0] else { panic!("{rl:?}") };
        assert_eq!((items[0].label.as_str(), items[0].used, items[0].reset_at), ("5 Std", 87, Some(1796665800)));
        assert_eq!((items[1].label.as_str(), items[1].used), ("Woche", 62));
        // Gemini-Ergebnis (echte Zeile 07.12.): Tokens für die Kurzzeile
        let g = parse_line("Gemini", r#"{"type":"result","status":"success","stats":{"total_tokens":8729,"input_tokens":8456,"output_tokens":1,"duration_ms":4343,"tool_calls":0}}"#, &mut t);
        assert!(matches!(g[0], ChatEvent::Usage { context: 8456, output: 1, .. }));
    }

    #[test]
    fn chat_regeln_und_args() {
        for win in [true, false] {
            assert!(rule_ok_on(win, "Claude", "Bash(cargo test)") && rule_ok_on(win, "Gemini", "run_shell_command(npm run build)"));
            assert!(!rule_ok_on(win, "Claude", ""));
            assert!(!rule_ok_on(win, "Claude", "Bash(a\0b)"));
            assert!(!rule_ok_on(win, "Gemini", "run_shell_command(a && b)"));
        }
        // Windows (cmd.exe): streng
        for bad in ["Bash(rm x & del y)", "Bash(echo %PATH%)", "a|b", "Bash(bash \"a b.sh\")"] {
            assert!(!rule_ok_on(true, "Claude", bad), "{bad}");
        }
        // macOS: Pfade mit Leerzeichen und verkettete Befehle (Fehler aus 0.4.0)
        for good in ["Bash(bash \"/Users/x/Claude Code OS/skill-load.sh\" task)", "Bash(cd \"a b\" && for f in x y; do\n cat \"$f\"; done)"] {
            assert!(rule_ok_on(false, "Claude", good), "{good}");
        }
        assert!(!rule_ok_on(false, "Claude", &"x".repeat(MAX_RULE + 1)));
        // Karte zeigt den ganzen Befehl und ob er im Chat freigebbar ist
        let lang = format!("echo \"{}\"", "a".repeat(500));
        let ChatEvent::Denied { detail, ok, .. } = denied("Claude", "Bash".into(), &serde_json::json!({ "command": lang }), format!("Bash({lang})")) else { panic!() };
        assert_eq!((detail, ok), (lang, !cfg!(windows)));
        let a = chat_args("Codex", Some("abc"), &[], None);
        assert_eq!(a.join(" "), "codex exec --json --skip-git-repo-check -s workspace-write resume abc -");
        let g = chat_args("Gemini", None, &["run_shell_command(echo hi)".into()], None);
        assert!(g.contains(&"--allowed-tools".to_string()) && g.contains(&"run_shell_command(echo hi)".to_string()));
        let c = chat_args("Claude", Some("s1"), &[], None);
        assert!(c.windows(2).any(|w| w[0] == "--resume" && w[1] == "s1"));
        assert_eq!(fmt_num(1234567), "1.234.567");
    }

    /// Echter Lauf mit Gemini (kostet ein paar Tokens – nur von Hand: cargo test chat_echt -- --ignored)
    #[test]
    #[ignore]
    fn chat_echt_gemini() {
        let run = |session: Option<String>, text: &str| {
            let (tx, rx) = std::sync::mpsc::channel();
            turn_inner("Gemini".into(), session, None, text.into(), vec![], move |e| { let _ = tx.send(e); }).unwrap();
            let mut evs = vec![];
            while let Ok(e) = rx.recv_timeout(std::time::Duration::from_secs(120)) {
                let done = matches!(e, ChatEvent::Done { .. });
                evs.push(e);
                if done { break; }
            }
            evs
        };
        let a = run(None, "Merk dir das Wort Apfel. Antworte nur mit: ok");
        let id = a.iter().find_map(|e| if let ChatEvent::Session { id } = e { Some(id.clone()) } else { None }).expect("Sitzung");
        let b = run(Some(id), "Welches Wort solltest du dir merken? Nur das Wort.");
        let txt: String = b.iter().filter_map(|e| if let ChatEvent::Text { text, .. } = e { Some(text.as_str()) } else { None }).collect();
        assert!(txt.to_lowercase().contains("apfel"), "{b:?}");
        assert!(b.iter().any(|e| matches!(e, ChatEvent::Usage { .. })));
    }
}
