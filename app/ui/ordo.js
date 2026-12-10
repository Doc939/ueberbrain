// Ordo 0.3 – Einstellungen, Entwickler-Bereich, Hilfe „?“, Updates, Tour, Startanimation, Inbox-Brief
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const toast = (m, bad) => window.UBPanels?.toast(m, bad);
  const api = () => window.UBPanels.api;
  const en = () => window.UBLang?.lang === 'en';
  const LS = { get: (k, d) => localStorage.getItem(k) ?? d, set: (k, v) => localStorage.setItem(k, v) };

  // ---------- Startanimation (W19): Kern → Bahn → Punkt kreist und rastet ein → „Ordo“ ----------
  (function () {
    const s = $('splash');
    if (!s) return;
    const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => { s.classList.add('out'); setTimeout(() => s.remove(), 450); }, quick ? 150 : 1500);
  })();

  // ---------- Inbox als Brief oben (W8) ----------
  async function inboxCount() {
    const v = await invoke('inbox').catch(() => null);
    const n = v?.items?.length || 0;
    const b = $('cntInbox');
    if (b) b.textContent = n ? String(n) : '';
    $('inboxBtn')?.classList.toggle('has', n > 0);
    if ($('inboxBtn')) $('inboxBtn').title = n ? `Inbox – ${n} zum Einsortieren` : 'Inbox – leer';
  }
  $('inboxBtn')?.addEventListener('click', () => window.UBJarvis?.inbox());
  setTimeout(inboxCount, 1200);
  setInterval(inboxCount, 60000);
  window.addEventListener('focus', inboxCount);

  // ---------- Entwickler-Bereich (W6): nur mit Entwicklermodus ----------
  const devOn = () => LS.get('ub.dev', '0') === '1';
  function devButton() { const b = $('devBtn'); if (b) b.hidden = !devOn(); }
  devButton();
  async function showDev() {
    window.UBNav?.enter('dev', () => showDev());
    const w = api().begin('dev', 'Entwickler');
    document.querySelectorAll('#rail .rl').forEach((b) => b.classList.toggle('on', b.id === 'devBtn'));
    w.append(el('h1', null, 'Entwickler'), el('p', 'isub', 'Stand, Zahlen und Technik. Ausschalten unter Einstellungen → Entwicklermodus.'));
    const [ps, orders, info, version] = await Promise.all([
      invoke('projects').catch(() => []), invoke('orders').catch(() => null), invoke('setup_info').catch(() => ({})),
      window.__TAURI__.app?.getVersion?.().catch(() => '') ?? '',
    ]);
    if (!w.isConnected) return;
    const nums = el('div', 'devnums');
    const open = ps.reduce((s, p) => s + p.open, 0), done = ps.reduce((s, p) => s + p.done, 0);
    for (const [n, l] of [[ps.length, 'Projekte'], [open, 'offene Aufgaben'], [done, 'erledigte Aufgaben'], [orders ? orders.orders.filter((o) => !o.done).length : 0, 'offene Aufträge'], [orders ? orders.runs.length : 0, 'Läufe seit Start']]) {
      const d = el('div', 'devnum');
      d.append(el('b', null, String(n)), el('span', null, l));
      nums.append(d);
    }
    w.append(nums, el('div', 'kisub', 'Stand aller Projekte'));
    const list = el('div', 'devstand');
    for (const p of ps.slice().sort((a, b) => b.open - a.open)) {
      const all = p.open + p.done;
      const pct = all ? Math.round((p.done / all) * 100) : 0;
      const r = el('a', 'devrow');
      const bar = el('span', 'pbar');
      const f = el('i');
      f.style.width = pct + '%';
      bar.append(f);
      r.append(el('b', null, p.name), el('span', 'small muted', all ? `${p.done}/${all}` : '–'), bar, el('span', 'small', pct + ' %'), el('span', 'small muted devnext', (p.next || '').replace(/^▶\s*(Jetzt:\s*)?/, '').replace(/\*\*/g, '').replace(/\[\[(?:[^\]|]*\/)?([^\]|]+)(?:\|[^\]]*)?\]\]/g, '$1')));
      r.addEventListener('click', () => api().showProject(p.name));
      list.append(r);
    }
    if (!ps.length) list.append(el('p', 'muted', 'Noch keine Projekte.'));
    w.append(list, el('div', 'kisub', 'Technik'));
    const t = el('div', 'devtech');
    t.append(el('div', 'small', 'Version: ' + (version || '?')), el('div', 'small', 'Vault: ' + (info.vault || '–')));
    w.append(t);
  }
  $('devBtn')?.addEventListener('click', showDev);

  // ---------- Einstellungen (W7, W9, W13, W14) ----------
  function seg(options, cur, onPick) {
    const s = el('div', 'oseg');
    for (const [v, t] of options) {
      const b = el('button', v === cur ? 'on' : '', t);
      b.addEventListener('click', () => { s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); onPick(v); });
      s.append(b);
    }
    return s;
  }
  function sw(on, onChange) {
    const b = el('button', 'oswitch' + (on ? ' on' : ''));
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(on));
    b.addEventListener('click', () => { on = !on; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); onChange(on); });
    return b;
  }
  function row(label, hint, control) {
    const r = el('div', 'orow');
    const t = el('div', 'orowt');
    t.append(el('div', null, label));
    if (hint) t.append(el('div', 'small muted', hint));
    r.append(t, control);
    return r;
  }
  function group(title, ...rows) {
    const g = el('section', 'ogroup');
    g.append(el('div', 'ogtitle', title));
    const box = el('div', 'ogbox');
    rows.filter(Boolean).forEach((r) => box.append(r));
    g.append(box);
    return g;
  }
  const refreshHome = () => window.UBHome?.refresh?.();
  async function copyText(text, b) {
    try { await navigator.clipboard.writeText(text); } catch (_) { /* Zwischenablage gesperrt */ }
    const old = b.textContent;
    b.textContent = '✓ Kopiert';
    setTimeout(() => (b.textContent = old), 1500);
  }

  async function openSettings() {
    closeSettings();
    const ov = el('div', 'osheet');
    ov.id = 'settingsSheet';
    const card = el('div', 'ocard');
    ov.append(card);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeSettings(); });
    const head = el('div', 'ohead');
    const x = el('button', 'oclose', '×');
    x.title = 'Schließen (Esc)';
    x.addEventListener('click', closeSettings);
    head.append(el('h2', null, 'Einstellungen'), el('span', 'spacer'), x);
    card.append(head);
    const body = el('div', 'obody');
    card.append(body);
    document.body.append(ov);
    $('settingsBtn')?.classList.add('on');

    const [personal, prompts, check, version] = await Promise.all([
      invoke('personal').catch(() => null), invoke('setup_prompts').catch(() => null), invoke('setup_check').catch(() => null),
      window.__TAURI__.app?.getVersion?.().catch(() => '') ?? '',
    ]);
    if (!ov.isConnected) return;

    body.append(group('Allgemein',
      row('Sprache', 'Deine Notizen werden nie übersetzt.', seg([['de', 'Deutsch'], ['en', 'English']], window.UBLang?.lang || 'de', (v) => window.UBLang.set(v))),
      row('Erscheinungsbild', null, seg([['auto', 'Wie Gerät'], ['hell', 'Hell'], ['dunkel', 'Dunkel']], window.UBHome?.getMode?.() || 'auto', (v) => window.UBHome?.setMode(v))),
      row('Design anpassen', 'Akzentfarbe, Dichte, Bausteine auf Home', (() => { const b = el('button', 'btn', 'Design öffnen'); b.addEventListener('click', () => { closeSettings(); window.UBHome?.design(); }); return b; })()),
    ));

    const affHint = personal?.aff_file ? 'Datei: ' + personal.aff_file : 'Noch keine Datei – unten unter Prompts „Affirmationen & Ziele“ kopieren.';
    const goalHint = personal?.goals_file ? 'Datei: ' + personal.goals_file : 'Noch keine Datei – entsteht mit demselben Prompt.';
    const openFile = (rel) => { const b = el('button', 'btn small', 'Öffnen'); b.addEventListener('click', () => { closeSettings(); api().fileLink(rel).click(); }); return b; };
    const affRow = row('Affirmation des Tages', affHint, sw(LS.get('ub.aff', '1') !== '0', (on) => { LS.set('ub.aff', on ? '1' : '0'); refreshHome(); }));
    if (personal?.aff_file) affRow.append(openFile(personal.aff_file));
    const goalRow = row('Ziele auf Home', goalHint, sw(LS.get('ub.goals', '1') !== '0', (on) => { LS.set('ub.goals', on ? '1' : '0'); refreshHome(); }));
    if (personal?.goals_file) goalRow.append(openFile(personal.goals_file));
    body.append(group('Home',
      row('Projekte anzeigen als', null, seg([['etappen', 'Etappen'], ['prozent', 'Prozent']], LS.get('ub.projStyle', 'etappen'), (v) => { LS.set('ub.projStyle', v); refreshHome(); })),
      affRow, goalRow,
    ));

    // Prompts (W14): kopieren und der eigenen KI geben
    const P = [
      ['affirmationen', 'Affirmationen & Ziele', 'Die KI fragt dich nach Zielen und Wünschen, schreibt passende Affirmationen und legt die Dateien an.'],
      ['richtlinien', 'Eigene Richtlinien', 'Die KI fragt, wie du arbeitest, und schreibt MEINE-ARBEITSWEISE.md.'],
      ['uebernahme', 'Vorhandenen Vault verbinden', 'Die KI ordnet deine bestehenden Ordner zu, ohne etwas zu verschieben.'],
      ['neu', 'Neuen Vault einrichten', 'Die KI richtet einen leeren Vault mit dir ein.'],
    ];
    const prows = P.filter(([k]) => prompts?.[k]).map(([k, t, d]) => { const b = el('button', 'btn small', 'Kopieren'); b.addEventListener('click', () => copyText(prompts[k], b)); return row(t, d, b); });
    body.append(group('Prompts für deine KI', ...prows, prows.length ? null : el('p', 'small muted', 'Erst einen Vault verbinden.')));

    const rule = check?.checks?.find((c) => c.label === 'Regel: Arbeit festhalten');
    let ruleRow = null;
    if (rule && rule.ok === false) {
      const b = el('button', 'btn small primary', 'Regeln aktualisieren');
      b.addEventListener('click', async () => { b.disabled = true; try { toast(await invoke('rules_update')); b.textContent = '✓ Aktuell'; } catch (e) { b.disabled = false; toast(String(e), true); } });
      ruleRow = row('Regel „Arbeit festhalten“ fehlt', 'KIs sollen nach jeder Arbeit Stand und Protokoll schreiben.', b);
    }
    const setupBtn = el('button', 'btn small', 'Einrichtung öffnen');
    setupBtn.addEventListener('click', async () => { closeSettings(); window.UBSetup?.show(await invoke('setup_info')); });
    body.append(group('Vault & Einrichtung', row('Vault', check?.checks?.[0]?.hint || '–', setupBtn), ruleRow));

    const updBtn = el('button', 'btn small', 'Nach Updates suchen');
    updBtn.addEventListener('click', async () => { updBtn.disabled = true; const r = await checkUpdate(true); updBtn.disabled = false; if (!r) toast('Ordo ist aktuell'); });
    const tourBtn = el('button', 'btn small', 'Tour zeigen');
    tourBtn.addEventListener('click', () => { closeSettings(); tour(true); });
    body.append(group('Über Ordo',
      row('Version ' + (version || '?'), 'Ordo – Your AI Workspace', updBtn),
      row('Automatisch nach Updates suchen', null, sw(LS.get('ub.upd', '1') !== '0', (on) => LS.set('ub.upd', on ? '1' : '0'))),
      row('Erste Schritte', 'Die kurze Tour noch einmal ansehen', tourBtn),
      row('Entwicklermodus', 'Zeigt den Bereich „Entwickler“ mit Stand und Zahlen', sw(devOn(), (on) => { LS.set('ub.dev', on ? '1' : '0'); devButton(); })),
    ));
  }
  function closeSettings() { $('settingsSheet')?.remove(); $('settingsBtn')?.classList.remove('on'); }
  $('settingsBtn')?.addEventListener('click', () => ($('settingsSheet') ? closeSettings() : openSettings()));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('settingsSheet')) closeSettings(); });
  window.UBSettings = { open: openSettings, close: closeSettings };

  // ---------- Hilfe „?“ auf jeder Seite (W3) ----------
  const HELP = {
    home: 'Home ist dein Startpunkt. Oben stehen Fragen, auf die eine KI wartet, darunter was du zuerst erledigen solltest und deine aktiven Projekte. Die Daten kommen aus der Todo-Datei, dem Projekte-Ordner und der Aufträge-Datei.',
    projects: 'Alle Projekte auf einen Blick. Jedes Projekt ist ein Ordner mit README.md und TASKS.md im Projekte-Ordner. Ein Klick öffnet die Projektseite mit Weg, Aufgaben und nächstem Schritt.',
    project: 'Die Seite eines Projekts: Ziel, Etappen, nächster Schritt und Aufgaben aus TASKS.md und der Roadmap. Mit ▶ gibst du den nächsten Schritt an eine KI, mit ✓ hakst du ihn selbst ab.',
    todos: 'Deine losen Todos aus der Todo-Datei. Abhaken schreibt direkt in die Datei. Aufgaben eines Projekts stehen auf seiner Projektseite.',
    ideas: 'Alles, was noch kein Projekt ist, aus der Ideen-Datei. Oben nach Abschnitten filtern, ein Klick auf eine Karte zeigt die ganze Idee. „Mindmap“ arbeitet sie aus, „Projekt machen“ legt einen Projektordner an.',
    orders: 'Hier arbeitest du mit den KIs: Aufträge anlegen und mit ▶ starten, Verbrauch sehen und im Terminal direkt chatten. Aufträge stehen in der Aufträge-Datei. Fragen der KIs erscheinen auch auf Home.',
    dev: 'Für Neugierige: Stand und Zahlen aller Projekte. Ein- und ausschalten unter Einstellungen → Entwicklermodus.',
    setup: 'Die Einrichtung verbindet Ordo mit deinem Ordner und deiner KI. Du kannst sie jederzeit unter Einstellungen → Vault & Einrichtung wieder öffnen.',
  };
  function pageKey() {
    if ($('note').querySelector('.su-wiz')) return 'setup';
    const on = document.querySelector('#rail .rl.on');
    if (on?.id === 'devBtn') return 'dev';
    const k = on?.dataset.panel;
    if (k === 'projects' && $('note').querySelector('.phead')) return 'project';
    return k && HELP[k] ? k : null;
  }
  function helpButton(key) {
    const b = el('button', 'helpq', '?');
    b.title = 'Was ist das hier?';
    if (!LS.get('ub.help.' + key)) b.classList.add('fresh');
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      LS.set('ub.help.' + key, '1');
      b.classList.remove('fresh');
      const open = document.querySelector('.helpbox');
      if (open) { open.remove(); b.classList.remove('on'); return; }
      const box = el('div', 'helpbox');
      box.append(el('p', null, HELP[key]));
      const host = b.closest('h1, .ihead, .kihead, .phrow, .jvtop') || b.parentElement;
      (host.closest('.ihead, .kihead, .phead') || host).after(box);
      b.classList.add('on');
    });
    return b;
  }
  let helpTick = 0;
  function placeHelp() {
    cancelAnimationFrame(helpTick);
    helpTick = requestAnimationFrame(() => {
      const key = pageKey();
      if (!key || $('note').querySelector('.helpq')) return;
      const target = key === 'home' ? $('note').querySelector('.jvgreet, .g-big') : key === 'project' ? $('note').querySelector('.phrow h1') : $('note').querySelector('.panel h1, .su-wiz h1');
      if (target) target.append(helpButton(key));
    });
  }
  new MutationObserver(placeHelp).observe($('note'), { childList: true, subtree: true });
  // Notizen und Graph: festes „?“ an der Überschrift
  (function () {
    const t = document.querySelector('#side .sidettl');
    if (t) { HELP.notes = 'Alle Dateien deines Vaults. Ein Klick öffnet eine Notiz, Links in [[…]] führen zu anderen Notizen. Strg+B klappt die Spalte ein und aus.'; t.append(helpButton('notes')); }
    HELP.graph = 'Der Graph zeigt, wie deine Notizen über Links verbunden sind. Ziehen verschiebt, Mausrad zoomt, ein Klick auf einen Punkt öffnet die Notiz.';
    const g = $('graphInfo');
    if (g) g.prepend(helpButton('graph'));
  })();

  // ---------- Startseite in der Einrichtung: Leiste eingeklappt (W15) ----------
  let railWas = null;
  new MutationObserver(() => {
    const inSetup = !!$('note').querySelector('.su-wiz');
    if (inSetup === document.body.classList.contains('insetup')) return;
    document.body.classList.toggle('insetup', inSetup);
    if (inSetup) { railWas = document.body.classList.contains('railmini'); document.body.classList.add('railmini'); }
    else if (railWas === false) document.body.classList.remove('railmini');
  }).observe($('note'), { childList: true, subtree: false });

  // ---------- Updates (W16): neue Version auf GitHub? ----------
  const newer = (a, b) => { const p = (v) => v.replace(/^v/, '').split('.').map(Number); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  async function checkUpdate(manual) {
    // Zuerst echtes Update (signiert, Installation per Klick); sonst Hinweis mit Download.
    try {
      const v = await invoke('update_check');
      if (!v) return null;
      if (!manual && LS.get('ub.upd.skip', '') === 'v' + v) return null;
      showUpdate(v, null);
      return v;
    } catch (_) { /* kein latest.json o. ä. → Download-Weg */ }
    try {
      const [cur, res] = await Promise.all([window.__TAURI__.app.getVersion(), fetch('https://api.github.com/repos/Doc939/ueberbrain/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })]);
      if (!res.ok) throw new Error('GitHub antwortet nicht (' + res.status + ')');
      const rel = await res.json();
      if (!newer(rel.tag_name, cur)) return null;
      if (!manual && LS.get('ub.upd.skip', '') === rel.tag_name) return null;
      const mac = /Mac/.test(navigator.platform || navigator.userAgent);
      const asset = (rel.assets || []).find((a) => (mac ? /\.dmg$/ : /setup\.exe$/).test(a.name));
      showUpdate(rel.tag_name.replace(/^v/, ''), asset?.browser_download_url || rel.html_url);
      return rel.tag_name;
    } catch (e) {
      if (manual) toast('Update-Suche fehlgeschlagen: ' + e.message, true);
      return null;
    }
  }
  function showUpdate(v, url) {
    $('updbar')?.remove();
    const b = el('div', 'updbar');
    b.id = 'updbar';
    const later = el('button', 'btn small', 'Später');
    const go = el('button', 'btn small primary', 'Jetzt aktualisieren');
    go.addEventListener('click', async () => {
      if (!url) {
        go.disabled = later.disabled = true; go.textContent = 'Wird geladen …';
        try { await invoke('update_install'); } catch (e) { toast('Update fehlgeschlagen: ' + e, true); go.disabled = later.disabled = false; go.textContent = 'Jetzt aktualisieren'; }
        return;
      }
      try { await invoke('open_link', { url }); toast('Download gestartet – danach den Installer öffnen, Ordo wird ersetzt'); b.remove(); } catch (e) { toast(String(e), true); }
    });
    later.addEventListener('click', () => { LS.set('ub.upd.skip', 'v' + v); b.remove(); });
    b.append(el('span', null, `Ordo ${v} ist da.`), go, later);
    document.body.append(b);
  }
  // Nach einem Update einmal bestätigen, dass die neue Version läuft
  window.__TAURI__?.app?.getVersion().then((v) => {
    const last = LS.get('ub.lastVer', '');
    if (last !== v && (last || LS.get('ub.tour', ''))) setTimeout(() => toast(`Ordo wurde auf ${v} aktualisiert ✓`), 1800);
    LS.set('ub.lastVer', v);
  }).catch(() => {});
  setTimeout(() => { if (LS.get('ub.upd', '1') !== '0') checkUpdate(false); }, 5000);
  window.UBUpdate = { check: () => checkUpdate(true) };

  // ---------- Erste Schritte (W17): kurze Tour ----------
  const STEPS = [
    ['#rail', 'Links findest du alle Bereiche: Home, Projekte, Todos, Ideen und KI.'],
    ['.cmd', 'Oben suchst du in allen Notizen. Du kannst auch „Merk dir: …“ schreiben oder der KI eine Frage stellen.'],
    ['#termBtn', 'Das Terminal mit Claude, Codex oder Gemini öffnest du von jeder Seite – hier oder mit Strg+Ö.'],
    ['#settingsBtn', 'In den Einstellungen: Sprache, Hell/Dunkel, Affirmationen, Prompts und mehr. Das „?“ auf jeder Seite erklärt, was du dort siehst.'],
  ];
  function tour(force) {
    if (!force && (LS.get('ub.tour', '') || document.body.classList.contains('insetup'))) return;
    let i = 0;
    const card = el('div', 'tourcard');
    document.body.append(card);
    const end = () => { card.remove(); document.querySelectorAll('.tourhi').forEach((x) => x.classList.remove('tourhi')); LS.set('ub.tour', '1'); };
    const step = () => {
      document.querySelectorAll('.tourhi').forEach((x) => x.classList.remove('tourhi'));
      const [sel, text] = STEPS[i];
      const t = document.querySelector(sel);
      card.innerHTML = '';
      card.append(el('div', 'small muted', `${i + 1} / ${STEPS.length}`), el('p', null, text));
      const r = el('div', 'row');
      const skip = el('button', 'btn small', 'Überspringen');
      skip.addEventListener('click', end);
      const next = el('button', 'btn small primary', i + 1 < STEPS.length ? 'Weiter' : 'Los geht’s');
      next.addEventListener('click', () => { i += 1; if (i < STEPS.length) step(); else end(); });
      r.append(skip, next);
      card.append(r);
      if (!t) return;
      t.classList.add('tourhi');
      const rc = t.getBoundingClientRect();
      const W = 300;
      let x = rc.right + 14, y = rc.top;
      if (sel === '#rail') { x = rc.right + 14; y = 90; }
      if (x + W > innerWidth - 10) { x = Math.max(10, rc.left + rc.width / 2 - W / 2); y = rc.bottom + 12; }
      if (y + 170 > innerHeight) y = innerHeight - 190;
      card.style.left = x + 'px';
      card.style.top = Math.max(10, y) + 'px';
    };
    step();
  }
  setTimeout(() => { if (LS.get('ub.tour', '') === '' && !document.body.classList.contains('insetup')) tour(false); }, 2200);
  window.UBTour = tour;
})();
