// Gruppenchat (Leitbild 20.12.2026, E4): mehrere KIs arbeiten gemeinsam an einem Projekt.
// Verlauf: <Hub>/Terminal/Gruppe-<Projekt>.md. Ordo schickt deine Nachricht nur an KIs, die schon laufen –
// gestartet wird nie von selbst (nur über „Im Projekt starten“).
(function () {
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const T = () => window.UBTerminal?.group;
  const toast = (m, bad) => window.UBPanels?.toast(m, bad);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const KEY = 'ordo.group';
  const hhmm = () => new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  let box = null, state = null, timer = null, owner = 'Du', vault = '';
  try { state = JSON.parse(localStorage.getItem(KEY)) || null; } catch { state = null; }
  state = state || { project: '', members: ['Claude', 'Codex'] };
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  const pending = {}; // Modern-KI → Anzahl Nachrichten vor dem Senden (Antwort danach wird übernommen)

  function parse(md) {
    const out = [];
    for (const part of md.split(/^### /m).slice(1)) {
      const nl = part.indexOf('\n');
      const head = (nl < 0 ? part : part.slice(0, nl)).trim();
      const m = /^(.+?) · (.+)$/.exec(head);
      out.push({ who: m ? m[1] : head, at: m ? m[2] : '', text: (nl < 0 ? '' : part.slice(nl + 1)).replace(/^\\### /gm, '### ').trim() });
    }
    return out;
  }

  async function refresh() {
    if (!box || !state.project) return;
    let md = '';
    try { [, md] = await invoke('group_read', { project: state.project }); } catch (e) { return; }
    const list = box.querySelector('.grlist');
    const msgs = parse(md);
    const sig = msgs.length + ':' + md.length;
    if (list.dataset.sig === sig) return;
    list.dataset.sig = sig;
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    list.replaceChildren();
    if (!msgs.length) list.append(el('p', 'grempty', 'Noch keine Nachrichten. Schreib unten, was die Gruppe tun soll.'));
    const colors = Object.fromEntries((T()?.members() || []).map((m) => [m.name, m.color]));
    for (const m of msgs) {
      const me = m.who === owner;
      const b = el('div', 'grmsg' + (me ? ' me' : ''));
      const h = el('div', 'grwho');
      const dot = el('i'); dot.style.background = colors[m.who] || 'var(--vista-sub,#888)';
      h.append(dot, el('b', null, m.who), el('span', null, m.at));
      b.append(h, el('div', 'grtext', m.text));
      list.append(b);
    }
    if (atBottom) list.scrollTop = list.scrollHeight;
  }

  // Antworten der Modern-KIs übernimmt Ordo selbst in den Verlauf
  async function collect() {
    if (!state.project) return;
    for (const [name, from] of Object.entries(pending)) {
      const mem = T()?.members().find((m) => m.name === name);
      if (!mem || mem.busy) continue;
      delete pending[name];
      const reply = T().msgs(name).slice(from).filter((x) => x.t === 'ai').map((x) => x.text).join('\n\n').trim();
      if (reply) { try { await invoke('group_append', { project: state.project, author: name, at: hhmm(), text: reply }); } catch (e) { toast(String(e), true); } }
    }
  }

  function drawMembers() {
    const row = box.querySelector('.grmembers');
    row.replaceChildren();
    for (const m of T()?.members() || []) {
      const on = state.members.includes(m.name);
      const c = el('button', 'grchip' + (on ? ' on' : ''));
      c.type = 'button'; c.dataset.act = m.act;
      const dot = el('i'); dot.style.background = m.color;
      c.append(dot, el('span', null, m.name), el('small', null, !m.started ? 'nicht gestartet' : (m.busy ? 'arbeitet' : 'bereit') + (dir() && m.where ? ' · ' + m.where : '')));
      c.title = on ? 'Aus der Gruppe nehmen' : 'In die Gruppe holen';
      c.onclick = () => { state.members = on ? state.members.filter((x) => x !== m.name) : [...state.members, m.name]; save(); drawMembers(); drawTarget(); };
      row.append(c);
      if (on && !m.started && state.project && !dir()) {
        const s = el('button', 'grstart', 'Im Projekt starten');
        s.type = 'button';
        s.title = `${m.name} im Ordner von „${state.project}“ starten (die KI liest dann TASKS.md und meldet den Stand)`;
        s.onclick = () => T().startIn(state.project, m.name);
        row.append(s);
      }
    }
  }

  const dir = () => state.project === '*';
  // Dirigent: eine Karte je KI der Gruppe – Projekt, Zustand, letzte Zeile; Klick öffnet ihr Terminal
  function drawBoard() {
    const b = box?.querySelector('.grboard');
    if (!b) return;
    b.hidden = !dir();
    if (!dir()) return;
    b.replaceChildren();
    for (const m of (T()?.members() || []).filter((x) => state.members.includes(x.name))) {
      const c = el('button', 'grcard'); c.type = 'button'; c.dataset.act = m.act;
      const h = el('div', 'grwho'); const dot = el('i'); dot.style.background = m.color;
      h.append(dot, el('b', null, m.name), el('span', null, !m.started ? 'nicht gestartet' : m.busy ? 'arbeitet' : 'bereit'));
      const last = T().last(m.name);
      c.append(h, el('div', 'grwhere', m.started ? (m.where || 'Workspace') : '–'), el('div', 'grlast', last ? (last.length > 90 ? last.slice(0, 90) + '…' : last) : ' '));
      c.title = m.name + ' öffnen';
      c.onclick = () => T().show(m.name);
      b.append(c);
    }
  }

  function drawTarget() {
    const sel = box.querySelector('.grto');
    const keep = sel.value;
    sel.replaceChildren(new Option('An alle in der Gruppe', '*'));
    for (const n of state.members) sel.add(new Option('Nur an ' + n, n));
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : '*';
  }

  async function sendNow() {
    const ta = box.querySelector('.grin');
    const text = ta.value.trim();
    if (!text) return;
    if (!state.project) { toast('Erst ein Projekt wählen.', true); return; }
    const to = box.querySelector('.grto').value;
    const targets = to === '*' ? state.members : [to];
    let rel;
    try { rel = await invoke('group_append', { project: state.project, author: owner, at: hhmm(), text }); }
    catch (e) { toast(String(e), true); return; }
    ta.value = '';
    const path = vault ? (vault.replace(/[\\/]+$/, '') + '/' + rel) : rel;
    const others = state.members.join(', ');
    const sent = [], skipped = [];
    for (const name of targets) {
      const mem = T()?.members().find((m) => m.name === name);
      const room = dir() ? `Dirigenten-Chat (mehrere KIs in eigenen Projekten: ${others}; du arbeitest in „${mem?.where || 'Workspace'}“)` : `Gruppenchat „${state.project}“ (mit ${others})`;
      const msg = mem?.modern
        ? `${room}. Nachricht von ${owner}: ${text}\n\nBisheriger Verlauf: ${path}`
        : `${room}. Nachricht von ${owner}: ${text}\n\nVerlauf: ${path}. Hänge deine Antwort am Ende dieser Datei an, beginnend mit der Zeile "### ${name} · <Uhrzeit>".`;
      const before = mem?.modern ? T().msgs(name).length : 0;
      const r = await T().send(name, msg.replace(/\n+/g, mem?.modern ? '\n' : ' '));
      if (r === 'ok') { sent.push(name); if (mem?.modern) pending[name] = before + 1; }
      else skipped.push(`${name} (${r})`);
    }
    if (sent.length) toast('Gesendet an ' + sent.join(', ') + (skipped.length ? ' · nicht: ' + skipped.join(', ') : ''));
    else toast((dir() ? 'Im Verlauf gespeichert. Keine KI läuft – starte sie in ihrem Reiter (Karte anklicken).' : 'Im Verlauf gespeichert. Keine KI läuft – starte sie mit „Im Projekt starten“.') + (skipped.length ? ' (' + skipped.join(', ') + ')' : ''), true);
    refresh();
  }

  async function open(main) {
    box = el('div', 'tdgroup');
    const head = el('div', 'grhead');
    head.append(el('strong', null, 'Gruppenchat'));
    const proj = el('select', 'grproj');
    proj.title = 'Projekt der Gruppe';
    proj.append(new Option('Projekt wählen …', ''));
    proj.append(new Option('Alle KIs – über alle Projekte', '*'));
    head.append(proj);
    const back = el('button', 'btn small', 'Zu den Terminals');
    back.onclick = () => close();
    head.append(back);
    const members = el('div', 'grmembers');
    const board = el('div', 'grboard');
    const list = el('div', 'grlist');
    const foot = el('div', 'grfoot');
    const ta = el('textarea', 'grin');
    ta.placeholder = 'Nachricht an die Gruppe (Enter = senden, Umschalt+Enter = neue Zeile)';
    ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendNow(); } };
    const to = el('select', 'grto');
    const go = el('button', 'btn small primary', 'Senden');
    go.onclick = sendNow;
    const row = el('div', 'grrow');
    row.append(to, go);
    foot.append(ta, row, el('p', 'grnote', 'Geht nur an KIs, die schon laufen. Verlauf im Vault: Hub/Terminal/Gruppe-<Projekt>.md bzw. Dirigent.md'));
    box.append(head, members, board, list, foot);
    main.append(box);
    main.classList.add('grouping');
    try { owner = (await invoke('home')).owner || 'Du'; } catch { owner = 'Du'; }
    owner = owner.replace(/[#\n\r]/g, '').slice(0, 40) || 'Du';
    try { vault = (await invoke('setup_info')).vault || ''; } catch { vault = ''; }
    try {
      const ps = await invoke('projects');
      for (const p of ps) proj.add(new Option(p.name, p.name));
    } catch {}
    proj.value = [...proj.options].some((o) => o.value === state.project) ? state.project : '';
    proj.onchange = () => { state.project = proj.value; save(); list.dataset.sig = ''; drawMembers(); drawBoard(); refresh(); };
    drawMembers(); drawTarget(); drawBoard(); refresh();
    timer = setInterval(() => { collect(); refresh(); drawBoard(); if (!box.contains(document.activeElement) || document.activeElement === ta) drawMembers(); }, 2500);
  }

  function close() {
    clearInterval(timer); timer = null;
    box?.parentElement?.classList.remove('grouping');
    box?.remove(); box = null;
  }

  window.UBGroup = { toggle: (main) => (box ? close() : open(main)), isOpen: () => !!box };
})();
