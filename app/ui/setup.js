// Ordo – Phase 14: Einrichtung (Tutorial, Prompts, Prüfung, Richtlinien, Entfernen).
// Grundsatz: Verweise statt Umzug. Ordo verschiebt keine Dateien; eigene Dateien nur in Ordo/ (vorhandener Vault).
(function () {
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const STEPS = ['Willkommen', 'Ordner', 'KI verbinden', 'Prüfen', 'Richtlinien', 'Fertig'];
  const AIS = [
    { id: 'claude', name: 'Claude Code', start: (v) => `cd "${v}"\nclaude`, note: 'Oder im Claude-Desktop-Programm (Reiter „Code“) diesen Ordner wählen.' },
    { id: 'codex', name: 'Codex', start: (v) => `cd "${v}"\ncodex`, note: 'Codex CLI im Terminal, im Ordo-Ordner gestartet.' },
    { id: 'gemini', name: 'Gemini CLI', start: (v) => `cd "${v}"\ngemini`, note: 'Gemini CLI im Terminal, im Ordo-Ordner gestartet.' },
    { id: 'web', name: 'KI im Browser', start: null, note: 'ChatGPT, Claude.ai oder Gemini im Browser können keine Dateien schreiben. Sie geben dir fertige Blöcke, die du selbst in die genannten Dateien einfügst. Bei einem vorhandenen Vault zeigst du ihr zuerst deine Ordnerliste.' },
  ];
  const WHERE = [
    ['Claude Code', 'CLAUDE.md im Ordner', 'eine Zeile: „Lies zuerst START-HERE.md und MEINE-ARBEITSWEISE.md.“ · für alle Ordner: %USERPROFILE%\\.claude\\CLAUDE.md'],
    ['Codex', 'AGENTS.md im Ordner', 'dieselbe Zeile · für alle Ordner: %USERPROFILE%\\.codex\\AGENTS.md'],
    ['Gemini CLI', 'GEMINI.md im Ordner', 'dieselbe Zeile · für alle Ordner: %USERPROFILE%\\.gemini\\GEMINI.md'],
    ['ChatGPT', 'Einstellungen → Personalisierung → Benutzerdefinierte Hinweise', 'Inhalt von MEINE-ARBEITSWEISE.md einfügen (Chat-KIs lesen keine Dateien)'],
    ['Claude.ai / Claude-Chat', 'Einstellungen → Profil → Persönliche Präferenzen', 'oder als Anweisungen eines Projekts einfügen'],
  ];
  const st = { step: 0, info: null, kind: 'neu', ai: 'claude', prompts: null };

  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const t = mk('textarea'); t.value = text; document.body.append(t); t.select();
      document.execCommand('copy'); t.remove();
    }
    if (btn) { const old = btn.textContent; btn.textContent = '✓ Kopiert'; setTimeout(() => (btn.textContent = old), 1500); }
  }

  function btn(text, primary, onClick) {
    const b = mk('button', 'btn' + (primary ? ' primary' : ''), text);
    if (text === '← Zurück') { b.classList.add('vnav'); b.innerHTML = "<svg aria-hidden=\"true\" focusable=\"false\" width=\"21\" height=\"21\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M15 4.5 7.5 12l7.5 7.5\"/></svg>"; b.setAttribute('aria-label','Vorheriger Schritt'); b.title='Vorheriger Schritt'; }
    b.addEventListener('click', onClick);
    return b;
  }

  function frame() {
    const note = $('note');
    note.innerHTML = '';
    $('crumb').textContent = 'Einrichtung';
    window.UBPanels?.clear?.();
    const w = mk('div', 'setup su-wiz');
    const nav = mk('ol', 'su-wsteps');
    STEPS.forEach((s, i) => {
      const li = mk('li', i === st.step ? 'on' : i < st.step ? 'done' : '', s);
      const reachable = i <= 1 || st.info?.vault;
      if (reachable) li.addEventListener('click', () => go(i));
      else li.classList.add('off');
      nav.append(li);
    });
    w.append(nav);
    const body = mk('div', 'su-wbody');
    w.append(body);
    note.append(w);
    $('view').scrollTop = 0;
    return body;
  }

  function foot(body, prev, next, nextText = 'Weiter') {
    const r = mk('div', 'row');
    if (prev != null) r.append(btn('← Zurück', false, () => go(prev)));
    if (next != null) r.append(btn(nextText + ' →', true, () => go(next)));
    body.append(r);
  }

  async function go(i) {
    st.step = i;
    localStorage.setItem('ub.setup.step', String(i));
    if (i >= 2 && !st.prompts) {
      try { st.prompts = await invoke('setup_prompts'); st.kind = st.prompts.mode === 'uebernommen' ? 'uebernahme' : 'neu'; }
      catch (e) { st.step = 1; }
    }
    [welcome, folder, connect, check, guide, done][st.step]();
  }

  // 1 · Willkommen
  function welcome() {
    const b = frame();
    const h = mk('h1', 'setupTitle');
    const mark = document.querySelector('.vistaBrand .ordomark');
    if (mark) h.append(mark.cloneNode(true));
    h.append('Willkommen in Ordo');
    b.append(h);
    b.append(mk('p', null, 'Ordo zeigt deine Projekte, Aufgaben und Ideen an einem Ort. Wenn du willst, arbeiten KIs wie Claude, ChatGPT/Codex oder Gemini direkt darin mit.'));
    const ul = mk('ul', 'su-wlist');
    for (const t of [
      'Alles bleibt in einem normalen Ordner auf deinem Rechner, als einfache Textdateien. Kein Konto, keine Cloud.',
      'Ordo verschiebt nichts. Du kannst das Programm jederzeit löschen, ohne etwas zu verlieren.',
      'Für die KI-Hilfe brauchst du ein eigenes KI-Abo (z. B. Claude, ChatGPT oder Gemini). Ohne Abo funktioniert Ordo als Aufgaben- und Projektübersicht.',
    ]) ul.append(mk('li', null, t));
    b.append(ul);
    foot(b, null, 1, 'Los geht’s');
  }

  // 2 · Ordner
  function folder() {
    const b = frame();
    const info = st.info || {};
    if (info.vault && !st.picked) st.kind = info.empty ? 'neu' : 'uebernahme'; // verbundener Ordner: leer → neu anlegen, sonst vorhandenen nutzen
    b.append(mk('h1', null, 'Wo liegen deine Notizen?'));
    const cards = mk('div', 'su-wcards');
    const pick = (kind) => { st.kind = kind; st.picked = true; cards.querySelectorAll('.su-wcard').forEach((c) => c.classList.toggle('on', c.dataset.k === kind)); path.value = kind === 'neu' ? (info.suggestion || '') : (info.vault || ''); };
    for (const [k, t, d] of [
      ['neu', 'Neu anfangen', 'Ich habe noch nichts. Ordo legt einen leeren Ordner mit Vorlage an.'],
      ['uebernahme', 'Ich habe schon Notizen', 'Zum Beispiel ein Obsidian-Ordner oder ein Ordner, in dem ich schon mit KIs arbeite. Es wird nichts verschoben.'],
    ]) {
      const c = mk('div', 'su-wcard' + (st.kind === k ? ' on' : ''));
      c.dataset.k = k;
      c.append(mk('b', null, t), mk('p', 'muted', d));
      c.addEventListener('click', () => pick(k));
      cards.append(c);
    }
    b.append(cards);
    const name = mk('input'); name.type = 'text'; name.placeholder = 'Dein Vorname – so spricht Ordo dich an'; name.value = info.name || '';
    const path = mk('input'); path.type = 'text'; path.placeholder = 'Ordner – am einfachsten mit „Ordner wählen …“';
    path.value = st.kind === 'neu' ? (info.vault || info.suggestion || '') : (info.vault || '');
    const f1 = mk('label', null, 'Dein Vorname'); f1.append(name);
    const f2 = mk('label', null, 'Ordner');
    const prow = mk('div', 'su-prow');
    const choose = btn('Ordner wählen …', false, async () => {
      try {
        const sel = await invoke('plugin:dialog|open', { options: { directory: true, multiple: false, title: st.kind === 'neu' ? 'Wo soll Ordo deinen Ordner anlegen?' : 'Deinen Notizen-Ordner wählen' } });
        if (!sel) return;
        const dir = Array.isArray(sel) ? sel[0] : sel;
        // Neu anfangen: im gewählten Ordner einen Unterordner „Ordo“ vorschlagen, wenn er nicht leer sein könnte
        path.value = st.kind === 'neu' && !/Ordo[^\\/]*$/i.test(dir) ? dir.replace(/[\\/]+$/, '') + (dir.includes('/') && !dir.includes('\\') ? '/' : '\\') + 'Ordo' : dir;
      } catch (e) { msg.textContent = 'Auswahl nicht möglich: ' + e + ' – trag den Pfad bitte selbst ein.'; msg.className = 'err'; }
    });
    prow.append(path, choose);
    f2.append(prow);
    f2.append(mk('span', 'muted su-phint', st.kind === 'neu' ? 'Ordo legt diesen Ordner neu an. Der Vorschlag passt meistens.' : 'Der Ordner, in dem deine Notizen schon liegen.'));
    const msg = mk('p', 'muted');
    b.append(f1, f2, msg);
    if (info.vault && !info.empty) b.append(mk('p', 'muted', 'Aktuell verbunden: ' + info.vault));
    const r = mk('div', 'row');
    r.append(btn('← Zurück', false, () => go(0)));
    const ok = btn('Ordner verbinden →', true, async () => {
      if (!name.value.trim()) return name.focus();
      const p = path.value.trim().replace(/^"|"$/g, '');
      ok.disabled = true;
      try {
        await invoke('setup_vault', { path: p, name: name.value, create: st.kind === 'neu' });
        localStorage.setItem('ub.setup.step', '2');
        location.reload(); // Baum und Zuordnung neu laden; danach geht es bei „KI verbinden“ weiter
      } catch (e) { msg.textContent = String(e); msg.className = 'err'; ok.disabled = false; }
    });
    r.append(ok);
    if (info.vault && !info.empty) r.append(btn('Ordner behalten →', false, () => go(2)));
    b.append(r);
    name.focus();
  }

  // 3 · KI verbinden
  function connect() {
    const b = frame();
    const p = st.prompts;
    const neu = st.kind === 'neu' && p.mode !== 'uebernommen';
    b.append(mk('h1', null, 'Mit deiner KI einrichten'));
    b.append(mk('p', null, neu
      ? 'Die KI fragt dich nach deinen Projekten, Bereichen, Todos und Ideen und legt sie in der Vorlage an.'
      : 'Die KI liest deinen Ordner, findet Projekte und Bereiche und schlägt eine Zuordnung vor. Umgesetzt wird erst, was du im Schritt „Prüfen“ abhakst. Vorher legt sie eine Sicherung an.'));
    const tabs = mk('div', 'su-wtabs');
    const box = mk('div', 'su-wbox');
    const show = () => {
      tabs.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.id === st.ai));
      box.innerHTML = '';
      const ai = AIS.find((a) => a.id === st.ai);
      box.append(mk('div', 'su-wlabel', '1 · KI starten'));
      if (ai.start) {
        const pre = mk('pre', 'su-wcode', ai.start(p.vault));
        const c = btn('Befehl kopieren', false, (e) => copy(ai.start(p.vault), e.target));
        box.append(pre, c);
      }
      box.append(mk('p', 'muted', ai.note));
      box.append(mk('div', 'su-wlabel', '2 · Prompt geben'));
      const text = neu ? p.neu : p.uebernahme;
      box.append(btn('Einrichtungs-Prompt kopieren', true, (e) => copy(text, e.target)));
      const d = mk('details'); d.append(mk('summary', 'muted', 'Prompt ansehen'), mk('pre', 'su-wcode', text));
      box.append(d);
      box.append(mk('div', 'su-wlabel', '3 · Mit der KI durchgehen'));
      box.append(mk('p', 'muted', 'Die KI stellt dir ein paar Fragen (etwa 5–10 Minuten). Wenn sie fertig ist, komm hierher zurück und klick „Prüfen“.'));
    };
    for (const a of AIS) {
      const t = mk('button', null, a.name);
      t.dataset.id = a.id;
      t.addEventListener('click', () => { st.ai = a.id; show(); });
      tabs.append(t);
    }
    if (neu && window.OrdoKI) {
      // Loop 3 F4: Einsteiger verbinden die KI mit dem Assistenten; der Prompt-Weg bleibt für Fortgeschrittene
      b.append(mk('p', 'muted', 'Ordo prüft, was schon installiert ist, und zeigt dir genau einen Schritt nach dem anderen.'));
      const r0 = mk('div', 'row');
      r0.append(btn('KI Schritt für Schritt verbinden →', true, () => window.OrdoKI.show({ back: () => window.UBSetup.show(null, 5) })));
      b.append(r0);
      const adv = mk('details', 'su-more');
      adv.append(mk('summary', null, 'Für Fortgeschrittene: Ordner per Prompt von der KI einrichten lassen'), tabs, box);
      b.append(adv);
    } else b.append(tabs, box);
    show();
    foot(b, 1, 3, 'Prüfen');
    const skip = mk('p', 'muted su-skip');
    const sk = mk('button', 'linkish', 'Ohne KI weiter – das geht auch später');
    sk.type = 'button';
    sk.addEventListener('click', () => go(5));
    skip.append(sk, document.createTextNode(' · Ordo funktioniert auch ohne KI als Übersicht für Projekte, Aufgaben und Ideen.'));
    b.append(skip);
  }

  // 4 · Prüfen
  async function check() {
    const b = frame();
    b.append(mk('h1', null, 'Hat alles geklappt?'));
    const list = mk('ul', 'su-wcheck');
    b.append(list);
    let res;
    try { res = await invoke('setup_check'); } catch (e) { b.append(mk('p', 'err', String(e))); foot(b, 2, null); return; }
    for (const c of res.checks) {
      // Offene Punkte sind kein Fehler: neutral „noch offen“ statt rotem Kreuz (Nutzertest 20.12.)
      const li = mk('li', c.ok === true ? 'ok' : c.ok === false ? 'open' : 'info');
      li.append(mk('span', 'su-wico', c.ok === true ? '✓' : c.ok === false ? '○' : '•'), mk('b', null, c.label), mk('span', 'muted', ' ' + (c.ok === false ? 'noch offen – ' : '') + c.hint));
      if (c.label === 'Regel: Arbeit festhalten' && c.ok === false) {
        li.append(btn('Regeln aktualisieren', true, async (e) => {
          e.target.disabled = true;
          try { window.UBPanels?.toast(await invoke('rules_update')); go(3); } catch (err) { e.target.disabled = false; alert(String(err)); }
        }));
      }
      list.append(li);
    }
    const bad = res.checks.filter((c) => c.ok === false && c.label !== 'Regel: Arbeit festhalten').map((c) => c.label);
    if (bad.length) {
      const fix = `Ordo meldet bei der Prüfung noch offen: ${bad.join(', ')}. Bitte erledige das (gleiche Regeln wie vorher) und sag mir dann Bescheid.`;
      const r = mk('div', 'row');
      r.append(btn('Text für die KI kopieren', false, (e) => copy(fix, e.target)));
      b.append(mk('p', 'muted', 'Gib der KI diesen Text, dann hier „Erneut prüfen“:'), r);
    }
    if (res.proposal) { const ph = mk('div'); b.append(ph); proposal(ph, res); }
    const r = mk('div', 'row');
    r.append(btn('← Zurück', false, () => go(2)), btn('Erneut prüfen', false, () => go(3)), btn('Weiter →', true, () => go(4)));
    b.append(r);
  }

  async function proposal(b, res) {
    const sec = mk('div', 'su-wbox');
    const head = mk('div', 'su-wlabel', `Vorschläge der KI · ${res.proposal_done} bestätigt, ${res.proposal_open} offen`);
    sec.append(head);
    sec.append(mk('p', 'muted', 'Hak ab, was die KI umsetzen soll. Nicht Abgehaktes bleibt, wie es ist.'));
    let tasks = [];
    try { tasks = await invoke('tasks', { rel: res.proposal }); } catch { /* Datei gerade in Arbeit */ }
    let sect = '';
    for (const t of tasks) {
      if (t.section && t.section !== sect) { sect = t.section; sec.append(mk('div', 'su-wsub', sect)); }
      const l = mk('label', 'su-wtask');
      const cb = mk('input'); cb.type = 'checkbox'; cb.checked = t.done;
      cb.addEventListener('change', async () => {
        cb.disabled = true;
        try {
          const d = new Date(); const date = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
          const [nt] = await invoke('toggle_task', { rel: res.proposal, line: t.line, raw: t.raw, done: cb.checked, date });
          Object.assign(t, nt);
          const n = tasks.filter((x) => x.done).length;
          head.textContent = `Vorschläge der KI · ${n} bestätigt, ${tasks.length - n} offen`;
        } catch (e) { cb.checked = !cb.checked; alert(String(e)); }
        cb.disabled = false;
      });
      l.append(cb, mk('span', null, ' ' + t.text));
      sec.append(l);
    }
    const r = mk('div', 'row');
    r.append(btn('„übernehmen“ für die KI kopieren', true, (e) => copy('übernehmen', e.target)));
    r.append(btn('Vorschlag als Notiz öffnen', false, () => open(res.proposal)));
    sec.append(r);
    b.append(sec);
  }

  // 5 · Richtlinien
  function guide() {
    const b = frame();
    b.append(mk('h1', null, 'Deine eigenen Richtlinien'));
    b.append(mk('p', null, 'Jeder arbeitet anders. In MEINE-ARBEITSWEISE.md steht, wie du mit KIs arbeiten willst: Sprache, was sie selbst entscheiden darf, Tabus, welche KI wofür. Die Datei gehört dir und bleibt auch ohne Ordo nutzbar.'));
    const r = mk('div', 'row');
    r.append(btn('Richtlinien-Prompt kopieren', true, (e) => copy(st.prompts.richtlinien, e.target)));
    r.append(btn('MEINE-ARBEITSWEISE.md öffnen', false, () => open('MEINE-ARBEITSWEISE.md')));
    b.append(r);
    const d = mk('details'); d.append(mk('summary', 'muted', 'Prompt ansehen'), mk('pre', 'su-wcode', st.prompts.richtlinien));
    b.append(d);
    b.append(mk('p', 'muted', 'Dieser Schritt ist freiwillig. Du kannst ihn überspringen und später nachholen.'));
    const more = mk('details', 'su-more');
    more.append(mk('summary', null, 'Für Fortgeschrittene: Wo du die Richtlinien bei welcher KI einträgst'));
    const t = mk('div', 'su-wwhere');
    for (const [k, where, how] of WHERE) {
      const row = mk('div', 'su-wrow');
      row.append(mk('b', null, k), mk('span', null, where), mk('span', 'muted', how));
      t.append(row);
    }
    more.append(t, mk('p', 'muted', 'KIs mit Dateizugriff (Claude Code, Codex, Gemini CLI) lesen die Datei über die Verweiszeile selbst. Chat-KIs im Browser brauchen den Text eingefügt.'));
    b.append(more);
    foot(b, 3, 5);
  }

  // 6 · Fertig + Entfernen
  function done() {
    const b = frame();
    const own = st.prompts?.mode === 'uebernommen';
    b.append(mk('h1', null, 'Fertig eingerichtet'));
    const ul = mk('ul', 'su-wlist');
    for (const t of [
      'Startseite (Strg+H): was jetzt dran ist und wo eine KI auf dich wartet.',
      'KI (Strg+J): Aufgaben an Claude, Codex oder Gemini geben – wenn du eine KI nutzt.',
      'Diese Einrichtung findest du jederzeit unter Einstellungen → Ordner & Einrichtung.',
    ]) ul.append(mk('li', null, t));
    b.append(ul);
    b.append(mk('div', 'su-wlabel', 'Ordo wieder entfernen'));
    b.append(mk('p', 'muted', own
      ? 'Programm deinstallieren, den Ordner „Ordo/“ in deinem Notizen-Ordner löschen und die Verweiszeile in CLAUDE.md / AGENTS.md / GEMINI.md entfernen. Deine eigenen Dateien bleiben unverändert.'
      : 'Programm deinstallieren genügt. Dein Ordner bleibt ein normaler Ordner mit Textdateien und ist weiter vollständig nutzbar.'));
    const r = mk('div', 'row');
    r.append(btn('← Zurück', false, () => go(4)));
    if (own) r.append(btn('Anleitung öffnen', false, () => open('Ordo/ENTFERNEN.md')));
    r.append(btn(window.OrdoFirst?.pending() ? 'Erstes Projekt anlegen →' : 'Zur Startseite', true, () => { localStorage.removeItem('ub.setup.step'); if (window.OrdoFirst?.pending()) window.OrdoFirst.show(); else window.UBPanels?.home?.(); }));
    b.append(r);
  }

  window.UBSetup = {
    /** Einrichtung öffnen. step: gemerkter Schritt, sonst Willkommen (neu) bzw. Prüfen (schon verbunden). */
    async show(info, step) {
      st.info = info || (await invoke('setup_info'));
      st.prompts = null;
      const saved = Number(localStorage.getItem('ub.setup.step'));
      const s = step ?? (st.info.vault ? (saved >= 2 ? saved : 3) : 0);
      window.UBNav?.enter('setup', () => window.UBSetup.show(st.info, st.step));
      go(s);
    },
    /** Nach einem Neustart mitten in der Einrichtung weitermachen. */
    pending() { return localStorage.getItem('ub.setup.step') !== null; },
  };
})();
