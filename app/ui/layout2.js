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
    // W32 (Rami 22.12.): oben rechts nur ein kleiner Ring (höchster Verbrauch von Claude/Codex), Details per Klick
    {
      const parts = [];
      let worst = -1;
      for (const name of ['Claude', 'Codex']) {
        const x = T.limits(name).find((l) => /5|Std|Session/i.test(l.label)) || T.limits(name)[0];
        const used = T.empty(name) ? 100 : x ? x.used : null;
        if (used == null) continue;
        worst = Math.max(worst, used);
        parts.push(`${name} ${used} %`);
      }
      const g = T.gemini();
      if (g) parts.push('Gemini ' + g);
      const pct = Math.max(0, Math.min(100, worst));
      const cls = worst >= 90 ? 'hi' : worst >= 70 ? 'mid' : '';
      const c = 2 * Math.PI * 14;
      box.className = 'umini uring ' + cls;
      box.innerHTML = `<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="ut" cx="18" cy="18" r="14"/>${worst >= 0 ? `<circle class="uf" cx="18" cy="18" r="14" stroke-dasharray="${(c * pct) / 100} ${c}" transform="rotate(-90 18 18)"/>` : ''}</svg><b>${worst >= 0 ? pct : ''}</b>`;
      box.title = 'Verbrauch der KIs' + (parts.length ? ' · ' + parts.join(' · ') : '') + ' · Klick: Details';
      box.setAttribute('role', 'button');
      box.setAttribute('aria-label', box.title);
      return;
    }
  }
  window.UBMini = mini;
  // W23 (Rami 21.12.): Klick öffnet ein kleines Verbrauchsfenster direkt darunter – man bleibt auf der Seite
  let pop = null;
  function closePop() { pop?.remove(); pop = null; document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', esc, true); }
  const outside = (e) => { if (pop && !pop.contains(e.target) && !$('umini')?.contains(e.target)) closePop(); };
  const esc = (e) => { if (e.key === 'Escape') closePop(); };
  function drawPop() {
    const T = window.UBTerminal?.usage;
    if (!pop || !T) return;
    pop.innerHTML = '';
    pop.append(el('div', 'uphead', 'Verbrauch der KIs'));
    const COL = { Claude: '#d27e99', Codex: '#98bb6c', Gemini: '#7e9cd8' };
    for (const name of ['Claude', 'Codex', 'Gemini']) {
      const card = el('button', 'upki');
      card.type = 'button';
      card.title = name + ' im Terminal öffnen';
      card.onclick = () => { closePop(); T.open(name); };
      const top = el('div', 'uptop'), dot = el('i');
      dot.style.background = COL[name];
      top.append(dot, el('b', null, name));
      const empty = T.empty(name);
      if (empty) { top.append(el('span', 'upbad', 'Kontingent leer')); card.classList.add('bad'); }
      card.append(top);
      if (name === 'Gemini') {
        card.append(el('div', 'upline', T.gemini() || 'Heute noch keine Anfrage'));
      } else {
        const lim = T.limits(name);
        if (!lim.length) card.append(el('div', 'upline muted', 'Noch kein Stand – kommt nach der ersten Antwort'));
        for (const x of lim) {
          const row = el('div', 'uprow'), bar = el('span', 'tsbar'), fill = el('i');
          fill.style.width = Math.min(100, x.used) + '%';
          if (x.used >= 90) { fill.className = 'hi'; card.classList.add('bad'); } else if (x.used >= 70) fill.className = 'mid';
          bar.append(fill);
          row.append(el('span', 'uplab', x.label), bar, el('b', null, x.used + ' %'), el('small', null, T.reset(x)));
          card.append(row);
        }
        const at = T.at(name);
        if (at) card.append(el('div', 'upline muted', 'Stand ' + new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })));
      }
      pop.append(card);
    }
    const ref = el('button', 'btn small', 'Aktualisieren');
    ref.onclick = async () => { ref.disabled = true; ref.textContent = 'Lädt …'; await T.refresh(); drawPop(); };
    pop.append(ref);
  }
  $('umini')?.addEventListener('click', () => {
    if (pop) return closePop();
    pop = el('div', 'upop');
    document.body.append(pop);
    const r = $('umini').getBoundingClientRect();
    pop.style.top = Math.round(r.bottom + 8) + 'px';
    pop.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px';
    drawPop();
    setTimeout(() => { document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', esc, true); });
  });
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
    if (window.innerWidth - rail - side - d < 640) { document.body.classList.add('noside'); localStorage.setItem('ub.side', '0'); window.dispatchEvent(new Event('resize')); window.UBPanels?.toast?.('Notizen eingeklappt, damit die Mitte Platz hat (Strg+B holt sie zurück)'); }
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
  // W11 (Rami 21.12.): „Vault“ öffnet den Graphen als eigene Seite; dort klappt „Notizen“ die Dateiliste als Pop-up auf
  (function vaultPage() {
    const side = document.getElementById('sideBtn'), graph = document.getElementById('graphBtn'), gv = document.getElementById('graphView');
    const ttl = document.querySelector('#side .sidettl');
    if (!side || !graph || !gv) return;
    if (ttl) ttl.textContent = 'Notizen';
    // Symbol wie bei Obsidian: Graph statt Dokument
    const gs = graph.querySelector('svg'), ss = side.querySelector('svg'); if (gs && ss) ss.replaceWith(gs.cloneNode(true));
    side.title = 'Vault';
    // Liste direkt umschalten (ein click() auf denselben Knopf während seines eigenen Klicks wird vom Browser verschluckt)
    const setList = (show) => { document.body.classList.toggle('noside', !show); localStorage.setItem('ub.side', show ? '1' : '0'); window.dispatchEvent(new Event('resize')); sync(); };
    const toggleList = () => setList(!listOpen());
    const listOpen = () => !document.body.classList.contains('noside');
    side.addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      if (gv.hidden) { setList(false); graph.click(); } else if (listOpen()) { toggleList(); } else { graph.click(); }
    }, true);
    document.getElementById('sideClose')?.addEventListener('click', (e) => { e.stopImmediatePropagation(); setList(false); }, true);
    // Knopf „Notizen“ sitzt in der Leiste des Graphen (neben Projekte | Alle Notizen), nicht über der Liste
    const notes = document.createElement('button'); notes.type = 'button'; notes.className = 'gbtn vaultNotes'; notes.textContent = '☰ Notizen-Liste';
    notes.title = 'Notizen-Liste als Pop-up öffnen oder schließen (Strg+B)';
    notes.addEventListener('click', toggleList);
    const place = () => { const bar = document.getElementById('graphBar'); if (bar && !bar.contains(notes)) bar.append(notes); };
    new MutationObserver(place).observe(gv, { childList: true, subtree: true });
    place();
    const sync = () => { side.classList.toggle('on', !gv.hidden); notes.classList.toggle('on', listOpen()); };
    new MutationObserver(sync).observe(gv, { attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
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
  // W5c (Rami 21.12.): nur noch die schmale Leiste mit Terminal-Kreis; Namen als Hinweis beim Drüberfahren
  set(false);
  t.remove();
})();
