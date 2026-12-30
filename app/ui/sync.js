// Ordo – W38 Sync-Symbol (Rami 22.12.): dreht sich beim Sync, leuchtet wenn etwas nicht gesichert ist,
// neutral wenn alles auf GitHub ist. Klick startet das Auto-Sync-Skript des Vaults sofort.
(function () {
  const b = document.getElementById('syncBtn');
  if (!b || window.__ordoBlock || location.hash.startsWith('#block=')) { b?.remove(); return; }
  const { invoke } = window.__TAURI__.core;
  const toast = (t, bad) => window.UBPanels?.toast?.(t, bad);
  let busy = false;
  const ago = (s) => {
    if (!s) return 'noch nie';
    const m = Math.round((Date.now() / 1000 - s) / 60);
    return m < 2 ? 'gerade eben' : m < 90 ? `vor ${m} Min` : `vor ${Math.round(m / 60)} Std`;
  };
  const open = (s) => {
    const p = [];
    if (s.changed) p.push(`${s.changed} ${s.changed === 1 ? 'Datei' : 'Dateien'} nicht gesichert`);
    if (s.ahead) p.push(`${s.ahead} noch nicht hochgeladen`);
    if (s.behind) p.push(`${s.behind} neu auf GitHub (z. B. vom Handy)`);
    return p;
  };
  let told = '';
  function paint(s) {
    const p = open(s), bad = s.problems || [];
    b.classList.toggle('dirty', p.length > 0);
    // Meldung des Auto-Sync (früher Telegram): rotes Symbol, bis es behoben ist, dazu einmal ein Hinweis
    b.classList.toggle('bad', bad.length > 0);
    const msg = bad.join(' · ');
    if (msg && msg !== told) toast('Backup-Problem: ' + msg, true);
    told = msg;
    if (msg && !busy) { b.title = 'Backup-Problem: ' + msg; return; }
    b.title = busy ? 'Synchronisiert …' : `Sync ${ago(s.last)}` + (p.length ? ' · ' + p.join(' · ') + ' · Klicken zum Synchronisieren' : ' · alles aktuell');
  }
  async function refresh(fetch) {
    if (busy) return;
    try { paint(await invoke('sync_status', { fetch: !!fetch })); } catch (_) { /* kein Git: Symbol bleibt neutral */ }
  }
  b.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    b.classList.add('spin');
    b.title = 'Synchronisiert …';
    try {
      const s = await invoke('sync_now');
      busy = false;
      paint(s);
      const p = open(s);
      if (!s.problems?.length) toast(p.length ? 'Sync fertig, offen: ' + p.join(', ') : 'Synchronisiert', p.length > 0);
    } catch (e) {
      busy = false;
      toast(String(e), true);
      refresh(false);
    } finally {
      b.classList.remove('spin');
    }
  });
  refresh(true);
  setInterval(() => refresh(false), 30000);
  window.addEventListener('focus', () => refresh(false));
  window.OrdoSync = { refresh };
})();
