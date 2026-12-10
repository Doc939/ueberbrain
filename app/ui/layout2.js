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
      m.title = `${name} · ${x.label} ${x.used} %`;
      box.append(m);
    }
    const g = T.gemini();
    if (g) {
      const m = el('span', 'um');
      const dot = el('i');
      dot.style.background = COL.Gemini;
      m.append(dot, el('b', null, 'Gemini'), el('span', null, g));
      box.append(m);
    }
  }
  window.UBMini = mini;
  $('umini')?.addEventListener('click', () => document.querySelector('.panelBtn[data-panel="orders"]')?.click());
  setTimeout(mini, 500);

  // ---------- Kleinkram ----------
  $('designBtn')?.addEventListener('click', () => window.UBHome?.design());
  { const lb = $('langBtn'); if (lb && window.UBLang) { const en = window.UBLang.lang === 'en'; lb.querySelector('span').textContent = en ? 'Deutsch' : 'English'; lb.addEventListener('click', () => window.UBLang.set(en ? 'de' : 'en')); } }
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
  const label = () => { const d = document.documentElement.dataset.mode === 'dunkel'; b.querySelector('span').textContent = d ? 'Hell' : 'Dunkel'; };
  b.addEventListener('click', () => { window.UBHome?.mode(); label(); });
  setTimeout(label, 300);
})();
