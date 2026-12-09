// Überbrain – Roadmap-Ansicht (Phase 10): fester Endstand + grobe Etappen, Fortschritt = Etappe x von y.
// Liest die Roadmap-Datei (Privat/Roadmap/…) über `roadmap`; Schritte werden in der Originaldatei abgehakt.
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const api = () => window.UBPanels.api;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const picked = {}; // rel → gewählte Etappe (Index)

  // Kurzanzeige für Kacheln: Punkte je Etappe + "Etappe 2/4 · Name"
  function stageLine(stage) {
    const box = el('div', 'rstage');
    if (!stage) return box;
    const dots = el('span', 'rdots');
    for (let i = 1; i <= stage.total; i++) dots.append(el('i', i < stage.cur || stage.finished ? 'd' : i === stage.cur ? 'c' : ''));
    box.append(dots, el('span', null, stage.finished ? 'Endstand erreicht' : `Etappe ${stage.cur}/${stage.total} · ${stage.name}`));
    if (stage.goal_open) box.append(el('span', 'ropen', 'Endstand offen'));
    return box;
  }

  async function render(host, rel, title) {
    const box = el('section', 'rmap');
    host.append(box);
    let r;
    try { r = await invoke('roadmap', { rel }); } catch (e) { box.append(el('p', 'err', 'Roadmap: ' + e)); return; }
    draw(box, r, title);
  }

  function draw(box, r, title) {
    box.innerHTML = '';
    const head = el('div', 'rhead');
    head.append(el('h2', null, title || 'Roadmap'));
    const link = el('a', 'linkish', 'Datei öffnen');
    link.addEventListener('click', () => open(r.rel));
    head.append(el('span', 'spacer'), link);
    box.append(head);

    // Endstand – der feste Anker
    const goal = el('div', 'rgoal' + (r.goal_open ? ' open' : ''));
    goal.append(el('span', 'rlabel', 'Endstand'));
    goal.append(el('p', null, r.goal_open ? (r.goal.replace(/^\(Endstand noch offen\)\s*/i, '') || 'Noch nicht festgelegt.') : r.goal.replace(/^\(Vorschlag Claude\)\s*/, '')));
    if (r.goal_open) goal.append(el('span', 'ropen', 'Endstand noch offen – festlegen, wie das fertige Projekt aussieht'));
    if (r.due) goal.append(el('span', 'rdue', 'grob bis ' + r.due.replace(/^(\d{4})-(\d{2}).*/, '$2/$1')));
    box.append(goal);

    if (!r.phases.length) {
      box.append(el('p', 'muted', 'Noch keine Etappen. In der Roadmap unter „## Meilensteine“ 3–6 Etappen als „### Phase 1 — Name“ anlegen.'));
      return;
    }
    const cur = r.finished ? r.phases.length - 1 : r.current - 1;
    let sel = picked[r.rel] ?? cur;
    if (sel >= r.phases.length) sel = cur;
    box.append(el('div', 'rsum', r.finished ? `Alle ${r.phases.length} Etappen erledigt` : `Etappe ${r.current} von ${r.phases.length}`));

    // Etappen als Leiste
    const lane = el('div', 'rlane');
    r.phases.forEach((p, i) => {
      const state = p.total && p.done === p.total ? 'done' : i === cur && !r.finished ? 'cur' : i < cur ? 'done' : 'todo';
      const c = el('button', 'rphase ' + state + (i === sel ? ' sel' : ''));
      const top = el('div', 'rpt');
      top.append(el('span', 'rnum', state === 'done' ? '✓' : String(i + 1)), el('b', null, p.name));
      c.append(top);
      const meta = el('div', 'rpm');
      if (p.when) meta.append(el('span', null, p.when));
      if (p.total) meta.append(el('span', null, `${p.done}/${p.total}`));
      c.append(meta);
      const bar = el('div', 'rbar');
      const f = el('i');
      f.style.width = p.total ? Math.round((p.done / p.total) * 100) + '%' : '0';
      bar.append(f);
      c.append(bar);
      c.addEventListener('click', () => { picked[r.rel] = i; draw(box, r, title); });
      lane.append(c);
    });
    box.append(lane);

    // Schritte der gewählten Etappe (abhaken schreibt in die Roadmap-Datei)
    const ph = r.phases[sel];
    const list = el('div', 'rsteps');
    list.append(el('div', 'rlabel', `Schritte · ${ph.name}`));
    if (!ph.steps.length) list.append(el('p', 'muted', 'Keine Schritte in dieser Etappe.'));
    for (const s of ph.steps) {
      const row = el('label', 'rstep' + (s.done ? ' done' : ''));
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = s.done;
      cb.addEventListener('change', async () => {
        cb.disabled = true;
        try {
          await invoke('toggle_task', { rel: r.rel, line: s.line, raw: s.raw, done: cb.checked, date: api().today() });
          draw(box, await invoke('roadmap', { rel: r.rel }), title);
        } catch (e) { cb.checked = !cb.checked; cb.disabled = false; api().toast(String(e), true); }
      });
      row.append(cb, el('span', null, s.text));
      if (s.due) row.append(el('span', 'rdue', s.due.slice(8, 10) + '.' + s.due.slice(5, 7) + '.' + s.due.slice(2, 4)));
      list.append(row);
    }
    box.append(list);
    if (r.next) box.append(el('div', 'rnext', r.next.replace(/^▶\s*Jetzt:\s*/, '▶ ').replace(/\*\*/g, '')));
  }

  // „Der Weg“ (Projektseite): Etappen untereinander, die aktuelle (oder gewählte) aufgeklappt mit Schritten
  function path(host, r, reload) {
    host.innerHTML = '';
    host.append(el('div', 'rlabel', 'Der Weg'));
    if (!r.phases.length) { host.append(el('p', 'muted', 'Noch keine Etappen. In der Roadmap unter „## Meilensteine“ 3–6 Etappen als „### Phase 1 — Name“ anlegen.')); return; }
    const cur = r.finished ? r.phases.length - 1 : r.current - 1;
    const sel = picked[r.rel] ?? cur;
    r.phases.forEach((p, i) => {
      const state = (p.total && p.done === p.total) || i < cur ? 'done' : i === cur && !r.finished ? 'cur' : 'todo';
      const row = el('button', 'wph ' + state + (i === sel ? ' open' : ''));
      row.append(el('span', 'wi', state === 'done' ? '✓' : state === 'cur' ? '●' : '○'), el('b', null, `${i + 1} ${p.name}`), el('span', 'spacer'), el('span', 'small muted', [p.total ? `${p.done}/${p.total}` : '', p.when].filter(Boolean).join(' · ')));
      row.addEventListener('click', () => { picked[r.rel] = i === sel ? -1 : i; path(host, r, reload); });
      host.append(row);
      if (i !== sel) return;
      const list = el('div', 'wsteps');
      if (!p.steps.length) list.append(el('p', 'muted small', 'Keine Schritte in dieser Etappe.'));
      for (const s of p.steps) {
        const l = el('label', 'rstep' + (s.done ? ' done' : ''));
        const cb = el('input');
        cb.type = 'checkbox';
        cb.checked = s.done;
        cb.addEventListener('change', async () => {
          cb.disabled = true;
          try {
            await invoke('toggle_task', { rel: r.rel, line: s.line, raw: s.raw, done: cb.checked, date: api().today() });
            const nr = await invoke('roadmap', { rel: r.rel });
            path(host, nr, reload);
            reload?.(nr);
          } catch (e) { cb.checked = !cb.checked; cb.disabled = false; api().toast(String(e), true); }
        });
        l.append(cb, el('span', null, s.text));
        if (s.due) l.append(el('span', 'rdue', s.due.slice(8, 10) + '.' + s.due.slice(5, 7) + '.' + s.due.slice(2, 4)));
        list.append(l);
      }
      host.append(list);
    });
    const link = el('a', 'linkish small', 'Roadmap-Datei öffnen');
    link.addEventListener('click', () => open(r.rel));
    host.append(link);
  }

  // Eigene Seite für Ziele ohne Projekt (z. B. Karriere, Fitness)
  function show(rel, name) {
    window.UBNav?.enter('goal:' + rel, () => show(rel, name));
    const w = api().begin('projects', 'Ziel › ' + name);
    const back = el('a', 'linkish', '← Projekte');
    back.addEventListener('click', () => api().showProjects());
    w.append(back, el('h1', null, name));
    render(w, rel, 'Roadmap');
  }

  window.UBRoadmap = { render, show, stageLine, path };
})();
