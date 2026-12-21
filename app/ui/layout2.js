// Phase 17 (Test): Helfer für das neue Gerüst – saubere Texte, Zähler in der Leiste, Mini-Verbrauch oben
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };


  // ---------- Zähler in der linken Leiste ----------
  const setCnt = (id, n, title) => { const b = $(id); if (!b) return; b.textContent = n ? String(n) : ''; if (title) b.title = title; };
  async function counts() {
    const P = window.UBPath || {};
    const [tasks, ideas, projects, orders] = await Promise.all([
      invoke('tasks', { rel: P.todo }).catch(() => null),
      invoke('ideas').catch(() => null),
      invoke('projects').catch(() => null),
      invoke('orders').catch(() => null),
    ]);
    if (tasks) setCnt('cntTodos', tasks.filter((t) => !t.done).length, 'offene Todos');
    if (ideas) setCnt('cntIdeas', ideas.filter((i) => !i.project).length, 'Ideen ohne Projekt');
    if (projects) setCnt('cntProjects', projects.length, 'Projekte');
    if (orders) {
      const wait = orders.orders.filter((o) => !o.done && o.waiting != null).length
        + orders.runs.filter((r) => String(r.status).startsWith('wartet auf dich')).length;
      setCnt('cntKI', wait, wait ? `${wait} warten auf dich` : '');
    }
  }
  setTimeout(counts, 1500);
  setInterval(counts, 60000);

  // ---------- Mini-Verbrauch oben rechts ----------
  function mini() {
    const box = $('umini');
    const T = window.UBTerminal?.usage;
    if (!box || !T) return;
    box.innerHTML = '';
    const COL = { Claude: '#d27e99', Codex: '#98bb6c', Gemini: '#7e9cd8' };
    for (const name of ['Claude', 'Codex']) {
      const x = T.limits(name).find((l) => /5|Std|Session/i.test(l.label)) || T.limits(name)[0];
      if (!x) continue;
      const m = el('span', 'um' + (x.used >= 90 ? ' warn' : ''));
      const dot = el('i');
      dot.style.background = COL[name];
      const bar = el('span', 'tsbar');
      const fill = el('i');
      fill.style.width = Math.min(100, x.used) + '%';
      if (x.used >= 90) fill.className = 'hi'; else if (x.used >= 70) fill.className = 'mid';
      bar.append(fill);
      m.append(dot, el('b', null, name), bar, el('span', null, x.used + ' %'));
      m.title = `${name}: ${x.used} % deines Abo-Kontingents verbraucht (${x.label}) · Klick: Details`;
      box.append(m);
    }
    const g = T.gemini();
    if (g) {
      const m = el('span', 'um');
      const dot = el('i');
      dot.style.background = COL.Gemini;
      m.append(dot, el('b', null, 'Gemini'), el('span', null, g));
      m.title = 'Gemini: ' + g + ' · Klick: Details';
      box.append(m);
    }
  }
  window.UBMini = mini;
  $('umini')?.addEventListener('click', () => document.querySelector('.panelBtn[data-panel="orders"]')?.click());
  setTimeout(mini, 500);

  // ---------- Kleinkram ----------
  $('designBtn')?.addEventListener('click', () => window.UBHome?.design());
  // Sprache: jetzt unter Einstellungen (ordo.js)
  document.querySelector('#rail .brand')?.addEventListener('click', () => window.UBHome?.show());
})();

// Notizen-Spalte: «-Knopf klappt ein; geht der Chat auf und die Mitte würde zu schmal, klappt sie selbst ein
(function () {
  const $ = (id) => document.getElementById(id);
  const sideOpen = () => !document.body.classList.contains('noside');
  $('sideClose')?.addEventListener('click', () => { if (sideOpen()) $('sideBtn').click(); });
  const dock = $('tdock');
  if (!dock) return;
  const check = () => {
    if (dock.hidden || !sideOpen()) return;
    const rail = $('rail').offsetWidth, side = $('side').offsetWidth, d = dock.offsetWidth || 520;
    if (window.innerWidth - rail - side - d < 640) { $('sideBtn').click(); window.UBPanels?.toast?.('Notizen eingeklappt, damit die Mitte Platz hat (Strg+B holt sie zurück)'); }
  };
  new MutationObserver(check).observe(dock, { attributes: true, attributeFilter: ['hidden'] });
  setTimeout(check, 400);
})();

// Linke Leiste: einklappen (nur Symbole) · Drüberfahren klappt kurz auf · Pin fixiert wieder (Strg+Umschalt+B)
(function () {
  const btn = document.getElementById('railPin');
  const KEY = 'ub.rail.mini';
  function set(mini) {
    document.body.classList.toggle('railmini', mini);
    localStorage.setItem(KEY, mini ? '1' : '0');
    if (btn) btn.title = mini ? 'Leiste fixieren (offen lassen)' : 'Leiste einklappen – nur Symbole, aufklappen beim Drüberfahren';
    window.dispatchEvent(new Event('resize'));
  }
  set(localStorage.getItem(KEY) === '1');
  btn?.addEventListener('click', (e) => { e.stopPropagation(); set(!document.body.classList.contains('railmini')); });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); e.stopImmediatePropagation(); set(!document.body.classList.contains('railmini')); }
  }, true);
})();

// Hell/Dunkel-Schalter in der Leiste (stellt bei Bedarf auf Thema „Klar“)
(function () {
  const b = document.getElementById('modeBtn');
  if (!b) return;
  const label = () => { const d = document.documentElement.dataset.mode === 'dunkel'; b.querySelector('span').textContent = d ? 'Heller Modus' : 'Dunkler Modus'; };
  b.addEventListener('click', () => { window.UBHome?.mode(); label(); });
  setTimeout(label, 300);
})();

// Vista: Leiste mit Beschriftung (Nutzertest 20.12.: Symbole allein errät kaum jemand). Standard an, einklappbar.
(function () {
  if (!document.body.classList.contains('newui')) return;
  const rail = document.getElementById('rail');
  if (!rail) return;
  const KEY = 'ub.rail.labels';
  const NAMES = { home: 'Start', graphBtn: 'Zusammenhänge', designBtn: 'Aussehen', mobilBtn: 'Handy', orders: 'KI', sideBtn: 'Vault', termBtn: 'Terminal' };
  // R22–R25 (Rami 21.12.): KI-Seite, Graph (→ Vault), Handy, Aussehen, Hell/Dunkel nicht mehr in der Leiste
  for (const s of ['.panelBtn[data-panel="orders"]', '#graphBtn', '#mobilBtn', '#designBtn', '#modeBtn', '#railMore']) rail.querySelector(s)?.classList.add('railOff');
  // W5 (Rami 21.12.): Terminal mittig und hervorgehoben: Start · Projekte · Todos · Terminal · Ideen · Vault · Einstellungen
  const term = rail.querySelector('#termBtn'), ideas = rail.querySelector('.panelBtn[data-panel="ideas"]');
  if (term && ideas) { ideas.before(term); term.classList.add('railTerm'); }
  // R23: „Vault“ = Notizen + Graph auf einer Seite, Umschalter Liste | Graph im Kopf der Seitenleiste
  (function vaultToggle() {
    const head = document.querySelector('#side header'), ttl = document.querySelector('#side .sidettl');
    if (!head || head.querySelector('.vaultSeg')) return;
    if (ttl) ttl.textContent = 'Vault';
    const seg = document.createElement('div'); seg.className = 'vaultSeg';
    const mk = (label, graph) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.graph = graph ? '1' : ''; b.addEventListener('click', () => { const open = !document.getElementById('graphView').hidden; if (open !== graph) document.getElementById('graphBtn').click(); sync(); }); return b; };
    const sync = () => { const open = !document.getElementById('graphView').hidden; seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', !!b.dataset.graph === open)); };
    seg.append(mk('Liste', false), mk('Graph', true));
    ttl ? ttl.after(seg) : head.prepend(seg);
    // Im Graph: Weg zurück zur Liste, und „Vault“ in der Leiste bleibt markiert
    const gv = document.getElementById('graphView');
    const back = document.createElement('button'); back.type = 'button'; back.className = 'vaultBack'; back.textContent = '← Liste';
    back.addEventListener('click', () => { document.getElementById('graphBtn').click(); if (document.body.classList.contains('noside')) document.getElementById('sideBtn').click(); });
    gv.append(back);
    new MutationObserver(() => { sync(); document.getElementById('sideBtn').classList.toggle('on', !gv.hidden || !document.body.classList.contains('noside')); }).observe(gv, { attributes: true, attributeFilter: ['hidden'] });
    sync();
  })();
  rail.querySelectorAll('.rl').forEach((b) => {
    const k = b.id || b.dataset.panel;
    const sp = b.querySelector('span');
    if (sp && NAMES[k]) sp.textContent = NAMES[k];
  });
  const t = document.createElement('button');
  t.className = 'rl railLbl';
  t.type = 'button';
  t.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6l6 6"/></svg><span>Einklappen</span>';
  rail.append(t);
  function set(on) {
    document.body.classList.toggle('railLabels', on);
    localStorage.setItem(KEY, on ? '1' : '0');
    t.title = on ? 'Beschriftung ausblenden – nur Symbole' : 'Beschriftung zeigen';
    t.setAttribute('aria-label', t.title);
    window.dispatchEvent(new Event('resize'));
  }
  set(localStorage.getItem(KEY) !== '0');
  t.addEventListener('click', () => set(!document.body.classList.contains('railLabels')));
})();
