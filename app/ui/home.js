// Ordo – Zentrale als Baukasten: Bausteine ziehen, Breite ändern, Ansicht wechseln, hinzufügen, entfernen.
// Layout und Design werden im Programm gemerkt (localStorage), nicht im Vault.
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const $ = (id) => document.getElementById(id);
  const api = () => window.UBPanels.api;
  const LKEY = 'ub.layout.v1', DKEY = 'ub.design.v1';

  // ---------- Design (Theme, Akzent, Dichte) ----------
  // Stile nach echten Vorbildern; pv = Vorschau [Hintergrund, Karte, Text]
  const STYLES = {
    ueber: { name: 'Ordo', insp: 'Standard · hell/dunkel · Akzentfarbe', pv: ['#f5f5f7', '#ffffff', '#1d1d1f'], acc: ['#0071e3', '#7d5bed', '#e5457a', '#ff6b35', '#f2a900', '#2fa84f', '#1a9fb8', '#8e8e93'] },
    klar: { name: 'Klar', insp: 'hell/dunkel · Farbe frei wählbar', pv: ['#f3f4f8', '#ffffff', '#1d1b2e'], acc: ['#5b45f0', '#2f7fe0', '#1fa59a', '#2e9e5b', '#e8782a', '#d6457a'], hues: [248, 214, 175, 145, 25, 335] },
    kanagawa: { name: 'Kanagawa', insp: 'Hokusai · Die große Welle', pv: ['#1f1f28', '#2a2a37', '#dcd7ba'], acc: ['#7e9cd8', '#98bb6c', '#d27e99', '#e6c384', '#ffa066'] },
    moon: { name: 'Rosé Pine Moon', insp: 'gedämpft, dunkel', pv: ['#232136', '#2a273f', '#e0def4'], acc: ['#c4a7e7', '#9ccfd8', '#ea9a97', '#f6c177', '#eb6f92'] },
    dawn: { name: 'Rosé Pine Dawn', insp: 'gedämpft, hell', pv: ['#faf4ed', '#fffaf3', '#575279'], acc: ['#907aa9', '#56949f', '#d7827e', '#ea9d34', '#b4637a'] },
    braun: { name: 'Werkbank', insp: 'klassisches Industriedesign', pv: ['#f1efeb', '#ffffff', '#262626'], acc: ['#ff611a', '#3b7d4f', '#2b5d9b', '#d9a21b'] },
    nothing: { name: 'Punkt', insp: 'Schwarz · Punktraster', pv: ['#000000', '#0b0b0b', '#f5f5f5'], acc: ['#d71921', '#f5f5f5', '#8a8a8e'] },
    swiss: { name: 'Swiss Style', insp: 'Internationaler Stil', pv: ['#ffffff', '#ffffff', '#111111'], acc: ['#e4002b', '#0057b8', '#ffcc00'] },
    op1: { name: 'Synth', insp: 'Synthesizer-Look', pv: ['#e2e2de', '#f0f0ec', '#1a1a1a'], acc: ['#ff6a13', '#2f6fed', '#24b47e'] },
  };
  const design = Object.assign({ theme: 'ueber', accent: '', density: 'luftig', hue: 248, sat: 80, light: 50, mode: 'auto' }, JSON.parse(localStorage.getItem(DKEY) || '{}'));
  if (!localStorage.getItem('ub.ueber.once')) { design.theme = 'ueber'; design.mode = 'auto'; localStorage.setItem('ub.ueber.once', '1'); } // neues Standard-Design einmal setzen
  if (!STYLES[design.theme]) design.theme = 'ueber';
  if (design.theme !== 'klar' && !STYLES[design.theme].acc.includes(design.accent)) design.accent = STYLES[design.theme].acc[0];
  const MODED = (t) => t === 'klar' || t === 'ueber'; // Themen mit Hell/Dunkel

  // „Klar“: alle Farben aus Farbton (hue), Sättigung (sat), Helligkeit (light) und Modus (hell/dunkel/auto)
  const darkQ = window.matchMedia('(prefers-color-scheme: dark)');
  darkQ.addEventListener?.('change', () => { if (MODED(design.theme) && design.mode === 'auto') applyDesign(); });
  const CLAR = ['--bg', '--panel', '--raise', '--line', '--line2', '--text', '--muted', '--faint', '--accent-ink', '--ok', '--warn', '--bad', '--c1', '--c2', '--c3', '--c4', '--hover', '--code'];
  function klarVars() {
    const h = +design.hue, sat = +design.sat, L = (+design.light - 50) / 50; // L: -1 … +1
    const dark = design.mode === 'dunkel' || (design.mode === 'auto' && darkQ.matches);
    const nt = Math.round(sat * (dark ? 0.16 : 0.22)); // Tönung der Flächen
    const hsl = (hh, ss, ll) => 'hsl(' + hh + ' ' + Math.max(0, Math.min(100, ss)) + '% ' + Math.max(0, Math.min(100, ll)).toFixed(1) + '%)';
    if (dark) {
      const b = 10 + L * 5;
      return { dark, v: {
        '--bg': hsl(h, nt, b), '--panel': hsl(h, nt, b - 2.5), '--raise': hsl(h, nt, b + 5), '--line': hsl(h, nt, b + 11), '--line2': hsl(h, nt, b + 21),
        '--text': hsl(h, 14, 93), '--muted': hsl(h, 10, 70), '--faint': hsl(h, 8, 52),
        '--accent': hsl(h, sat, 70), '--accent-ink': hsl(h, 40, 10),
        '--ok': hsl(148, 45, 62), '--warn': hsl(38, 85, 66), '--bad': hsl(352, 75, 69),
        '--c1': hsl(h, sat, 70), '--c2': hsl(188, 50, 62), '--c3': hsl(150, 40, 62), '--c4': hsl(38, 85, 66),
        '--hover': hsl(h, nt + 6, b + 8), '--code': hsl(h, nt, b - 2.5),
      } };
    }
    const b = 96 + L * 3;
    return { dark, v: {
      '--bg': hsl(h, nt, b - 1.5), '--panel': hsl(h, nt, Math.min(100, b + 2.5)), '--raise': hsl(h, nt, 100), '--line': hsl(h, nt, b - 9), '--line2': hsl(h, nt, b - 20),
      '--text': hsl(h, 24, 14), '--muted': hsl(h, 10, 40), '--faint': hsl(h, 8, 58),
      '--accent': hsl(h, sat, 56), '--accent-ink': '#ffffff',
      '--ok': hsl(148, 55, 36), '--warn': hsl(34, 90, 46), '--bad': hsl(352, 70, 50),
      '--c1': hsl(h, sat, 56), '--c2': hsl(190, 55, 50), '--c3': hsl(150, 45, 48), '--c4': hsl(34, 90, 52),
      '--hover': hsl(h, Math.max(nt, 30), 96), '--code': hsl(h, nt, b - 3),
    } };
  }
  function applyDesign() {
    const r = document.documentElement;
    r.dataset.theme = design.theme;
    r.dataset.density = design.density;
    for (const k of CLAR) r.style.removeProperty(k);
    if (design.theme === 'klar') {
      const { dark, v } = klarVars();
      r.dataset.mode = dark ? 'dunkel' : 'hell';
      for (const [k, x] of Object.entries(v)) r.style.setProperty(k, x);
    } else if (design.theme === 'ueber') {
      r.dataset.mode = (design.mode === 'dunkel' || (design.mode === 'auto' && darkQ.matches)) ? 'dunkel' : 'hell';
      r.style.setProperty('--accent', design.accent);
    } else {
      delete r.dataset.mode;
      r.style.setProperty('--accent', design.accent);
    }
    localStorage.setItem(DKEY, JSON.stringify(design));
  }
  applyDesign();

  // ---------- Bausteine ----------
  const T = {
    jarvis: { name: 'Jarvis', desc: 'Befehlszeile: Merk dir, Stand, Check-up, Inbox, Session-Ende, Fragen', views: ['Konsole'], w: 12, r: (b, item) => window.UBJarvis.render(b, { D, item, greet: greetWord(), refresh: () => show(true) }) },
    today: { name: 'Heute', desc: 'Zuerst erledigen + aktive Projekte mit Etappe', views: ['Cockpit'], w: 12, r: rToday },
    greet: { name: 'Begrüßung', desc: 'Gruß, Datum, Affirmation', views: ['Groß', 'Schlicht'], w: 8, r: rGreet },
    capture: { name: 'Schnell erfassen', desc: 'Merken oder KI beauftragen', views: ['Feld'], w: 4, r: rCapture },
    sources: { name: 'Quellen', desc: 'Links/Texte einwerfen – KI wertet aus und legt ab', views: ['Eingang'], w: 6, r: (b, item, count, sec) => window.UBSources.render(b, count, () => redraw(sec, item)) },
    pulse: { name: 'Kennzahlen', desc: 'Todos, Projekte, Ideen, Inbox, KI', views: ['Zahlen', 'Ringe'], w: 12, r: rPulse },
    important: { name: 'Jetzt wichtig', desc: 'Wichtigste Aufgabe mit Frist', views: ['Hinweis'], w: 6, r: rImportant, acc: true },
    focus: { name: 'Fokus-Projekte', desc: 'Die aktiven Projekte', views: ['Karten', 'Balken'], w: 6, r: rFocus },
    todos: { name: 'Todos', desc: 'Offene Todos zum Abhaken', views: ['Liste', 'Abschnitte'], w: 4, r: rTodos },
    projects: { name: 'Alle Projekte', desc: 'Fortschritt aller Projekte', views: ['Balken', 'Wärmekarte'], w: 8, r: rProjects },
    ideas: { name: 'Ideen', desc: 'Neueste Ideen oder Themen', views: ['Liste', 'Themen'], w: 4, r: rIdeas },
    inbox: { name: 'Inbox', desc: 'Unsortiert Gemerktes', views: ['Liste'], w: 4, r: rInbox },
    agents: { name: 'KI-Arbeit', desc: 'Laufende und offene Aufträge', views: ['Liste', 'Spalten'], w: 6, r: rAgents },
    recent: { name: 'Zuletzt bearbeitet', desc: 'Geänderte Dateien', views: ['Liste', 'Zeitstrahl'], w: 6, r: rRecent },
    note: { name: 'Notiz anheften', desc: 'Beliebige Datei als Baustein', views: ['Inhalt'], w: 6, r: rNote, multi: true },
    warnings: { name: 'Hinweise', desc: 'Warnungen vom Tages-Check', views: ['Liste'], w: 12, r: rWarnings },
  };
  // Phase 17: oben nur Kopf (Jarvis) + Heute; alles andere liegt unter „Mehr“ (m: 1)
  const DEFAULT = [
    ['jarvis', 12], ['today', 12], ['agents', 6, 1], ['ideas', 6, 1], ['sources', 6, 1], ['recent', 6, 1],
  ].map(([t, w, m], i) => ({ id: t + i, t, w, v: 0, m: m || 0 }));

  let layout = load();
  function load() {
    try {
      const l = JSON.parse(localStorage.getItem(LKEY));
      if (Array.isArray(l) && l.every((x) => T[x.t])) {
        // Cockpit (06.12.): einmalig auf die neue Grundaufstellung umstellen, angeheftete Notizen bleiben
        if (!localStorage.getItem('ub.layout.cockpit')) {
          const nl = structuredClone(DEFAULT).concat(l.filter((x) => x.t === 'note'));
          localStorage.setItem('ub.layout.cockpit', '1');
          localStorage.setItem(LKEY, JSON.stringify(nl));
          return nl;
        }
        // Phase 8: Quellen-Baustein einmalig in bestehende Zentralen einsetzen
        if (!localStorage.getItem('ub.layout.src') && !l.some((x) => x.t === 'sources')) l.splice(Math.min(3, l.length), 0, { id: 'sources' + Date.now(), t: 'sources', w: 6, v: 0 });
        localStorage.setItem('ub.layout.src', '1');
        // Jarvis-Baustein einmalig oben einsetzen (nach Begrüßung/Erfassen)
        if (!localStorage.getItem('ub.layout.jarvis') && !l.some((x) => x.t === 'jarvis')) l.splice(Math.min(2, l.length), 0, { id: 'jarvis' + Date.now(), t: 'jarvis', w: 12, v: 0 });
        localStorage.setItem('ub.layout.jarvis', '1');
        localStorage.setItem(LKEY, JSON.stringify(l));
        return l;
      }
    } catch (_) {}
    return structuredClone(DEFAULT);
  }
  function save() { localStorage.setItem(LKEY, JSON.stringify(layout)); }

  // ---------- Daten ----------
  let D = null, sig = '', timer = null, editing = false, drawer = null, busy = false, wrapEl = null, gridEl = null;
  async function fetchAll() {
    const [home, projects, orders, todos, ideas, personal] = await Promise.all([
      invoke('home'), invoke('projects'), invoke('orders'),
      window.UBLoadLayout().then(() => invoke('tasks', { rel: UBPath.todo })).catch(() => []), invoke('ideas').catch(() => []),
      invoke('personal').catch(() => null),
    ]);
    return { home, projects, orders, todos, ideas, personal, c: home.checkup || {} };
  }

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const go = (fn) => () => api()[fn]();
  function ago(s) {
    if (s < 90) return 'gerade';
    if (s < 3600) return Math.round(s / 60) + ' Min';
    if (s < 86400) return Math.round(s / 3600) + ' Std';
    const d = Math.round(s / 86400);
    return d === 1 ? 'gestern' : d + ' Tage';
  }
  const daysUntil = (iso) => Math.round((new Date(iso + 'T00:00') - new Date(api().today() + 'T00:00')) / 86400000);

  // ---------- Anzeige ----------
  async function show(polling = false) {
    if (!polling) window.UBNav?.enter('home', () => show());
    clearTimeout(timer);
    if (polling && (editing || busy || drawer)) return schedule();
    let data, err = null;
    try { data = await fetchAll(); } catch (e) { err = e; }
    if (polling && !api().isActive('home')) return;
    const typing = $('note').contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
    const s = err ? String(err) : JSON.stringify([data.c, data.home.focus, data.home.inbox, data.home.inbox_items, data.home.recent.map((r) => r.path), data.projects, data.orders, data.todos, data.ideas, data.personal, localStorage.getItem('ub.aff'), localStorage.getItem('ub.goals'), localStorage.getItem('ub.projStyle')]);
    if (polling && (s === sig || typing)) { D = data || D; return schedule(); }
    sig = s;
    D = data;
    const scroll = $('view').scrollTop;
    const w = api().begin('home', 'Home');
    wrapEl = el('div', 'dashwrap');
    w.append(wrapEl);
    if (err) { wrapEl.append(el('p', 'err', 'Fehler: ' + err)); return; }
    api().setProjects(D.projects);
    markLive();
    render();
    if (polling) $('view').scrollTop = scroll;
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    const live = D && D.orders.runs.some((r) => r.status === 'läuft');
    timer = setTimeout(() => show(true), live ? 5000 : 30000);
  }
  function markLive() {
    const live = D.orders.runs.some((r) => r.status === 'läuft');
    document.querySelector('.tab[data-panel="orders"]')?.classList.toggle('live', live);
  }

  function render() {
    ro.disconnect();
    wrapEl.innerHTML = '';
    wrapEl.classList.toggle('editing', editing);
    // Werkzeugleiste
    const tool = el('div', 'dtool');
    tool.append(el('span', 'ttl', editing ? 'Anpassen – ziehen, Breite am rechten Rand, × entfernt' : 'Zentrale'), el('span', 'spacer'));
    if (editing) {
      tool.append(
        btn('+ Baustein', () => toggleDrawer('add')),
        btn('Design', () => toggleDrawer('design')),
        btn('Zurücksetzen', () => { if (confirm('Zentrale auf die Grundaufstellung zurücksetzen?')) { layout = structuredClone(DEFAULT); save(); render(); } }),
        btn('Fertig', () => { editing = false; drawer = null; render(); }, 'primary'),
      );
    }
    if (editing) wrapEl.append(tool); // Phase 17: „Design“/„Anpassen“ sitzen in der linken Leiste
    if (editing && drawer === 'add') wrapEl.append(addDrawer());
    if (editing && drawer === 'design') wrapEl.append(designDrawer());

    gridEl = el('div', 'dash');
    const top = editing ? layout : layout.filter((x) => !x.m), rest = editing ? [] : layout.filter((x) => x.m);
    for (const item of top) gridEl.append(widget(item));
    if (!layout.length) gridEl.append(el('p', 'empty', 'Leer. Unter „Design → + Baustein“ füllst du deine Zentrale.'));
    wrapEl.append(gridEl);
    if (false && rest.length) { // R13: Pille „Mehr“ entfällt
      const more = el('details', 'more');
      more.open = localStorage.getItem('ub.more') === '1';
      more.addEventListener('toggle', () => localStorage.setItem('ub.more', more.open ? '1' : '0'));
      more.append(el('summary', null, window.UBLang.t('Mehr:') + ' ' + rest.map((x) => window.UBLang.t(x.title || T[x.t].name)).join(' · ')));
      const g2 = el('div', 'dash');
      for (const item of rest) g2.append(widget(item));
      more.append(g2);
      wrapEl.append(more);
    }
  }

  function btn(label, fn, cls = '') { const b = el('button', 'btn ' + cls, label); b.addEventListener('click', fn); return b; }
  function toggleDrawer(name) { drawer = drawer === name ? null : name; render(); }

  // ---------- Einzelner Baustein ----------
  const ro = new ResizeObserver((entries) => { for (const e of entries) fitRows(e.target.closest('.w')); });
  function fitRows(sec) {
    if (!sec) return;
    const inner = sec.firstElementChild;
    const h = inner.scrollHeight + parseFloat(getComputedStyle(sec).paddingBottom || 0);
    sec.style.gridRowEnd = 'span ' + Math.max(4, Math.ceil(h / 6));
  }

  function widget(item) {
    const def = T[item.t];
    const sec = el('section', 'w' + (def.acc ? ' acc' : ''));
    sec.dataset.id = item.id;
    sec.style.gridColumn = `span ${item.w}`;
    const inner = el('div', 'wi');
    const head = el('div', 'wh');
    const title = el('span', 'wt', item.title || def.name);
    const count = el('span', 'wc');
    head.append(title, count, el('span', 'spacer'));
    if (def.views.length > 1) {
      const vs = el('div', 'views');
      def.views.forEach((v, i) => {
        const b = el('button', i === (item.v || 0) ? 'on' : '', v);
        b.addEventListener('click', (e) => { e.stopPropagation(); item.v = i; save(); redraw(sec, item); });
        vs.append(b);
      });
      head.append(vs);
    }
    if (editing) {
      const ed = el('div', 'wedit');
      for (const [n, lab] of [[3, 'S'], [4, 'M'], [6, 'L'], [8, 'XL'], [12, '▭']]) {
        const b = el('button', item.w === n ? 'on' : '', lab);
        b.title = `Breite ${n}/12`;
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', () => { item.w = n; save(); render(); });
        ed.append(b);
      }
      const mv = el('button', item.m ? 'on' : '', 'Mehr');
      mv.title = item.m ? 'Liegt unter „Mehr“ (eingeklappt) – Klick: wieder oben zeigen' : 'Unter „Mehr“ verstecken';
      mv.addEventListener('pointerdown', (e) => e.stopPropagation());
      mv.addEventListener('click', () => { item.m = item.m ? 0 : 1; save(); render(); });
      ed.append(mv);
      const x = el('button', 'x', '×');
      x.title = 'Baustein entfernen';
      x.addEventListener('pointerdown', (e) => e.stopPropagation());
      x.addEventListener('click', () => { layout = layout.filter((l) => l !== item); save(); render(); });
      ed.append(x);
      head.append(ed);
      head.addEventListener('pointerdown', (e) => startDrag(e, sec));
      const res = el('div', 'wres');
      res.addEventListener('pointerdown', (e) => startResize(e, sec, item));
      sec.append(res);
    }
    const body = el('div', 'wb');
    inner.append(head, body);
    sec.prepend(inner);
    try { def.r(body, item, count, sec); } catch (e) { body.append(el('p', 'err', String(e))); }
    ro.observe(inner);
    requestAnimationFrame(() => fitRows(sec));
    return sec;
  }
  function redraw(sec, item) { sec.replaceWith(widget(item)); }

  // ---------- Ziehen und Breite ----------
  function startDrag(e, sec) {
    if (e.button !== 0 || e.target.closest('button,input,select,a')) return;
    e.preventDefault();
    busy = true;
    const r = sec.getBoundingClientRect();
    const ghost = sec.cloneNode(true);
    ghost.classList.add('ghost');
    Object.assign(ghost.style, { width: r.width + 'px', height: r.height + 'px', left: r.left + 'px', top: r.top + 'px' });
    document.body.append(ghost);
    sec.classList.add('placeholder');
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const view = $('view');
    let target = null, after = false;
    const mark = (t, a) => {
      gridEl.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      if (t) t.classList.add(a ? 'drop-after' : 'drop-before');
    };
    const move = (ev) => {
      ghost.style.left = ev.clientX - dx + 'px';
      ghost.style.top = ev.clientY - dy + 'px';
      const vr = view.getBoundingClientRect();
      if (ev.clientY < vr.top + 50) view.scrollTop -= 14;
      if (ev.clientY > vr.bottom - 50) view.scrollTop += 14;
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.w');
      if (!under || under === sec || !gridEl.contains(under)) return;
      const ur = under.getBoundingClientRect();
      // linke Hälfte = davor, rechte Hälfte = dahinter
      target = under;
      after = ev.clientX > ur.left + ur.width / 2;
      mark(target, after);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      ghost.remove();
      sec.classList.remove('placeholder');
      mark(null);
      if (target) gridEl.insertBefore(sec, after ? target.nextSibling : target);
      const order = [...gridEl.querySelectorAll(':scope > .w')].map((s) => s.dataset.id);
      layout.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      save();
      busy = false;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function startResize(e, sec, item) {
    e.preventDefault();
    e.stopPropagation();
    busy = true;
    const gr = gridEl.getBoundingClientRect();
    const col = gr.width / 12;
    const left = sec.getBoundingClientRect().left;
    const move = (ev) => {
      const n = Math.max(2, Math.min(12, Math.round((ev.clientX - left) / col)));
      if (n !== item.w) { item.w = n; sec.style.gridColumn = `span ${n}`; fitRows(sec); }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      save();
      busy = false;
      render();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // ---------- Schubladen ----------
  function addDrawer() {
    const d = el('div', 'drawer');
    d.append(el('h4', null, 'Baustein hinzufügen'));
    const p = el('div', 'palette');
    for (const [t, def] of Object.entries(T)) {
      const used = layout.some((l) => l.t === t);
      if (used && !def.multi) continue;
      const b = el('button');
      b.append(el('b', null, def.name), el('small', null, def.desc + (def.views.length > 1 ? ` · ${def.views.length} Ansichten` : '')));
      b.addEventListener('click', () => {
        layout.unshift({ id: t + Date.now(), t, w: def.w, v: 0 });
        save();
        drawer = null;
        render();
        $('view').scrollTop = 0;
      });
      p.append(b);
    }
    if (!p.children.length) p.append(el('p', 'empty', 'Alle Bausteine sind schon da.'));
    d.append(p);
    return d;
  }

  function designDrawer() {
    const d = el('div', 'drawer');
    d.append(el('h4', null, 'Design'));
    const o = el('div', 'opts');
    const seg = (label, opts, cur, set) => {
      const box = el('div', 'opt');
      box.append(el('span', null, label));
      const s = el('div', 'seg');
      for (const [v, t] of opts) {
        const b = el('button', v === cur ? 'on' : '', t);
        b.addEventListener('click', () => { set(v); applyDesign(); render(); });
        s.append(b);
      }
      box.append(s);
      return box;
    };
    const st = el('div', 'styles');
    for (const [k, s] of Object.entries(STYLES)) {
      const c = el('button', 'stylecard' + (k === design.theme ? ' on' : ''));
      const pv = el('div', 'pv');
      pv.style.background = s.pv[0];
      for (const a of s.acc.slice(0, 3)) { const i = el('i'); i.style.background = a; pv.append(i); }
      const b = el('b', null, 'Aa'); b.style.color = s.pv[2]; pv.append(b);
      const nm = el('div', 'nm');
      nm.append(el('strong', null, s.name), el('small', null, s.insp));
      c.append(pv, nm);
      c.addEventListener('click', () => { design.theme = k; design.accent = s.acc[0]; applyDesign(); render(); });
      st.append(c);
    }
    d.append(st);
    if (design.theme === 'klar') {
      o.append(seg('Modus', [['hell', 'Hell'], ['dunkel', 'Dunkel'], ['auto', 'Wie System']], design.mode, (v) => (design.mode = v)));
      const sw = el('div', 'opt');
      sw.append(el('span', null, 'Farbe'));
      const row = el('div', 'swatches');
      STYLES.klar.hues.forEach((hh, i) => {
        const b = el('button', +design.hue === hh ? 'on' : '');
        b.style.background = STYLES.klar.acc[i];
        b.addEventListener('click', () => { design.hue = hh; applyDesign(); render(); });
        row.append(b);
      });
      sw.append(row);
      o.append(sw);
      const slider = (label, key, min, max, hint) => {
        const box = el('div', 'opt range');
        const lab = el('span', null, label);
        const val = el('em', null, String(design[key]));
        lab.append(val);
        const r = el('input');
        r.type = 'range'; r.min = min; r.max = max; r.value = design[key];
        r.title = hint;
        if (key === 'hue') r.className = 'huerange';
        r.addEventListener('input', () => { design[key] = +r.value; val.textContent = r.value; applyDesign(); });
        r.addEventListener('change', () => render());
        box.append(lab, r);
        return box;
      };
      o.append(slider('Farbton', 'hue', 0, 360, 'Grundfarbe für Akzent und leichte Tönung der Flächen'),
        slider('Sättigung', 'sat', 0, 100, '0 = neutrales Grau, 100 = kräftige Farbe'),
        slider('Helligkeit', 'light', 0, 100, 'Flächen dunkler oder heller'));
      o.append(seg('Abstand', [['luftig', 'Luftig'], ['kompakt', 'Kompakt']], design.density, (v) => (design.density = v)));
      d.append(o);
      return d;
    }
    if (design.theme === 'ueber') o.append(seg('Modus', [['hell', 'Hell'], ['dunkel', 'Dunkel'], ['auto', 'Wie System']], design.mode, (v) => (design.mode = v)));
    const acc = el('div', 'opt');
    acc.append(el('span', null, design.theme === 'ueber' ? 'Akzentfarbe' : 'Signalfarbe'));
    const sw = el('div', 'swatches');
    for (const c of STYLES[design.theme].acc) {
      const b = el('button', c === design.accent ? 'on' : '');
      b.style.background = c;
      b.addEventListener('click', () => { design.accent = c; applyDesign(); render(); });
      sw.append(b);
    }
    acc.append(sw);
    o.append(acc);
    o.append(seg('Abstand', [['luftig', 'Luftig'], ['kompakt', 'Kompakt']], design.density, (v) => (design.density = v)));
    o.append(seg('Sprache', [['de', 'Deutsch'], ['en', 'English']], window.UBLang?.lang || 'de', (v) => { if (v !== window.UBLang?.lang) window.UBLang?.set(v); }));
    const vb = el('div', 'opt');
    const go = el('button', 'btn', 'Ordner & Einrichtung …');
    go.addEventListener('click', async () => { editing = false; drawer = null; window.UBSetup?.show(await invoke('setup_info')); });
    vb.append(el('span', null, 'Ordner'), go);
    o.append(vb);
    d.append(o);
    return d;
  }

  // =============== Bausteine: Inhalte ===============
  function greetWord() {
    const h = new Date().getHours();
    return window.UBLang.t(h < 5 ? 'Noch wach' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend');
  }
  function rGreet(b, item) {
    const c = D.c;
    const date = new Date().toLocaleDateString(window.UBLang?.lang === 'en' ? 'en-US' : 'de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if ((item.v || 0) === 0) {
      const h = el('div', 'g-big');
      h.append(document.createTextNode(greetWord() + ', '), el('em', null, D.home.owner), document.createTextNode('.'));
      b.append(el('div', 'g-meta', date.toUpperCase() + (c.displayTime ? '  ·  TAGES-CHECK ' + c.displayTime : '')), h);
      const aff = localStorage.getItem('ub.aff') !== '0' ? (D.personal?.affirmation || c.affirmation) : '';
      if (aff) b.append(el('div', 'g-aff', aff));
    } else {
      b.append(el('div', 'g-small', `${greetWord()}, ${D.home.owner}`), el('div', 'g-meta', date));
    }
  }

  // ---------- Heute (Cockpit): zuerst erledigen + aktive Projekte mit Etappe ----------
  const AREA_COL = { 'Betrieb': '#D85A30', 'Karriere & Bildung': '#378ADD', 'Portfolio': '#7F77DD', 'Trading': '#1D9E75', 'Hobby': '#BA7517', 'Persönlich': '#D4537E' };
  const FALLBACK_COL = ['#5DCAA5', '#ED93B1', '#85B7EB', '#EF9F27'];
  function areaColor(name) {
    if (!name) return 'var(--line2)';
    if (AREA_COL[name]) return AREA_COL[name];
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return FALLBACK_COL[h % FALLBACK_COL.length];
  }
  window.UBArea = { color: areaColor };
  const squash = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]/gu, '');
  const cleanTodo = (s) => s.replace(/\*\*[^*]+:\*\*\s*/g, '').replace(/\s*\(von [^)]*\)\s*$/, '').replace(/\s*#[\p{L}\d-]+/gu, '').trim();

  function firstThings() {
    const today = api().today();
    const imp = (D.c.important || []).slice().sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
      .map((t) => ({ rel: t.source, line: t.line, raw: t.raw, text: t.text, due: t.due || '', late: !!t.due && t.due < today }));
    const seen = new Set(imp.map((t) => t.raw));
    const urgent = D.todos.filter((t) => !t.done && !t.indent && t.section.startsWith('🔴') && !seen.has(t.raw))
      .map((t) => ({ rel: UBPath.todo, line: t.line, raw: t.raw, text: cleanTodo(t.text), due: '', late: false }));
    const out = imp.concat(urgent);
    // Ohne Tages-Check (fremder Vault): offene lose Todos aus der Todo-Datei
    if (!out.length && !(D.c.important || []).length) {
      return D.todos.filter((t) => !t.done && !t.indent && !/^\|/.test(t.text)).slice(0, 7)
        .map((t) => ({ rel: UBPath.todo, line: t.line, raw: t.raw, text: cleanTodo(t.text), due: '', late: false }));
    }
    return out;
  }

  function activeProjects() {
    const act = new Set((D.c.projects || []).filter((p) => p.active).map((p) => squash(p.name)));
    const byFocus = D.home.focus.map((f) => D.projects.find((p) => p.roadmap && p.roadmap.replace(/\.md$/, '') === f.replace(/\.md$/, ''))).filter(Boolean);
    const hoch = D.projects.filter((p) => act.has(squash(p.name)) && (p.areas || []).some((a) => a[1] === 'hoch'));
    const rest = D.projects.filter((p) => act.has(squash(p.name)));
    const list = [...new Set([...byFocus, ...hoch, ...rest])];
    if (!list.length) {
      // Ohne Tages-Check: Projekte mit offenen Aufgaben, die schon begonnen sind, zuerst
      return D.projects.filter((p) => p.open > 0).sort((a, b) => (b.done > 0) - (a.done > 0) || b.done / (b.open + b.done) - a.done / (a.open + a.done)).slice(0, 6);
    }
    return list.slice(0, 6);
  }

  function stageBar(stage) {
    const box = el('div', 'tstage');
    if (!stage) { box.append(el('span', 'small muted', 'keine Roadmap')); return box; }
    const bar = el('div', 'tbar');
    for (let i = 1; i <= stage.total; i++) bar.append(el('i', stage.finished || i < stage.cur ? 'done' : i === stage.cur ? 'cur' : ''));
    box.append(bar, el('span', 'small muted', stage.finished ? 'fertig' : `Etappe ${stage.cur}/${stage.total}`));
    box.title = stage.name;
    return box;
  }

  function projectCard(p) {
    const area = (p.areas || [])[0];
    const c = el('a', 'tcard');
    c.style.setProperty('--ac', areaColor(area?.[0]));
    const h = el('div', 'tch');
    h.append(el('b', null, p.name), el('span', 'small muted', area ? area[0] : ''));
    const chk = (D.c.projects || []).find((x) => squash(x.name) === squash(p.name));
    const next = (p.next || '').replace(/^▶\s*(Jetzt:)?\s*/, '') || chk?.next || '';
    c.append(h, stageBar(p.stage), el('div', 'tnext', next ? '▶ ' + next : 'Nächster Schritt fehlt'));
    c.title = p.stage ? `Etappe: ${p.stage.name}` : '';
    c.addEventListener('click', () => api().showProject(p.name));
    return c;
  }

  // Phase 17: aktive Projekte als kompakte Zeile (Punkt = Bereich · Name · nächster Schritt · Etappe)
  function projectRow(p) {
    const area = (p.areas || [])[0];
    const r = el('a', 'prow2');
    const dot = el('i');
    dot.style.background = areaColor(area?.[0]);
    const chk = (D.c.projects || []).find((x) => squash(x.name) === squash(p.name));
    const next = (p.next || '').replace(/^▶\s*(Jetzt:)?\s*/, '') || chk?.next || '';
    const nm = el('b', null, p.name);
    const nx = el('span', 'pnx' + (next ? '' : ' warn'), next ? window.UBPretty.plain(next) : 'Nächster Schritt fehlt');
    const all = p.open + p.done;
    const pct = p.stage ? Math.round(((p.stage.finished ? p.stage.total : p.stage.cur - 1) / p.stage.total) * 100) : all ? Math.round((p.done / all) * 100) : 0;
    const pctMode = localStorage.getItem('ub.projStyle') === 'prozent';
    if (pctMode) r.classList.add('pct');
    const st = el('span', 'pst', pctMode ? pct + ' %' : p.stage ? (p.stage.finished ? 'fertig' : p.stage.cur + '/' + p.stage.total) : all ? `${p.done}/${all}` : '–');
    const bar = el('span', 'pbar');
    const fill = el('i');
    fill.style.width = pct + '%';
    bar.append(fill);
    r.append(dot, nm, nx, bar, st);
    r.title = (area ? area[0] + ' · ' : '') + (p.stage ? 'Etappe: ' + p.stage.name : 'keine Roadmap');
    r.addEventListener('click', () => api().showProject(p.name));
    return r;
  }

  function rToday(b, item, count) {
    const grid = el('div', 'today');
    const left = el('div', 'tleft');
    // KI-Fragen zuerst: „Wartet auf dich“
    const waitHost = el('div', 'twait');
    left.append(waitHost);
    invoke('orders').then((v) => {
      const ws = v.orders.filter((o) => !o.done && o.waiting);
      if (!ws.length || !window.UBNext) return;
      waitHost.append(el('div', 'rlabel', `Pending · ${ws.length}`)); // R3
      for (const o of ws.slice(0, 3)) {
        const t = el('div', 'small muted', window.UBPretty.plain(o.text.replace(/\s*—\s*wartet auf.*$/, '').replace(/\s*\(Frage:.*$/, '')));
        waitHost.append(t);
        window.UBNext.waitBox(waitHost, o, () => show(true));
      }
    }).catch(() => {});
    left.append(el('div', 'rlabel', 'Todos im Fokus')); // R15
    const list = firstThings();
    const tbox = el('div', 'tscroll'); // R5: Kasten scrollt innen statt der Seite
    count.textContent = list.length || '';
    if (!list.length) left.append(el('p', 'muted', 'Nichts Dringendes. Gut gemacht.'));
    for (const t of list) {
      const r = el('label', 'trow');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.addEventListener('change', async () => {
        cb.disabled = true;
        try {
          const [nt] = await invoke('toggle_task', { rel: t.rel, line: t.line, raw: t.raw, done: true, date: api().today() });
          r.classList.add('done');
          api().toast('Erledigt', false, { label: 'Rückgängig', run: async () => {
            try { await invoke('toggle_task', { rel: t.rel, line: t.line, raw: nt.raw, done: false, date: api().today() }); api().toast('Wieder offen'); show(true); }
            catch (e) { api().toast(String(e), true); }
          } });
          setTimeout(() => show(true), 600);
        } catch (e) { cb.checked = false; cb.disabled = false; api().toast(String(e), true); }
      });
      const src = el('span', 'rdue' + (t.late ? ' bad' : ''), t.due ? t.due.slice(8, 10) + '.' + t.due.slice(5, 7) + '.' : '');
      const tx = el('span', 'tx');
      window.UBPretty.into(tx, t.text);
      tx.title = t.text;
      r.append(cb, src, tx);
      tbox.append(r);
    }
    left.append(tbox);
    const stale = 0; // R1: Check-up-Hinweise (alte Plan-Daten) nicht mehr auf Start
    const more = '';
    if (stale || more) {
      const a = el('a', 'linkish small', `${more}${stale ? stale + ' alte Plan-Daten neu datieren' : ''}`);
      a.title = 'Roadmap-Schritte mit vergangenem Plan-Datum (keine festen Fristen)';
      a.addEventListener('click', go('showTodos'));
      left.append(a);
    }
    const right = el('div', 'tright');
    const rh = el('div', 'rlabel', 'Aktive Projekte');
    right.append(rh);
    const cards = el('div', 'trows');
    for (const p of activeProjects()) cards.append(projectRow(p));
    if (!cards.children.length) cards.append(el('p', 'muted', 'Noch keine Projekte mit offenen Aufgaben.'));
    const all = el('a', 'linkish small', 'Alle Projekte →');
    all.addEventListener('click', go('showProjects'));
    right.append(cards, all);
    grid.append(left, right);
    b.append(grid);
  }

  function rCapture(b) {
    const box = el('div', 'cap');
    const inp = el('input');
    inp.placeholder = 'Gedanke, Todo, Idee …';
    const seg = el('div', 'seg');
    let target = 'inbox';
    for (const [v, t] of [['inbox', 'Inbox'], ...api().AGENTS.map((a) => [a, a])]) {
      const x = el('button', v === target ? 'on' : '', t);
      x.addEventListener('click', () => { target = v; [...seg.children].forEach((c) => c.classList.toggle('on', c === x)); inp.focus(); });
      seg.append(x);
    }
    const hint = el('div', 'hint', 'Enter → speichern  ·  Inbox = später einsortieren  ·  KI = Auftrag anlegen');
    inp.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || !inp.value.trim()) return;
      inp.disabled = true;
      try {
        if (target === 'inbox') {
          await invoke('capture', { text: inp.value, date: api().shortDate() });
          api().toast('In der Inbox gemerkt');
        } else {
          await invoke('add_order', { agent: target, text: inp.value, date: api().shortDate() });
          api().toast(`Auftrag an ${target} angelegt` + (target === 'Claude' ? '' : ' · starten unter Aufträge'));
        }
        inp.value = '';
        show(true);
      } catch (err) { api().toast(String(err), true); }
      inp.disabled = false;
      inp.focus();
    });
    box.append(inp, seg, hint);
    b.append(box);
  }

  function metrics() {
    const todoOpen = D.todos.filter((t) => !t.done).length;
    const todoAll = D.todos.length || 1;
    const pOpen = D.projects.reduce((s, p) => s + p.open, 0);
    const pDone = D.projects.reduce((s, p) => s + p.done, 0);
    const ideaProj = D.ideas.filter((i) => i.project).length;
    const oOpen = D.orders.orders.filter((o) => !o.done).length;
    const oDone = D.orders.orders.length - oOpen;
    const running = D.orders.runs.filter((r) => r.status === 'läuft').length;
    return [
      { n: D.c.counts?.hubTodos ?? todoOpen, l: 'Todos offen', s: `${todoAll - todoOpen} erledigt`, f: (todoAll - todoOpen) / todoAll, go: 'showTodos' },
      { n: D.projects.length, l: 'Projekte', s: `${pOpen} Aufgaben offen`, f: pDone / ((pOpen + pDone) || 1), go: 'showProjects' },
      { n: D.ideas.length, l: 'Ideen', s: `${ideaProj} wurden Projekt`, f: ideaProj / (D.ideas.length || 1), go: 'showIdeas' },
      { n: D.home.inbox, l: 'Inbox', s: D.home.inbox ? 'einsortieren' : 'leer', f: Math.min(1, D.home.inbox / 10), cls: D.home.inbox ? 'warn' : '', open: UBPath.inbox },
      { n: oOpen, l: 'KI-Aufträge', s: running ? `${running} läuft gerade` : (D.orders.watcher ? 'Wächter an' : 'Wächter aus'), f: oDone / ((oOpen + oDone) || 1), cls: running ? 'live' : '', go: 'showOrders' },
    ];
  }
  const act = (m) => () => (m.open ? open(m.open) : api()[m.go]());
  function rPulse(b, item) {
    const ms = metrics();
    if ((item.v || 0) === 0) {
      const g = el('div', 'nums');
      for (const m of ms) {
        const d = el('div', 'num ' + (m.cls || ''));
        d.append(el('b', null, String(m.n)), el('span', null, m.l), el('small', null, m.s));
        d.addEventListener('click', act(m));
        g.append(d);
      }
      b.append(g);
    } else {
      const g = el('div', 'rings');
      for (const m of ms) {
        const d = el('div', 'ring');
        const R = 38, C = 2 * Math.PI * R, f = Math.max(0, Math.min(1, m.f || 0));
        d.innerHTML = `<svg viewBox="0 0 92 92"><circle cx="46" cy="46" r="${R}" fill="none" stroke="var(--line)" stroke-width="5"/>
          <circle cx="46" cy="46" r="${R}" fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="butt"
            stroke-dasharray="${C * f} ${C}" transform="rotate(-90 46 46)"/>
          <text x="46" y="53" text-anchor="middle" class="rv">${m.n}</text></svg>`;
        d.append(el('span', null, m.l), el('small', null, m.s));
        d.addEventListener('click', act(m));
        g.append(d);
      }
      b.append(g);
    }
  }

  function rImportant(b) {
    const imp = D.c.important;
    if (!imp || !imp.text) { b.append(el('p', 'empty', 'Nichts als besonders wichtig markiert.')); return; }
    const box = el('div', 'imp');
    box.append(el('div', 'it', imp.text));
    const m = el('div', 'im');
    if (imp.due) {
      const n = daysUntil(imp.due);
      const label = n < 0 ? `ÜBERFÄLLIG · ${-n} T` : n === 0 ? 'HEUTE' : n === 1 ? 'MORGEN' : `IN ${n} TAGEN`;
      m.append(el('span', 'stamp ' + (n < 0 ? 'late' : n <= 2 ? 'soon' : ''), label), el('span', null, imp.due.split('-').reverse().join('.')));
    }
    if (imp.source) m.append(api().fileLink(imp.source));
    box.append(m);
    b.append(box);
  }

  function focusList() {
    const norm = (s) => (s || '').replace(/\.md$/, '').toLowerCase();
    const f = D.home.focus.map((x) => D.projects.find((p) => norm(p.roadmap) === norm(x))).filter(Boolean);
    return f.length ? f : [...D.projects].sort((a, b) => b.open - a.open).slice(0, 3);
  }
  const pct = (p) => (p.open + p.done ? Math.round((p.done / (p.open + p.done)) * 100) : 0);
  const nextOf = (p) => (p.next || '').replace(/^▶\s*Jetzt:\s*/, '');
  function prow(p, withNext) {
    const r = el('div', 'prow');
    const bar = el('div', 'pbar');
    const fill = el('i');
    fill.style.width = pct(p) + '%';
    bar.append(fill);
    r.append(el('span', 'pn', p.name), bar, el('span', 'pc', p.open + p.done ? `${pct(p)}%` : '–'));
    if (withNext && p.next) r.append(el('div', 'pnext', '▶ ' + nextOf(p)));
    r.title = `${p.open} offen · ${p.done} erledigt`;
    r.addEventListener('click', () => api().showProject(p.name));
    return r;
  }
  function rFocus(b, item, count) {
    const list = focusList();
    count.textContent = list.length;
    if ((item.v || 0) === 0) {
      const g = el('div', 'fcards');
      for (const p of list) {
        const c = el('div', 'fcard');
        c.append(el('h3', null, p.name), el('div', 'pct', `${pct(p)} % · ${p.open} offen`));
        const bar = el('div', 'pbar');
        bar.style.marginTop = '8px';
        const fill = el('i');
        fill.style.width = pct(p) + '%';
        bar.append(fill);
        c.append(bar);
        if (p.next) c.append(el('div', 'nx', nextOf(p)));
        c.addEventListener('click', () => api().showProject(p.name));
        g.append(c);
      }
      b.append(g);
    } else for (const p of list) b.append(prow(p, true));
  }

  function rTodos(b, item, count) {
    const open = D.todos.filter((t) => !t.done);
    count.textContent = open.length;
    if ((item.v || 0) === 0) {
      const s = el('div', 'scroll');
      for (const t of open.slice(0, 12)) s.append(api().taskRow(UBPath.todo, t));
      if (!open.length) s.append(el('p', 'empty', 'Alles erledigt.'));
      b.append(s);
      if (open.length > 12) { const a = el('a', 'linkish', `alle ${open.length} →`); a.addEventListener('click', go('showTodos')); b.append(a); }
    } else {
      const by = new Map();
      for (const t of open) by.set(t.section || '–', (by.get(t.section || '–') || 0) + 1);
      const max = Math.max(1, ...by.values());
      const box = el('div', 'secbars');
      for (const [sec, n] of by) {
        const r = el('div', 'sb');
        const left = el('div', null, sec.replace(/^[^\p{L}\p{N}]+/u, ''));
        const bar = el('i');
        bar.style.width = (n / max) * 100 + '%';
        left.append(bar);
        r.append(left, el('b', null, String(n)));
        box.append(r);
      }
      b.append(box);
    }
  }

  function rProjects(b, item, count) {
    const ps = [...D.projects].sort((a, c) => c.open - a.open);
    count.textContent = ps.length;
    if ((item.v || 0) === 0) {
      const s = el('div', 'scroll');
      for (const p of ps) s.append(prow(p, false));
      b.append(s);
    } else {
      const g = el('div', 'heat');
      const max = Math.max(1, ...ps.map((p) => p.open));
      for (const p of ps) {
        const t = el('div');
        const k = p.open / max;
        t.style.background = `color-mix(in srgb, var(--accent) ${Math.round(6 + k * 40)}%, var(--bg))`;
        t.append(el('span', null, p.name), el('b', null, String(p.open)));
        t.title = `${p.name}: ${p.open} offen, ${p.done} erledigt`;
        t.addEventListener('click', () => api().showProject(p.name));
        g.append(t);
      }
      b.append(g);
    }
  }

  function rIdeas(b, item, count) {
    count.textContent = D.ideas.length;
    if ((item.v || 0) === 0) {
      const s = el('div', 'scroll');
      for (const i of [...D.ideas].reverse().slice(0, 10)) {
        const r = el('div', 'lrow');
        r.append(el('span', 'tx', i.text.replace(/\s*\(von [^)]*\)\s*$/, '')), el('span', 'rt', i.project ? '→ Projekt' : i.section || ''));
        r.title = i.text;
        s.append(r);
      }
      if (!D.ideas.length) s.append(el('p', 'empty', 'Noch keine Ideen.'));
      b.append(s);
    } else {
      const tags = new Map();
      for (const i of D.ideas) for (const m of i.text.matchAll(/#([\p{L}\p{N}_-]+)/gu)) tags.set(m[1], (tags.get(m[1]) || 0) + 1);
      if (!tags.size) for (const i of D.ideas) tags.set(i.section || 'ohne', (tags.get(i.section || 'ohne') || 0) + 1);
      const max = Math.max(1, ...tags.values());
      const cl = el('div', 'tagcloud');
      for (const [t, n] of [...tags].sort((a, c) => c[1] - a[1])) {
        const s = el('span', null, t);
        s.style.fontSize = 13 + (n / max) * 17 + 'px';
        s.style.opacity = 0.55 + (n / max) * 0.45;
        s.append(el('i', null, String(n)));
        cl.append(s);
      }
      b.append(cl);
    }
  }

  function rInbox(b, item, count) {
    const items = D.home.inbox_items || [];
    count.textContent = D.home.inbox;
    if (!items.length) b.append(el('p', 'empty', 'Inbox ist leer.'));
    for (const t of items) {
      const r = el('div', 'lrow');
      r.append(el('span', 'tx', t.replace(/^-\s*/, '')));
      r.title = t;
      b.append(r);
    }
    const a = el('a', 'linkish', 'Inbox öffnen →');
    a.addEventListener('click', () => open(UBPath.inbox));
    b.append(a);
  }

  const orderText = (raw) => raw.replace(/^- \[.\] \*\*\w+\*\*:\s*/, '');
  function rAgents(b, item, count) {
    const o = D.orders;
    const open = o.orders.filter((x) => !x.done);
    const live = o.runs.filter((r) => r.status === 'läuft');
    count.textContent = live.length ? `${live.length} läuft` : open.length || '';
    if ((item.v || 0) === 0) {
      for (const r of live) {
        const d = el('div', 'lrow');
        d.append(el('span', 'agent ' + r.agent, r.agent), el('span', 'tx', orderText(r.order)), el('span', 'rt', '⏳ läuft'));
        b.append(d);
      }
      for (const x of open.filter((x) => !live.some((r) => r.order === x.raw)).slice(0, 6)) {
        const d = el('div', 'lrow');
        d.append(el('span', 'agent ' + x.agent, x.agent), el('span', 'tx', x.text), el('span', 'rt', x.waiting != null ? '⏸ wartet' : 'offen'));
        b.append(d);
      }
      if (!live.length && !open.length) {
        const last = o.orders.filter((x) => x.done).slice(0, 3);
        b.append(el('p', 'empty', 'Nichts offen. Zuletzt erledigt:'));
        for (const x of last) {
          const d = el('div', 'lrow');
          d.append(el('span', 'agent ' + x.agent, x.agent), el('span', 'tx', x.text));
          b.append(d);
        }
      }
    } else {
      const g = el('div', 'acols');
      for (const a of api().AGENTS) {
        const col = el('div', 'acol');
        const n = open.filter((x) => x.agent === a).length;
        const run = live.some((r) => r.agent === a);
        const last = o.orders.find((x) => x.done && x.agent === a);
        const h = el('h5');
        h.append(el('span', 'agent ' + a, a));
        col.append(h, el('div', 'big', String(n)), el('p', null, run ? '⏳ arbeitet gerade' : n ? 'offen' : 'nichts offen'));
        if (last) col.append(el('p', null, 'zuletzt: ' + last.text.slice(0, 70)));
        g.append(col);
      }
      b.append(g);
    }
    const a = el('a', 'linkish', 'Aufträge →');
    a.style.display = 'inline-block';
    a.style.marginTop = '6px';
    a.addEventListener('click', go('showOrders'));
    b.append(a);
  }

  function rRecent(b, item) {
    const rs = D.home.recent;
    if ((item.v || 0) === 0) {
      for (const r of rs) {
        const d = el('div', 'lrow');
        d.append(api().fileLink(r.path, r.path.replace(/\.md$/, '')), el('span', 'rt', ago(r.ago)));
        d.firstChild.classList.add('tx');
        b.append(d);
      }
    } else {
      const tl = el('div', 'tl');
      let group = '';
      for (const r of rs) {
        const g = r.ago < 86400 ? 'Heute' : r.ago < 172800 ? 'Gestern' : 'Früher';
        if (g !== group) { tl.append(el('div', 'tg', g)); group = g; }
        const e = el('div', 'te');
        e.append(api().fileLink(r.path, r.path.split('/').pop().replace(/\.md$/, '')), el('span', 'muted', '  ' + r.path.split('/').slice(0, -1).join('/')));
        tl.append(e);
      }
      b.append(tl);
    }
  }

  function rNote(b, item, count, sec) {
    if (!item.path) {
      b.append(el('p', 'muted', 'Welche Datei soll hier angeheftet werden? (Pfad im Vault)'));
      const row = el('div', 'pinpick');
      const inp = el('input');
      inp.placeholder = 'z. B. Hub/STATUS.md';
      inp.setAttribute('list', 'ub-recent');
      const dl = el('datalist');
      dl.id = 'ub-recent';
      for (const r of D.home.recent) { const o = el('option'); o.value = r.path; dl.append(o); }
      const ok = btn('Anheften', async () => {
        try { await invoke('open_note', { rel: inp.value.trim() }); item.path = inp.value.trim(); item.title = item.path.split('/').pop().replace(/\.md$/, ''); save(); redraw(sec, item); }
        catch (e) { api().toast('Datei nicht gefunden: ' + e, true); }
      });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); });
      row.append(inp, ok, dl);
      b.append(row);
      return;
    }
    const s = el('div', 'scroll pin');
    s.textContent = 'lädt …';
    b.append(s);
    const a = el('a', 'linkish', 'öffnen →');
    a.addEventListener('click', () => open(item.path));
    b.append(a);
    invoke('open_note', { rel: item.path }).then((n) => {
      s.innerHTML = n.html; s.setAttribute('translate', 'no');
      s.querySelectorAll('a.wl').forEach((l) => l.addEventListener('click', (e) => { e.preventDefault(); open(l.dataset.target); }));
      fitRows(sec);
    }).catch((e) => { s.textContent = 'Fehler: ' + e; });
  }

  function rWarnings(b, item, count) {
    const ws = Array.isArray(D.c.warnings) ? D.c.warnings : [];
    count.textContent = ws.length || '';
    if (!ws.length) b.append(el('p', 'empty', 'Keine Hinweise.'));
    const s = el('div', 'scroll');
    for (const w of ws) { const r = el('div', 'lrow'); r.append(el('span', 'tx', w)); r.title = w; s.append(r); }
    b.append(s);
  }

  window.UBHome = { types: T, focusTodos: () => firstThings(), // W34
    poll: () => show(true), show: () => show(false), stop: () => clearTimeout(timer),
    setMode: (v) => { if (!MODED(design.theme)) design.theme = 'ueber'; design.mode = v; applyDesign(); },
    getMode: () => design.mode,
    refresh: () => { sig = ''; if (api().isActive('home')) show(false); },
    mode: () => { if (!MODED(design.theme)) { design.theme = 'ueber'; } design.mode = (document.documentElement.dataset.mode === 'dunkel') ? 'hell' : 'dunkel'; applyDesign(); if (editing) render(); return design.mode; }, design: async () => { if (!api().isActive('home')) await show(false); editing = true; drawer = 'design'; render(); } };
})();
