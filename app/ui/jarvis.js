// Überbrain – Jarvis-Baustein: die gemeinsamen Jarvis-Befehle als eine Zeile in der Zentrale.
// „Merk dir …“, „Stand [Projekt]“, „Check-up“, „Inbox“, „Session-Ende …“, „Auftrag für Codex: …“ –
// alles andere geht als Frage an Gemini (nur lesen). Zustand liegt hier, damit Neuzeichnen nichts verliert.
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const api = () => window.UBPanels.api;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (label, fn, cls = '') => { const b = el('button', 'btn ' + cls, label); b.addEventListener('click', fn); return b; };
  const squash = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]/gu, '');
  const dm = (iso) => iso ? iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' : '';

  // Zustand über Neuzeichnen hinweg
  const J = { view: '', log: [], busy: '', inbox: null, rows: [], sync: null, ran: false, session: { name: '', text: '' } };
  let ctx = null; // { D, item, refresh, greet }

  function redraw() {
    const sec = document.querySelector(`.w[data-id="${ctx?.item.id}"]`);
    if (!sec) return;
    const body = sec.querySelector('.wb');
    body.innerHTML = '';
    draw(body);
  }
  async function work(label, fn) {
    J.busy = label;
    redraw();
    try { await fn(); } catch (e) { api().toast(String(e), true); }
    J.busy = '';
    redraw();
  }

  // ---------- Befehle ----------
  const AG = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini' };
  const CMDS = [
    [/^(?:merk dir|merke|notier(?:e)?|speicher(?:e)?)\b[:,]?\s*(.+)$/i, (m) => remember(m[1])],
    [/^(?:daily\s*)?check[\s-]?up\b|^daily check\b|^übersicht$/i, () => checkup(true)],
    [/^(?:wie ist der )?stand\b(?:\s+(?:von|bei|projekt))?[:\s]*(.*?)\??$/i, (m) => stand(m[1])],
    [/^inbox(?:\s+verarbeiten)?$|^sortier/i, () => showInbox()],
    [/^session[\s-]?ende\b[:,]?\s*(.*)$/i, (m) => { J.view = 'session'; J.session.text = m[1] || J.session.text; redraw(); }],
    [/^auftrag\s+(?:für|an)\s+(claude|codex|gemini)\b[:,]?\s*(.+)$/i, (m) => order(AG[m[1].toLowerCase()], m[2])],
  ];
  function run(text) {
    text = text.trim();
    if (!text || J.busy) return;
    for (const [re, fn] of CMDS) { const m = text.match(re); if (m) return fn(m); }
    ask(text);
  }

  const remember = (t) => work('merke …', async () => {
    await invoke('capture', { text: t, date: api().shortDate() });
    say('Merk dir', `In der Inbox: „${t}“ – später mit „Inbox“ einsortieren.`);
    ctx.refresh();
  });
  const order = (agent, t) => work('lege Auftrag an …', async () => {
    await invoke('add_order', { agent, text: t, date: api().shortDate() });
    say(`Auftrag für ${agent}`, `Angelegt: „${t}“` + (agent === 'Claude' ? '' : ' · starten unter Aufträge'));
    ctx.refresh();
  });
  const ask = (q) => work('Jarvis denkt nach …', async () => {
    J.view = 'answer';
    const a = await invoke('jarvis_ask', { question: q });
    say(q, a);
  });
  function say(q, a) {
    J.log.unshift({ q, a, at: new Date().toTimeString().slice(0, 5) });
    J.log.length = Math.min(J.log.length, 5);
    J.view = 'answer';
  }
  function checkup(manual) {
    J.ran = true;
    return work('Check-up läuft …', async () => {
      const r = await invoke('checkup');
      J.sync = r.sync;
      if (manual) api().toast(r.msg);
      ctx.refresh();
    });
  }
  function stand(name) {
    name = (name || '').trim();
    if (!name) { J.view = 'stand'; return redraw(); }
    const q = squash(name);
    const p = ctx.D.projects.find((x) => squash(x.name) === q) || ctx.D.projects.find((x) => squash(x.name).includes(q) || q.includes(squash(x.name)));
    if (p) return api().showProject(p.name); // Projektseite mit Wiedereinstieg-Bericht
    ask(`Wie ist der Stand von ${name}?`);
  }
  async function showInbox() {
    J.view = 'inbox';
    await work('lese Inbox …', async () => {
      J.inbox = await invoke('inbox');
      J.rows = J.inbox.items.map((it) => ({ raw: it.raw, text: it.text, date: it.date, kind: 'lassen', target: '' }));
    });
  }

  // ---------- Zeichnen ----------
  function render(b, c) {
    ctx = c;
    // Beim Start den Check-up frisch erzeugen (wie früher der Bot morgens)
    if (!J.ran) setTimeout(() => checkup(false), 300); // einmal je Programmstart: Check-up frisch + Sync-Stand
    draw(b);
  }

  function draw(b) {
    const c = ctx.D.c, today = api().today();
    const box = el('div', 'jv');
    // Kopf: Gruß, Datum, Status
    const top = el('div', 'jvtop');
    const g = el('div', 'jvgreet');
    g.append(document.createTextNode(ctx.greet + ', '), el('em', null, ctx.D.home.owner), document.createTextNode('.'));
    top.append(g, el('span', 'jvdate', new Date().toLocaleDateString(window.UBLang?.lang === 'en' ? 'en-US' : 'de-DE', { weekday: 'long', day: 'numeric', month: 'long' })), el('span', 'spacer'));
    const pill = (text, cls, fn, title) => { const x = el(fn ? 'button' : 'span', 'jvpill ' + cls, text); if (fn) x.addEventListener('click', fn); if (title) x.title = title; top.append(x); };
    const overdue = (c.important || []).filter((t) => t.due && t.due < today).length;
    if (overdue) pill(`${overdue} überfällig`, 'bad');
    const n = ctx.D.home.inbox;
    if (n) pill(`${n} in der Inbox`, 'warn', showInbox, 'Inbox einsortieren');
    const warn = (c.warnings || []).length;
    if (warn) pill(`${warn} Hinweise`, '', () => { J.view = 'warn'; redraw(); }, 'Hinweise vom Tages-Check');
    top.append(syncInfo());
    box.append(top);

    // Befehlszeile
    const line = el('div', 'jvline');
    const inp = el('input');
    inp.placeholder = 'Frag Jarvis … oder: Merk dir … · Stand Knowzy · Inbox · Session-Ende · Auftrag für Codex: …';
    inp.disabled = !!J.busy;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = inp.value; inp.value = ''; run(v); } });
    line.append(el('span', 'jvp', '›'), inp);
    if (J.busy) line.append(el('span', 'jvbusy', J.busy));
    box.append(line);

    // Schnellknöpfe + Affirmation
    const chips = el('div', 'jvchips');
    const chip = (label, fn, on) => { const x = el('button', 'jvchip' + (on ? ' on' : ''), label); x.addEventListener('click', fn); chips.append(x); };
    const toggle = (v, fn) => () => { if (J.view === v) { J.view = ''; redraw(); } else fn(); };
    chip('Stand', toggle('stand', () => { J.view = 'stand'; redraw(); }), J.view === 'stand');
    chip('Inbox', toggle('inbox', showInbox), J.view === 'inbox');
    chip('Session-Ende', toggle('session', () => { J.view = 'session'; redraw(); }), J.view === 'session');
    if (J.log.length) chip('Antworten', toggle('answer', () => { J.view = 'answer'; redraw(); }), J.view === 'answer');
    chip('Merk dir …', () => { const q = document.getElementById('q'); q.value = 'Merk dir: '; q.focus(); }); // Phase 17: Eingabe oben in der Befehlszeile
    if (c.affirmation) chips.append(el('span', 'spacer'), el('span', 'jvaff', '„' + c.affirmation + '“'));
    box.append(chips);

    const views = { stand: standView, inbox: inboxView, session: sessionView, answer: answerView, warn: warnView };
    if (views[J.view]) {
      const out = el('div', 'jvout');
      const x = el('button', 'jvclose', '×');
      x.title = 'Schließen';
      x.addEventListener('click', () => { J.view = ''; redraw(); });
      out.append(x);
      views[J.view](out);
      box.append(out);
    }
    b.append(box);
  }

  function syncInfo() {
    const c = ctx.D.c;
    const s = el('span', 'jvsync');
    const parts = [];
    if (c.displayTime) parts.push('Check-up ' + c.displayTime.replace(/(\d\d\.\d\d\.)\d{4},/, '$1'));
    if (J.sync?.last) {
      const min = Math.round((Date.now() / 1000 - J.sync.last) / 60);
      parts.push('Sync ' + (min < 2 ? 'gerade' : min < 90 ? `vor ${min} Min` : `vor ${Math.round(min / 60)} Std`) + (J.sync.changed ? ` · ${J.sync.changed} offen` : ''));
      s.title = 'Auto-Sync bringt den Stand aufs Handy (Command-Center). „offen“ = Dateien, die noch nicht synchronisiert sind.';
      if (min > 180) s.classList.add('warn');
    }
    s.textContent = parts.join(' · ');
    const r = el('button', 'jvchip', '↻');
    r.title = 'Check-up neu erzeugen';
    r.addEventListener('click', () => checkup(true));
    const w = el('span', 'jvsyncw');
    w.append(s, r);
    return w;
  }

  function warnView(out) {
    out.append(el('div', 'rlabel', 'Hinweise vom Tages-Check'));
    for (const w of ctx.D.c.warnings || []) out.append(el('div', 'small muted', w));
  }

  function standView(out) {
    let ps = (ctx.D.c.projects || []).slice().sort((a, b) => b.active - a.active);
    // Ohne Tages-Check: Stand direkt aus den Projekten (TASKS.md)
    if (!ps.length) ps = (ctx.D.projects || []).map((p) => ({ name: p.name, active: p.open > 0, status: p.open + p.done ? `${p.done}/${p.open + p.done} erledigt` : '', next: (p.next || '').replace(/^▶\s*(Jetzt:\s*)?/, '').replace(/\[\[(?:[^\]|]*\/)?([^\]|]+)(?:\|[^\]]*)?\]\]/g, '$1') }));
    out.append(el('div', 'rlabel', 'Stand aller Projekte · Klick öffnet den Wiedereinstieg-Bericht'));
    const g = el('div', 'jvstand');
    for (const p of ps) {
      const r = el('a', 'jvst' + (p.active ? ' on' : ''));
      r.append(el('b', null, p.name), el('span', 'small', p.status || ''), el('span', 'small muted', p.next ? '▶ ' + p.next : ''));
      r.addEventListener('click', () => stand(p.name));
      g.append(r);
    }
    if (!ps.length) g.append(el('p', 'muted', 'Noch keine Projekte.'));
    out.append(g);
  }

  function answerView(out) {
    if (!J.log.length) { out.append(el('p', 'muted', 'Frag einfach: „Was steht heute an?“, „Was ist bei Knowzy offen?“, „Welche Idee passt zu Trading?“')); return; }
    for (const [i, x] of J.log.entries()) {
      const d = el('div', 'jvqa' + (i ? ' old' : ''));
      d.append(el('div', 'jvq', `${x.at} · ${x.q}`), el('div', 'jva', x.a));
      out.append(d);
    }
  }

  // Inbox verarbeiten: je Eintrag Ziel wählen, KI schlägt vor, ✓ übernimmt
  const KINDS = [['lassen', 'lassen'], ['todo', 'Todo'], ['idee', 'Idee'], ['projekt', 'Projekt'], ['weg', 'löschen']];
  function inboxView(out) {
    const v = J.inbox;
    if (!v) { out.append(el('p', 'muted', 'Lese Inbox …')); return; }
    const head = el('div', 'jvihead');
    head.append(el('span', 'rlabel', v.items.length ? `${v.items.length} unsortierte Einträge` : 'Inbox ist leer 🎉'), el('span', 'spacer'));
    if (v.items.length) {
      const sug = btn('✨ KI-Vorschlag', () => work('Gemini sortiert vor …', async () => {
        const tips = await invoke('inbox_suggest');
        for (const t of tips) { const r = J.rows[t.nr - 1]; if (r) Object.assign(r, { kind: t.art, target: t.ziel, text: t.text }); }
      }));
      const all = btn('Alle übernehmen', () => work('sortiere ein …', async () => {
        let n = 0;
        for (const r of J.rows.filter((x) => x.kind !== 'lassen')) { await move(r); n++; }
        api().toast(n ? `${n} Einträge einsortiert` : 'Nichts gewählt');
      }), 'primary');
      head.append(sug, all);
    }
    out.append(head);
    for (const r of J.rows) out.append(inboxRow(r, v));
  }
  const targetsOf = (kind, v) => kind === 'todo' ? v.todo : kind === 'idee' ? v.ideas : kind === 'projekt' ? v.projects : [];
  function inboxRow(r, v) {
    const row = el('div', 'jvirow');
    const date = el('span', 'rdue', r.date || '');
    const tx = el('input');
    tx.value = r.text;
    tx.addEventListener('input', () => { r.text = tx.value; });
    const kind = el('select');
    for (const [k, l] of KINDS) { const o = el('option', null, l); o.value = k; kind.append(o); }
    kind.value = r.kind;
    const tgt = el('select');
    const fill = () => {
      tgt.innerHTML = '';
      const list = targetsOf(r.kind, v);
      tgt.hidden = !list.length;
      for (const t of list) { const o = el('option', null, t); o.value = t; tgt.append(o); }
      if (list.length && !list.includes(r.target)) r.target = list[0];
      tgt.value = r.target;
    };
    kind.addEventListener('change', () => { r.kind = kind.value; fill(); });
    tgt.addEventListener('change', () => { r.target = tgt.value; });
    fill();
    const ok = btn('✓', () => { if (r.kind === 'lassen') return; work('sortiere ein …', () => move(r)); });
    ok.title = 'Einsortieren';
    row.append(date, tx, kind, tgt, ok);
    return row;
  }
  async function move(r) {
    const w = await invoke('inbox_move', { raw: r.raw, kind: r.kind, target: r.target || '', text: r.text, date: api().shortDate() });
    J.rows = J.rows.filter((x) => x !== r);
    if (J.inbox) J.inbox.items = J.inbox.items.filter((x) => x.raw !== r.raw);
    api().toast(w);
    ctx.refresh();
  }

  // Session-Ende: Stand festhalten (STAND.md) + CHANGE-LOG-Zeile
  function sessionView(out) {
    const names = ctx.D.projects.map((p) => p.name);
    if (!J.session.name) {
      const v = (() => { try { return JSON.parse(localStorage.getItem('ub.visits')) || {}; } catch (_) { return {}; } })();
      J.session.name = names.slice().sort((a, b) => (v[b] || '').localeCompare(v[a] || ''))[0] || '';
    }
    out.append(el('div', 'rlabel', 'Session-Ende · kurz festhalten, wo du stehst (Aktueller Stand + CHANGE-LOG)'));
    const f = el('div', 'jvsess');
    const sel = el('select');
    for (const nm of names) { const o = el('option', null, nm); o.value = nm; sel.append(o); }
    sel.value = J.session.name;
    sel.addEventListener('change', () => { J.session.name = sel.value; });
    const tx = el('input');
    tx.placeholder = 'Was ist fertig, was kommt als Nächstes?';
    tx.value = J.session.text;
    tx.addEventListener('input', () => { J.session.text = tx.value; });
    const go = () => {
      if (!tx.value.trim()) return tx.focus();
      work('halte fest …', async () => {
        const r = await invoke('session_end', { name: J.session.name, date: api().today(), text: J.session.text });
        api().toast(r);
        say('Session-Ende ' + J.session.name, r + ': „' + J.session.text + '“');
        J.session.text = '';
        ctx.refresh();
      });
    };
    tx.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    f.append(sel, tx, btn('Festhalten', go, 'primary'));
    out.append(f);
  }

  window.UBJarvis = { render, run };
  // Befehlszeile oben (Phase 17): Text an Jarvis – Antwort erscheint in der Zentrale
  window.UBJarvisRun = async (text) => {
    if (!window.UBPanels.api.isActive('home') || !ctx) await window.UBHome.show();
    setTimeout(() => { run(text); document.getElementById('view').scrollTop = 0; }, 80);
  };
})();
