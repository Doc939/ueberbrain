// Ordo – W34 (Rami 22.12.): Baustein im eigenen Fenster = vertiefte Ansicht statt derselben Karte.
// vista-workspace.js ruft im Fenster-Modus OrdoDeep.head / render / after auf.
(function () {
  const invoke = (c, a) => window.__TAURI__.core.invoke(c, a);
  const api = () => window.UBPanels.api;
  const today = () => api().today();
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const pretty = (node, s) => { if (window.UBPretty) window.UBPretty.into(node, s); else node.textContent = s; return node; };
  const plain = (s) => (window.UBPretty ? window.UBPretty.plain(s) : s);
  const toast = (m, bad) => api().toast(m, bad);
  const again = (ms = 500) => setTimeout(() => window.OrdoLive?.refresh(), ms);
  const hhmm = () => new Date().toTimeString().slice(0, 5);
  const ddmm = (d) => d.slice(8, 10) + '.' + d.slice(5, 7) + '.';
  const plusDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  function dueChip(due) {
    if (!due) return null;
    const t = today();
    const c = el('span', 'ddue' + (due < t ? ' late' : due === t ? ' now' : ''), due < t ? 'überfällig · ' + ddmm(due) : due === t ? 'heute' : due === plusDays(t, 1) ? 'morgen' : ddmm(due));
    return c;
  }
  function stat(...parts) { const s = el('div', 'dstat'); for (const [n, l, cls] of parts) { const b = el('span', 'dnum' + (cls ? ' ' + cls : '')); b.append(el('b', null, String(n)), el('small', null, l)); s.append(b); } return s; }
  function section(host, title, count) { const h = el('h3', 'dsec', title); if (count != null) h.append(el('span', 'dcount', String(count))); host.append(h); return h; }
  function goto(name) { try { localStorage.setItem('ordo.goto', JSON.stringify({ name, t: Date.now() })); } catch {} }

  // ---------- Kopf des Fensters ----------
  function head(title, sub) {
    const h = el('header', 'dhead');
    const l = el('div', 'dtitle');
    l.append(el('h1', null, title));
    if (sub) l.append(el('span', 'dsub', sub));
    const live = el('span', 'dlive', 'aktuell · ' + hhmm());
    live.title = 'Aktualisiert sich automatisch, sobald sich in Ordo oder im Vault etwas ändert';
    h.append(l, live);
    return h;
  }

  // ---------- Todos im Fokus ----------
  function groupOf(rel) {
    if (rel === window.UBPath.todo) return 'Allgemein';
    const parts = rel.split('/');
    return parts.length >= 3 ? parts[parts.length - 2] : 'Allgemein';
  }
  async function fokustodos(b) {
    const list = window.UBHome?.focusTodos?.() || [];
    const t = today();
    const rels = new Set([window.UBPath.todo, ...list.map((x) => x.rel)]);
    const doneToday = [];
    let focusSection = null;
    for (const rel of rels) {
      try {
        const ts = await invoke('tasks', { rel });
        for (const x of ts) if (x.done && x.raw.includes(t)) doneToday.push({ rel, x });
        if (rel === window.UBPath.todo) focusSection = ts.find((x) => x.section.startsWith('🔴'))?.section || null;
      } catch {}
    }
    const late = list.filter((x) => x.late).length;
    b.append(stat([list.length, 'offen'], [late, 'überfällig', late ? 'bad' : ''], [doneToday.length, 'heute erledigt', doneToday.length ? 'good' : '']));

    const f = el('form', 'dadd');
    const inp = el('input');
    inp.placeholder = 'Neues Todo im Fokus …';
    const add = el('button', 'btn primary', '＋ Hinzufügen');
    f.append(inp, add);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = inp.value.trim();
      if (!text) return inp.focus();
      add.disabled = true;
      try { await invoke('new_task', { rel: window.UBPath.todo, text, date: t, section: focusSection || null }); inp.value = ''; toast('Im Fokus'); again(200); }
      catch (err) { toast(String(err), true); }
      add.disabled = false;
    });
    b.append(f);

    if (!list.length) b.append(el('p', 'dempty', 'Nichts Dringendes. Gut gemacht.'));
    const groups = new Map();
    for (const x of list) { const g = groupOf(x.rel); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); }
    for (const [g, items] of [...groups].sort((a, z) => (a[0] === 'Allgemein') - (z[0] === 'Allgemein') || a[0].localeCompare(z[0]))) {
      const h = section(b, g, items.length);
      if (g !== 'Allgemein') { h.classList.add('dlinkish'); h.title = 'Projekt im Hauptfenster öffnen'; h.addEventListener('click', () => goto(g)); }
      const box = el('div', 'dlist');
      for (const x of items) {
        const r = el('label', 'drow' + (x.late ? ' late' : ''));
        const cb = el('input'); cb.type = 'checkbox';
        cb.addEventListener('change', async () => {
          cb.disabled = true;
          try { await invoke('toggle_task', { rel: x.rel, line: x.line, raw: x.raw, done: true, date: t }); r.classList.add('done'); again(700); }
          catch (e) { cb.checked = false; cb.disabled = false; toast(String(e), true); }
        });
        const tx = pretty(el('span', 'dtx'), x.text);
        r.append(cb, tx);
        const d = dueChip(x.due); if (d) r.append(d);
        box.append(r);
      }
      b.append(box);
    }
    if (doneToday.length) {
      const d = el('details', 'ddone');
      d.append(el('summary', null, `Heute erledigt · ${doneToday.length}`));
      for (const { x } of doneToday) d.append(pretty(el('div', 'drow done'), x.text.replace(/✅\s*\d{4}-\d{2}-\d{2}/, '').trim()));
      b.append(d);
    }
  }

  // ---------- Pending ----------
  const clean = (s) => plain(s.replace(/\s*—\s*wartet auf.*$/, '').replace(/\s*\(Frage:.*$/, ''));
  async function pending(b) {
    const v = await invoke('orders');
    const ws = v.orders.filter((o) => !o.done && o.waiting != null);
    const running = v.runs.filter((r) => r.status === 'läuft');
    const finished = v.runs.filter((r) => r.status !== 'läuft').slice(-5).reverse();
    b.append(stat([ws.length, 'warten auf dich', ws.length ? 'warn' : ''], [running.length, 'laufen gerade'], [v.orders.filter((o) => !o.done).length, 'Aufträge offen']));
    if (!ws.length) b.append(el('p', 'dempty', 'Gerade wartet keine KI auf dich.'));
    for (const o of ws) {
      const c = el('article', 'dcard');
      const top = el('div', 'dctop');
      top.append(el('span', 'agent ' + o.agent, o.agent), el('span', 'dsub', 'Auftrag'));
      c.append(top, pretty(el('p', 'dorder'), clean(o.text)));
      const runs = v.runs.filter((r) => r.order === o.raw && r.log);
      if (runs.length) {
        const d = el('details', 'dhist');
        d.append(el('summary', null, 'Bisheriger Verlauf'));
        const log = runs[runs.length - 1].log.split('\n').filter((l) => l.trim()).slice(-14).join('\n');
        d.append(el('pre', 'dlog', log));
        c.append(d);
      }
      if (window.UBNext) window.UBNext.waitBox(c, o, () => again(300));
      const ta = c.querySelector('.standform input');
      if (ta) { const area = el('textarea'); area.placeholder = ta.placeholder; area.rows = 3; ta.replaceWith(area); area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) c.querySelector('.standform .btn.primary')?.click(); }); fixSend(c, o, area); }
      b.append(c);
    }
    if (running.length) {
      section(b, 'Läuft gerade', running.length);
      const l = el('div', 'dlist');
      for (const r of running) { const row = el('div', 'drow'); row.append(el('span', 'agent ' + r.agent, r.agent), pretty(el('span', 'dtx'), clean(r.order.replace(/^- \[ \] \*\*\w+\*\*:\s*/, ''))), el('span', 'dsub', 'seit ' + (r.started || '').slice(-5))); l.append(row); }
      b.append(l);
    }
    if (finished.length) {
      section(b, 'Zuletzt fertig', finished.length);
      const l = el('div', 'dlist');
      for (const r of finished) { const row = el('div', 'drow'); row.append(el('span', 'agent ' + r.agent, r.agent), pretty(el('span', 'dtx'), clean(r.order.replace(/^- \[[ xX]\] \*\*\w+\*\*:\s*/, ''))), el('span', 'dsub', r.status)); l.append(row); }
      b.append(l);
    }
  }
  // Antwort aus dem großen Feld senden (waitBox liest sonst sein eigenes input)
  function fixSend(c, o, area) {
    const ok = c.querySelector('.standform .btn.primary');
    if (!ok) return;
    const fresh = ok.cloneNode(true);
    ok.replaceWith(fresh);
    fresh.addEventListener('click', async () => {
      if (!area.value.trim()) return area.focus();
      fresh.disabled = true;
      try {
        const d = new Date(), p = (n) => String(n).padStart(2, '0');
        const started = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
        toast(await invoke('order_answer', { line: o.line, raw: o.raw, answer: area.value, started }));
        window.UBWatch?.poke?.();
        again(300);
      } catch (e) { fresh.disabled = false; toast(String(e), true); }
    });
  }

  // ---------- Projekte im Fokus ----------
  async function focus(b) {
    const all = await invoke('projects');
    let names = [];
    try { names = (JSON.parse(localStorage.getItem('ordo.vista.focus')) || []).map((x) => x.name); } catch {}
    const list = names.map((n) => all.find((p) => p.name === n)).filter(Boolean);
    if (!list.length) { b.append(el('p', 'dempty', 'Noch keine Projekte im Fokus. Wähle sie auf der Startseite mit ☆.')); return; }
    const grid = el('div', 'dgrid');
    b.append(grid);
    for (const p of list) grid.append(await projectCard(p));
  }
  async function projectCard(p) {
    const c = el('article', 'dcard dproj');
    const h = el('div', 'dctop');
    const name = el('h2', 'dlinkish', p.name);
    name.title = 'Im Hauptfenster öffnen';
    name.addEventListener('click', () => goto(p.name));
    h.append(name);
    const flow = el('span', 'dflow');
    h.append(flow);
    c.append(h);
    const s = p.stage;
    if (s && s.total) {
      const segs = el('div', 'dsegs');
      for (let k = 1; k <= s.total; k++) segs.append(el('i', k < s.cur || s.finished ? 'on' : k === s.cur ? 'cur' : ''));
      c.append(segs, el('div', 'dsub', s.finished ? 'Alle Etappen geschafft' : `Etappe ${s.cur} von ${s.total} · ${s.name}` + (s.steps_total ? ` · ${s.steps_done}/${s.steps_total} Schritte` : '')));
    } else c.append(el('div', 'dsub', 'Noch keine Roadmap'));
    const next = (p.next || '').replace(/^▶\s*(Jetzt:)?\s*/, '');
    const nx = el('div', 'dnext');
    nx.append(el('small', null, 'Nächster Schritt'), pretty(el('p', null, ''), next || 'noch offen'));
    c.append(nx);
    if (p.tasks) {
      try {
        const ts = (await invoke('tasks', { rel: p.tasks })).filter((x) => !x.done && !x.indent);
        ts.sort((a, z) => z.raw.includes('⭐') - a.raw.includes('⭐'));
        if (ts.length) {
          const l = el('div', 'dlist');
          for (const x of ts.slice(0, 5)) l.append(taskLine(p.tasks, x));
          c.append(el('small', 'dlabel', `Aufgaben · ${ts.length} offen`), l);
        }
      } catch {}
    }
    invoke('step_state', { name: p.name, roadmap: p.roadmap || null }).then((st) => {
      if (st.waiting) { flow.textContent = '❓ wartet auf dich'; flow.className = 'dflow warn'; }
      else if (st.running) { flow.textContent = '⏳ ' + st.running.agent + ' arbeitet'; flow.className = 'dflow run'; }
      else if (st.last_agent) flow.textContent = 'zuletzt: ' + st.last_agent;
    }).catch(() => {});
    return c;
  }
  function taskLine(rel, x) {
    const r = el('label', 'drow');
    const cb = el('input'); cb.type = 'checkbox';
    cb.addEventListener('change', async () => {
      cb.disabled = true;
      try { await invoke('toggle_task', { rel, line: x.line, raw: x.raw, done: true, date: today() }); r.classList.add('done'); again(700); }
      catch (e) { cb.checked = false; cb.disabled = false; toast(String(e), true); }
    });
    r.append(cb, pretty(el('span', 'dtx'), x.text));
    return r;
  }

  // ---------- Aufgaben (Projekt) ----------
  async function tasks(b, { p }) {
    if (!p?.tasks) { b.append(el('p', 'dempty', 'Dieses Projekt hat noch keine Aufgabendatei.')); return; }
    const all = await invoke('tasks', { rel: p.tasks });
    const open = all.filter((x) => !x.done), done = all.filter((x) => x.done);
    b.append(stat([open.length, 'offen'], [done.length, 'erledigt', 'good'], [all.length ? Math.round((done.length * 100) / all.length) + ' %' : '–', 'geschafft']));
    const bar = el('div', 'dtools');
    const q = el('input'); q.type = 'search'; q.placeholder = 'Suchen …';
    const f = el('form', 'dadd');
    const inp = el('input'); inp.placeholder = 'Neue Aufgabe …';
    f.append(inp, el('button', 'btn primary', '＋'));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!inp.value.trim()) return inp.focus();
      try { await invoke('new_task', { rel: p.tasks, text: inp.value.trim(), date: today() }); inp.value = ''; again(200); } catch (err) { toast(String(err), true); }
    });
    bar.append(q, f);
    b.append(bar);
    const host = el('div');
    b.append(host);
    const draw = () => {
      host.replaceChildren();
      const needle = q.value.trim().toLowerCase();
      const hit = (x) => !needle || x.text.toLowerCase().includes(needle);
      const bySec = new Map();
      for (const x of open.filter(hit)) { const s = x.section || 'Ohne Abschnitt'; if (!bySec.has(s)) bySec.set(s, []); bySec.get(s).push(x); }
      for (const [s, items] of bySec) {
        section(host, plain(s), items.length);
        const l = el('div', 'dlist');
        for (const x of items) { const r = api().taskRow(p.tasks, x); r.classList.add('drow'); if (x.indent) r.classList.add('sub'); r.querySelector('input[type=checkbox]')?.addEventListener('change', () => again(700)); l.append(r); }
        host.append(l);
      }
      if (!bySec.size) host.append(el('p', 'dempty', needle ? 'Nichts gefunden.' : 'Keine offenen Aufgaben.'));
      const dn = done.filter(hit);
      if (dn.length) {
        const d = el('details', 'ddone');
        d.append(el('summary', null, `Erledigt · ${dn.length}`));
        for (const x of dn.slice().reverse()) { const r = api().taskRow(p.tasks, x); r.classList.add('drow'); r.querySelector('input[type=checkbox]')?.addEventListener('change', () => again(700)); d.append(r); }
        host.append(d);
      }
    };
    q.addEventListener('input', draw);
    draw();
  }

  // ---------- Zusätze nach dem normalen Inhalt ----------
  async function afterNext(b, { p }) {
    if (!p?.roadmap) return;
    let r;
    try { r = await invoke('roadmap', { rel: p.roadmap }); } catch { return; }
    const ph = r.phases?.[r.current - 1];
    if (!ph || r.finished) return;
    section(b, `Etappe ${r.current} von ${r.phases.length} · ${plain(ph.name)}`, `${ph.done}/${ph.total}`);
    const l = el('div', 'dlist');
    for (const s of ph.steps) {
      const row = el('label', 'drow' + (s.done ? ' done' : ''));
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = s.done;
      cb.addEventListener('change', async () => {
        cb.disabled = true;
        try { await invoke('toggle_task', { rel: r.rel, line: s.line, raw: s.raw, done: cb.checked, date: today() }); again(400); }
        catch (e) { cb.checked = !cb.checked; cb.disabled = false; toast(String(e), true); }
      });
      row.append(cb, pretty(el('span', 'dtx'), s.text));
      const d = dueChip(s.done ? '' : s.due); if (d) row.append(d);
      l.append(row);
    }
    b.append(l);
    if (r.goal) { const g = el('div', 'dnext'); g.append(el('small', null, 'Endstand'), pretty(el('p'), r.goal)); b.append(g); }
  }
  async function afterNote(b, { i, p }) {
    if (!p || i.copy) return;
    const ta = b.querySelector('textarea');
    if (!ta) return;
    const bar = el('div', 'dtabs');
    const ed = el('button', 'on', 'Bearbeiten'), pv = el('button', null, 'Vorschau');
    bar.append(ed, pv);
    b.prepend(bar);
    const view = el('div', 'dpreview note');
    view.hidden = true;
    ta.after(view);
    pv.addEventListener('click', async () => {
      try {
        const rel = await invoke('hub_note', { name: p.name, file: 'NOTIZEN.md', tpl: '# Notizen · ' + p.name + '\n\n' });
        const n = await invoke('open_note', { rel });
        view.innerHTML = n.html;
      } catch (e) { view.textContent = String(e); }
      view.hidden = false; ta.style.display = 'none'; pv.classList.add('on'); ed.classList.remove('on');
    });
    ed.addEventListener('click', () => { view.hidden = true; ta.style.display = ''; ed.classList.add('on'); pv.classList.remove('on'); ta.focus(); });
  }

  const R = { fokustodos, pending, focus, tasks };
  const A = { next: afterNext, notepad: afterNote };
  window.OrdoDeep = {
    head,
    replaces: (t) => !!R[t],
    render: (t, body, ctx) => R[t](body, ctx),
    after: (t, body, ctx) => (A[t] ? A[t](body, ctx) : null),
  };
})();
