// Ordo – Phase 3: Projekte, Todos, Ideen (erster Schreibzugriff)
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const $ = (id) => document.getElementById(id);
  const noteEl = $('note'), crumb = $('crumb'), blEl = $('backlinks');
  const buttons = [...document.querySelectorAll('.panelBtn')];
  let showDone = false;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function today() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  const toastEl = el('div');
  toastEl.id = 'toast';
  document.body.append(toastEl);
  let toastTimer;
  /** Kurzmeldung unten. action = { label, run } zeigt einen Knopf (z. B. Rückgängig) und bleibt länger stehen. */
  // Rohe Systemfehler in verständliche Sätze übersetzen
  function friendly(msg) {
    const m = String(msg);
    if (/os error (32|33)\b/.test(m)) return 'Die Datei ist gerade in einem anderen Programm geöffnet. Schließ es kurz und versuch es nochmal.';
    if (/os error 5\b/.test(m)) return 'Keine Berechtigung, diese Datei zu ändern. Prüf, ob sie schreibgeschützt ist.';
    if (/os error 112\b/.test(m)) return 'Kein Speicherplatz mehr frei. Mach etwas Platz und versuch es nochmal.';
    if (/os error 2\b|os error 3\b/.test(m) && !/Vault nicht gefunden/.test(m)) return 'Die Datei wurde nicht gefunden. Vielleicht wurde sie verschoben oder umbenannt.';
    return m.replace(/^Error:\s*/, '');
  }
  function toast(msg, bad = false, action = null) {
    if (bad) msg = friendly(msg);
    toastEl.textContent = msg;
    if (action) {
      const b = document.createElement('button');
      b.className = 'toastAct';
      b.textContent = action.label;
      b.addEventListener('click', () => { toastEl.className = ''; action.run(); });
      toastEl.append(' ', b);
    }
    toastEl.className = 'show' + (bad ? ' bad' : '') + (action ? ' act' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.className = ''), bad ? 6000 : action ? 7000 : 3000);
  }

  function setActive(name) {
    buttons.forEach((b) => b.classList.toggle('on', b.dataset.panel === name));
  }

  /** Panel-Ansicht vorbereiten: Graph zu, Rückverweise weg, Inhalt leeren. */
  function begin(name, title) {
    if (!$('graphView').hidden) showGraph(false);
    setActive(name);
    crumb.textContent = title;
    blEl.hidden = true;
    if (name !== 'orders') window.UBTerminal?.unembed?.();
    noteEl.innerHTML = '';
    $('view').scrollTop = 0;
    const wrap = el('div', 'panel'); wrap.dataset.route = name;
    noteEl.append(wrap);
    return wrap;
  }

  function fileLink(path, label) {
    const a = el('a', 'linkish', label || path);
    a.addEventListener('click', () => open(path));
    return a;
  }

  // ---------- Aufgabenzeile mit Haken ----------
  function taskRow(rel, t) {
    const row = el('div', 'task' + (t.done ? ' done' : ''));
    if (t.indent) row.style.paddingLeft = 6 + Math.min(t.indent, 8) * 8 + 'px';
    const cb = el('input');
    cb.type = 'checkbox';
    cb.checked = t.done;
    cb.title = t.done ? 'Wieder öffnen' : 'Abhaken (schreibt in ' + rel + ')';
    const txt = el('span', 'tt');
    (window.UBPretty ? window.UBPretty.into(txt, t.text) : (txt.textContent = t.text));
    txt.title = t.text;
    row.append(cb, txt);
    if (!t.done) {
      const star = el('button', 'tstar' + (/\u2B50/.test(t.raw) ? ' on' : ''), /\u2B50/.test(t.raw) ? '★' : '☆');
      star.title = 'Im Fokus (⭐ im Vault)';
      star.addEventListener('click', async (e) => {
        e.stopPropagation();
        const on = !/\u2B50/.test(t.raw);
        try {
          const nt = await invoke('star_task', { rel, line: t.line, raw: t.raw, on });
          Object.assign(t, { raw: nt.raw, text: nt.text });
          (window.UBPretty ? window.UBPretty.into(txt, t.text) : (txt.textContent = t.text));
          star.textContent = on ? '★' : '☆'; star.classList.toggle('on', on);
          toast(on ? 'In „Todos im Fokus“' : 'Aus dem Fokus genommen');
        } catch (err) { toast(String(err), true); }
      });
      row.append(star);
    }
    cb.addEventListener('change', async () => {
      const want = cb.checked;
      row.classList.add('busy');
      try {
        const [nt, status] = await invoke('toggle_task', { rel, line: t.line, raw: t.raw, done: want, date: today() });
        Object.assign(t, { raw: nt.raw, done: nt.done, text: nt.text });
        (window.UBPretty ? window.UBPretty.into(txt, t.text) : (txt.textContent = t.text));
        row.classList.toggle('done', t.done);
        toast((t.done ? 'Abgehakt' : 'Wieder offen') + ' · ' + status);
      } catch (e) {
        cb.checked = !want;
        toast(String(e), true);
      } finally {
        row.classList.remove('busy');
      }
    });
    return row;
  }

  function taskList(parent, rel, list) {
    let section = null;
    const shown = list.filter((t) => showDone || !t.done);
    if (!shown.length) parent.append(el('p', 'muted', list.length ? 'Alles erledigt. Neue Aufgaben fügst du oben mit „＋ Todo“ hinzu.' : 'Noch keine Aufgaben. Mit „＋ Todo“ oben rechts legst du die erste an.'));
    for (const t of shown) {
      if (t.section !== section) {
        section = t.section;
        if (section) parent.append(el('div', 'sec', section));
      }
      parent.append(taskRow(rel, t));
    }
  }

  function doneToggle(parent, rerender) {
    const lab = el('label', 'muted');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.checked = showDone;
    cb.addEventListener('change', () => { showDone = cb.checked; rerender(); });
    lab.append(cb, document.createTextNode(' Erledigte zeigen'));
    parent.append(lab);
  }

  // ---------- Todos ----------
  async function showTodos() {
    window.UBNav?.enter('todos', () => showTodos());
    const w = begin('todos', 'Todos – ' + UBPath.todo);
    w.classList.add('todopage');
    w.append(el('h1', null, 'Todos'));
    // R18: Schnellfeld statt „＋ Todo“
    const quick = el('div', 'vcomposer tdquick');
    const f = el('input', 'vfield'); f.placeholder = 'Was möchtest du erledigen?';
    const add = el('button', 'vb solid', 'Festhalten');
    const submit = async () => {
      if (!f.value.trim()) return f.focus();
      try { await invoke('new_task', { rel: UBPath.todo, text: f.value.trim(), date: today() }); showTodos(); } catch (e) { toast(String(e), true); }
    };
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    add.addEventListener('click', submit);
    quick.append(f, add);
    w.append(quick);
    let list;
    try { list = await invoke('tasks', { rel: UBPath.todo }); } catch (e) { w.append(el('p', 'err', 'Fehler: ' + e)); return; }
    if (!w.isConnected) return;
    // R17: Pillen Alle · Im Fokus · Fällig · je Abschnitt
    const day = new Date().toISOString().slice(0, 10);
    const dueOf = (t) => (t.raw.match(/📅\s*(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
    const isDue = (t) => { const d = dueOf(t); return !!d && d <= day; };
    const isStar = (t) => /\u2B50/.test(t.raw);
    const shortSec = (x) => x.replace(/^[^\p{L}\d]+/u, '').split(/\s+[—–(]/)[0].trim();
    const secs = [...new Set(list.filter((t) => !t.done && t.section && !/^Index/.test(t.section)).map((t) => t.section))];
    let filt = localStorage.getItem('ub.todos.filter') || 'Alle';
    if (!['Alle', 'Im Fokus', 'Fällig', ...secs].includes(filt)) filt = 'Alle';
    const pills = el('div', 'tdpills');
    const cols = el('div', 'tdcols');
    const left = el('section', 'tdcol'), right = el('section', 'tdcol');
    const lh = el('div', 'tdcolhead'); lh.append(el('h3', null, 'Allgemein'), el('span', 'spacer'));
    doneToggle(lh, showTodos);
    lh.append(fileLink(UBPath.todo, 'Datei'));
    const lbody = el('div', 'tdscroll');
    left.append(lh, lbody);
    const rbody = el('div', 'tdscroll');
    right.append(rbody);
    cols.append(left, right);
    const count = (k) => list.filter((t) => !t.done && (k === 'Alle' ? !/^Index/.test(t.section || '') : k === 'Im Fokus' ? isStar(t) : k === 'Fällig' ? isDue(t) : t.section === k)).length;
    const drawPills = () => {
      pills.replaceChildren();
      for (const k of ['Alle', 'Im Fokus', 'Fällig', ...secs]) {
        const b = el('button', 'ipill' + (k === filt ? ' on' : ''));
        b.append(document.createTextNode((k === 'Alle' || k === 'Im Fokus' || k === 'Fällig' ? k : shortSec(k)) + ' '), el('b', null, String(count(k))));
        b.title = k;
        b.addEventListener('click', () => { filt = k; localStorage.setItem('ub.todos.filter', k); drawPills(); drawLeft(); });
        pills.append(b);
      }
    };
    const closed = new Set(JSON.parse(localStorage.getItem('ub.todos.closed') || '[]'));
    const drawLeft = () => {
      lbody.replaceChildren();
      const shown = list.filter((t) => (showDone || !t.done) && !/^Index/.test(t.section || '') &&
        (filt === 'Alle' || (filt === 'Im Fokus' ? isStar(t) : filt === 'Fällig' ? isDue(t) : t.section === filt)));
      if (!shown.length) { lbody.append(el('p', 'muted', filt === 'Alle' ? 'Alles erledigt.' : 'Hier ist gerade nichts.')); return; }
      const groups = new Map();
      for (const t of shown) { const k = t.section || 'Ohne Abschnitt'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
      for (const [sec, ts] of groups) {
        const d = el('details', 'tdsec'); d.open = !closed.has(sec);
        const sum = el('summary'); sum.append(el('span', null, sec), el('b', null, String(ts.filter((t) => !t.done).length)));
        d.append(sum);
        d.addEventListener('toggle', () => { d.open ? closed.delete(sec) : closed.add(sec); localStorage.setItem('ub.todos.closed', JSON.stringify([...closed])); });
        for (const t of ts) d.append(taskRow(UBPath.todo, t));
        lbody.append(d);
      }
    };
    // W6 (Rami 21.12.): Spalte kurz groß machen (⤢); ⤡, Esc oder Klick daneben → zurück. Wird nicht gemerkt.
    const unmax = () => { cols.classList.remove('tdmaxed'); for (const c of [left, right]) { c.classList.remove('on'); const b = c.querySelector(':scope>.tdmax'); if (b) { b.textContent = '⤢'; b.title = 'Spalte vergrößern'; } } };
    for (const c of [left, right]) {
      const b = el('button', 'tdmax', '⤢'); b.type = 'button'; b.title = 'Spalte vergrößern';
      b.addEventListener('click', (e) => { e.stopPropagation(); const on = !c.classList.contains('on'); unmax(); if (on) { cols.classList.add('tdmaxed'); c.classList.add('on'); b.textContent = '⤡'; b.title = 'Zurück zu beiden Spalten (Esc)'; } });
      c.prepend(b);
    }
    const ac = new AbortController();
    document.addEventListener('keydown', (e) => { if (!w.isConnected) return ac.abort(); if (e.key === 'Escape' && cols.classList.contains('tdmaxed') && !document.querySelector('dialog[open]')) unmax(); }, { signal: ac.signal });
    document.addEventListener('click', (e) => { if (!w.isConnected) return ac.abort(); if (cols.classList.contains('tdmaxed') && !e.target.closest('.tdcol.on,dialog,#tdock') && e.target.isConnected) unmax(); }, { signal: ac.signal });
    w.append(pills, cols);
    drawPills(); drawLeft();
    if (window.Vista) window.Vista.taskBrowser(rbody); else rbody.append(el('p', 'muted', 'Projektaufgaben stehen unter Projekte.'));
  }

  // ---------- Projekte ----------
  let projectCache = [];
  async function showProjects() {
    window.UBNav?.enter('projects', () => showProjects());
    if (window.UBBoard) return window.UBBoard.show(); // Phase 9: Board mit Ansichten
    const w = begin('projects', 'Projekte');
    w.append(el('h1', null, 'Projekte'));
    try {
      projectCache = await invoke('projects');
    } catch (e) {
      w.append(el('p', 'err', 'Fehler: ' + e));
      return;
    }
    const totalOpen = projectCache.reduce((s, p) => s + p.open, 0);
    w.append(el('p', 'muted', `${projectCache.length} Projekte · ${totalOpen} offene Aufgaben`));
    const grid = el('div', 'cards');
    for (const p of projectCache) grid.append(projectCard(p));
    w.append(grid);
  }

  function projectCard(p) {
    const c = el('div', 'card');
    c.append(el('h3', null, p.name));
    c.append(el('div', 'muted', p.open + p.done ? `${p.open} offen · ${p.done} erledigt` : 'keine TASKS.md-Aufgaben'));
    if (p.open + p.done) {
      const bar = el('div', 'bar-prog');
      const fill = el('div');
      fill.style.width = Math.round((p.done / (p.open + p.done)) * 100) + '%';
      bar.append(fill);
      c.append(bar);
    }
    if (p.next) c.append(el('div', 'next', p.next.replace(/^▶\s*Jetzt:\s*/, '▶ ').replace(/\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g, (m, a, b) => b || a.split('/').pop())));
    c.addEventListener('click', () => showProject(p.name));
    return c;
  }

  // Projektseite (Cockpit-Layout 06.12.): Kopf mit Etappen · links „Wo stehe ich“ · rechts „Der Weg“ · unten Reiter
  async function showProject(name) {
    window.UBNav?.enter('project:' + name, () => showProject(name));
    const p = projectCache.find((x) => x.name === name);
    if (!p) return showProjects();
    const w = begin('projects', 'Projekte › ' + p.name);
    
    const rm = p.roadmap ? await invoke('roadmap', { rel: p.roadmap }).catch(() => null) : null;
    if (!w.isConnected) return;

    // ---- Kopf ----
    const head = el('section', 'phead');
    const row = el('div', 'phrow');
    row.append(el('h1', null, p.name));
    for (const [area, prio] of p.areas || []) {
      const c = el('span', 'pchip', area);
      c.style.setProperty('--ac', window.UBArea?.color(area) || 'var(--accent)');
      row.append(c);
      if (prio) row.append(el('span', 'pchip muted', 'Wichtigkeit ' + prio));
    }
    await window.OrdoKinds?.ready;
    const kind = window.OrdoKinds?.get(p.name);
    if (window.OrdoKinds) row.append(window.OrdoKinds.chip(p.name, { goal: rm?.goal || p.stage?.goal || '' }));
    const onKinds = (e) => {
      if (!w.isConnected || e.detail.name === p.name) document.removeEventListener('ordo-kinds', onKinds);
      if (w.isConnected && e.detail.name === p.name) showProject(name);
    };
    document.addEventListener('ordo-kinds', onKinds);
    row.append(el('span', 'spacer'));
    // W28 (Rami 22.12.): Mindmap nur bei Status „Idee“ im Kopf, sonst im ⋯-Menü
    await window.OrdoMeta?.ready;
    const status = window.OrdoMeta?.status(p.name) || 'Aktiv';
    const openMindmap = async () => {
      try {
        const rel = await invoke('project_mindmap', { name: p.name });
        window.UBMindmap.show(rel, { panel: 'projects', back: () => showProject(name), backLabel: p.name });
      } catch (e) { toast(String(e), true); }
    };
    if (status === 'Idee') { const mm = el('button', 'btn', 'Mindmap'); mm.addEventListener('click', openMindmap); row.append(mm); }
    const more = el('button', 'btn pmore', '⋯');
    more.title = 'Mehr';
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelector('.pmenu')?.remove();
      const m = el('div', 'pmenu');
      const item = (t, fn) => { const b = el('button', null, t); b.type = 'button'; b.onclick = () => { m.remove(); fn(); }; m.append(b); };
      item(p.roadmap ? 'Roadmap öffnen' : 'Roadmap festlegen', () => window.UBRoadmap?.project(p.name));
      if (status !== 'Idee') item('Mindmap öffnen', openMindmap);
      // W35: abschließen + archivieren
      if (status !== 'Fertig') item('✓ Projekt abschließen …', () => window.OrdoArchive?.close(p, () => showProject(name)));
      item('Archivieren …', () => window.OrdoArchive?.archive(p));
      const r = more.getBoundingClientRect();
      m.style.top = Math.round(r.bottom + 6) + 'px';
      m.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px';
      document.body.append(m);
      setTimeout(() => document.addEventListener('mousedown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('mousedown', off, true); } }, true));
    });
    // W35: alles erledigt → Abschließen gut sichtbar im Kopf
    if (status !== 'Fertig' && (rm?.finished || (!rm?.phases?.length && p.open === 0 && p.done > 0))) {
      const fin = el('button', 'btn primary pclose', '✓ Projekt abschließen');
      fin.title = 'Alles erledigt – als fertig markieren';
      fin.addEventListener('click', () => window.OrdoArchive?.close(p, () => showProject(name)));
      row.append(fin);
    }
    row.append(more);
    head.append(row);
    const goal = (kind?.art === 'ziel' && kind.ziel) || rm?.goal || p.stage?.goal || '';
    if (goal) {
      const g = el('div', 'pgoal');
      const gtx = el('span', 'pgoaltx', goal.replace(/^\((Vorschlag Claude|Endstand noch offen)\)\s*/i, '')); gtx.title = gtx.textContent;
      g.append(el('span', 'rlabel', kind?.art === 'ziel' ? 'Ziel' : 'Endstand'), gtx);
      const until = kind?.art === 'ziel' && kind.bis ? window.OrdoKinds.untilText(kind.bis) : (rm?.due ? 'grob bis ' + rm.due.replace(/^(\d{4})-(\d{2}).*/, '$2/$1') : '');
      if (until) g.append(el('span', 'small muted', ' · ' + until));
      head.append(g);
    }
    if (kind?.art === 'ziel' && !rm?.phases.length) {
      // Ziel ohne Roadmap-Etappen: Balken aus den Aufgaben
      const pct = Math.round(100 * p.done / Math.max(1, p.done + p.open));
      const bar = el('div', 'kindBar'); const fill = el('i'); fill.style.width = pct + '%'; bar.append(fill);
      const line = el('div', 'kindProg'); line.append(bar, el('span', 'small muted', pct + ' % auf dem Weg zum Ziel'));
      head.append(line);
    }
    if (rm?.phases.length) {
      const segs = el('div', 'psegs');
      segs.style.gridTemplateColumns = `repeat(${rm.phases.length}, 1fr)`;
      const cur = rm.finished ? rm.phases.length : rm.current;
      rm.phases.forEach((ph, i) => {
        const s = el('div', 'pseg ' + (i + 1 < cur || rm.finished ? 'done' : i + 1 === cur ? 'cur' : ''));
        s.append(el('i'), el('span', null, ph.name + (i + 1 === cur && !rm.finished ? ' · jetzt' : '')));
        s.title = `${ph.done}/${ph.total} Schritte${ph.when ? ' · ' + ph.when : ''}`;
        segs.append(s);
      });
      // W27/W28: Klick auf die Etappenleiste öffnet die Roadmap
      segs.classList.add('plink');
      segs.title = 'Roadmap öffnen';
      segs.addEventListener('click', () => window.UBRoadmap?.project(p.name));
      head.append(segs);
    }
    w.append(head);

    // W28 (Rami 22.12.): fertige Projekte als ruhige Abschluss-Ansicht – Endstand ✓, was erledigt wurde, Links
    if (status === 'Fertig' && !showProject.full?.[name]) {
      const fin = el('section', 'pfinal');
      fin.append(el('div', 'pfinalTop', '✓ Abgeschlossen'));
      if (goal) fin.append(el('p', 'pfinalGoal', goal.replace(/^\((Vorschlag Claude|Endstand noch offen)\)\s*/i, '')));
      fin.append(el('div', 'small muted', rm?.phases.length ? `${rm.phases.length} Etappen · ${rm.phases.reduce((s, x) => s + x.done, 0)} Schritte erledigt` : `${p.done} Aufgaben erledigt`));
      const doneList = el('div', 'pfinalList');
      const steps = rm?.phases.length ? rm.phases.flatMap((ph) => ph.steps.filter((s) => s.done).map((s) => s.text)) : [];
      for (const t of steps.slice(-12)) doneList.append(el('div', 'pfinalStep', '✓ ' + t));
      if (steps.length) fin.append(doneList);
      const acts = el('div', 'pfinalActs');
      const rmb = el('button', 'btn small', 'Roadmap ansehen'); rmb.onclick = () => window.UBRoadmap?.project(p.name);
      const full = el('button', 'btn small', 'Alle Bausteine zeigen'); full.onclick = () => { (showProject.full ||= {})[name] = true; showProject(name); };
      const arc = el('button', 'btn small', 'Archivieren'); arc.onclick = () => window.OrdoArchive?.archive(p); // W35
      acts.append(rmb, full, arc);
      fin.append(acts);
      w.append(fin);
      return;
    }

    // ---- Projekt-Hub (Phase 15): frei aufgebaute Bausteine je Projekt ----
    const next = (p.next || rm?.next || '').replace(/^▶\s*(Jetzt:)?\s*/, '').replace(/\*\*/g, '').replace(/\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g, (m, a, b) => b || a.split('/').pop());
    const tasksFile = p.tasks || p.path + '/TASKS.md'; // TASKS.md oder Checkboxen in der Hauptnotiz
    let digest = null;
    const hub = el('div', 'hub');
    w.append(hub);
    window.UBHub.render(hub, p, {
      rm, next, tasksFile, hasTasks: !!p.tasks, nextCard, taskList, doneToggle,
      reload: () => showProject(name),
      getDigest: async () => digest || (digest = await invoke('project_digest', { name: p.name, roadmap: p.roadmap || null, since: '2000-01-01' })),
    });
    projectIdeas(w, p, tasksFile, () => showProject(name));
  }

  // ---------- Ideen (W2): Pinnwand mit Filtern nach Abschnitt, Suche, Karten | Liste ----------
  let ideaFilter = 'Alle', ideaQuery = '';
  function ideaParts(idea) {
    let raw = idea.text.replace(/ → (?:für|Aufgabe in) \[\[[^\]]+\]\](?: \(\d{4}-\d{2}-\d{2}\))?/, '').replace(/ → Projekt \[\[[^\]]+\]\] \(\d{4}-\d{2}-\d{2}\)$/, '').replace(/ · \[\[Hub\/Mindmaps\/[^\]]+\]\]/, '');
    const src = raw.match(/\(von ([^,)]+)(?:,\s*(\d{1,2})\.(\d{1,2})\.(\d{4})?)?[^)]*\)\s*$/);
    raw = raw.replace(/\s*\(von [^)]*\)\s*$/, '');
    const tags = [...raw.matchAll(/(^|\s)#([\p{L}\d-]+)/gu)].map((m) => m[2]);
    raw = raw.replace(/(^|\s)#[\p{L}\d-]+/gu, '').trim();
    const plain = window.UBPretty ? window.UBPretty.plain(raw) : raw;
    const isProj = !!idea.project || /^→\s*Projekt/.test(plain);
    const cut = plain.search(/:\s|\s[—–]\s/);
    let title = cut > 0 && cut <= 60 ? plain.slice(0, cut) : plain;
    let body = cut > 0 && cut <= 60 ? plain.slice(cut).replace(/^(:\s|\s[—–]\s)/, '') : '';
    title = title.replace(/^→\s*/, '');
    let when = null;
    if (src && src[2]) {
      const now = new Date();
      when = new Date(+(src[4] || now.getFullYear()), +src[3] - 1, +src[2]);
      if (!src[4] && when > now) when.setFullYear(now.getFullYear() - 1);
    }
    return { title, body, tags, who: src ? src[1].trim() : '', date: src && src[2] ? `${src[2].padStart(2, '0')}.${src[3].padStart(2, '0')}.` : '', fresh: when && (Date.now() - when) / 86400000 < 7, when: when ? when.getTime() : 0, isProj, full: plain };
  }

  async function showIdeas() {
    window.UBNav?.enter('ideas', () => showIdeas());
    const w = begin('ideas', 'Ideen');
    const head = el('div', 'ihead');
    const ht = el('div');
    ht.append(el('h1', null, 'Ideen'), el('p', 'isub', 'Hier sammelst du alles, was noch kein Projekt ist. Aus jeder Idee wird mit einem Klick eine Mindmap oder ein Projekt.'));
    const viewSeg = el('div', 'iseg');
    const mode = localStorage.getItem('ub.ideas.view') || 'karten';
    for (const [k, t] of [['karten', 'Karten'], ['liste', 'Liste']]) {
      const x = el('button', mode === k ? 'on' : '', t);
      x.addEventListener('click', () => { localStorage.setItem('ub.ideas.view', k); showIdeas(); });
      viewSeg.append(x);
    }
    head.append(ht, el('span', 'spacer'), viewSeg);
    w.append(head);
    let list;
    try { list = await invoke('ideas'); } catch (e) { w.append(el('p', 'err', 'Fehler: ' + e)); return; }
    const items = list.map((idea, i) => ({ idea, i, ...ideaParts(idea) }));
    // R20 (Rami 21.12.): keine Abschnitts-Pillen mehr – nur Neueste/Älteste zuerst + Suche
    ideaFilter = 'Alle';
    const bar = el('div', 'ibar');
    const order = localStorage.getItem('ub.ideas.order') || 'neu';
    const seg = el('div', 'iseg');
    for (const [k, t] of [['neu', 'Neueste zuerst'], ['alt', 'Älteste zuerst']]) {
      const b = el('button', order === k ? 'on' : '', t);
      b.addEventListener('click', () => { localStorage.setItem('ub.ideas.order', k); showIdeas(); });
      seg.append(b);
    }
    // W7 (Rami 21.12.): Ideen für bestehende Projekte getrennt von Ideen für neue Projekte
    const kind = localStorage.getItem('ub.ideas.kind') || 'neu';
    const kseg = el('div', 'iseg');
    const nFor = items.filter((x) => x.idea.for_project).length;
    for (const [k, t] of [['neu', 'Neue Projekte'], ['fuer', 'Für Projekte']]) {
      const b = el('button', kind === k ? 'on' : '', t + ' ');
      b.append(el('b', null, String(k === 'fuer' ? nFor : items.length - nFor)));
      b.addEventListener('click', () => { localStorage.setItem('ub.ideas.kind', k); showIdeas(); });
      kseg.append(b);
    }
    bar.append(kseg, seg);
    const q = el('input', 'isearch');
    q.type = 'search';
    q.placeholder = 'Ideen durchsuchen …';
    q.value = ideaQuery;
    bar.append(el('span', 'spacer'), q, fileLink(UBPath.ideas, 'Datei öffnen'));
    w.append(bar);
    const grid = el('div', mode === 'liste' ? 'ilist' : 'igrid');
    w.append(grid);
    const draw = () => {
      grid.innerHTML = '';
      const ql = ideaQuery.toLowerCase();
      const age = (x) => x.when || 0; // ohne Datum: Reihenfolge in der Datei (weiter unten = neuer)
      const shown = items.filter((x) => (kind === 'fuer') === !!x.idea.for_project && (!ql || x.full.toLowerCase().includes(ql) || (x.idea.for_project || '').toLowerCase().includes(ql)))
        .sort((a, b) => a.idea.taken - b.idea.taken || a.isProj - b.isProj || (order === 'neu' ? age(b) - age(a) || b.i - a.i : age(a) - age(b) || a.i - b.i));
      if (!shown.length) {
        grid.append(el('p', 'muted iempty', kind === 'fuer' && !ql ? 'Noch keine Idee einem Projekt zugeordnet. Bei einer Idee auf „→ Projekt“ klicken.' : items.length ? 'Keine Idee passt zum Filter.' : 'Noch keine Ideen. Schreib oben ins Suchfeld „Merk dir: …“ und sortier es aus der Inbox hierher – oder trag sie direkt in die Ideen-Datei ein.'));
        return;
      }
      for (const x of shown) { const c = ideaCard(x); if (x.idea.section) c.append(el('span', 'isecmark', x.idea.section)); grid.append(c); }
    };
    q.addEventListener('input', () => { ideaQuery = q.value; draw(); });
    draw();
  }

  function ideaCard(x) {
    const { idea } = x;
    const c = el('div', 'icard' + (x.isProj ? ' isproj' : ''));
    const h = el('div', 'ictitle', x.title);
    const body = el('div', 'icbody', x.body);
    const meta = el('div', 'icmeta');
    if (x.isProj) meta.append(el('span', 'ictag proj', 'Projekt'));
    if (idea.for_project) meta.append(el('span', 'ictag forp' + (idea.taken ? ' taken' : ''), (idea.taken ? '✓ Aufgabe in ' : '→ ') + idea.for_project));
    if (x.fresh) meta.append(el('span', 'ictag new', 'neu'));
    for (const t of x.tags) meta.append(el('span', 'ictag', '#' + t));
    if (x.who || x.date) meta.append(el('span', 'icsrc', [x.who, x.date].filter(Boolean).join(' · ')));
    const acts = el('div', 'icacts');
    const mm = el('button', 'btn small', idea.raw.includes('[[' + UBPath.mindmaps + '/') ? 'Mindmap öffnen' : 'Mindmap');
    mm.title = 'Idee als Mindmap ausarbeiten, mit KI ausbauen, dann als Projekt starten';
    mm.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const rel = await invoke('idea_mindmap', { line: idea.line, raw: idea.raw });
        window.UBMindmap.show(rel, { panel: 'ideas', back: showIdeas, backLabel: 'Ideen' });
      } catch (err) { toast(String(err), true); }
    });
    acts.append(mm);
    if (idea.project) {
      const o = fileLink(idea.project + '.md', 'Projekt öffnen →');
      o.addEventListener('click', (e) => e.stopPropagation());
      acts.append(o);
    } else if (!x.isProj) {
      if (!idea.for_project) {
        const pb = el('button', 'btn small primary', 'Projekt machen');
        pb.addEventListener('click', (e) => { e.stopPropagation(); c.classList.add('open'); askName(idea, acts); });
        acts.append(pb);
      }
      if (!idea.taken) {
        const fb = el('button', 'btn small', idea.for_project ? 'Projekt ändern' : '→ Projekt');
        fb.title = 'Idee einem bestehenden Projekt zuordnen (Funktion oder Ergänzung)';
        fb.addEventListener('click', (e) => { e.stopPropagation(); c.classList.add('open'); pickFor(idea, acts); });
        acts.append(fb);
      }
    }
    c.append(h, body, meta, acts);
    c.title = 'Klick: ganze Idee zeigen';
    c.addEventListener('click', (e) => { if (!e.target.closest('input,button,a')) c.classList.toggle('open'); });
    return c;
  }

  // W7: Idee einem bestehenden Projekt zuordnen (oder Zuordnung lösen)
  async function pickFor(idea, row) {
    row.innerHTML = '';
    const sel = el('select', 'vf');
    sel.add(new Option('Projekt wählen …', ''));
    let ps = [];
    try { ps = await invoke('projects'); } catch (e) { toast(String(e), true); }
    for (const p of ps) sel.add(new Option(p.name, p.name));
    sel.value = idea.for_project || '';
    const ok = el('button', 'btn small primary', 'Zuordnen');
    const cancel = el('button', 'btn small', 'Abbrechen');
    row.append(sel, ok);
    if (idea.for_project) {
      const rm = el('button', 'btn small', 'Zuordnung lösen');
      rm.addEventListener('click', async (e) => { e.stopPropagation(); try { await invoke('idea_for', { line: idea.line, raw: idea.raw, project: '', done: false, date: today() }); showIdeas(); } catch (err) { toast(String(err), true); } });
      row.append(rm);
    }
    row.append(cancel);
    cancel.addEventListener('click', (e) => { e.stopPropagation(); showIdeas(); });
    ok.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!sel.value) return sel.focus();
      try { await invoke('idea_for', { line: idea.line, raw: idea.raw, project: sel.value, done: false, date: today() }); toast('Idee gehört jetzt zu ' + sel.value); showIdeas(); } catch (err) { toast(String(err), true); }
    });
    sel.focus();
  }

  // W7: Im Projekt erscheinen seine Ideen mit „Als Aufgabe übernehmen“ (→ TASKS.md, Idee gilt dann als erledigt)
  async function projectIdeas(w, p, tasksFile, reload) {
    let list;
    try { list = (await invoke('ideas')).filter((i) => i.for_project === p.name && !i.taken); } catch { return; }
    if (!list.length || !w.isConnected) return;
    const box = el('section', 'pideas');
    box.append(el('h3', null, 'Ideen für ' + p.name + ' (' + list.length + ')'));
    for (const idea of list) {
      const x = ideaParts(idea);
      const r = el('div', 'pidea');
      const tx = el('div', 'pideatx'); tx.append(el('b', null, x.title)); if (x.body) tx.append(el('span', 'muted', ' – ' + x.body));
      const take = el('button', 'btn small primary', 'Als Aufgabe übernehmen');
      take.addEventListener('click', async () => {
        take.disabled = true;
        try {
          let rel = tasksFile;
          if (!p.tasks) rel = await invoke('hub_note', { name: p.name, file: 'TASKS.md', tpl: '# ' + p.name + ' — Aufgaben\n' });
          await invoke('new_task', { rel, text: x.full.slice(0, 480), date: today() });
          await invoke('idea_for', { line: idea.line, raw: idea.raw, project: p.name, done: true, date: today() });
          toast('Als Aufgabe übernommen');
          reload();
        } catch (e) { take.disabled = false; toast(String(e), true); }
      });
      r.append(tx, take);
      box.append(r);
    }
    w.append(box);
  }

  function askName(idea, row) {
    row.innerHTML = '';
    const input = el('input');
    input.type = 'text';
    input.placeholder = 'Projektname, z. B. Gift-Pot';
    const ok = el('button', null, 'Anlegen');
    const cancel = el('button', null, 'Abbrechen');
    const hint = el('span', 'muted', 'legt ' + UBPath.projects + '/<Name>/README.md + TASKS.md an');
    row.append(input, ok, cancel, hint);
    input.focus();
    cancel.addEventListener('click', showIdeas);
    const go = async () => {
      const name = input.value.trim();
      if (!name) return input.focus();
      ok.disabled = true;
      try {
        const [readme, status] = await invoke('idea_to_project', { line: idea.line, raw: idea.raw, name, date: today() });
        toast(`Projekt „${name}“ angelegt · ${status}`);
        open(readme);
      } catch (e) {
        ok.disabled = false;
        toast(String(e), true);
      }
    };
    ok.addEventListener('click', go);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') showIdeas(); });
  }

  // ---------- Aufträge an KIs ----------
  const AGENTS = ['Claude', 'Codex', 'Gemini'];
  let pollTimer = null;
  // ---------- Nächster Schritt: ▶ Weiter (KI) / ✓ Erledigt (du) / Wartet auf dich ----------
  const LAST_AGENT = 'ub.lastAgent';
  async function nextCard(n, p, fallback, reload) {
    n.innerHTML = '';
    n.append(el('div', 'rlabel', 'Nächster Schritt'));
    const st = await invoke('step_state', { name: p.name, roadmap: p.roadmap || null }).catch(() => null);
    const next = st?.next || fallback;
    if (!next) {
      n.append(el('p', 'muted', 'Kein nächster Schritt in der Roadmap. Unter „## Nächster Schritt“ eintragen.'));
      return;
    }
    n.append(el('div', 'pnt', '▶ ' + next));
    const acts = el('div', 'row pacts');
    n.append(acts);
    if (st?.waiting) { waitBox(n, st.waiting, reload); return; }
    if (st?.running) {
      acts.append(el('span', 'pill run', `⏳ ${st.running.agent} arbeitet daran`));
      const r = el('button', 'btn', '↻');
      r.title = 'Status neu laden';
      r.addEventListener('click', reload);
      acts.append(r);
      return;
    }
    if (st?.human) {
      const d = el('button', 'btn primary', '✓ Erledigt');
      d.title = 'Schritt abhaken, Stand + CHANGE-LOG ergänzen, nächsten Schritt setzen';
      d.addEventListener('click', async () => {
        d.disabled = true;
        try { const nx = await invoke('step_done', { name: p.name, date: today() }); toast('Erledigt · ' + nx.replace(/^▶\s*Jetzt:\s*/, 'Weiter: ')); reload(); } catch (e) { d.disabled = false; toast(String(e), true); }
      });
      acts.append(d, el('span', 'small muted', 'Diesen Schritt machst du selbst.'));
      return;
    }
    const sel = el('select');
    const pref = st?.last_agent || localStorage.getItem(LAST_AGENT) || 'Codex';
    for (const a of ['Codex', 'Gemini', 'Claude']) {
      const o = el('option', null, a + (a === st?.last_agent ? ' (zuletzt)' : ''));
      o.value = a;
      o.selected = a === pref;
      sel.append(o);
    }
    const go = el('button', 'btn primary', '▶ Weiter mit');
    go.title = 'Die KI setzt den Schritt um und meldet sich nur, wenn du eingreifen musst';
    go.addEventListener('click', async () => {
      go.disabled = true;
      try {
        localStorage.setItem(LAST_AGENT, sel.value);
        toast(await invoke('step_continue', { name: p.name, agent: sel.value, date: shortDate(), started: stamp() }));
        window.UBWatch?.poke();
        reload();
      } catch (e) { go.disabled = false; toast(String(e), true); }
    });
    const self = el('a', 'linkish small', 'mache ich selbst ✓');
    self.title = 'Schritt selbst erledigt: abhaken und weiter';
    self.addEventListener('click', async () => {
      if (!confirm('Schritt als erledigt abhaken?')) return;
      try { await invoke('step_done', { name: p.name, date: today() }); reload(); } catch (e) { toast(String(e), true); }
    });
    acts.append(go, sel, self);
  }

  // Frage einer KI beantworten (Projektseite + Cockpit)
  // W1: „Worum geht's?“ klappt den Zusammenhang schlicht unter der Frage auf
  function orderContext(o) {
    const full = o.text || '';
    const what = window.UBPretty.plain(full.replace(/\s*—\s*wartet auf.*$/, '').replace(/\s*\(Frage:[^)]*\)/g, '').replace(/\s*\(von [^)]*\)/g, '').replace(/\*\*/g, '').trim());
    const qa = [...full.matchAll(/\(Frage:\s*([^)]*?)\s*·\s*Antwort von ([^:]+):\s*([^)]*)\)/g)].map((m) => ({ q: m[1], who: m[2], a: m[3] }));
    return { what, qa };
  }
  function contextPanel(o, host) {
    const { what, qa } = orderContext(o);
    const c = el('div', 'pctx');
    c.append(el('div', 'rlabel', 'Worum es geht'), el('p', null, what || '–'));
    const links = el('div', 'pctxl');
    c.append(links);
    invoke('projects').then((ps) => {
      const low = what.toLowerCase();
      const p = ps.filter((x) => low.includes(x.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
      if (p) { const a = el('a', 'linkish', 'Projekt ' + p.name + ' öffnen →'); a.addEventListener('click', () => showProject(p.name)); links.prepend(a); }
    }).catch(() => {});
    invoke('orders').then((v) => {
      const r = v.runs.filter((x) => x.order === o.raw || x.order.includes(o.text.slice(0, 40))).pop();
      if (r) links.append(fileLink(r.log, 'Letzte Ausgabe der KI'));
    }).catch(() => {});
    if (qa.length) {
      c.append(el('div', 'rlabel', 'Bisher'));
      for (const x of qa) {
        const d = el('div', 'pctxqa');
        d.append(el('div', 'small muted', 'Frage: ' + x.q), el('div', 'small', x.who + ': ' + x.a));
        c.append(d);
      }
    }
    const chat = el('a', 'linkish', 'Im Chat nachfragen');
    chat.title = 'Öffnet das Terminal mit ' + o.agent + ' und kopiert Auftrag + Frage, zum Einfügen mit Strg+V';
    chat.addEventListener('click', async () => {
      const msg = `Zum Auftrag „${what}“ fragst du mich: „${o.waiting}“. Erklär mir kurz, worum es genau geht und was du empfiehlst, bevor ich antworte.`;
      try { await navigator.clipboard.writeText(msg); } catch (_) {}
      window.UBTerminal?.open(o.agent);
      toast('Frage kopiert – im Chat mit Strg+V einfügen');
    });
    links.append(chat);
    host.append(c);
    return c;
  }

  function waitBox(host, o, reload) {
    const box = el('div', 'pwait');
    const top = el('div', 'pwtop');
    const more = el('button', 'pwmore', 'Worum geht’s?');
    let ctxEl = null;
    more.addEventListener('click', () => {
      if (ctxEl) { ctxEl.remove(); ctxEl = null; more.classList.remove('on'); return; }
      ctxEl = contextPanel(o, el('div'));
      top.after(ctxEl);
      more.classList.add('on');
    });
    top.append(el('span', 'small', `${o.agent} wartet auf dich`), el('span', 'spacer'), more);
    box.append(top, el('div', 'pwq', o.waiting));
    const f = el('div', 'standform');
    const i = el('input');
    i.placeholder = 'Deine Antwort (z. B. „Ja, freigegeben“ oder eine Entscheidung)';
    const ok = el('button', 'btn primary', 'Antworten & weiter');
    const send = async () => {
      if (!i.value.trim()) return i.focus();
      ok.disabled = true;
      try { toast(await invoke('order_answer', { line: o.line, raw: o.raw, answer: i.value, started: stamp() })); window.UBWatch?.poke(); reload(); } catch (e) { ok.disabled = false; toast(String(e), true); }
    };
    ok.addEventListener('click', send);
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    f.append(i, ok);
    box.append(f);
    host.append(box);
  }

  // Hintergrund: meldet sich, wenn ein Lauf fertig ist oder auf dich wartet (Toast + Taskleiste blinkt)
  const UBWatch = (() => {
    let seen = null;
    let timer = null;
    const attention = () => { try { window.__TAURI__?.window?.getCurrentWindow?.().requestUserAttention(2); } catch {} };
    async function tick() {
      try {
        const v = await invoke('orders');
        const now = new Map(v.runs.map((r) => [r.id, r.status]));
        if (seen) {
          for (const r of v.runs) {
            const before = seen.get(r.id);
            if (before === r.status) continue;
            if (r.status.startsWith('wartet auf dich')) { toast(`❓ ${r.agent} braucht dich: ${r.status.replace(/^wartet auf dich:\s*/, '')}`); attention(); }
            else if (before === 'läuft' && r.status !== 'läuft') { toast(`${r.agent}: ${r.status}`, !/^fertig/.test(r.status)); if (!/^fertig/.test(r.status)) attention(); }
          }
        }
        seen = now;
        // Aufträge vom Handy (Command-Center): Codex/Gemini hier starten (Claude startet der Auftrags-Wächter)
        const auto = new Set(JSON.parse(localStorage.getItem('ub.autoStarted') || '[]'));
        for (const o of v.orders) {
          if (o.done || o.waiting || !/^(Codex|Gemini)$/.test(o.agent) || !o.text.startsWith('Weiter bei ') || !o.raw.includes('vom Handy') || auto.has(o.raw)) continue;
          auto.add(o.raw);
          localStorage.setItem('ub.autoStarted', JSON.stringify([...auto].slice(-200)));
          invoke('run_order', { line: o.line, raw: o.raw, started: stamp(), then: null, date: shortDate() })
            .then(() => toast(`📱 ${o.agent} startet den Auftrag vom Handy`)).catch((e) => toast(String(e), true));
        }
        const running = v.runs.some((r) => r.status === 'läuft');
        clearTimeout(timer);
        timer = setTimeout(tick, running ? 15000 : 60000);
      } catch { clearTimeout(timer); timer = setTimeout(tick, 60000); }
    }
    tick();
    return { poke: () => { clearTimeout(timer); timer = setTimeout(tick, 3000); } };
  })();
  window.UBWatch = UBWatch;
  window.UBNext = { waitBox };

  function shortDate() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}.${p(d.getMonth() + 1)}.`;
  }
  function stamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}.${p(d.getMonth() + 1)}. ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  let lastSig = '';
  async function showOrders(keepScroll = false, polling = false) {
    if (!polling) window.UBNav?.enter('orders', () => showOrders());
    clearTimeout(pollTimer);
    const scroll = $('view').scrollTop;
    // erst Daten holen, dann neu zeichnen – sonst blitzt die leere Seite auf
    let data, err = null;
    try { data = await invoke('orders'); } catch (e) { err = e; }
    if (polling && !isActive('orders')) return;
    const sig = err ? '' : JSON.stringify(data);
    const typing = noteEl.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (polling && (sig === lastSig || typing)) {
      if (!err && data.runs.some((r) => r.status === 'läuft')) pollTimer = setTimeout(() => showOrders(true, true), 4000);
      return; // nichts geändert (oder du tippst gerade): nicht neu zeichnen
    }
    lastSig = sig;
    const w = begin('orders', 'KI – Verbrauch und Aufträge');
    const kh = el('div', 'kihead');
    kh.append(el('h1', null, 'KI'));
    w.append(kh);
    // Loop 3 F5: zuerst die Aufträge (das, was man hier tut), Verbrauch weiter unten
    w.append(el('p', 'kiintro', 'Aufträge sind Aufgaben für deine KI. Sie arbeitet sie im Hintergrund ab, hakt sie ab und schreibt das Ergebnis dazu.'));
    w.append(el('div', 'kisub', 'Aufträge'));
    if (err) { w.append(el('p', 'err', 'Fehler: ' + err)); return; }

    const info = el('p', 'muted');
    info.textContent = data.watcher
      ? 'Auf diesem Rechner läuft ein Hintergrund-Dienst (Auftrags-Wächter): Neue Claude-Aufträge gibt er automatisch an Claude. Codex und Gemini startest du selbst mit ▶. '
      : 'Mit ▶ arbeitet die KI den Auftrag im Hintergrund ab, hakt ihn ab und schreibt das Ergebnis dazu. ';
    const tl = el('button', 'linkish', 'Was darf die KI?');
    tl.type = 'button';
    tl.addEventListener('click', () => window.OrdoTrust?.show());
    info.append(tl);
    w.append(info);

    // Neuer Auftrag
    const form = el('div', 'form');
    const sel = el('select');
    AGENTS.forEach((a) => { const o = el('option', null, a); o.value = a; sel.append(o); });
    const input = el('input');
    input.type = 'text';
    input.placeholder = 'Was soll die KI erledigen? z. B. „Fasse meine Notizen zu Projekt X zusammen“';
    const add = el('button', 'btn', 'Auftrag anlegen');
    form.append(sel, input, add);
    w.append(form);
    const doAdd = async () => {
      if (!input.value.trim()) return input.focus();
      add.disabled = true;
      try {
        const status = await invoke('add_order', { agent: sel.value, text: input.value, date: shortDate() });
        toast(`Auftrag an ${sel.value} angelegt · ${status}`);
        showOrders();
      } catch (e) { add.disabled = false; toast(String(e), true); }
    };
    add.addEventListener('click', doAdd);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdd(); });

    // Offene Aufträge
    const open = data.orders.filter((o) => !o.done);
    const running = new Set(data.runs.filter((r) => r.status === 'läuft').map((r) => r.order));
    w.append(el('div', 'sec', `Offen (${open.length})`));
    if (!open.length) {
      const e = el('div', 'ordoEmpty');
      e.append(el('b', null, data.orders.length ? 'Alles erledigt.' : 'Noch kein Auftrag.'),
        el('span', null, 'Schreib oben, was die KI tun soll, und klick „Auftrag anlegen“. Gestartet wird er erst, wenn du ▶ drückst.'));
      const ex = el('button', 'btn small', 'Beispiel einsetzen');
      ex.addEventListener('click', () => { input.value = 'Schlag mir für mein wichtigstes Projekt die nächsten 3 Schritte vor.'; input.focus(); });
      e.append(ex);
      w.append(e);
    }
    for (const o of open) {
      const box = el('div', 'idea');
      const head = el('div');
      head.append(el('span', 'agent ' + o.agent, o.agent), document.createTextNode(o.text));
      box.append(head);
      if (o.waiting != null) box.append(el('div', 'wait', '⏸ wartet auf ' + data.owner + ': ' + o.waiting));
      const row = el('div', 'row');
      if (running.has(o.raw)) {
        row.append(el('span', 'muted', '⏳ läuft …'));
      } else {
        if (o.waiting == null && (o.agent !== 'Claude' || !data.watcher)) {
          const then = el('select');
          then.title = 'Kette: welche KI prüft das Ergebnis danach?';
          [['', 'ohne Prüfung'], ...AGENTS.filter((a) => a !== o.agent).map((a) => [a, 'danach prüft ' + a])]
            .forEach(([v, t]) => { const op = el('option', null, t); op.value = v; then.append(op); });
          row.append(btn('▶ Starten', () => start(o, then.value)), then);
        }
        row.append(btn('✓ Erledigt', () => ask(row, o, 'done', 'Ergebnis in einem Halbsatz')));
        if (o.waiting == null) row.append(btn('⏸ Wartet', () => ask(row, o, 'wait', 'Warum? (kurzer Grund)')));
        else row.append(btn('↺ Wieder offen', () => setOrder(o, 'reopen', '')));
        row.append(btn('✕ Verwerfen', () => { if (confirm(`Auftrag an ${o.agent} verwerfen?\n\nEr kommt unter „Erledigt“ mit dem Vermerk „verworfen“.`)) setOrder(o, 'discard', ''); }));
      }
      box.append(row);
      w.append(box);
    }

    // Läufe dieser Sitzung
    if (data.runs.length) {
      w.append(el('div', 'sec', 'Läufe (seit Programmstart)'));
      for (const r of data.runs) {
        const d = el('div', 'run');
        d.append(el('span', 'st ' + r.status, r.status), document.createTextNode(` · ${r.agent} · ${r.started} · `));
        d.append(fileLink(r.log, 'Protokoll'));
        d.append(el('div', 'muted', r.order.replace(/^- \[.\] /, '')));
        w.append(d);
      }
    }

    // W4: Terminal fest in der Seite (offen), darunter „Erledigt“ zum Aufklappen
    w.append(el('div', 'kisub', 'Terminal'));
    const th = el('div', 'kiterm');
    w.append(th);
    window.UBTerminal?.embed(th);
    const done = data.orders.filter((o) => o.done);
    if (done.length) {
      const det = el('details', 'kidone');
      det.open = sessionStorage.getItem('ub.kidone') === '1';
      det.addEventListener('toggle', () => sessionStorage.setItem('ub.kidone', det.open ? '1' : '0'));
      det.append(el('summary', null, `Erledigt · ${done.length}`));
      for (const o of done.slice(0, 20)) {
        const d = el('div', 'task done');
        d.append(el('span', 'agent ' + o.agent, o.agent), el('span', 'tt', o.text));
        det.append(d);
      }
      w.append(det);
    }
    if (window.UBTerminal?.drawStatus) {
      w.append(el('div', 'kisub', 'Verbrauch deiner Abos'));
      const st = el('div', 'inpage');
      st.id = 'tstatus';
      w.append(st);
      window.UBTerminal.drawStatus();
    }
    const foot = el('p');
    foot.append(fileLink(UBPath.orders, 'Datei öffnen'));
    w.append(foot);

    if (keepScroll) $('view').scrollTop = scroll;
    if (running.size) pollTimer = setTimeout(() => { if (isActive('orders')) showOrders(true, true); }, 4000);
  }

  function isActive(name) {
    return buttons.some((b) => b.dataset.panel === name && b.classList.contains('on'));
  }

  function btn(label, fn) {
    const b = el('button', null, label);
    b.addEventListener('click', fn);
    return b;
  }

  function ask(row, o, action, placeholder) {
    row.innerHTML = '';
    const input = el('input');
    input.type = 'text';
    input.placeholder = placeholder;
    const ok = btn('Speichern', () => input.value.trim() ? setOrder(o, action, input.value) : input.focus());
    row.append(input, ok, btn('Abbrechen', () => showOrders(true)));
    input.focus();
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); if (e.key === 'Escape') showOrders(true); });
  }

  async function setOrder(o, action, note) {
    try {
      const status = await invoke('set_order', { line: o.line, raw: o.raw, action, note, date: shortDate() });
      toast({ done: 'Erledigt', wait: 'Wartet', reopen: 'Wieder offen', discard: 'Verworfen' }[action] + ' · ' + status);
    } catch (e) { toast(String(e), true); }
    showOrders(true);
  }

  async function start(o, then) {
    try {
      await invoke('run_order', { line: o.line, raw: o.raw, started: stamp(), then: then || null, date: shortDate() });
      toast(`${o.agent} gestartet – läuft im Hintergrund` + (then ? `, danach prüft ${then}` : ''));
    } catch (e) { toast(String(e), true); }
    showOrders(true);
  }

  const PANELS = { home: () => window.UBHome.show(), projects: showProjects, todos: showTodos, ideas: showIdeas, orders: () => showOrders() };
  buttons.forEach((b) => b.addEventListener('click', () => PANELS[b.dataset.panel]()));
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = { h: 'home', p: 'projects', t: 'todos', i: 'ideas', j: 'orders' }[e.key.toLowerCase()];
    if (k) { e.preventDefault(); PANELS[k](); }
  });

  window.UBPanels = {
    clear: () => { clearTimeout(pollTimer); window.UBHome?.stop(); setActive(null); },
    toast,
    home: () => window.UBHome.show(),
    api: {
      begin, toast, fileLink, taskRow, projectCard, today, shortDate, isActive, AGENTS,
      showTodos, showProjects, showProject, showIdeas, showOrders: () => showOrders(),
      setProjects: (p) => { projectCache = p; },
      pollOrders: () => showOrders(true, true),
    },
  };
})();
