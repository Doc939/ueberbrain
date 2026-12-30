// Ordo – W34 (Rami 22.12.): alle Fenster bleiben aktuell.
// Jede schreibende Aktion meldet sich über localStorage („storage“-Ereignis erreicht die anderen Fenster);
// Baustein-Fenster laden dann neu, ebenso beim Anklicken und sicherheitshalber alle 30 s.
// Muss vor allen anderen Skripten laufen, damit die Module das umhüllte invoke übernehmen.
(function () {
  const core = window.__TAURI__?.core;
  if (!core) return;
  // Fix 22.12. (Rami: weißes Fenster beim Start): Fenster startet unsichtbar, erscheint nach dem ersten Bild
  const reveal = () => requestAnimationFrame(() => requestAnimationFrame(() => { try { window.__TAURI__?.window?.getCurrentWindow?.().show(); } catch {} }));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reveal, { once: true }); else reveal();
  const KEY = 'ordo.live';
  const WRITE = /^(toggle_task|star_task|new_task|new_idea|new_project|idea_to_project|idea_for|sort_queue|add_order|set_order|run_order|capture|mindmap_save|mindmap_to_project|board_save|stand_add|inbox_move|step_done|step_continue|order_answer|hub_save|hub_note|vista_layout_save|note_save|roadmap_create|chat_turn|project_archive|project_restore)$/;
  let lastWrite = 0;
  const orig = core.invoke.bind(core);
  const ping = () => { try { localStorage.setItem(KEY, String(Date.now()) + ':' + Math.random().toString(36).slice(2, 6)); } catch {} };
  try {
    core.invoke = async (cmd, args, opts) => {
      const r = await orig(cmd, args, opts);
      if (WRITE.test(cmd)) { lastWrite = Date.now(); ping(); }
      return r;
    };
  } catch {}

  const solo = () => !!window.__ordoBlock || location.hash.startsWith('#block=');
  let last = Date.now(), waiting = false;
  const typing = () => {
    const a = document.activeElement;
    return !!a && (a.matches?.('input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=""], [contenteditable=true]') || !!document.querySelector('dialog[open]'));
  };
  function refresh(force) {
    if (!force && typing()) { waiting = true; return; }
    waiting = false;
    last = Date.now();
    const v = document.getElementById('view'), top = v?.scrollTop || 0;
    try { window.UBNav?.refresh?.(); } catch (e) { console.error(e); }
    if (v && top) setTimeout(() => { v.scrollTop = top; }, 350);
    document.dispatchEvent(new CustomEvent('ordo-live'));
  }
  // anderes Fenster hat etwas geändert
  addEventListener('storage', (e) => {
    // Baustein-Fenster bittet das Hauptfenster, ein Projekt zu öffnen
    if (e.key === 'ordo.goto' && !solo() && e.newValue) {
      try {
        const { name } = JSON.parse(e.newValue);
        window.UBPanels?.api?.showProject(name);
        const w = window.__TAURI__?.window?.getCurrentWindow?.();
        w?.unminimize?.(); w?.setFocus?.();
      } catch {}
      return;
    }
    if (e.key !== KEY) return;
    if (solo() || !document.hasFocus()) refresh(false);
  });
  addEventListener('focus', () => { if (waiting || (solo() && Date.now() - last > 5000)) refresh(false); });
  document.addEventListener('focusout', () => { if (waiting) setTimeout(() => { if (waiting && !typing()) refresh(false); }, 400); });
  setInterval(() => { if (solo() && document.visibilityState === 'visible' && Date.now() - last > 29000) refresh(false); }, 5000);

  // ---------- Änderungen von außen (KI, Handy-Sync, Editor): „vault-changed“ aus watch.rs ----------
  // Erneuert nur, was die offene Ansicht betrifft, und nie, während du dort tippst, markierst oder etwas offen hast.
  const changed = new Set();
  let everything = false, timer = 0, down = false;
  const under = (p, dir) => p === dir || p.startsWith(dir + '/');
  /** Betrifft einer der Pfade die Ansicht `key`? */
  function affects(key, paths, P) {
    const [kind, ...r] = key.split(':'), name = r.join(':');
    const tasks = (p) => under(p, P.projects) && /\/(TASKS|STATUS|Current-Status|STAND|README|Overview)\.md$/.test(p);
    const test = {
      home: () => true,
      todos: (p) => p === P.todo || tasks(p),
      ideas: (p) => p === P.ideas,
      orders: (p) => p === P.hub + '/AUFTRAEGE.md',
      projects: (p) => under(p, P.projects) || under(p, P.hub) || /(^|\/)Projekt-[^/]+\.md$/.test(p),
      project: (p) => under(p, P.projects + '/' + name) || under(p, P.hub + '/Vista') || p === P.hub + '/PROJEKT-BOARD.md' || p.endsWith('/Projekt-' + name + '.md') || p === 'CHANGE-LOG.md',
      roadmap: (p) => p.endsWith('/Projekt-' + name + '.md'),
      goal: (p) => p === name,
      note: (p) => p === name,
      archive: (p) => under(p, 'Archive'),
    }[kind];
    return !!test && paths.some(test);
  }
  // vom Check-up erzeugte Dateien: die Quellen haben sich schon gemeldet, sonst drehte sich das im Kreis
  const generated = (p, P) => under(p, P.hub + '/Projektlisten') || new RegExp('^' + P.hub + '/(UEBERSICHT|DAILY-CHECKUP|PROJEKT-CHECKLISTEN|TODOS-NACH-DRINGLICHKEIT)\\.').test(p);
  function blocked() {
    const v = document.getElementById('view');
    if (down || document.querySelector('dialog[open], .editing, .vEdit')) return true;
    const s = getSelection();
    if (s && !s.isCollapsed && v?.contains(s.anchorNode)) return true;
    const a = document.activeElement;
    if (a && v?.contains(a) && !a.closest('.xterm, .embedded') && a.matches('input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=""], [contenteditable=true]')) return true;
    // angefangener Text (auch ohne Cursor im Feld) darf nicht verloren gehen
    return [...(v?.querySelectorAll('textarea, input:not([type]), input[type=text], input[type=search]') || [])].some((e) => !e.closest('.xterm, .embedded') && e.value !== e.defaultValue);
  }
  async function flush() {
    clearTimeout(timer);
    if (!changed.size && !everything) return;
    if (Date.now() - lastWrite < 2500 || Date.now() - last < 1500 || blocked()) { timer = setTimeout(flush, 1000); return; }
    const P = window.UBPath || {}, paths = [...changed], all = everything, nav = window.UBNav, api = window.UBPanels?.api;
    changed.clear(); everything = false;
    if (solo()) { refresh(false); return; }
    const key = nav?.key?.() || '';
    if (all ? !/^(home|todos|ideas|orders|projects|project:|roadmap:|goal:|note:|archive)/.test(key) : !affects(key, paths, P)) return;
    if (key === 'home') { last = Date.now(); window.UBHome?.poll?.(); return; } // zeichnet nur bei echter Änderung
    if (key === 'orders') { last = Date.now(); api?.pollOrders?.(); return; }
    if (/^project/.test(key)) { try { api?.setProjects(await orig('projects')); } catch { return; } }
    // inzwischen weitergeklickt oder angefangen zu tippen?
    if (nav.key() !== key) return;
    if (blocked()) { paths.forEach((p) => changed.add(p)); everything = all; timer = setTimeout(flush, 1000); return; }
    refresh(true);
  }
  addEventListener('pointerdown', () => { down = true; }, true);
  for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => { down = false; }, true);
  window.__TAURI__?.event?.listen('vault-changed', (e) => {
    const P = window.UBPath || {}, list = e.payload || [];
    if (!list.length) everything = true;
    for (const p of list) {
      if (p === P.hub + '/SYNC-PROBLEM.json') window.OrdoSync?.refresh?.(false);
      if (!generated(p, P)) changed.add(p);
    }
    clearTimeout(timer);
    timer = setTimeout(flush, 150);
  });

  window.OrdoLive = { ping, refresh: () => refresh(true), last: () => last };
})();
