// Ordo – Leiste wächst mit (Loop 3 F3): Einsteiger sehen zuerst Start, Projekte, Todos, Ideen, Notizen,
// Aussehen, Hell/Dunkel und Einstellungen. KI + Terminal erscheinen, sobald eine KI installiert ist oder es Aufträge gibt,
// Zusammenhänge ab etwa 10 eigenen Notizen, Handy nur über „Mehr anzeigen“. Wer schon viel nutzt, sieht sofort alles.
(function () {
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const ALL = 'ordo.rail.all';
  const GATED = {
    ki: ['.panelBtn[data-panel="orders"]', '#termBtn'],
    graph: ['#graphBtn'],
    mobil: ['#mobilBtn'],
  };
  const countNotes = (t) => (Array.isArray(t) ? t : t?.children || []).reduce((n, x) => n + (x.dir ? countNotes(x.children) : /\.md$/i.test(x.name || '') ? 1 : 0), 0);

  function apply(open) {
    const all = localStorage.getItem(ALL) === '1';
    for (const [k, sels] of Object.entries(GATED)) {
      for (const s of sels) document.querySelector(s)?.classList.toggle('railGated', !all && !open[k]);
    }
    const more = document.getElementById('railMore');
    const hidden = Object.entries(GATED).some(([k]) => !all && !open[k]);
    if (more) more.hidden = !hidden;
  }

  async function check() {
    if (localStorage.getItem(ALL) === '1') return apply({});
    const [ki, orders, tree, projects] = await Promise.all([
      invoke('ki_installed').catch(() => ({})),
      invoke('orders').catch(() => ({ orders: [] })),
      invoke('tree').catch(() => []),
      invoke('projects').catch(() => []),
    ]);
    const notes = countNotes(tree);
    // Schon eingerichtete Arbeitsplätze (viele Projekte/Aufträge): alles zeigen und merken
    if ((projects || []).length >= 4 || (orders?.orders || []).length >= 3 || notes >= 60) { localStorage.setItem(ALL, '1'); return apply({}); }
    apply({ ki: Object.values(ki || {}).some(Boolean) || (orders?.orders || []).length > 0, graph: notes >= 20 /* Vorlage hat 10 Notizen */, mobil: false });
  }

  function addMore() {
    const rail = document.getElementById('rail');
    if (!rail || document.getElementById('railMore')) return;
    const b = document.createElement('button');
    b.id = 'railMore'; b.className = 'rl'; b.type = 'button'; b.hidden = true;
    b.title = 'Alle Bereiche zeigen: KI, Terminal, Zusammenhänge, Handy';
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>Mehr anzeigen</span>';
    b.addEventListener('click', () => { localStorage.setItem(ALL, '1'); apply({}); });
    const anchor = document.getElementById('designBtn');
    anchor ? rail.insertBefore(b, anchor) : rail.append(b);
  }

  window.OrdoRail = { check, apply, showAll(on = true) { if (on) localStorage.setItem(ALL, '1'); else localStorage.removeItem(ALL); check(); }, isAll: () => localStorage.getItem(ALL) === '1' };
  const start = () => { addMore(); check(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  setInterval(check, 60000);
  window.addEventListener('focus', check);
})();
