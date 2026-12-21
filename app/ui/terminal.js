// Ordo – KI-Terminal (Phase 16, klassische Ansicht). Leiste unten im Fenster, bleibt beim Seitenwechsel offen.
// Reiter je KI (Claude, Codex, Gemini, Shell + eigene) mit wählbarem Ordner, Befehls-Knöpfen, „Frisch starten“,
// Mitlesen, Übergabe (z. B. bei leerem Kontingent) und einer dauerhaften Verbrauchsleiste für alle KIs.
(function () {
  const { invoke, Channel } = window.__TAURI__.core;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const toast = (m, err) => window.UBPanels?.toast(m, err);
  const CKEY = 'ub.term.custom', HKEY = 'ub.term.width', OKEY = 'ub.term.open', UKEY = 'ub.term.usage', SKEY = 'ub.term.statusOpen', LKEY = 'ub.term.last';
  const LONG_INPUTS = 25, LONG_MIN = 90; // ab hier „lang – frisch starten?“

  // Befehle als Knöpfe: [Beschriftung, Befehl, Hinweis]
  const CMDS = {
    Claude: [['Zusammenfassen', '/compact', 'Verlauf zusammenfassen, spart Kontingent'], ['Neuer Chat', '/clear', 'Verlauf leeren'], ['Verbrauch', '/usage', 'Kontingent anzeigen'], ['Status', '/status'], ['Modell', '/model']],
    Codex: [['Zusammenfassen', '/compact', 'Verlauf zusammenfassen, spart Kontingent'], ['Neuer Chat', '/new', 'Verlauf leeren'], ['Verbrauch', '/status', 'Kontingent und Status anzeigen'], ['Modell', '/model'], ['Änderungen', '/diff']],
    Gemini: [['Zusammenfassen', '/compress', 'Verlauf zusammenfassen, spart Kontingent'], ['Neuer Chat', '/clear', 'Verlauf leeren'], ['Verbrauch', '/stats', 'Verbrauch dieser Sitzung'], ['Modell', '/model']],
  };
  const BASE = [
    { name: 'Claude', cmd: 'claude', color: '#D85A30', first: (m) => `claude "${m}"` },
    { name: 'Codex', cmd: 'codex', color: '#1D9E75', first: (m) => `codex "${m}"` },
    { name: 'Gemini', cmd: 'gemini', color: '#378ADD', first: (m) => `gemini -i "${m}"` },
    { name: 'Shell', cmd: 'powershell', color: '#888780' },
  ];
  const CUSTOM_COLORS = ['#7F77DD', '#D4537E', '#BA7517', '#639922'];
  const LABEL = { aus: 'nicht gestartet', läuft: 'läuft', beendet: 'beendet', kontingent: 'Kontingent leer' };
  let profiles = [], cur = null, dock = null, termsEl = null, sideEl = null, tabsEl = null, cmdsEl = null, formOpen = false, dirs = null;
  const usage = JSON.parse(localStorage.getItem(UKEY) || '{}'); // Name → { lines:[{line,at}], quota:at }
  // Gemini: alte Zeilen aus der /stats-Tabelle verwerfen, nur noch die Kurzzeile aus „Modern“
  // Gemini: keine Textzeilen mehr, nur Zähler „Chat“ (u.chat) und „Heute“ (u.day), umschaltbar
  if (usage.Gemini) usage.Gemini.lines = [];
  const GKEY = 'ub.term.gemView';
  const kTok = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + 'k' : String(n));
  const gemLine = (t) => `${t.n} ${window.UBLang?.lang === 'en' ? (t.n === 1 ? 'request' : 'requests') : (t.n === 1 ? 'Anfrage' : 'Anfragen')} · ${kTok(t.i)} Input · ${kTok(t.o)} Output`;
  const today = () => new Date().toLocaleDateString('sv'); // JJJJ-MM-TT, lokale Zeit
  function gemView(u) {
    const view = localStorage.getItem(GKEY) === 'day' ? 'day' : 'chat';
    return { view, t: view === 'day' ? (u.day?.date === today() ? u.day : null) : u.chat || null };
  }
  // Zähler aus Geminis eigenen Sitzungsdateien (~/.gemini/tmp/*/chats) → gilt für Klassisch und Modern
  async function pollGemini() {
    const p = profiles.find((x) => x.name === 'Gemini');
    const modern = p && isModern(p);
    const session = modern ? UBC().load(p).session : null;
    const r = await invoke('gemini_usage', { since: new Date().setHours(0, 0, 0, 0), session }).catch(() => null);
    if (!r) return;
    const u = usage.Gemini || (usage.Gemini = { lines: [] });
    u.day = { date: today(), ...r.day, at: r.at };
    // Modern ohne Sitzung (neuer Chat) → noch nichts; Klassisch → zuletzt geänderte Sitzung
    u.chat = r.chat && (!modern || session) ? { ...r.chat, at: r.at } : null;
    localStorage.setItem(UKEY, JSON.stringify(usage));
    drawStatus();
  }
  // Claude/Codex: nur noch Balken + Reset, alte Textzeilen (verwürfelte TUI-Zeilen, „Letzte Runde …“) weg
  const BARS = ['Claude', 'Codex'];
  for (const n of BARS) if (usage[n]) usage[n].lines = [];

  function loadProfiles() {
    let custom = [];
    try { custom = JSON.parse(localStorage.getItem(CKEY) || '[]').filter((c) => /^[\p{L}\p{N}_-]{1,40}$/u.test(c.name) && c.cmd); } catch (_) {}
    const old = new Map(profiles.map((p) => [p.name, p]));
    profiles = BASE.concat(custom.map((c, i) => ({ name: c.name, cmd: c.cmd, color: CUSTOM_COLORS[i % CUSTOM_COLORS.length], custom: true })))
      .map((p) => old.get(p.name) ? Object.assign(old.get(p.name), { cmd: p.cmd }) : Object.assign({ status: 'aus', dir: '', dirLabel: 'Workspace', mode: modeOf(p.name) }, p));
    if (!cur || !profiles.includes(cur)) cur = profiles.find((p) => p.name === localStorage.getItem(LKEY)) || profiles[0];
  }
  const UBC = () => window.UBChat;
  const canModern = (p) => !!UBC() && UBC().MODERN.includes(p.name);
  const modeOf = (name) => (window.UBChat?.MODERN.includes(name) && localStorage.getItem('ub.term.mode.' + name) === 'modern' ? 'modern' : 'klassisch');
  const isModern = (p) => p.mode === 'modern' && canModern(p);
  const chatCtx = {
    changed: () => { drawTabs(); drawCmds(); drawSide(); },
    usage: (name, line, replace) => noteUsage(name, { line, replace }),
    limits: (name, items) => noteLimits(name, items),
    gemini: () => pollGemini(),
    done: (name) => { if (name === 'Codex') pollCodex(); if (name === 'Gemini') pollGemini(); },
    login: (name, hint) => { const p = profiles.find((x) => x.name === name); if (p) p.login = hint; drawSide(); toast(hint, true); },
    quota: (name) => { noteUsage(name, { quota: true }); drawTabs(); drawSide(); toast(name + ': Kontingent leer – Übergabe an eine andere KI möglich', true); },
  };
  function setMode(p, mode) {
    p.mode = mode;
    localStorage.setItem('ub.term.mode.' + p.name, mode);
    show(p);
  }
  function tabLabel(p) {
    if (!isModern(p)) return isLong(p) ? 'lang' : p.status === 'aus' ? 'aus' : LABEL[p.status];
    const c = UBC().load(p);
    if (c.busy) return 'arbeitet …';
    if (p.status === 'kontingent') return LABEL.kontingent;
    return UBC().isLong(p) ? 'lang' : c.msgs.length ? 'Chat' : 'Chat · neu';
  }
  async function getDirs() {
    if (!dirs) dirs = await invoke('term_dirs').catch(() => [{ label: 'Workspace', path: '', project: false, code: false }]);
    return dirs;
  }
  const isLong = (p) => p.term && !p.done && (p.inputs >= LONG_INPUTS || (Date.now() - p.started) / 60000 >= LONG_MIN);
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'gerade' : m < 60 ? `vor ${m} Min` : m < 1440 ? `vor ${Math.round(m / 60)} Std` : `vor ${Math.round(m / 1440)} T`; };

  // ---------- Leiste aufbauen ----------
  function build() {
    dock = $('tdock');
    dock.innerHTML = '';
    dock.style.width = (+localStorage.getItem(HKEY) || 520) + 'px';
    const res = el('div', 'tdres');
    res.title = 'Breite ziehen';
    res.addEventListener('pointerdown', resize);
    const head = el('div', 'tdhead');
    tabsEl = el('div', 'tdtabs');
    const add = el('button', 'btn small', '+ KI');
    add.title = 'Weitere KI als Reiter hinzufügen (Name + Startbefehl)';
    add.addEventListener('click', () => { formOpen = !formOpen; drawForm(); });
    const grp = el('button', 'btn small tdgrpbtn', 'Gruppe');
    grp.title = 'Gruppenchat: mehrere KIs am selben Projekt';
    grp.addEventListener('click', () => window.UBGroup?.toggle(main));
    const close = el('button', 'btn small tdclose', '×');
    close.title = 'Terminal-Leiste schließen (laufende Terminals laufen weiter)';
    close.addEventListener('click', () => toggle(false));
    // W4 (Rami 21.12.): Terminal schwebt unten über der App (verschiebt nichts). Höhe: Klein · Halb · Groß oder am oberen Rand ziehen; ⌄ klappt zur Leiste ein.
    const modes = el('div', 'tdmodes');
    dock.classList.remove('dm-right', 'dm-full');
    dock.classList.add('dm-bottom');
    for (const [m, label, tip] of [['klein', 'Klein', 'Klein (ein Drittel)'], ['halb', 'Halb', 'Halbe Höhe'], ['gross', 'Groß', 'Fast ganze Höhe']]) {
      const b = el('button', 'btn small', label); b.dataset.m = m; b.title = tip; b.setAttribute('aria-label', tip);
      b.addEventListener('click', () => setSize(m)); modes.append(b);
    }
    const fold = el('button', 'btn small tdfold', '▾');
    fold.title = 'Einklappen – nur die Leiste bleibt (Esc)'; fold.setAttribute('aria-label', fold.title);
    fold.addEventListener('click', () => setMin(!dock.classList.contains('dm-min')));
    head.addEventListener('dblclick', (e) => { if (!e.target.closest('button,input,select')) setMin(!dock.classList.contains('dm-min')); });
    head.append(tabsEl, el('span', 'spacer'), grp, add, modes, fold, close);
    const form = el('div', 'tdform');
    form.id = 'tdform';
    cmdsEl = el('div', 'tdcmds');
    const main = el('div', 'tdmain');
    termsEl = el('div', 'tdterms');
    sideEl = el('div', 'tdside');
    main.append(termsEl, sideEl);
    dock.append(res, head, form, cmdsEl, main);
    setSize(localStorage.getItem(SZKEY) || 'halb', true);
    setMin(localStorage.getItem(MINKEY) === '1', true);
    // Strg-Kürzel der App nicht auslösen, solange man im Terminal tippt
    dock.addEventListener('keydown', (e) => {
      if (isToggleKey(e)) return;
      if ((e.ctrlKey || e.metaKey) && e.target.closest('.xterm')) e.stopPropagation();
    });
    new ResizeObserver(() => fitCur()).observe(termsEl);
    drawTabs();
    drawForm();
    show(cur);
  }

  function drawTabs() {
    if (tabsEl) {
      tabsEl.innerHTML = '';
      for (const p of profiles) {
        const b = el('button', 'tdtab' + (p === cur ? ' on' : '') + ' st-' + p.status);
        const dot = el('i');
        dot.style.background = p.color;
        b.append(dot, el('span', null, p.name));
        const dl = isModern(p) ? UBC().load(p).dirLabel : p.dirLabel;
        if (dl && dl !== 'Workspace') b.append(el('em', null, dl));
        b.append(el('small', null, tabLabel(p)));
        const n = profiles.indexOf(p) + 1;
        b.title = `${p.name} · ${isModern(p) ? 'Modern' : 'Klassisch'} · Ordner: ${dl}` + (n <= 9 ? ` · Alt+${n}` : '');
        if (isModern(p)) b.classList.add('modern');
        b.addEventListener('click', () => show(p));
        p.tabEl = b;
        tabsEl.append(b);
      }
    }
    $('termBtn')?.classList.toggle('live', profiles.some((p) => p.status === 'läuft'));
    paintTabs();
    drawStatus();
  }

  // E3 (20.12.2026): sichtbarer Zustand je KI – arbeitet (pulsiert), bereit, aus – plus Punkt bei neuer Ausgabe
  function activity(p) {
    if (isModern(p)) {
      const c = UBC().load(p);
      if (c.busy) return 'arbeitet';
      return c.msgs.length ? 'bereit' : 'aus';
    }
    if (!p.term) return 'aus';
    if (p.status === 'kontingent') return 'kontingent';
    if (p.done) return 'beendet';
    return p.lastOut && Date.now() - p.lastOut < 3500 ? 'arbeitet' : 'bereit';
  }
  const ACT = { arbeitet: 'arbeitet gerade', bereit: 'bereit – wartet auf dich', aus: 'nicht gestartet', beendet: 'beendet', kontingent: 'Kontingent leer' };
  let paintQueued = false;
  function paintTabs() {
    if (paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(() => {
      paintQueued = false;
      for (const p of profiles) {
        const a = activity(p);
        if (isModern(p)) { const busy = a === 'arbeitet'; if (p.wasBusy && !busy && p !== cur) p.unread = true; p.wasBusy = busy; }
        if (!p.tabEl) continue;
        p.tabEl.dataset.act = a;
        p.tabEl.classList.toggle('unread', !!p.unread && p !== cur);
        p.tabEl.setAttribute('aria-label', `${p.name}: ${ACT[a]}${p.unread && p !== cur ? ', neue Ausgabe' : ''}`);
      }
      const busy = profiles.filter((p) => activity(p) === 'arbeitet').length;
      const btn = $('termBtn');
      if (btn) { btn.dataset.busy = busy || ''; btn.classList.toggle('unread', profiles.some((p) => p.unread)); }
    });
  }
  // Schnell wechseln: Alt+1…9, Strg+Tab / Strg+Umschalt+Tab
  document.addEventListener('keydown', (e) => {
    if (!dock || dock.hidden || !profiles.length) return;
    let next = null;
    if (e.altKey && !e.ctrlKey && /^[1-9]$/.test(e.key)) next = profiles[+e.key - 1];
    else if (e.ctrlKey && e.key === 'Tab') { const i = profiles.indexOf(cur); next = profiles[(i + (e.shiftKey ? -1 : 1) + profiles.length) % profiles.length]; }
    if (!next) return;
    e.preventDefault(); e.stopPropagation();
    show(next);
  }, true);

  function drawForm() {
    const f = $('tdform');
    f.innerHTML = '';
    f.hidden = !formOpen;
    if (!formOpen) return;
    const name = el('input');
    name.placeholder = 'Name, z. B. Aider';
    const cmd = el('input');
    cmd.placeholder = 'Startbefehl, z. B. aider oder ollama run llama3';
    cmd.style.flex = '1';
    const err = el('span', 'err');
    const ok = el('button', 'btn small primary', 'Hinzufügen');
    ok.addEventListener('click', () => {
      const n = name.value.trim(), c = cmd.value.trim();
      if (!/^[\p{L}\p{N}_-]{1,40}$/u.test(n)) { err.textContent = 'Name: nur Buchstaben, Ziffern, - und _'; return; }
      if (!c) { err.textContent = 'Startbefehl fehlt'; return; }
      if (profiles.some((p) => p.name.toLowerCase() === n.toLowerCase())) { err.textContent = 'Den Namen gibt es schon'; return; }
      const list = JSON.parse(localStorage.getItem(CKEY) || '[]');
      list.push({ name: n, cmd: c });
      localStorage.setItem(CKEY, JSON.stringify(list));
      loadProfiles();
      formOpen = false;
      drawTabs(); drawForm();
      show(profiles.find((p) => p.name === n));
    });
    const row = el('div', 'row');
    row.append(name, cmd, ok, err);
    f.append(row);
    const mine = profiles.filter((p) => p.custom);
    if (mine.length) {
      const l = el('div', 'row small muted');
      l.append(el('span', null, 'Eigene:'));
      for (const p of mine) {
        const x = el('button', 'btn small', p.name + ' ×');
        x.title = 'Reiter entfernen';
        x.addEventListener('click', () => {
          if (p.status === 'läuft' && !confirm(`${p.name} läuft noch. Beenden und Reiter entfernen?`)) return;
          stop(p);
          localStorage.setItem(CKEY, JSON.stringify(JSON.parse(localStorage.getItem(CKEY) || '[]').filter((c) => c.name !== p.name)));
          p.el?.remove();
          loadProfiles(); drawTabs(); drawForm(); show(cur);
        });
        l.append(x);
      }
      f.append(l);
    }
  }

  // ---------- Reiter zeigen / starten ----------
  function show(p) {
    cur = p;
    if (p) p.unread = false;
    localStorage.setItem(LKEY, p.name);
    for (const q of profiles) {
      if (q.el) q.el.hidden = q !== p || isModern(q);
      if (q.cel) q.cel.hidden = q !== p || !isModern(q);
    }
    if (!p.el) {
      p.el = el('div', 'tdterm');
      termsEl.append(p.el);
    }
    if (isModern(p)) { p.el.hidden = true; UBC().mount(p, termsEl, chatCtx).hidden = false; }
    else if (!p.term) placeholder(p);
    drawTabs();
    drawCmds();
    drawSide();
    requestAnimationFrame(() => { fitCur(); p.term?.focus(); });
  }

  async function placeholder(p) {
    p.el.innerHTML = '';
    const box = el('div', 'tdstart');
    box.append(el('p', null, p.status === 'beendet' ? `${p.name} wurde beendet.` : `${p.name} ist nicht gestartet.`));
    const row = el('div', 'row');
    const sel = el('select');
    sel.title = 'In welchem Ordner soll die KI arbeiten?';
    row.append(el('span', 'muted small', 'Ordner:'), sel);
    const b = el('button', 'btn primary', p.status === 'beendet' ? 'Neu starten' : 'Starten');
    b.addEventListener('click', () => start(p));
    box.append(row, b, el('p', 'muted small', 'Startbefehl: ' + p.cmd));
    p.el.append(box);
    const list = await getDirs();
    const opts = list.map((d) => [d.label + (d.code ? ' (Code)' : ''), d.path, d.label]);
    if (p.dir && !opts.some((o) => o[1] === p.dir)) opts.push([p.dirLabel, p.dir, p.dirLabel]);
    opts.push(['Anderer Ordner …', '?', '']);
    for (const [label, path] of opts) { const o = el('option', null, label); o.value = path; sel.append(o); }
    sel.value = p.dir;
    sel.addEventListener('change', () => {
      let path = sel.value, label = opts.find((o) => o[1] === path)?.[2] || '';
      if (path === '?') {
        path = (prompt('Voller Pfad des Ordners, z. B. D:\\Projekte\\mein-projekt', p.dir || '') || '').trim();
        if (!path) { sel.value = p.dir; return; }
        label = path.split(/[\\/]/).filter(Boolean).pop() || path;
      }
      p.dir = path;
      p.dirLabel = path ? label : 'Workspace';
      drawTabs();
      placeholder(p);
    });
  }

  function theme() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n, d) => cs.getPropertyValue(n).trim() || d;
    return { background: v('--panel', '#16161d'), foreground: v('--text', '#dcd7ba'), cursor: v('--accent', '#7e9cd8'), selectionBackground: v('--line2', '#54546d') };
  }

  function noteUsage(name, patch) {
    const u = usage[name] || (usage[name] = { lines: [] });
    if (patch.line && patch.replace) u.lines = [{ line: patch.line, at: Date.now() }];
    else if (patch.line) {
      u.lines = u.lines.filter((x) => x.line !== patch.line);
      u.lines.unshift({ line: patch.line, at: Date.now() });
      u.lines = u.lines.slice(0, 4);
    }
    if (patch.quota) u.quota = Date.now();
    localStorage.setItem(UKEY, JSON.stringify(usage));
    drawStatus();
  }

  async function start(p, firstMsg) {
    p.el.innerHTML = '';
    const term = new window.Terminal({ fontFamily: '"Cascadia Mono", Consolas, monospace', fontSize: 13, cursorBlink: true, scrollback: 5000, theme: theme() });
    const fit = new window.FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open(p.el);
    // Strg+C kopiert, wenn etwas markiert ist (sonst Abbruch an die KI); Strg+V fügt ein
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'c' && term.hasSelection()) { navigator.clipboard.writeText(term.getSelection()); term.clearSelection(); return false; }
      if (e.ctrlKey && e.key.toLowerCase() === 'v') return false; // Browser fügt ein, xterm übernimmt
      return true;
    });
    Object.assign(p, { term, fit, id: p.name + '-' + Date.now(), status: 'läuft', started: Date.now(), inputs: 0, done: false, login: null });
    try { fit.fit(); } catch (_) {}
    const ch = new Channel();
    ch.onmessage = (ev) => {
      if (ev.kind === 'data') { term.write(ev.data); p.lastOut = Date.now(); if (p !== cur || !dock || dock.hidden) p.unread = true; paintTabs(); }
      else if (ev.kind === 'usage') noteUsage(p.name, { line: ev.line });
      else if (ev.kind === 'quota') { p.status = 'kontingent'; noteUsage(p.name, { quota: true }); drawTabs(); drawSide(); toast(`${p.name}: Kontingent leer – Übergabe an eine andere KI möglich`, true); }
      else if (ev.kind === 'login') { p.login = ev.hint; drawSide(); toast(ev.hint, true); }
      else if (ev.kind === 'limits') noteLimits(p.name, ev.items);
      else if (ev.kind === 'exit') {
        term.write(`\r\n\x1b[2m[${p.name} beendet${ev.code != null ? ' · Code ' + ev.code : ''}]\x1b[0m\r\n`);
        if (p.login) term.write(`\x1b[33m🔑 ${p.login}\x1b[0m\r\n`);
        p.status = p.status === 'kontingent' ? 'kontingent' : 'beendet';
        p.done = true;
        drawTabs(); drawCmds(); drawSide();
      }
    };
    term.onData((d) => {
      if (p.done) return;
      if (d.includes('\r')) { p.inputs++; if (p.inputs === LONG_INPUTS) { drawTabs(); drawCmds(); } }
      invoke('term_write', { id: p.id, data: d }).catch(() => {});
    });
    const cmd = firstMsg && p.first ? p.first(firstMsg) : p.cmd;
    try {
      await invoke('term_open', { id: p.id, name: p.name, cmd, dir: p.dir || null, cols: term.cols, rows: term.rows, on: ch });
    } catch (e) {
      term.write('\x1b[31m' + e + '\x1b[0m\r\n');
      p.status = 'beendet'; p.done = true;
    }
    if (firstMsg && !p.first && !p.done) setTimeout(() => send(p, firstMsg), 3000);
    drawTabs(); drawCmds(); drawSide();
    term.focus();
  }

  // Text an die KI schicken; Enter getrennt, damit Menüs (z. B. /-Vorschläge) sauber schließen
  async function send(p, text) {
    if (!p.term || p.done) return;
    await invoke('term_write', { id: p.id, data: text }).catch(() => {});
    setTimeout(() => invoke('term_write', { id: p.id, data: '\r' }).catch(() => {}), 150);
    p.inputs++;
    p.term.focus();
  }

  function stop(p) {
    if (p.id && !p.done) invoke('term_close', { id: p.id }).catch(() => {});
    p.term?.dispose();
    Object.assign(p, { term: null, fit: null, id: null, done: true, status: 'aus' });
  }

  function fitCur() {
    const p = cur;
    if (!p?.term || dock?.hidden || p.el.hidden) return;
    try { p.fit.fit(); } catch (_) { return; }
    if (p.id && !p.done) invoke('term_resize', { id: p.id, cols: p.term.cols, rows: p.term.rows }).catch(() => {});
  }

  // ---------- Befehls-Knöpfe + Frisch starten ----------
  function drawCmds() {
    if (!cmdsEl) return;
    cmdsEl.innerHTML = '';
    const p = cur;
    if (!p) return;
    if (canModern(p)) {
      const sw = el('div', 'tdmode');
      for (const [m, label] of [['klassisch', 'Terminal'], ['modern', 'Chat']]) {
        const b = el('button', p.mode === m || (m === 'klassisch' && !isModern(p)) ? 'on' : '', label);
        b.title = m === 'modern' ? 'Chat-Ansicht wie in den Apps (eigener Chat, nicht derselbe wie im Terminal)' : 'Echtes Terminal';
        b.addEventListener('click', () => setMode(p, m));
        sw.append(b);
      }
      cmdsEl.append(sw);
    }
    if (isModern(p)) { cmdsEl.hidden = false; modernCmds(p, ++cmdTok); return; }
    if (!p.term || p.done) { cmdsEl.hidden = !canModern(p); return; }
    cmdsEl.hidden = false;
    cmdsEl.append(el('span', 'muted small', '📁 ' + p.dirLabel));
    for (const [label, c, hint] of CMDS[p.name] || []) {
      const b = el('button', 'btn small', label);
      b.title = (hint ? hint + ' · ' : '') + c;
      b.addEventListener('click', () => send(p, c));
      cmdsEl.append(b);
    }
    if (p.name !== 'Shell') {
      const f = el('button', 'btn small' + (isLong(p) ? ' primary' : ''), isLong(p) ? 'Lang – frisch starten' : 'Frisch starten');
      f.title = 'Stand in UEBERGABE.md sichern, Sitzung beenden und mit kurzem Verlauf neu starten (spart Kontingent)';
      f.addEventListener('click', () => freshStart(p));
      cmdsEl.append(el('span', 'spacer'), f);
    }
  }

  let cmdTok = 0;
  async function modernCmds(p, tok) {
    const c = UBC().load(p);
    const sel = el('select');
    sel.title = 'Ordner für diesen Chat (Wechsel = neuer Chat)';
    const list = await getDirs();
    if (cur !== p || !isModern(p) || tok !== cmdTok) return; // inzwischen neu gezeichnet
    const opts = list.map((d) => [d.label + (d.code ? ' (Code)' : ''), d.path, d.label]);
    if (c.dir && !opts.some((o) => o[1] === c.dir)) opts.push([c.dirLabel, c.dir, c.dirLabel]);
    for (const [label, path] of opts) { const o = el('option', null, '📁 ' + label); o.value = path; sel.append(o); }
    sel.value = c.dir;
    sel.addEventListener('change', () => {
      if (c.msgs.length && !confirm('Ordner wechseln startet einen neuen Chat. Weiter?')) { sel.value = c.dir; return; }
      UBC().reset(p, { dir: sel.value, dirLabel: opts.find((o) => o[1] === sel.value)?.[2] || 'Workspace' });
    });
    const nw = el('button', 'btn small', 'Neuer Chat');
    nw.title = 'Sitzung vergessen und neu anfangen';
    nw.addEventListener('click', () => { if (!c.msgs.length || confirm('Neuen Chat beginnen? Der bisherige Verlauf wird ausgeblendet.')) UBC().reset(p); });
    cmdsEl.append(sel, nw);
    if (c.context) cmdsEl.append(el('span', 'muted small', 'Kontext ' + Math.round(c.context / 1000) + 'k Tokens'));
    const long = UBC().isLong(p);
    const f = el('button', 'btn small' + (long ? ' primary' : ''), long ? 'Lang – frisch starten' : 'Frisch starten');
    f.title = 'Stand in UEBERGABE.md sichern und einen neuen, kurzen Chat damit beginnen (spart Kontingent)';
    f.addEventListener('click', () => freshStart(p));
    cmdsEl.append(el('span', 'spacer'), f);
  }

  async function handoff(from, to, note) {
    const path = await invoke('term_handoff', { from: from.name, to: to.name, note: note || '', date: window.UBPanels.api.today() });
    return path;
  }

  async function freshStart(p) {
    if (!confirm(`${p.name} frisch starten? Der Stand wird in der Übergabe gesichert, der lange Verlauf fällt weg.`)) return;
    try {
      const path = await handoff(p, p, 'Frisch gestartet, weil der Verlauf lang wurde.');
      if (isModern(p)) { UBC().reset(p, { first: `Lies ${path} und mach dort weiter, wo du aufgehört hast.` }); toast(`${p.name} frisch gestartet · Stand in ${path}`); return; }
      stop(p);
      show(p);
      await start(p, `Lies ${path} und mach dort weiter, wo du aufgehört hast.`);
      toast(`${p.name} frisch gestartet · Stand in ${path}`);
    } catch (e) { toast(String(e), true); }
  }

  // ---------- Seitenleiste: Mitlesen + Übergabe ----------
  function lastLine(t) {
    const b = t.buffer.active;
    for (let i = b.baseY + b.cursorY; i >= 0; i--) {
      const l = b.getLine(i)?.translateToString(true).trim();
      if (l && !/^[─━═╭╮╰╯│┃\s>]+$/.test(l)) return l;
    }
    return '';
  }

  function drawSide() {
    if (!sideEl) return;
    sideEl.innerHTML = '';
    if (cur?.login) {
      const lg = el('div', 'tdcard warn');
      lg.append(el('div', 'rlabel', 'Anmeldung abgelaufen'), el('p', 'small', cur.login));
      const ok = el('button', 'btn small', 'Erledigt');
      ok.title = 'Hinweis ausblenden (nach dem Neu-Anmelden)';
      ok.addEventListener('click', () => { cur.login = null; drawSide(); });
      lg.append(ok);
      sideEl.append(lg);
    }
    const peek = el('div', 'tdcard');
    peek.append(el('div', 'rlabel', 'Andere Terminals'));
    const others = profiles.filter((p) => p !== cur && (isModern(p) ? UBC().load(p).msgs.length : p.term));
    if (!others.length) peek.append(el('p', 'muted small', 'Keine anderen Terminals offen.'));
    for (const p of others) {
      const r = el('div', 'tdpeek');
      const dot = el('i');
      dot.style.background = p.color;
      const line = isModern(p) ? UBC().lastText(p) : lastLine(p.term);
      r.dataset.act = activity(p);
      r.append(dot, el('b', null, p.name), el('span', null, line.length > 70 ? line.slice(0, 70) + '…' : line || '…'));
      r.title = 'Zu ' + p.name + ' wechseln';
      r.addEventListener('click', () => show(p));
      peek.append(r);
    }
    peek.append(el('p', 'muted small', `KIs können mitlesen: ${window.UBPath?.hub || 'Hub'}/Terminal/<Name>.md`));
    peek.append(el('p', 'muted small tdkeys', 'Schnell wechseln: Alt+1 … 9 · Strg+Tab'));
    sideEl.append(peek);

    const targets = profiles.filter((p) => p !== cur && p.name !== 'Shell');
    if (cur && cur.name !== 'Shell' && targets.length) {
      const h = el('div', 'tdcard' + (cur.status === 'kontingent' ? ' warn' : ''));
      h.append(el('div', 'rlabel', cur.status === 'kontingent' ? 'Kontingent leer – übergeben' : 'An andere KI übergeben'));
      h.append(el('p', 'muted small', `Letzter Verlauf von ${cur.name} und geänderte Dateien gehen an die nächste KI.`));
      const sel = el('select');
      for (const t of targets) sel.append(el('option', null, t.name));
      const note = el('input');
      note.placeholder = 'Hinweis (optional)';
      const go = el('button', 'btn small primary', 'Übergeben');
      go.addEventListener('click', async () => {
        const from = cur, to = profiles.find((p) => p.name === sel.value);
        go.disabled = true;
        try {
          const path = await handoff(from, to, note.value);
          const msg = `Lies ${path} und mach dort weiter, wo ${from.name} aufgehört hat.`;
          if (isModern(to)) { show(to); if (UBC().load(to).busy) throw new Error(to.name + ' arbeitet gerade – gleich nochmal'); UBC().send(to, msg); }
          else if (to.term && !to.done) { show(to); await send(to, msg); }
          else { to.dir = from.dir; to.dirLabel = from.dirLabel; show(to); await start(to, msg); }
          toast(`Übergabe an ${to.name} · ${path}`);
        } catch (e) { toast(String(e), true); go.disabled = false; }
      });
      h.append(sel, note, go);
      sideEl.append(h);
    }
    if (isModern(cur)) return;
    if (cur?.term && cur.done) {
      const r = el('button', 'btn small', 'Neu starten');
      r.addEventListener('click', () => { const p = cur; stop(p); start(p); });
      sideEl.append(r);
    } else if (cur?.term) {
      const s = el('button', 'btn small', 'Beenden');
      s.addEventListener('click', () => { if (confirm(`${cur.name} beenden?`)) { const p = cur; stop(p); placeholder(p); drawTabs(); drawCmds(); drawSide(); } });
      sideEl.append(s);
    }
  }
  setInterval(() => {
    if (dock && !dock.hidden && !(sideEl?.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName))) drawSide();
    drawStatus();
    paintTabs();
  }, 3000);
  setInterval(paintTabs, 1200);

  // ---------- Verbrauchsleiste (immer sichtbar, ein-/ausklappbar) ----------
  function drawStatus() {
    window.UBMini?.();
    const s = $('tstatus');
    if (!s) return;
    const inpage = s.classList.contains('inpage');
    const open = inpage || localStorage.getItem(SKEY) === '1';
    s.innerHTML = '';
    s.classList.toggle('open', open);
    const row = el('div', 'tsrow');
    const tg = el('button', 'tstoggle', open ? '▾ Verbrauch' : '▸ Verbrauch');
    tg.title = 'Verbrauch aller KIs ein-/ausklappen';
    tg.addEventListener('click', () => { localStorage.setItem(SKEY, open ? '0' : '1'); drawStatus(); });
    row.append(tg);
    const list = profiles.length ? profiles : BASE;
    for (const p of list.filter((x) => x.name !== 'Shell')) {
      const u = usage[p.name] || { lines: [] };
      const chip = el('span', 'tschip' + (p.status === 'kontingent' || (u.quota && Date.now() - u.quota < 5 * 3600e3) ? ' warn' : ''));
      const dot = el('i');
      dot.style.background = p.color;
      const state = p.status === 'läuft' ? (isLong(p) ? 'läuft · lang' : 'läuft') : p.status === 'kontingent' ? 'Kontingent leer' : u.quota && Date.now() - u.quota < 5 * 3600e3 ? 'leer ' + ago(u.quota) : '';
      const lim = limitsOf(u);
      const gv = p.name === 'Gemini' ? gemView(u) : null;
      const last = lim.length ? lim.map((x) => `${x.label} ${x.used} %`).join(' · ') : gv ? (gv.t ? (gv.view === 'day' ? 'heute ' : '') + gemLine(gv.t) : '') : u.lines[0]?.line || '';
      if (lim.some((x) => x.used >= 90)) chip.classList.add('warn');
      chip.append(dot, el('b', null, p.name), el('span', null, [state, last.length > 52 ? last.slice(0, 52) + '…' : last].filter(Boolean).join(' · ') || '–'));
      chip.title = 'Zu ' + p.name + ' im Terminal';
      chip.addEventListener('click', () => { toggle(true); show(profiles.find((x) => x.name === p.name) || cur); });
      row.append(chip);
    }
    if (!inpage) s.append(row);
    if (!open) return;
    const grid = el('div', 'tsgrid');
    for (const p of list.filter((x) => x.name !== 'Shell')) {
      const u = usage[p.name] || { lines: [] };
      const c = el('div', 'tdcard');
      const h = el('div', 'tshead');
      const dot = el('i');
      dot.style.background = p.color;
      if (!p.term || p.done) dot.style.opacity = '.35'; // grauer Punkt = läuft gerade nicht (Nutzertest: grüner Punkt neben „aus“ verwirrte)
      h.append(dot, el('b', null, p.name), el('span', 'muted small', LABEL[p.status] || 'nicht gestartet'));
      c.append(h);
      if (isModern(p) && p.chat) c.append(el('p', 'small muted', `Modern · 📁 ${p.chat.dirLabel} · Kontext ${Math.round((p.chat.context || 0) / 1000)}k Tokens${UBC().isLong(p) ? ' · lang' : ''}`));
      if (p.term && !p.done) c.append(el('p', 'small muted', `📁 ${p.dirLabel} · seit ${Math.round((Date.now() - p.started) / 60000)} Min · ${p.inputs} Eingaben${isLong(p) ? ' · lang' : ''}`));
      if (u.quota) c.append(el('p', 'small err', 'Kontingent leer gemeldet ' + ago(u.quota)));
      const gem = p.name === 'Gemini'; // Gemini: /stats ist eine große Tabelle → nur Kurzzeile aus „Modern“, kein „Abfragen“
      const lim = limitsOf(u);
      if (BARS.includes(p.name)) {
        // nur Balken + Reset (Claude: aus „Modern“ automatisch bzw. /usage in Klassisch; Codex: aus den Sitzungsdateien)
        if (!lim.length) c.append(el('p', 'small muted', p.name === 'Claude' ? 'Noch keine Verbrauchsdaten. Sie erscheinen, sobald Claude hier gearbeitet hat.' : 'Noch keine Verbrauchsdaten. Sie erscheinen nach der ersten Antwort von Codex.'));
        for (const x of lim) c.append(limitBar(x));
        if (lim.length) c.append(el('p', 'small muted', 'Stand ' + ago(u.limits.at)));
      } else if (gem) {
        // kleiner eckiger Schalter: dieser Chat | heute (alle Chats)
        const { view, t } = gemView(u);
        const sw = el('div', 'tsswitch');
        for (const [v, label, hint] of [['chat', 'Chat', 'Dieser Chat (beginnt bei „Neuer Chat“ von vorn)'], ['day', 'Heute', 'Alle Gemini-Chats heute']]) {
          const b = el('button', view === v ? 'on' : '', label);
          b.title = hint;
          b.addEventListener('click', () => { localStorage.setItem(GKEY, v); drawStatus(); });
          sw.append(b);
        }
        h.append(el('span', 'spacer'), sw);
        if (t) c.append(el('p', 'small tsline', gemLine(t)), el('p', 'small muted', 'Stand ' + ago(t.at)));
        else c.append(el('p', 'small muted', view === 'day' ? 'Heute noch keine Gemini-Anfrage.' : 'Zählt automatisch nach jeder Antwort (Klassisch und Modern).'));
      } else {
        if (!u.lines.length) c.append(el('p', 'small muted', 'Noch keine Verbrauchsangabe. „Abfragen“ zeigt sie, solange die KI läuft.'));
        for (const x of u.lines) c.append(el('p', 'small tsline', `${x.line}  ·  ${ago(x.at)}`));
      }
      const q = !gem && CMDS[p.name]?.find((x) => x[0] === 'Verbrauch');
      if (q) {
        const b = el('button', 'btn small', p.name === 'Codex' ? 'Aktualisieren' : 'Abfragen');
        b.title = p.name === 'Codex' ? 'Stand aus den Codex-Sitzungen neu lesen' : `Schickt ${q[1]} an ${p.name}`;
        b.addEventListener('click', () => {
          if (p.name === 'Codex') { pollCodex(true); return; }
          const pr = profiles.find((x) => x.name === p.name);
          if (pr && isModern(pr)) { toast('In der modernen Ansicht kommt der Verbrauch nach jeder Antwort automatisch'); return; }
          if (!pr?.term || pr.done) { toast(`${p.name} läuft nicht – erst im Terminal starten`, true); return; }
          toggle(true); show(pr); send(pr, q[1]);
        });
        c.append(b);
      }
      grid.append(c);
    }
    s.append(grid);
  }

  // ---------- Kontingent-Balken ----------
  // Fenster nach dem Reset gelten als 0 %
  function limitsOf(u) {
    const items = u.limits?.items || [];
    const now = Date.now() / 1000;
    return items.map((x) => (x.reset_at && x.reset_at < now ? Object.assign({}, x, { used: 0, reset: '', reset_at: null, gone: true }) : x));
  }
  function resetText(x) {
    if (x.gone) return 'zurückgesetzt';
    if (x.reset_at) {
      const d = new Date(x.reset_at * 1000), now = new Date();
      const hm = d.toLocaleTimeString(window.UBLang?.lang === 'en' ? 'en-US' : 'de-DE', { hour: '2-digit', minute: '2-digit' });
      const days = Math.round((new Date(d.toDateString()) - new Date(now.toDateString())) / 864e5);
      return 'Reset ' + (days === 0 ? 'heute ' + hm : days === 1 ? 'morgen ' + hm : d.toLocaleDateString(window.UBLang?.lang === 'en' ? 'en-US' : 'de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }) + ' ' + hm);
    }
    return x.reset ? 'Reset ' + x.reset : '';
  }
  function limitBar(x) {
    const r = el('div', 'tslim');
    const bar = el('span', 'tsbar');
    const fill = el('i');
    fill.style.width = Math.min(100, x.used) + '%';
    if (x.used >= 90) fill.className = 'hi'; else if (x.used >= 70) fill.className = 'mid';
    bar.append(fill);
    r.append(el('b', null, x.label), bar, el('span', 'tspct', x.used + ' %'), el('span', 'muted', resetText(x)));
    return r;
  }
  function noteLimits(name, items, at) {
    if (!items?.length) return;
    const u = usage[name] || (usage[name] = { lines: [] });
    u.limits = { items, at: at || Date.now() };
    localStorage.setItem(UKEY, JSON.stringify(usage));
    drawStatus();
  }
  // Codex: Stand automatisch aus den Sitzungsdateien (jede Minute, nach jeder Antwort und auf Knopfdruck)
  async function pollCodex(manual) {
    const r = await invoke('codex_limits').catch(() => null);
    if (r?.items?.length) { noteLimits('Codex', r.items, r.at); if (manual) toast('Codex-Kontingent aktualisiert'); }
    else if (manual) toast('Noch kein Codex-Stand gefunden – kommt nach der ersten Antwort', true);
  }

  // ---------- Höhe + Ein/Aus ----------
  const SZKEY = 'ub.term.size', MINKEY = 'ub.term.min';
  const SIZES = { klein: () => innerHeight * 0.32, halb: () => innerHeight * 0.5, gross: () => innerHeight - 112 };
  const clampH = (h) => Math.max(180, Math.min(innerHeight - 112, h));
  // Größe: 'klein' | 'halb' | 'gross' oder Pixel (frei gezogen); wird gemerkt
  function setSize(m, quiet) {
    if (!dock) return;
    const h = SIZES[m] ? SIZES[m]() : +m || SIZES.halb();
    dock.style.setProperty('--th', Math.round(clampH(h)) + 'px');
    dock.dataset.size = SIZES[m] ? m : 'frei';
    dock.querySelectorAll('.tdmodes button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    localStorage.setItem(SZKEY, String(m));
    if (!quiet) setMin(false);
    requestAnimationFrame(() => fitCur());
  }
  function setMin(on, quiet) {
    if (!dock) return;
    dock.classList.toggle('dm-min', on);
    localStorage.setItem(MINKEY, on ? '1' : '0');
    const f = dock.querySelector('.tdfold');
    if (f) { f.textContent = on ? '▴' : '▾'; f.title = on ? 'Wieder aufklappen' : 'Einklappen – nur die Leiste bleibt (Esc)'; }
    if (!on && !quiet) requestAnimationFrame(() => { fitCur(); cur?.term?.focus(); });
  }
  window.addEventListener('resize', () => { if (dock && !dock.classList.contains('embedded')) setSize(localStorage.getItem(SZKEY) || 'halb', true); });
  function resize(e) {
    e.preventDefault();
    const startY = e.clientY, startH = dock.offsetHeight;
    document.body.classList.add('tdragging');
    const move = (ev) => { dock.style.setProperty('--th', clampH(startH + startY - ev.clientY) + 'px'); if (dock.classList.contains('dm-min')) setMin(false, true); };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('tdragging');
      setSize(Math.round(dock.offsetHeight), true);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // W4: Auf der KI-Seite sitzt das Terminal fest in der Seite; sonst rechts als Leiste (gleiche Sitzung)
  let prevOpen = null;
  function embed(host) {
    if (!dock) { loadProfiles(); build(); }
    if (prevOpen === null) prevOpen = !dock.hidden;
    host.append(dock);
    dock.classList.add('embedded');
    dock.hidden = false;
    $('termBtn')?.classList.add('on');
    requestAnimationFrame(() => fitCur());
  }
  function unembed() {
    if (!dock || !dock.classList.contains('embedded')) return;
    dock.classList.remove('embedded');
    document.querySelector('main')?.after(dock);
    dock.hidden = !prevOpen;
    prevOpen = null;
    $('termBtn')?.classList.toggle('on', !dock.hidden);
    if (!dock.hidden) requestAnimationFrame(() => fitCur());
  }
  // Seite gewechselt, während das Terminal in der KI-Seite steckte → zurück an den Rand
  new MutationObserver(() => { if (dock?.classList.contains('embedded') && !dock.isConnected) unembed(); }).observe($('note'), { childList: true, subtree: true });

  function toggle(on) {
    if (!dock) { loadProfiles(); build(); }
    if (dock.classList.contains('embedded')) {
      // auf der KI-Seite: Knopf springt nur zum Terminal
      dock.scrollIntoView({ behavior: 'smooth', block: 'start' });
      requestAnimationFrame(() => cur?.term?.focus());
      return;
    }
    dock.hidden = on === undefined ? !dock.hidden : !on;
    $('termBtn')?.classList.toggle('on', !dock.hidden);
    localStorage.setItem(OKEY, dock.hidden ? '0' : '1');
    if (!dock.hidden) requestAnimationFrame(() => { fitCur(); cur?.term?.focus(); });
  }

  // „Terminal hier“ aus dem Projekt-Hub: KI im Projektordner (oder Code-Ordner) starten
  // W15: eine KI im Vault-Ordner (nicht im Projekt) mit einem fertigen Auftrag starten
  async function askVault(msg, kiName = 'Claude') {
    toggle(true);
    const p = profiles.find((x) => x.name === kiName) || profiles[0];
    const d = (await getDirs()).find((x) => !x.project) || { label: 'Workspace', path: '' };
    if (isModern(p)) { show(p); UBC().reset(p, { dir: d.path, dirLabel: d.label, first: msg }); return; }
    if (p.term && !p.done) {
      if (!confirm(p.name + ' läuft gerade in „' + p.dirLabel + '“. Beenden und zum Einsortieren neu starten?')) { show(p); return; }
      stop(p);
    }
    p.dir = d.path; p.dirLabel = d.label; show(p);
    await start(p, msg);
  }
  async function openProject(name, kiName) {
    toggle(true);
    const p = profiles.find((x) => x.name === (kiName || localStorage.getItem(LKEY))) || profiles[0];
    const d = (await getDirs()).find((x) => x.project && x.label === name);
    if (!d) { toast('Projektordner nicht gefunden: ' + name, true); return; }
    const first = d.code
      ? `Wir arbeiten am Code von Projekt ${name}. Lies zuerst die Regeln und Aufgaben in diesem Ordner und sag mir kurz den Stand.`
      : `Wir arbeiten am Projekt ${name}. Lies zuerst TASKS.md und STAND.md (falls vorhanden) und sag mir kurz den Stand.`;
    if (isModern(p)) {
      const c = UBC().load(p);
      show(p);
      if (c.dir === d.path && c.msgs.length) return;
      if (c.msgs.length && !confirm(`Der Chat mit ${p.name} läuft in „${c.dirLabel}“. Neuen Chat im Projekt „${name}“ beginnen?`)) return;
      UBC().reset(p, { dir: d.path, dirLabel: name, first });
      return;
    }
    if (p.term && !p.done) {
      if (p.dir === d.path) { show(p); return; }
      if (!confirm(`${p.name} läuft gerade in „${p.dirLabel}“. Beenden und im Projekt „${name}“ neu starten?`)) { show(p); return; }
      stop(p);
    }
    p.dir = d.path;
    p.dirLabel = name;
    show(p);
    const msg = d.code
      ? `Wir arbeiten am Code von Projekt ${name}. Lies zuerst die Regeln und Aufgaben in diesem Ordner und sag mir kurz den Stand.`
      : `Wir arbeiten am Projekt ${name}. Lies zuerst TASKS.md und STAND.md (falls vorhanden) und sag mir kurz den Stand.`;
    await start(p, msg);
  }

  const isToggleKey = (e) => (e.ctrlKey || e.metaKey) && (e.key === '`' || e.key === 'ö' || e.key === 'Ö' || e.code === 'Backquote');
  document.addEventListener('keydown', (e) => { if (isToggleKey(e)) { e.preventDefault(); toggle(); } });
  // W4: Esc klappt das schwebende Terminal ein – nicht beim Tippen im Terminal (Claude braucht Esc zum Unterbrechen)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !dock || dock.hidden || dock.classList.contains('embedded') || dock.classList.contains('dm-min')) return;
    if (document.querySelector('dialog[open]') || e.target.closest?.('.xterm,input,textarea,select,[contenteditable]')) return;
    setMin(true);
  });
  $('termBtn')?.addEventListener('click', () => toggle());
  loadProfiles();
  drawStatus();
  pollCodex();
  pollGemini();
  setInterval(() => pollCodex(), 60000);
  // Gemini: alle 15 s, solange es im Terminal läuft, sonst jede Minute
  let gTick = 0;
  setInterval(() => {
    const g = profiles.find((x) => x.name === 'Gemini');
    if ((g?.term && !g.done) || ++gTick % 4 === 0) pollGemini();
  }, 15000);
  if (localStorage.getItem(OKEY) === '1') toggle(true);

  const usageApi = {
    limits: (name) => limitsOf(usage[name] || { lines: [] }),
    gemini: () => { const u = usage.Gemini; const t = u?.day?.date === today() ? u.day : null; return t ? (window.UBLang?.lang === 'en' ? `today ${t.n} ${t.n === 1 ? 'request' : 'requests'}` : `heute ${t.n} ${t.n === 1 ? 'Anfrage' : 'Anfragen'}`) : ''; },
  };
  // Für den Gruppenchat (group.js): Zustand lesen, Nachricht an eine laufende KI schicken – startet nie selbst
  const groupApi = {
    members: () => profiles.filter((p) => p.name !== 'Shell').map((p) => {
      const modern = isModern(p), c = modern ? UBC().load(p) : null;
      return { name: p.name, color: p.color, act: activity(p), modern, busy: modern ? c.busy : activity(p) === 'arbeitet',
        started: modern ? c.msgs.length > 0 || c.busy : !!(p.term && !p.done), where: modern ? c.dirLabel : p.dirLabel };
    }),
    last: (name) => { const p = profiles.find((x) => x.name === name); if (!p) return ''; return (isModern(p) ? UBC().lastText(p) : p.term ? lastLine(p.term) : '') || ''; },
    msgs: (name) => { const p = profiles.find((x) => x.name === name); return p && isModern(p) ? UBC().load(p).msgs : []; },
    async send(name, text) {
      const p = profiles.find((x) => x.name === name);
      if (!p) return 'fehlt';
      if (isModern(p)) {
        const c = UBC().load(p);
        if (c.busy) return 'beschäftigt';
        if (!c.msgs.length) return 'nicht gestartet';
        UBC().send(p, text); paintTabs(); return 'ok';
      }
      if (!p.term || p.done) return 'nicht gestartet';
      await send(p, text); return 'ok';
    },
    startIn: (project, name) => openProject(project, name),
    show: (name) => { const p = profiles.find((x) => x.name === name); if (p) { toggle(true); show(p); } },
  };
  window.UBTerminal = { group: groupApi, drawStatus, usage: usageApi, toggle, openProject, askVault, embed, unembed, kis: () => profiles.filter((p) => p.name !== 'Shell').map((p) => p.name), open: (name) => { toggle(true); const p = profiles.find((x) => x.name === name); if (p) show(p); } };
})();
