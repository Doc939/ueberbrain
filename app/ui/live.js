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
  const orig = core.invoke.bind(core);
  const ping = () => { try { localStorage.setItem(KEY, String(Date.now()) + ':' + Math.random().toString(36).slice(2, 6)); } catch {} };
  try {
    core.invoke = async (cmd, args, opts) => {
      const r = await orig(cmd, args, opts);
      if (WRITE.test(cmd)) ping();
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

  window.OrdoLive = { ping, refresh: () => refresh(true), last: () => last };
})();
