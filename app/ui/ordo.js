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
    // Ablauf steuert startklang.js im Takt des Start-Klangs; hier nur die Sicherung, falls das ausfällt
    setTimeout(() => { if (!s.isConnected) return; s.classList.add('out'); setTimeout(() => s.remove(), 450); }, quick ? 150 : 7000);
  })();

  // ---------- W31: Seite scrollt nur, wenn wirklich etwas darunter kommt · W30: „Anpassen“ als Symbol oben ----------
  (function () {
    const v = $('view'), pe = $('pageEditBtn');
    if (!v) return;
    let raf = 0;
    const edit = () => document.querySelector('#note .vtools .vedit');
    // Fix 22.12.: wo endet der sichtbare Inhalt? (leere Innenabstände zählen nicht; Kästen mit Hintergrund/Rahmen
    // oder eigenem Scrollen zählen mit ihrer Unterkante)
    const NONE = /^(rgba\(0, 0, 0, 0\)|transparent)$/;
    function contentBottom(el, depth) {
      let m = 0;
      for (const c of el.children) {
        const s = getComputedStyle(c);
        if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed') continue;
        const r = c.getBoundingClientRect();
        if (!r.height) continue;
        const box = !c.children.length || depth > 12 || s.overflowY !== 'visible' || !NONE.test(s.backgroundColor) || parseFloat(s.borderBottomWidth) > 0 || /^(IMG|SVG|CANVAS|VIDEO|INPUT|TEXTAREA|BUTTON|SELECT)$/i.test(c.tagName);
        m = Math.max(m, box ? r.bottom : contentBottom(c, depth + 1));
      }
      return m;
    }
    let last = 0;
    const check = () => {
      raf = 0;
      if (Date.now() - last < 200) { setTimeout(queue, 220); return; }
      last = Date.now();
      const over = v.scrollHeight - v.clientHeight;
      const top = v.getBoundingClientRect().top;
      const fit = over <= 40 || contentBottom(v, 0) - top + v.scrollTop <= v.clientHeight + 4; // nur leerer Abstand unten → nicht scrollen
      v.toggleAttribute('data-fit', fit);
      if (fit && v.scrollTop) v.scrollTop = 0;
      if (pe) {
        const b = edit();
        pe.hidden = !b || document.body.classList.contains('vsolo');
        pe.classList.toggle('on', !!document.querySelector('#note .vEdit'));
        pe.title = pe.classList.contains('on') ? 'Anpassen beenden' : 'Seite anpassen';
      }
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(check); };
    const ro = new ResizeObserver(queue);
    ro.observe(v);
    if ($('note')) ro.observe($('note'));
    new MutationObserver(queue).observe(v, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    pe?.addEventListener('click', () => { edit()?.click(); queue(); });
    queue();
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
  // W15: Zähler kommt jetzt aus eingang.js (sort_queue)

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
    t.append(el('div', 'small', 'Version: ' + (version || '?')), el('div', 'small', 'Ordner: ' + (info.vault || '–')));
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
      row('Aussehen', 'Hintergrund, Oberfläche und Farbpalette', (() => { const b = el('button', 'btn', 'Aussehen öffnen'); b.addEventListener('click', () => { closeSettings(); (window.VistaLook ? window.VistaLook.open() : window.UBHome?.design()); }); return b; })()),
      row('Start-Klang', 'Spielt beim Öffnen von Ordo. Die Datei bleibt nur auf diesem Gerät.', window.OrdoSound ? window.OrdoSound.settingsControl() : el('span', 'muted small', '–')),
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
      affRow,
    ));

    // Prompts (W14): kopieren und der eigenen KI geben
    const P = [
      ['affirmationen', 'Affirmationen & Ziele', 'Die KI fragt dich nach Zielen und Wünschen, schreibt passende Affirmationen und legt die Dateien an.'],
      ['richtlinien', 'Eigene Richtlinien', 'Die KI fragt, wie du arbeitest, und schreibt MEINE-ARBEITSWEISE.md.'],
      ['uebernahme', 'Vorhandenen Ordner verbinden', 'Die KI ordnet deine bestehenden Ordner zu, ohne etwas zu verschieben.'],
      ['neu', 'Neuen Ordner einrichten', 'Die KI richtet einen leeren Ordner mit dir ein.'],
    ];
    const prows = P.filter(([k]) => prompts?.[k]).map(([k, t, d]) => { const b = el('button', 'btn small', 'Kopieren'); b.addEventListener('click', () => copyText(prompts[k], b)); return row(t, d, b); });
    body.append(group('Prompts für deine KI', ...prows, prows.length ? null : el('p', 'small muted', 'Erst einen Ordner verbinden.')));

    const rule = check?.checks?.find((c) => c.label === 'Regel: Arbeit festhalten');
    let ruleRow = null;
    if (rule && rule.ok === false) {
      const b = el('button', 'btn small primary', 'Regeln aktualisieren');
      b.addEventListener('click', async () => { b.disabled = true; try { toast(await invoke('rules_update')); b.textContent = '✓ Aktuell'; } catch (e) { b.disabled = false; toast(String(e), true); } });
      ruleRow = row('Regel „Arbeit festhalten“ fehlt', 'KIs sollen nach jeder Arbeit Stand und Protokoll schreiben.', b);
    }
    const setupBtn = el('button', 'btn small', 'Einrichtung öffnen');
    setupBtn.addEventListener('click', async () => { closeSettings(); window.UBSetup?.show(await invoke('setup_info')); });
    const trustBtn = el('button', 'btn small', 'Ansehen');
    trustBtn.addEventListener('click', () => { closeSettings(); window.OrdoTrust?.show(); });
    body.append(group('Ordner & Einrichtung', row('Ordner', check?.checks?.[0]?.hint || '–', setupBtn), row('Was darf die KI?', 'Rechte, wohin Daten gehen, wo alles protokolliert wird', trustBtn), ruleRow));
    const mobBtn = el('button', 'btn small', 'Öffnen');
    mobBtn.addEventListener('click', () => { closeSettings(); openMobil(); });
    const mobRow = row('Ordo auf dem Handy', mobilState.bad ? 'Verbindung gestört – bitte prüfen' : mobilState.neu ? 'Noch nicht eingerichtet' : 'Link, Verbindungscheck und Einrichtung', mobBtn);
    mobRow.classList.toggle('obad', mobilState.bad); mobRow.classList.toggle('onew', !mobilState.bad && mobilState.neu);
    body.append(group('Ordo Mobil', mobRow));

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

  // ---------- Ordo Mobil: Link zur Handy-Version, Verbindungscheck, Einrichtung ----------
  const PHONE = '<svg viewBox="0 0 24 24"><path d="M6 5a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z"/><path d="M11 4h2"/><path d="M12 17v.01"/></svg>';
  // R24: Handy liegt in den Einstellungen. Problem → rotes „!“ am Einstellungen-Knopf; nicht eingerichtet → Kachel dort orange.
  let mobilState = { bad: false, neu: false };
  function mobilBadge(state) {
    const neu = !state?.url;
    const bad = !!(state?.url && !state.ready);
    mobilState = { bad, neu };
    const s = $('settingsBtn');
    if (!s) return;
    let c = s.querySelector('.cnt');
    if (!c) { c = el('b', 'cnt warn'); s.append(c); }
    c.textContent = bad ? '!' : '';
    s.classList.toggle('mobilBad', bad);
    s.title = bad ? 'Einstellungen – Ordo Mobil: Verbindung prüfen' : 'Einstellungen';
  }
  let mobilLast = 0;
  async function mobilWatch(force) {
    if (!force && Date.now() - mobilLast < 15 * 60000) return;
    mobilLast = Date.now();
    const url = await invoke('mobil_url').catch(() => null);
    if (!url) { mobilBadge(null); return; }
    mobilBadge(await invoke('mobil_check').catch(() => ({ url, ready: false })));
  }
  setTimeout(() => mobilWatch(true), 8000);
  setInterval(mobilWatch, 60000);

  function mobilPrompt(vault) {
    return `Richte für meinen Ordo-Vault (${vault || 'mein Vault-Ordner'}) den Abgleich mit GitHub ein, damit Ordo Mobil auf dem Handy dieselben Daten sieht:\n`
      + '1. Falls noch nicht geschehen: Git im Vault einrichten, ein PRIVATES GitHub-Repository anlegen (frag mich nach dem Namen) und verbinden.\n'
      + '2. Einen automatischen Abgleich alle 5 Minuten einrichten: Änderungen committen, dann „git pull --rebase“, dann „git push“ (Windows: geplante Aufgabe, Mac: launchd). Bei Konflikten nichts überschreiben, sondern mich fragen.\n'
      + 'Keine Passwörter oder Schlüssel in Dateien schreiben. Erklär mir jeden Schritt kurz und frag vor dem ersten Hochladen. Sag mir am Ende, wie das Repository heißt.';
  }

  async function openMobil() {
    closeMobil();
    LS.set('ub.mobilSeen', '1');
    const ov = el('div', 'osheet');
    ov.id = 'mobilSheet';
    const card = el('div', 'ocard');
    ov.append(card);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeMobil(); });
    const head = el('div', 'ohead');
    const x = el('button', 'oclose', '×');
    x.title = 'Schließen (Esc)';
    x.addEventListener('click', closeMobil);
    head.append(el('h2', null, 'Ordo Mobil'), el('span', 'spacer'), x);
    const body = el('div', 'obody');
    card.append(head, body);
    document.body.append(ov);
    $('mobilBtn')?.classList.add('on');

    body.append(el('p', 'small muted mobintro', 'Ordo für unterwegs: sehen, was jetzt dran ist, schnell etwas festhalten, KIs antworten und abhaken. Ordo Mobil nutzt denselben Vault – der Weg läuft über GitHub: Ordo schreibt in den Vault, der Vault gleicht sich automatisch mit GitHub ab, Ordo Mobil liest und schreibt dort.'));

    // Adresse
    const url = await invoke('mobil_url').catch(() => null);
    if (!ov.isConnected) return;
    const linkBox = el('div');
    if (url) {
      const open = el('button', 'btn small primary', 'Öffnen');
      open.addEventListener('click', async () => { try { await invoke('mobil_open'); } catch (e) { toast(String(e), true); } });
      const copy = el('button', 'btn small', 'Link kopieren');
      copy.addEventListener('click', () => copyText(url, copy));
      const ctl = el('div', 'mobbtns');
      ctl.append(copy, open);
      const r = row('Adresse', null, ctl);
      const a = el('div', 'small mobaddr', url);
      a.setAttribute('translate', 'no');
      r.querySelector('.orowt').append(a);
      linkBox.append(group('Auf dem Handy', r, row('Aufs Handy holen', 'Adresse auf dem Handy öffnen (Link kopieren und dir schicken), anmelden, dann „Zum Home-Bildschirm“.', el('span'))));
    }
    body.append(linkBox);

    // Verbindung
    const status = el('div', 'mobsum small', 'Prüfe Verbindung …');
    const list = el('ul', 'su-wcheck');
    const again = el('button', 'btn small', 'Erneut prüfen');
    const conn = group('Verbindung', status);
    conn.querySelector('.ogbox').append(list);
    const foot = el('div', 'mobfoot');
    foot.append(again);
    conn.append(foot);
    body.append(conn);

    // Einrichtung
    const info = await invoke('setup_info').catch(() => ({}));
    const steps = el('details', 'mobsetup');
    const sum = el('summary', null, 'So richtest du Ordo Mobil ein');
    const ol = el('ol', 'mobsteps');
    const step = (t, d, ...extra) => { const li = el('li'); li.append(el('b', null, t), el('div', 'small muted', d), ...extra); ol.append(li); return li; };
    const pBtn = el('button', 'btn small', 'Prompt für deine KI kopieren');
    pBtn.addEventListener('click', () => copyText(mobilPrompt(info?.vault), pBtn));
    step('Vault bei GitHub sichern', 'Der Vault-Ordner wird ein privates GitHub-Repository. Das ist die Brücke zwischen PC und Handy. Deine KI kann das für dich erledigen:', pBtn);
    step('Automatisch abgleichen', 'Alle paar Minuten lädt der PC Änderungen hoch und holt neue vom Handy. Ist im Prompt oben schon enthalten. Läuft nur, solange der PC an ist.');
    step('Ordo Mobil bereitstellen', 'Die Web-App läuft kostenlos bei Vercel und liest deinen Vault über GitHub. Sie braucht drei Einstellungen: GITHUB_REPO (dein Repository), GITHUB_TOKEN (Zugriffsschlüssel nur für dieses Repository, Inhalte lesen und schreiben) und APP_PASSWORD (dein Passwort für Ordo Mobil). Schlüssel trägst du nur bei Vercel ein, nie in eine Datei.');
    const inp = el('input', 'mobinput');
    inp.type = 'url';
    inp.placeholder = 'https://dein-ordo.vercel.app';
    inp.value = url || '';
    inp.setAttribute('translate', 'no');
    const save = el('button', 'btn small primary', 'Speichern');
    const saveIt = async () => {
      save.disabled = true;
      try { await invoke('mobil_save', { url: inp.value }); toast(inp.value.trim() ? 'Adresse gespeichert' : 'Adresse entfernt'); mobilLast = 0; openMobil(); }
      catch (e) { save.disabled = false; toast(String(e), true); }
    };
    save.addEventListener('click', saveIt);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveIt(); });
    const irow = el('div', 'mobinrow');
    irow.append(inp, save);
    step('Adresse hier eintragen', 'Die Adresse, unter der Ordo Mobil läuft. Danach prüft Ordo die Verbindung.', irow);
    step('Aufs Handy holen', 'Adresse auf dem Handy in Safari bzw. Chrome öffnen, mit deinem Passwort anmelden und über Teilen „Zum Home-Bildschirm“ hinzufügen.');
    step('Optional: Mitteilungen', 'In Ordo Mobil unter KI auf „Einschalten“ tippen. Dann meldet sich dein Handy, sobald eine KI auf dich wartet. Auf dem iPhone geht das nur, wenn Ordo Mobil vom Home-Bildschirm geöffnet wird.');
    steps.append(sum, ol);
    body.append(steps);

    async function run() {
      again.disabled = true;
      status.textContent = 'Prüfe Verbindung …';
      status.className = 'mobsum small';
      list.replaceChildren();
      const res = await invoke('mobil_check').catch((e) => ({ error: String(e) }));
      if (!ov.isConnected) return;
      again.disabled = false;
      if (res.error) { status.textContent = res.error; status.classList.add('bad'); return; }
      for (const c of res.checks) {
        const li = el('li', c.ok === true ? 'ok' : c.ok === false ? 'bad' : 'info');
        const hint = el('span', 'muted', ' ' + c.hint);
        li.append(el('span', 'su-wico', c.ok === true ? '✓' : c.ok === false ? '✗' : '•'), el('b', null, c.label), hint);
        list.append(li);
      }
      status.textContent = res.ready
        ? '✓ Verbunden – Änderungen erscheinen nach wenigen Minuten auf dem anderen Gerät.'
        : res.url ? 'Noch nicht alles verbunden – die Schritte unten helfen.' : 'Noch nicht eingerichtet – so geht’s, Schritt für Schritt:';
      status.classList.add(res.ready ? 'ok' : 'bad');
      steps.open = !res.ready;
      mobilBadge(res);
    }
    again.addEventListener('click', run);
    run();
  }
  function closeMobil() { $('mobilSheet')?.remove(); $('mobilBtn')?.classList.remove('on'); }
  $('mobilBtn')?.addEventListener('click', () => ($('mobilSheet') ? closeMobil() : openMobil()));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('mobilSheet')) closeMobil(); });
  window.UBMobil = { open: openMobil, close: closeMobil, icon: PHONE };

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
  // Tour erst, wenn ein Ordner verbunden ist und die Einrichtung nicht offen ist
  setTimeout(async () => {
    // Loop 3: Solange die Checkliste „Erste Schritte“ sichtbar ist, übernimmt sie die Einführung – keine Tour obendrauf
    if (LS.get('ub.tour', '') !== '' || document.body.classList.contains('insetup') || window.UBSetup?.pending?.() || (window.OrdoChecklist && localStorage.getItem('ordo.check.hide') !== '1')) return;
    const info = await invoke('setup_info').catch(() => ({}));
    if (info.vault) tour(false);
  }, 2200);
  window.UBTour = tour;
})();
