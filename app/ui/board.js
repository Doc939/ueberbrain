// Ordo – Projekte-Board (Phase 9): Spalten Idee → Aktiv → Pausiert → Fertig zum Ziehen,
// Karten mit Daten, Aktivität (Heatmap), Netz (Projekt-Graph), Karten; Suche + Sortierung.
// Spalten werden in Hub/PROJEKT-BOARD.md gespeichert; Ideen-Mindmaps lassen sich als Projekt ins Board ziehen.
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const api = () => window.UBPanels.api;
  const VKEY = 'ub.board.view', SKEY = 'ub.board.sort', TKEY = 'ub.board.tab';
  const TABS = [['Aktiv', 'Aktiv'], ['Pausiert', 'Pausiert'], ['Fertig', 'Fertig'], ['Idee', 'Ideen']];
  const TABS_ALL = [['Alle', 'Alle'], ...TABS]; // R7: „Alle“ zuerst und Standard
  const COLC = { Alle: 'var(--accent)', Idee: 'var(--c4)', Aktiv: 'var(--ok)', Pausiert: 'var(--faint)', Fertig: 'var(--c1)' };
  let B = null, info = {}, orders = [], graph = null, wrap = null;
  if (!localStorage.getItem('ub.board.tiles')) { localStorage.setItem('ub.board.tiles', '1'); localStorage.setItem(VKEY, 'tiles'); } // Kacheln einmalig als Start-Ansicht
  if (!localStorage.getItem('ub.board.alle')) { localStorage.setItem('ub.board.alle', '1'); localStorage.setItem(TKEY, 'Alle'); }
  let tab = localStorage.getItem(TKEY) || 'Alle';
  let area = localStorage.getItem('ub.board.area') || ''; // '' = alle, '-' = ohne Bereich
  const PRANK = { hoch: 0, mittel: 1, nebenbei: 2 };
  let view = localStorage.getItem(VKEY) || 'tiles', sort = localStorage.getItem(SKEY) || 'prio', q = '', showDone = false;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const squash = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]/gu, '');
  const proj = (n) => B.projects.find((p) => p.name === n);
  function ago(d) {
    if (d == null) return 'keine Aktivität';
    if (d === 0) return 'heute';
    if (d === 1) return 'gestern';
    if (d < 7) return `vor ${d} Tagen`;
    if (d < 60) return `vor ${Math.round(d / 7)} Wo.`;
    return `vor ${Math.round(d / 30)} Mon.`;
  }
  const fresh = (d) => (d == null ? 'old' : d <= 3 ? 'hot' : d <= 14 ? 'warm' : 'old');

  // Status/Priorität/Symbol geändert → Bibliothek neu laden, falls offen
  document.addEventListener('ordo-meta', () => { if (document.querySelector('#note .boardwrap')) show(); });
  async function show() {
    window.UBNav?.enter('projects', () => show());
    const w = api().begin('projects', 'Projekte');
    w.classList.add('boardwrap');
    w.append(el('p', 'muted', 'Lade Projekte …'));
    let projects, o;
    try {
      [B, projects, o] = await Promise.all([invoke('board'), invoke('projects'), invoke('orders').catch(() => ({ orders: [] }))]);
    } catch (e) {
      w.innerHTML = '';
      w.append(el('p', 'err', 'Fehler: ' + e));
      return;
    }
    api().setProjects(projects);
    info = Object.fromEntries(projects.map((p) => [p.name, p]));
    orders = (o.orders || []).filter((x) => !x.done);
    graph = null;
    wrap = w;
    render();
  }

  const kiCount = (name) => { const k = squash(name); return orders.filter((x) => squash(x.text).includes(k)).length; };
  function visible(names) {
    let list = names.filter((n) => !q || squash(n).includes(squash(q)));
    const by = {
      aktiv: (a, b) => (proj(a).last_days ?? 1e9) - (proj(b).last_days ?? 1e9),
      offen: (a, b) => (info[b]?.open || 0) - (info[a]?.open || 0),
      name: (a, b) => a.localeCompare(b, 'de'),
    }[sort];
    return by ? [...list].sort(by) : list;
  }

  function render() {
    if (!wrap) return;
    wrap.innerHTML = '';
    const head = el('div', 'bhead');
    const t = el('div', 'btitle');
    t.append(el('h1', null, 'Projekte')); // W25: Zählzeile weg, Anzahl steht an den Filtern
    const search = el('input', 'bsearch');
    search.type = 'search';
    search.placeholder = 'Projekt suchen …';
    search.value = q;
    search.addEventListener('input', () => { q = search.value; renderBody(); });
    const so = el('select', 'bsort');
    for (const [v, l] of [['prio', 'Reihenfolge: Priorität'], ['aktiv', 'zuletzt aktiv'], ['offen', 'meiste offen'], ['name', 'Name']]) { const x = el('option', null, l); x.value = v; so.append(x); }
    so.value = sort;
    so.addEventListener('change', () => { sort = so.value; localStorage.setItem(SKEY, sort); renderBody(); });
    const seg = el('div', 'seg');
    for (const [v, l] of [['tiles', 'Kacheln'], ['board', 'Board'], ['activity', 'Aktivität'], ['net', 'Netz'], ['cards', 'Karten']]) {
      const b = el('button', v === view ? 'on' : '', l);
      b.title = { tiles: 'Jedes Projekt als Kachel mit Fortschritt', board: 'Spalten Idee → Aktiv → Pausiert → Fertig zum Ziehen', activity: 'Was sich zuletzt wo getan hat', net: 'Wie die Projekte zusammenhängen', cards: 'Große Karten mit nächstem Schritt' }[v];
      b.addEventListener('click', () => { view = v; localStorage.setItem(VKEY, v); render(); });
      seg.append(b);
    }
    head.append(t, el('span', 'spacer'), search, so, seg);
    wrap.append(head);
    if (!B.saved && view === 'board') wrap.append(el('p', 'bhint', 'Spalten sind ein Vorschlag aus PROJECT-INDEX. Sobald du eine Karte ziehst, wird die Aufstellung in Hub/PROJEKT-BOARD.md gespeichert.'));
    const body = el('div', 'bbody');
    wrap.append(body);
    renderBody();
    const foot = el('div', 'bfoot'); wrap.append(foot); window.OrdoArchive?.link(foot); // W35
  }
  function renderBody() {
    const body = wrap.querySelector('.bbody');
    body.innerHTML = '';
    ({ tiles: rTiles, board: rBoard, activity: rActivity, net: rNet, cards: rCards })[view](body);
  }

  // ---------- Board ----------
  function rBoard(body) {
    const cols = el('div', 'bcols');
    for (const [col, names] of B.order) {
      const c = el('div', 'bcol');
      c.dataset.col = col;
      c.style.setProperty('--cc', COLC[col]);
      const list = visible(names);
      const h = el('div', 'bch');
      h.append(el('i'), el('b', null, col), el('span', 'n', String(names.length + (col === 'Idee' ? B.ideas.length : 0))));
      c.append(h);
      const cards = el('div', 'bcards');
      if (col === 'Idee') for (const i of B.ideas.filter((x) => !q || squash(x.title).includes(squash(q)))) cards.append(ideaCard(i));
      if (col === 'Fertig' && !showDone && list.length) {
        const more = el('button', 'bmore', `${list.length} fertige anzeigen`);
        more.addEventListener('click', () => { showDone = true; renderBody(); });
        cards.append(more);
      } else {
        for (const n of list) cards.append(card(n));
        if (col === 'Fertig' && showDone && list.length) {
          const less = el('button', 'bmore', 'einklappen');
          less.addEventListener('click', () => { showDone = false; renderBody(); });
          cards.append(less);
        }
      }
      if (!cards.children.length) cards.append(el('div', 'bempty', col === 'Idee' ? 'Ideen → 🧭 Mindmap, dann erscheinen sie hier' : 'hierher ziehen'));
      c.append(cards);
      cols.append(c);
    }
    body.append(cols);
  }

  function card(name, tileMode = false) {
    const p = proj(name), i = info[name] || { open: 0, done: 0 };
    const c = el('div', 'bcard');
    c.dataset.name = name;
    const top = el('div', 'bct');
    top.append(el('h4', null, name));
    if (p.mindmap) {
      const m = el('button', 'bchip', '🧭');
      m.title = 'Mindmap öffnen';
      m.addEventListener('pointerdown', (e) => e.stopPropagation());
      m.addEventListener('click', async (e) => {
        e.stopPropagation();
        try { window.UBMindmap.show(await invoke('project_mindmap', { name }), { panel: 'projects', back: show, backLabel: 'Projekte' }); } catch (er) { api().toast(String(er), true); }
      });
      top.append(m);
    }
    c.append(top);
    const total = i.open + i.done;
    const k = window.OrdoKinds?.get(name);
    if (k) top.insertBefore(Object.assign(el('span', 'bkindic', window.OrdoKinds.ICON[k.art]), { title: window.OrdoKinds.LABEL[k.art] }), top.firstChild.nextSibling);
    const st = i.stage, rmN = st?.steps_total || 0;
    if ((total || i.roadmap) && window.OrdoRing) {
      // E2: Ring statt Balken · W27 (Rami 22.12.): Ring zählt die Roadmap-Schritte (ohne Roadmap: TASKS), Klick öffnet die Roadmap
      const pct = rmN ? Math.round((st.steps_done / rmN) * 100) : total ? Math.round((i.done / total) * 100) : 0;
      const tip = (rmN ? `Roadmap: ${st.steps_done}/${rmN} Schritte · Etappe ${st.cur}/${st.total}` : `${i.done}/${total} Aufgaben erledigt · ` + (i.roadmap ? 'Roadmap noch ohne Etappen' : 'noch keine Roadmap')) + ' · Klick: Roadmap';
      const ring = window.OrdoRing(pct, { size: 40, title: tip });
      ring.classList.add('bring');
      ring.setAttribute('role', 'button');
      ring.addEventListener('pointerdown', (e) => e.stopPropagation());
      ring.addEventListener('click', (e) => { e.stopPropagation(); window.UBRoadmap?.project(name); });
      top.append(ring);
    } else if (total) {
      const bar = el('div', 'bbar');
      const f = el('i');
      f.style.width = Math.round((i.done / total) * 100) + '%';
      bar.append(f);
      c.append(bar, el('div', 'bnum', `${i.done}/${total} erledigt · ${i.open} offen`));
    }
    if (i.stage && window.UBRoadmap) c.append(window.UBRoadmap.stageLine(i.stage));
    if (i.next) c.append(Object.assign(el('div', 'bnext', i.next.replace(/^▶\s*Jetzt:\s*/, '').replace(/\*\*/g, '').replace(/\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g, (m, a, b) => b || a.split('/').pop())), { title: '' }));
    const nx = c.lastChild; if (nx?.classList.contains('bnext')) nx.title = nx.textContent;
    const foot = el('div', 'bfoot');
    const last = el('span', 'blast ' + fresh(p.last_days), ago(p.last_days));
    foot.append(last); // W26: Mini-Aktivitätsbalken weg
    const ki = kiCount(name);
    if (ki) foot.append(el('span', 'btag', `${ki} KI`));
    if (p.sources) foot.append(el('span', 'btag', `${p.sources} Quellen`));
    c.append(foot);
    if (!tileMode) c.addEventListener('pointerdown', (e) => startDrag(e, c, { name }));
    return c;
  }

  function ideaCard(idea) {
    const c = el('div', 'bcard idea');
    c.append(el('span', 'bkind', 'Idee · Mindmap'), el('h4', null, idea.title));
    c.title = 'Klick: Mindmap öffnen · in eine andere Spalte ziehen: als Projekt starten';
    c.addEventListener('pointerdown', (e) => startDrag(e, c, { idea }));
    return c;
  }

  // ---------- Ziehen ----------
  function startDrag(e, cardEl, what) {
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY;
    let ghost = null, marker = null, target = null;
    const move = (ev) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        const r = cardEl.getBoundingClientRect();
        ghost = cardEl.cloneNode(true);
        ghost.classList.add('bghost');
        ghost.style.width = r.width + 'px';
        document.body.append(ghost);
        cardEl.classList.add('bplace');
        marker = el('div', 'bdrop');
      }
      ghost.style.left = ev.clientX - 30 + 'px';
      ghost.style.top = ev.clientY - 18 + 'px';
      const col = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.bcol');
      if (!col) { marker.remove(); target = null; return; }
      const cards = [...col.querySelectorAll('.bcard:not(.idea):not(.bplace)')];
      const before = cards.find((c) => { const r = c.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      const list = col.querySelector('.bcards');
      if (before) list.insertBefore(marker, before); else list.append(marker);
      target = { col: col.dataset.col, before: before?.dataset.name || null };
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      if (!ghost) { // Klick
        if (what.idea) window.UBMindmap.show(what.idea.rel, { panel: 'projects', back: show, backLabel: 'Projekte' });
        else api().showProject(what.name);
        return;
      }
      ghost.remove();
      marker.remove();
      cardEl.classList.remove('bplace');
      if (!target) return;
      if (what.idea) { if (target.col !== 'Idee') startFromIdea(what.idea, target.col); return; }
      place(what.name, target.col, target.before);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  async function place(name, col, before) {
    for (const entry of B.order) entry[1] = entry[1].filter((n) => n !== name);
    const list = B.order.find(([c]) => c === col)[1];
    const i = before ? list.indexOf(before) : -1;
    if (i >= 0) list.splice(i, 0, name); else list.push(name);
    proj(name).column = col;
    if (col === 'Fertig') showDone = true;
    renderBody();
    try {
      await invoke('board_save', { order: B.order });
      if (!B.saved) { B.saved = true; render(); }
    } catch (e) { api().toast(String(e), true); show(); }
  }

  function startFromIdea(idea, col, host) {
    const box = el('div', 'bnew');
    box.append(el('b', null, `„${idea.title}“ als Projekt starten → ${col}`));
    const input = el('input');
    input.type = 'text';
    input.placeholder = 'Projektname';
    input.value = idea.title.replace(/[^\p{L}\p{N} _.-]/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ').slice(0, 60);
    const ok = el('button', 'btn primary', 'Anlegen'), no = el('button', 'btn', 'Abbrechen');
    box.append(input, ok, no);
    (host || wrap.querySelector(`.bcol[data-col="${col}"] .bcards`)).prepend(box);
    input.focus();
    input.select();
    no.addEventListener('click', () => box.remove());
    const go = async () => {
      const name = input.value.trim();
      if (!name) return input.focus();
      ok.disabled = true;
      try {
        const [, st] = await invoke('mindmap_to_project', { rel: idea.rel, name, date: api().today() });
        const nb = await invoke('board');
        B.ideas = nb.ideas;
        B.projects = nb.projects;
        B.order = nb.order;
        info[name] = { open: 0, done: 0 };
        api().toast(`Projekt „${name}“ gestartet · ${st}`);
        await place(name, col, null);
        show();
      } catch (e) { ok.disabled = false; api().toast(String(e), true); }
    };
    ok.addEventListener('click', go);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') box.remove(); });
  }

  // ---------- Kacheln mit Unter-Reitern (Aktiv / Pausiert / Fertig / Ideen) ----------
  const ideasShown = () => (area ? [] : B.ideas.filter((x) => !q || squash(x.title).includes(squash(q))));
  const areas = () => B.areas || [];
  const itemsOf = (name) => areas().flatMap((a) => a.items.filter((i) => i.project && i.name === name).map((i) => ({ area: a.name, ...i })));
  const prioOf = (name) => window.OrdoMeta?.prio(name) || itemsOf(name).map((i) => i.prio).sort((a, b) => PRANK[a] - PRANK[b])[0] || null; // R10: eigene Priorität zuerst
  const inArea = (name) => !area || (area === '-' ? !itemsOf(name).length : itemsOf(name).some((i) => i.area === area));
  function namesIn(col) {
    const raw = col === 'Alle' ? B.order.flatMap(([, v]) => v) : B.order.find(([c]) => c === col)?.[1] || [];
    const list = visible(raw).filter(inArea);
    return sort === 'prio' ? list.map((n, i) => [n, i]).sort((a, b) => (PRANK[prioOf(a[0])] ?? 3) - (PRANK[prioOf(b[0])] ?? 3) || a[1] - b[1]).map((x) => x[0]) : list;
  }
  function areaBar(body) {
    if (!areas().length) return; // ohne Bereiche (neuer Vault) keine Leiste
    const bar = el('div', 'bareas');
    const all = B.projects.map((p) => p.name);
    const loose = all.filter((n) => !itemsOf(n).length).length;
    const opts = [['', 'Alle', all.length], ...areas().map((a) => [a.name, a.name, a.items.length])];
    if (loose) opts.push(['-', 'Ohne Bereich', loose]);
    for (const [v, l, n] of opts) {
      const b = el('button', v === area ? 'on' : '');
      b.append(el('span', null, l), el('span', 'n', String(n)));
      b.addEventListener('click', () => { area = v; localStorage.setItem('ub.board.area', v); renderBody(); });
      bar.append(b);
    }
    body.append(bar);
    const goals = area && area !== '-' ? areas().find((a) => a.name === area)?.items.filter((i) => !i.project) || [] : [];
    if (goals.length) {
      const g = el('div', 'bgoals');
      for (const it of goals) {
        const c = el('div', 'bgoal');
        c.title = 'Ziel (Roadmap) – Klick öffnet die Datei';
        c.append(el('span', 'bkind', 'Ziel · ' + it.prio), el('h4', null, it.name));
        if (it.total && !it.stage) {
          const bar2 = el('div', 'bbar');
          const f = el('i');
          f.style.width = Math.round((it.done / it.total) * 100) + '%';
          bar2.append(f);
          c.append(bar2, el('div', 'bnum', `${it.done}/${it.total} Meilensteine`));
        }
        if (it.stage && window.UBRoadmap) c.append(window.UBRoadmap.stageLine(it.stage));
        c.addEventListener('click', () => (window.UBRoadmap ? window.UBRoadmap.show(it.rel, it.name) : open(it.rel)));
        g.append(c);
      }
      body.append(g);
    }
  }
  function rTiles(body) {
    areaBar(body);
    const tabs = el('div', 'btabs');
    for (const [col, label] of TABS_ALL) {
      const n = namesIn(col).length + (col === 'Idee' ? ideasShown().length : 0);
      const b = el('button', col === tab ? 'on' : '');
      b.style.setProperty('--cc', COLC[col]);
      b.append(el('i'), el('span', null, label), el('span', 'n', String(n)));
      b.addEventListener('click', () => { tab = col; localStorage.setItem(TKEY, col); renderBody(); });
      tabs.append(b);
    }
    body.append(tabs);
    const grid = el('div', 'btiles');
    grid.style.setProperty('--cc', COLC[tab]);
    if (tab === 'Idee') for (const i of ideasShown()) grid.append(ideaTile(i, grid));
    for (const n of namesIn(tab)) grid.append(tile(n));
    if (!grid.children.length) {
      const e = el('div', 'bempty ordoEmpty');
      const msg = q || area ? 'Nichts in dieser Auswahl.' : tab === 'Idee' ? 'Noch keine ausgearbeiteten Ideen. Unter „Ideen“ wird aus jeder Idee mit einem Klick eine Mindmap.'
        : tab === 'Aktiv' ? 'Hier ist noch kein aktives Projekt.' : tab === 'Fertig' ? 'Noch nichts abgeschlossen – das kommt!' : 'Gerade ist nichts pausiert.';
      e.append(el('span', null, msg));
      if (!q && !area && tab === 'Aktiv' && window.OrdoFirst) { const b = el('button', 'btn primary small', 'Projekt anlegen'); b.addEventListener('click', () => window.OrdoFirst.show()); e.append(b); }
      grid.append(e);
    }
    body.append(grid);
  }
  function tile(name) {
    const t = card(name, true); // kein Ziehen: Klick öffnet, Status per Auswahl
    t.classList.add('tile');
    const its = itemsOf(name);
    const meta = el('div', 'bmeta');
    if (!area) for (const a of [...new Set(its.map((i) => i.area))]) meta.append(el('span', 'btag', a));
    const withs = [...new Set(its.flatMap((i) => i.with))];
    if (withs.length) meta.append(el('span', 'bwith', '↔ ' + withs.join(', ')));
    if (meta.children.length) t.querySelector('.bct').after(meta);
    t.addEventListener('click', () => api().showProject(name));
    // R7/R8/R10/R12: Status, Priorität und ☆ direkt an der Karte
    if (window.OrdoMeta) t.append(window.OrdoMeta.chips(name));
    else { const mv = el('select', 'bmove'); for (const [col, label] of TABS) { const o = el('option', null, label === 'Ideen' ? 'Idee' : label); o.value = col; mv.append(o); } mv.value = proj(name).column; mv.addEventListener('click', (e) => e.stopPropagation()); mv.addEventListener('change', () => place(name, mv.value, null)); t.querySelector('.bfoot').append(el('span', 'spacer'), mv); }
    return t;
  }
  function ideaTile(idea, grid) {
    const c = el('div', 'bcard idea tile');
    c.append(el('span', 'bkind', 'Idee · Mindmap'), el('h4', null, idea.title));
    const foot = el('div', 'bfoot');
    const go = el('button', 'btn', '▶ Als Projekt starten');
    go.addEventListener('click', (e) => { e.stopPropagation(); startFromIdea(idea, 'Aktiv', grid); });
    foot.append(el('span', 'muted', 'Klick: Mindmap öffnen'), el('span', 'spacer'), go);
    c.append(foot);
    c.addEventListener('click', () => window.UBMindmap.show(idea.rel, { panel: 'projects', back: show, backLabel: 'Projekte' }));
    return c;
  }

  // ---------- Aktivität (Heatmap, 12 Wochen) ----------
  function rActivity(body) {
    const names = visible(B.projects.map((p) => p.name));
    const list = sort === 'prio' ? [...names].sort((a, b) => (proj(a).last_days ?? 1e9) - (proj(b).last_days ?? 1e9)) : names;
    const max = Math.max(1, ...B.projects.flatMap((p) => p.activity));
    const box = el('div', 'bact');
    box.append(el('p', 'muted', 'Jedes Kästchen = ein Tag der letzten 12 Wochen (links alt, rechts heute). Zählt Einträge im CHANGE-LOG und geänderte Dateien.'));
    for (const n of list) {
      const p = proj(n);
      const row = el('div', 'barow');
      const nm = el('a', 'linkish', n);
      nm.addEventListener('click', () => api().showProject(n));
      const dot = el('i', 'bdot');
      dot.style.background = COLC[p.column];
      dot.title = p.column;
      const name = el('div', 'ban');
      name.append(dot, nm);
      const grid = el('div', 'bheat');
      for (let d = p.activity.length - 1; d >= 0; d--) {
        const v = p.activity[d];
        const c = el('i');
        if (v) c.style.background = `color-mix(in srgb, var(--accent) ${Math.round(25 + (Math.min(v, max) / max) * 70)}%, var(--bg))`;
        c.title = `${d === 0 ? 'heute' : 'vor ' + d + ' Tagen'}: ${v}`;
        grid.append(c);
      }
      const sum30 = p.activity.slice(0, 30).reduce((s, v) => s + v, 0);
      row.append(name, grid, el('span', 'blast ' + fresh(p.last_days), ago(p.last_days)), el('span', 'muted bsum', `${sum30} in 30 T.`));
      box.append(row);
    }
    body.append(box);
  }

  // ---------- Netz (Projekt-Graph) ----------
  async function rNet(body) {
    const box = el('div', 'bnet');
    body.append(box);
    if (!graph) {
      box.append(el('p', 'muted', 'Lade Verknüpfungen …'));
      try { graph = await invoke('graph'); } catch (e) { box.innerHTML = ''; box.append(el('p', 'err', String(e))); return; }
      if (view !== 'net') return;
      box.innerHTML = '';
    }
    const names = visible(B.projects.map((p) => p.name));
    const pOf = (id) => { const m = /^Projects\/([^/]+)\//.exec(id); return m && names.includes(m[1]) ? m[1] : null; };
    const w = new Map();
    for (const [a, b] of graph.edges) {
      const x = pOf(graph.nodes[a].id), y = pOf(graph.nodes[b].id);
      if (x && y && x !== y) { const k = [x, y].sort().join('|'); w.set(k, (w.get(k) || 0) + 1); }
    }
    const N = names.map((n, i) => ({ n, x: Math.cos((i / names.length) * 6.283) * 220, y: Math.sin((i / names.length) * 6.283) * 160, vx: 0, vy: 0 }));
    const idx = Object.fromEntries(N.map((o, i) => [o.n, i]));
    const E = [...w].map(([k, v]) => { const [a, b] = k.split('|'); return { a: N[idx[a]], b: N[idx[b]], v }; });
    for (let it = 0; it < 400; it++) {
      for (const a of N) for (const b of N) {
        if (a === b) continue;
        const dx = a.x - b.x, dy = a.y - b.y, d2 = Math.max(dx * dx + dy * dy, 100);
        a.vx += (dx / d2) * 520; a.vy += (dy / d2) * 520;
      }
      for (const e of E) {
        const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, d = Math.hypot(dx, dy) || 1, f = (d - 110) * 0.006 * Math.min(3, e.v);
        e.a.vx += (dx / d) * f; e.a.vy += (dy / d) * f; e.b.vx -= (dx / d) * f; e.b.vy -= (dy / d) * f;
      }
      for (const a of N) { a.vx -= a.x * 0.012; a.vy -= a.y * 0.016; a.x += a.vx * 0.5; a.y += a.vy * 0.5; a.vx *= 0.6; a.vy *= 0.6; }
    }
    const xs = N.map((o) => o.x), ys = N.map((o) => o.y);
    const pad = 90, x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, W = Math.max(...xs) - x0 + pad, H = Math.max(...ys) - y0 + pad;
    const maxW = Math.max(1, ...E.map((e) => e.v));
    const k = Math.max(1, W / 900); // Schrift/Kreise mitskalieren, damit sie nach dem Einpassen lesbar bleiben
    let svg = `<svg viewBox="${x0} ${y0} ${W} ${H}" preserveAspectRatio="xMidYMid meet">`;
    for (const e of E) svg += `<line x1="${e.a.x}" y1="${e.a.y}" x2="${e.b.x}" y2="${e.b.y}" stroke-width="${(1 + (e.v / maxW) * 5) * k}"><title>${e.a.n} ↔ ${e.b.n}: ${e.v} Verweise</title></line>`;
    for (const o of N) {
      const p = proj(o.n), r = (9 + Math.sqrt(info[o.n]?.open || 0) * 2.6) * k;
      const esc = o.n.replace(/[<&"]/g, '');
      svg += `<g class="bnode" data-n="${esc}"><circle cx="${o.x}" cy="${o.y}" r="${r}" fill="${COLC[p.column]}"/><text x="${o.x}" y="${o.y + r + 15 * k}" style="font-size:${13 * k}px;stroke-width:${4 * k}px">${esc}</text><title>${esc} · ${p.column} · ${info[o.n]?.open || 0} offen · ${ago(p.last_days)}</title></g>`;
    }
    svg += '</svg>';
    box.innerHTML = svg;
    box.querySelectorAll('.bnode').forEach((g) => g.addEventListener('click', () => api().showProject(g.dataset.n)));
    const leg = el('div', 'blegend');
    for (const c of Object.keys(COLC)) { const s = el('span'); const d = el('i'); d.style.background = COLC[c]; s.append(d, c); leg.append(s); }
    leg.append(el('span', 'muted', E.length ? 'Linien = Verweise zwischen Projekten · Größe = offene Aufgaben' : 'Noch keine Verweise zwischen Projekten'));
    box.prepend(leg);
  }

  // ---------- Karten ----------
  function rCards(body) {
    const grid = el('div', 'cards');
    for (const n of visible(B.projects.map((p) => p.name))) if (info[n]) grid.append(api().projectCard(info[n]));
    body.append(grid);
  }

  window.UBBoard = { show };
})();
