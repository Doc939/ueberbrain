// Ordo – Roadmap-Ansicht (Phase 10): fester Endstand + grobe Etappen, Fortschritt = Etappe x von y.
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
    host.append(el('div', 'rlabel', 'Aufgaben'));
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
    w.append(el('h1', null, name));
    render(w, rel, 'Roadmap');
  }

  // W27 (Rami 22.12.): Roadmap eines Projekts als eigene Seite (Klick auf den Ring der Projektkachel)
  // – nachsehen (Endstand, Etappen, erledigt/offen, wo man steht) oder mit KI festlegen/umbauen.
  const FORMAT = (name) => `Die KOMPLETTE Markdown-Datei der Roadmap, genau in diesem Aufbau:
---
titel: Projekt · ${name}
ziel: <Endstand in einem Satz: wie sieht das fertige Projekt aus>
zieldatum: <JJJJ-MM, optional>
aktualisiert: ${api().today()}
---
# Projekt · ${name}

## Meilensteine
### Phase 1 — <Name>
- [x] <erledigter Schritt> ✅ JJJJ-MM-TT
- [ ] <offener Schritt>
(3–6 Etappen „### Phase N — Name“, je 1–6 kurze Schritte)

## Nächster Schritt
▶ Jetzt: <der eine nächste Schritt>

Weitere vorhandene Abschnitte (z. B. „## Verlauf“) unverändert übernehmen. Erledigte Schritte nie löschen.`;
  const ABOUT = (p) => `Hier ist die Roadmap des Projekts „${p.name}“: fester Endstand (Ziel), 3–6 Etappen mit Schritten, wo man gerade steht und der nächste Schritt. Hilf mir, sie festzulegen, umzubauen oder auf den aktuellen Stand zu bringen. Projektordner: ${p.path || '–'}. Aufgaben in TASKS: ${p.open} offen, ${p.done} erledigt${p.next ? '. Nächster Schritt laut Projektstand: ' + p.next : ''}.`;
  const valid = (v) => { if (!/^###\s+Phase/m.test(v) || !/^##\s+Meilensteine/m.test(v)) throw new Error('Im Vorschlag fehlen die Etappen („## Meilensteine“ mit „### Phase …“)'); return v.trim() + '\n'; };

  async function project(name) {
    window.UBNav?.enter('roadmap:' + name, () => project(name));
    const w = api().begin('projects', 'Projekte › ' + name + ' › Roadmap');
    let p;
    try { p = (await invoke('projects')).find((x) => x.name === name); } catch (e) { w.append(el('p', 'err', String(e))); return; }
    if (!w.isConnected) return;
    if (!p) { w.append(el('p', 'err', 'Projekt nicht gefunden')); return; }
    const head = el('div', 'rphead');
    const toProj = el('button', 'btn small', 'Zum Projekt');
    toProj.onclick = () => api().showProject(name);
    head.append(el('h1', null, name), el('span', 'spacer'));
    w.append(head);
    if (p.roadmap) {
      if (window.OrdoHelp) head.append(window.OrdoHelp.button(async () => {
        const [text, stamp] = await invoke('note_source', { rel: p.roadmap });
        return { title: 'Roadmap · ' + name, place: 'Roadmap des Projekts ' + name, about: ABOUT(p), context: text, format: FORMAT(name),
          apply: async (v) => { await invoke('note_save', { rel: p.roadmap, text: valid(v), stamp }); project(name); return 'Roadmap gespeichert'; } };
      }));
      head.append(toProj);
      render(w, p.roadmap, 'Roadmap');
    } else {
      head.append(toProj);
      const box = el('section', 'rmap rempty');
      box.append(el('h2', null, 'Noch keine Roadmap'), el('p', 'muted', 'Eine Roadmap legt fest, wie das fertige Projekt aussieht (Endstand), in welchen Etappen du dorthin kommst und wo du gerade stehst. Die KI fragt kurz nach und macht einen Vorschlag – angelegt wird erst, wenn du übernimmst.'));
      if (window.OrdoHelp) box.append(window.OrdoHelp.button(() => ({ title: 'Roadmap · ' + name, place: 'Neue Roadmap für ' + name, about: ABOUT(p), context: '(noch keine Roadmap)', format: FORMAT(name),
        apply: async (v) => { await invoke('roadmap_create', { name, text: valid(v) }); project(name); return 'Roadmap angelegt'; } }), 'btn primary', '✦ Mit KI festlegen'));
      w.append(box);
    }
  }

  window.UBRoadmap = { render, show, stageLine, path, project };
})();
