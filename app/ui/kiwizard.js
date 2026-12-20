// Ordo – KI verbinden als Assistent (Loop 3 F4): Welche KI? → Ordo prüft die Installation → genau ein Schritt
// mit Kopier-Knopf → anmelden → erster Auftrag (wird nur angelegt, nie von selbst gestartet).
(function () {
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const btn = (t, primary, fn) => { const b = mk('button', primary ? 'btn primary' : 'btn', t); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const WIN = /Windows/i.test(navigator.userAgent);
  const shortDate = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`; };
  const KIS = [
    { id: 'Claude', name: 'Claude', abo: 'Claude Pro oder Max (claude.ai)', prog: 'claude', npm: false,
      install: WIN ? 'irm https://claude.ai/install.ps1 | iex' : 'curl -fsSL https://claude.ai/install.sh | bash' },
    { id: 'Codex', name: 'ChatGPT / Codex', abo: 'ChatGPT Plus, Pro oder Team', prog: 'codex', npm: true, install: 'npm install -g @openai/codex' },
    { id: 'Gemini', name: 'Gemini', abo: 'Google-Konto – zum Ausprobieren reicht die kostenlose Stufe', prog: 'gemini', npm: true, install: 'npm install -g @google/gemini-cli' },
  ];
  const st = { ki: null, back: null };

  function frame(step) {
    const note = document.getElementById('note');
    note.innerHTML = '';
    window.UBPanels?.clear?.();
    const w = mk('div', 'setup su-wiz fr-wiz');
    const nav = mk('ol', 'su-wsteps');
    ['KI wählen', 'Installieren', 'Anmelden', 'Erster Auftrag'].forEach((s, i) => nav.append(mk('li', i === step ? 'on' : i < step ? 'done' : '', s)));
    w.append(nav);
    const body = mk('div', 'su-wbody');
    w.append(body);
    note.append(w);
    document.getElementById('view').scrollTop = 0;
    return body;
  }
  const leave = () => { window.OrdoRail?.check(); if (st.back) st.back(); else window.UBHome?.show(); };
  const later = () => { const b = mk('button', 'linkish fr-skip', 'Später – zurück'); b.type = 'button'; b.addEventListener('click', leave); return b; };
  function cmdBox(cmd) {
    const box = mk('div', 'kw-cmd');
    const pre = mk('code', null, cmd);
    const c = btn('Kopieren', true, async (e) => { try { await navigator.clipboard.writeText(cmd); e.target.textContent = '✓ Kopiert'; setTimeout(() => (e.target.textContent = 'Kopieren'), 1600); } catch { e.target.textContent = 'Bitte markieren und kopieren'; } });
    box.append(pre, c);
    return box;
  }
  const howTerminal = () => mk('p', 'muted', WIN
    ? 'So geht’s: Windows-Taste drücken, „PowerShell“ tippen, Enter. Dann den Befehl einfügen (Rechtsklick) und Enter drücken.'
    : 'So geht’s: Programm „Terminal“ öffnen (Spotlight: ⌘ + Leertaste, „Terminal“). Dann den Befehl einfügen (⌘ + V) und Enter drücken.');

  // 1 · Welche KI?
  function stepPick() {
    const b = frame(0);
    b.append(mk('h1', null, 'Welche KI möchtest du nutzen?'));
    b.append(mk('p', 'muted', 'Ordo arbeitet mit deinem eigenen Abo. Nimm die KI, für die du schon bezahlst. Du kannst später weitere dazunehmen.'));
    const cards = mk('div', 'kw-cards');
    for (const k of KIS) {
      const c = mk('button', 'su-wcard kw-card'); c.type = 'button';
      c.append(mk('b', null, k.name), mk('span', 'muted', k.abo));
      c.addEventListener('click', () => { st.ki = k; stepInstall(); });
      cards.append(c);
    }
    const none = mk('button', 'su-wcard kw-card'); none.type = 'button';
    none.append(mk('b', null, 'Ich habe noch keine'), mk('span', 'muted', 'Dann empfehlen wir Gemini zum kostenlosen Ausprobieren.'));
    none.addEventListener('click', () => { st.ki = KIS[2]; stepInstall(); });
    cards.append(none);
    b.append(cards, later());
  }

  // 2 · Installation prüfen, genau ein nächster Schritt
  async function stepInstall() {
    const k = st.ki;
    const b = frame(1);
    b.append(mk('h1', null, `${k.name} installieren`));
    const status = mk('p', 'kw-status', 'Ordo prüft, was auf deinem Rechner schon da ist …');
    b.append(status);
    const area = mk('div');
    const r = mk('div', 'row');
    b.append(area, r, later());
    const [ki, npm] = await Promise.all([invoke('ki_installed').catch(() => ({})), k.npm ? invoke('npm_installed').catch(() => false) : true]);
    area.innerHTML = ''; r.innerHTML = '';
    if (ki[k.id]) {
      status.textContent = `✓ ${k.name} ist schon installiert.`; status.classList.add('ok');
      r.append(btn('Weiter →', true, stepLogin));
      return;
    }
    status.classList.remove('ok');
    if (!npm) {
      status.textContent = `Für ${k.name} braucht dein Rechner zuerst „Node.js“ – ein kostenloses Hilfsprogramm.`;
      area.append(mk('div', 'su-wlabel', 'Ein Schritt'));
      if (WIN) { area.append(cmdBox('winget install OpenJS.NodeJS.LTS'), howTerminal()); }
      else area.append(mk('p', null, 'Lade „Node.js LTS“ von nodejs.org herunter und installiere es wie ein normales Programm.'));
      area.append(mk('p', 'muted', 'Danach das Terminal einmal schließen und neu öffnen. Dann hier auf „Nochmal prüfen“.'));
    } else {
      status.textContent = `${k.name} ist noch nicht installiert. Das dauert etwa 1–2 Minuten.`;
      area.append(mk('div', 'su-wlabel', 'Ein Schritt'), cmdBox(k.install), howTerminal());
    }
    r.append(btn('Nochmal prüfen', true, stepInstall), btn('← Andere KI', false, stepPick));
  }

  // 3 · Anmelden
  function stepLogin() {
    const k = st.ki;
    const b = frame(2);
    b.append(mk('h1', null, `Bei ${k.name} anmelden`));
    b.append(mk('p', null, 'Einmalig: Starte die KI im Terminal. Sie öffnet deinen Browser, dort meldest du dich mit deinem Konto an.'));
    b.append(mk('div', 'su-wlabel', 'Ein Schritt'), cmdBox(k.prog), howTerminal());
    b.append(mk('p', 'muted', 'Wenn die KI im Terminal „Wie kann ich helfen?“ oder ähnlich anzeigt, bist du fertig. Das Terminal kannst du danach schließen.'));
    const r = mk('div', 'row');
    r.append(btn('← Zurück', false, stepInstall), btn('Ich bin angemeldet →', true, stepOrder));
    b.append(r, later());
  }

  // 4 · Erster Auftrag (nur anlegen)
  async function stepOrder() {
    const k = st.ki;
    const b = frame(3);
    b.append(mk('h1', null, 'Dein erster Auftrag'));
    b.append(mk('p', 'muted', 'Aufträge sind Aufgaben für deine KI. Sie arbeitet sie im Hintergrund ab und schreibt das Ergebnis dazu. Diesen Vorschlag kannst du ändern.'));
    const projects = await invoke('projects').catch(() => []);
    const own = (projects || []).find((p) => p.name !== 'Beispiel');
    const ta = mk('textarea', 'kw-order');
    ta.rows = 3; ta.maxLength = 600;
    ta.value = own ? `Schau dir mein Projekt „${own.name}“ an und schlag mir die nächsten 3 sinnvollen Schritte vor.` : 'Schau dir meinen Ordo-Ordner an und schlag mir vor, wie ich am besten anfange.';
    const err = mk('p', 'err fr-err');
    const r = mk('div', 'row');
    const save = async (e) => {
      e.target.disabled = true;
      try {
        await invoke('add_order', { agent: k.id, text: ta.value, date: shortDate() });
        window.OrdoRail?.check();
        const done = frame(3);
        done.append(mk('h1', null, '✓ Auftrag angelegt'));
        done.append(mk('p', null, `Auf der Seite „KI“ steht er jetzt. Mit ▶ startest du ihn – ${k.name} arbeitet dann im Hintergrund, und das Ergebnis erscheint direkt darunter.`));
        const r2 = mk('div', 'row');
        r2.append(st.back ? btn('Weiter →', true, st.back) : btn('Zur Seite „KI“ →', true, () => { document.querySelector('.panelBtn[data-panel="orders"]')?.click(); }), btn('Zur Startseite', false, () => window.UBHome?.show()));
        done.append(r2);
      } catch (x) { err.textContent = String(x); e.target.disabled = false; }
    };
    r.append(btn('← Zurück', false, stepLogin), btn('Auftrag anlegen', true, save));
    b.append(ta, err, r, later());
  }

  window.OrdoKI = {
    show(opts = {}) { st.back = opts.back || null; window.UBNav?.enter('ki-setup', () => window.OrdoKI.show(opts)); stepPick(); },
  };
})();
