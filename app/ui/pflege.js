// Ordo – Pflege-Check (R11, Rami 21.12.2026)
// Prüft lokal, was im Vault fehlt (Liste steht in START-HERE.md, Abschnitt „9. Pflege-Check“),
// zeigt auf Start einen Hinweis. „Mit KI durchgehen“ startet erst auf Klick.
// Rhythmus: erledigt → 14 Tage, übersprungen → 3, 2, dann 1 Tag. Stand in <Hub>/Vista/Pflege.json.
(function () {
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const node = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const toast = (m, bad) => window.UBPanels?.toast(m, bad);
  const DAY = 86400000;
  let state = { next: 0, skips: 0, last: 0 };
  let found = null, foundAt = 0;

  const loaded = invoke('vista_layout_load', { scope: 'pflege' })
    .then((v) => { if (v && v.trim()) state = { ...state, ...JSON.parse(v) }; })
    .catch(() => {});
  const save = () => invoke('vista_layout_save', { scope: 'pflege', data: JSON.stringify(state) }).catch((e) => toast('Pflege-Check nicht gespeichert: ' + e, true));

  // Regeln aus START-HERE.md lesen: „- `id:` Text“ unter „## 9. Pflege-Check“
  async function rules() {
    try {
      const [src] = await invoke('note_source', { rel: 'START-HERE.md' });
      const sec = src.replace(/\r\n/g, '\n').split(/\n## /).find((x) => /^\d+\.\s*Pflege-Check/.test(x)) || '';
      const out = {};
      for (const m of sec.matchAll(/^- `([a-z]+):`\s*(.+)$/gm)) out[m[1]] = m[2].trim();
      return out;
    } catch { return {}; }
  }

  async function check() {
    if (found && Date.now() - foundAt < 10 * 60000) return found;
    const R = await rules();
    const on = (id) => !Object.keys(R).length || id in R; // ohne Liste: alles prüfen
    const [board, projects] = await Promise.all([
      invoke('board').catch(() => ({ projects: [] })),
      invoke('projects').catch(() => []),
    ]);
    await window.OrdoMeta?.ready; await window.OrdoKinds?.ready;
    const items = [];
    const active = (board.projects || []).filter((p) => p.column === 'Aktiv');
    const info = (n) => projects.find((p) => p.name === n) || {};
    const list = (id, names, text) => { if (on(id) && names.length) items.push({ id, text, names }); };
    list('status', (board.projects || []).filter((p) => !p.placed).map((p) => p.name), 'Status nur geraten');
    list('prio', active.filter((p) => !window.OrdoMeta?.prio(p.name) && !window.OrdoMeta?.areaPrio(p.name)).map((p) => p.name), 'ohne Priorität');
    list('art', active.filter((p) => window.OrdoKinds && !window.OrdoKinds.get(p.name)?.art).map((p) => p.name), 'ohne Art (dauerhaft oder Ziel)');
    list('stand', active.filter((p) => !info(p.name).stage?.goal && !window.OrdoKinds?.get(p.name)?.ziel).map((p) => p.name), 'ohne Endstand/Ziel');
    list('next', active.filter((p) => !info(p.name).next).map((p) => p.name), 'ohne nächsten Schritt');
    list('ruhe', active.filter((p) => p.last_days != null && p.last_days >= 30).map((p) => p.name), 'seit 30+ Tagen ruhig – pausieren?');
    list('widerspruch', (board.projects || []).filter((p) => p.placed && p.hint && p.hint !== p.column && ['Fertig', 'Pausiert', 'Idee'].includes(p.hint)).map((p) => p.name + ' (Text: ' + p.hint + ', Board: ' + p.column + ')'), 'Status widerspricht den Projektdateien');
    if (on('affirmationen')) {
      const home = await invoke('personal').catch(() => null);
      if (home && !home.affirmation) items.push({ id: 'affirmationen', text: 'Keine Affirmationen (Privat/AFFIRMATIONEN.md)', names: [] });
    }
    found = { items, R }; foundAt = Date.now();
    return found;
  }

  function prompt(f) {
    const lines = f.items.map((i) => '- ' + (f.R[i.id] || i.text) + (i.names.length ? '\n  Betrifft: ' + i.names.join(', ') : ''));
    return 'Pflege-Check laut START-HERE.md, Abschnitt 9. Diese Punkte fehlen gerade:\n' + lines.join('\n') +
      '\nGeh sie bitte einzeln mit mir durch. Frag nach, statt zu raten, und trag nur ein, was ich bestätige.';
  }

  async function done() {
    state = { next: Date.now() + 14 * DAY, skips: 0, last: Date.now() };
    await save();
  }
  async function skip() {
    state.skips = (state.skips || 0) + 1;
    state.next = Date.now() + Math.max(1, 4 - state.skips) * DAY; // 3, 2, dann täglich
    await save();
  }

  async function mount() {
    const left = document.querySelector('#note .today .tleft');
    if (!left || left.querySelector('.pflege') || left.dataset.pflege) return;
    left.dataset.pflege = '1';
    await loaded;
    if (Date.now() < (state.next || 0)) return;
    const f = await check();
    if (!f.items.length) { await done(); return; }
    if (!left.isConnected) return;
    const box = node('div', 'pflege');
    const n = f.items.length;
    const head = node('div', 'pfhead');
    head.append(node('b', null, 'Pflege-Check'), node('span', 'muted', n + (n === 1 ? ' Thema ist' : ' Themen sind') + ' offen'));
    const det = node('details', 'pflist');
    det.append(node('summary', null, 'Was fehlt?'));
    for (const i of f.items) {
      const li = node('div', 'pfitem');
      li.append(node('span', null, i.text + (i.names.length > 1 ? ' (' + i.names.length + ')' : '')), node('span', 'muted', i.names.length ? ' · ' + i.names.slice(0, 6).join(', ') + (i.names.length > 6 ? ' …' : '') : ''));
      det.append(li);
    }
    const go = node('button', 'vb solid', 'Mit KI durchgehen');
    go.onclick = async () => {
      try { await navigator.clipboard.writeText(prompt(f)); } catch { /* ohne Zwischenablage */ }
      const kis = window.UBTerminal?.kis() || [];
      if (window.UBTerminal) window.UBTerminal.open(kis.includes('Claude') ? 'Claude' : kis[0]);
      toast('Auftrag kopiert – im Terminal mit Strg+V einfügen');
      await done(); box.remove();
    };
    const later = node('button', 'vb', 'Später');
    later.onclick = async () => { await skip(); box.remove(); };
    const row = node('div', 'pfrow'); row.append(go, later);
    box.append(head, det, row);
    left.prepend(box);
  }
  new MutationObserver(() => { if (document.querySelector('#note .today .tleft:not([data-pflege])')) mount(); })
    .observe(document.getElementById('note'), { childList: true, subtree: true });

  window.OrdoPflege = { check, state: () => state, reset: async () => { state = { next: 0, skips: 0, last: 0 }; found = null; await save(); } };
})();
