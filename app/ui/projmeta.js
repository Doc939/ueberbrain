// Ordo – Projektangaben (Wunschrunde 1, Rami 21.12.2026):
// R6 Symbol + Farbe selbst wählen (sonst Bereichsfarbe + Anfangsbuchstaben),
// R8 Status per Klick (Idee/Aktiv/Pausiert/Fertig), R10 Priorität hoch/mittel/nebenbei, R12 ☆ Fokus.
// Gespeichert im Vault: <Hub>/Vista/Projekt-Meta.json (Status bleibt in PROJEKT-BOARD.md).
(function () {
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const KEY = 'ordo.vista.meta';
  const node = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const toast = (m, bad) => window.UBPanels?.toast(m, bad);
  let meta = {}, board = null;
  try { meta = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { meta = {}; }

  const ICONS = {
    code: 'M8 6l-6 6 6 6m8-12 6 6-6 6m-2-15-4 18', chart: 'M3 17l6-7 4 4 8-10m-6 0h6v6M4 21h16', heart: 'M12 20S2 14 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 6-10 12-10 12Z',
    layers: 'M3 8l9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5', pulse: 'M2 12h5l3-9 4 18 3-9h5', rocket: 'M5 15c-1 2-1 4-1 5 1 0 3 0 5-1m-2-3 7-7c2-2 5-3 7-3 0 2-1 5-3 7l-7 7-4-4Zm8-5h.01',
    book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Zm0 14a2 2 0 0 1 2-2h13', cap: 'M2 9l10-5 10 5-10 5-10-5Zm4 2v5c3 2 9 2 12 0v-5', brief: 'M4 7h16v12H4zM9 7V5h6v2M4 12h16',
    home: 'M5 12H3l9-9 9 9h-2M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7', video: 'M4 6h11v12H4zM15 10l5-3v10l-5-3', music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', shop: 'M4 7h16l-1 12H5L4 7Zm4 0a4 4 0 0 1 8 0',
    coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3 6h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v2m0 8v2', bolt: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z', star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.7l6.2-.9L12 3Z',
    flag: 'M5 21V4m0 0h11l-2 4 2 4H5', target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z', run: 'M13 5a2 2 0 1 0 0-.01M7 21l3-6 3 2v4m-5-9 3-4 4 3 3 1M6 12l2-3',
    leaf: 'M5 21c0-9 6-15 15-16-1 9-7 15-15 16Zm0 0 7-7', chat: 'M4 5h16v11H8l-4 4V5Z', robot: 'M6 8h12v10H6zM12 4v4M9 13h.01M15 13h.01M3 12v3m18-3v3', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0-6 1.5 3 3.2-1 .5 3.3 3 1.4-1.5 3 1.5 3-3 1.4-.5 3.3-3.2-1L12 21l-1.5-3-3.2 1-.5-3.3-3-1.4 1.5-3-1.5-3 3-1.4.5-3.3 3.2 1L12 3Z',
    tool: 'M14 7a4 4 0 0 1 5-4l-3 3 2 2 3-3a4 4 0 0 1-5 5L8 18a2 2 0 1 1-3-3l9-8Z', game: 'M6 9h12a4 4 0 0 1 0 8c-2 0-3-2-6-2s-4 2-6 2a4 4 0 0 1 0-8Zm2 2v3m-1.5-1.5h3M16 12h.01M18 14h.01', plane: 'M2 13l20-8-8 16-2-7-10-1Z',
    pen: 'M4 20h4L19 9l-4-4L4 16v4Zm10-14 4 4', mail: 'M3 6h18v12H3zM3 6l9 7 9-7', lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4', idea: 'M9 16a5 5 0 1 1 6 0 3.5 3.5 0 0 0-1 3 2 2 0 0 1-4 0 3.5 3.5 0 0 0-1-3m.7 1h4.6',
  };
  const COLORS = ['#10644f', '#1c5e8a', '#5a49b0', '#b0453a', '#8a5a1c', '#2e393f', '#378add', '#7f77dd', '#1d9e75', '#ba7517', '#d4537e', '#d85a30'];
  const PRIO = ['hoch', 'mittel', 'nebenbei'];
  const STATUS = [['Idee', 'Idee'], ['Aktiv', 'Aktiv'], ['Pausiert', 'Pausiert'], ['Fertig', 'Fertig']];

  async function loadBoard() { try { board = await invoke('board'); } catch { board = board || { projects: [], areas: [], order: [] }; } return board; }
  const ready = Promise.all([
    invoke('vista_layout_load', { scope: 'meta' }).then((v) => { if (v && v.trim()) { meta = JSON.parse(v) || {}; localStorage.setItem(KEY, JSON.stringify(meta)); } }).catch(() => {}),
    loadBoard(),
  ]);

  async function save() {
    const s = JSON.stringify(meta);
    localStorage.setItem(KEY, s);
    try { await invoke('vista_layout_save', { scope: 'meta', data: s }); } catch (e) { toast('Projektangaben nicht im Vault gespeichert: ' + e, true); }
  }
  function setField(name, k, v) {
    const e = { ...(meta[name] || {}) };
    if (v) e[k] = v; else delete e[k];
    if (Object.keys(e).length) meta[name] = e; else delete meta[name];
    save();
    document.dispatchEvent(new CustomEvent('ordo-meta', { detail: { name } }));
  }
  const areaOf = (name) => (board?.areas || []).find((a) => a.items.some((i) => i.project && i.name === name))?.name || '';
  const areaPrio = (name) => (board?.areas || []).flatMap((a) => a.items.filter((i) => i.project && i.name === name).map((i) => i.prio)).sort((a, b) => PRIO.indexOf(a) - PRIO.indexOf(b))[0] || '';
  const prio = (name) => meta[name]?.prio || '';
  const status = (name) => (board?.projects || []).find((p) => p.name === name)?.column || '';
  const initials = (name) => { const w = name.replace(/[-_.]+/g, ' ').split(/\s+|(?=[A-ZÄÖÜ][a-zäöü])/).filter(Boolean); return ((w[0]?.[0] || '') + (w.length > 1 ? w[1][0] : (w[0]?.[1] || ''))).toUpperCase(); };
  function colorOf(name) { return meta[name]?.color || (areaOf(name) && window.UBArea ? window.UBArea.color(areaOf(name)) : '#2e393f'); }
  const svg = (path, size) => '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';

  function mark(name) {
    const el = node('span', 'crest');
    const c = colorOf(name);
    el.style.background = 'linear-gradient(145deg,' + c + ',color-mix(in srgb,' + c + ' 55%,#000))';
    el.dataset.project = name;
    const icon = ICONS[meta[name]?.icon];
    if (name === 'Ordo' && !icon && document.querySelector('.ordomark')) el.innerHTML = document.querySelector('.ordomark').outerHTML;
    else if (icon) el.innerHTML = svg(icon, 21);
    else { el.textContent = initials(name); el.classList.add('crestTxt'); }
    el.title = 'Symbol ändern';
    return el;
  }

  function dialog(title) {
    const d = document.createElement('dialog'); d.className = 'vd metaDlg';
    const inner = node('div', 'vdin'), head = node('div', 'vrow'), x = node('button', 'vi', '×');
    x.title = 'Schließen'; x.onclick = () => d.close();
    head.append(node('h2', '', title), x); d.append(head, inner);
    document.body.append(d); d.onclose = () => d.remove(); d.onclick = (e) => { if (e.target === d) d.close(); };
    d.showModal();
    return { d, inner };
  }
  // R6: Symbol + Farbe wählen
  function pick(name) {
    const { inner } = dialog('Symbol für ' + name);
    const draw = () => {
      inner.replaceChildren();
      const prev = node('div', 'metaPrev'); prev.append(mark(name), node('span', '', name)); inner.append(prev);
      inner.append(node('h3', '', 'Symbol'));
      const grid = node('div', 'metaIcons');
      const none = node('button', 'metaIcon' + (meta[name]?.icon ? '' : ' on'), initials(name)); none.type = 'button'; none.title = 'Anfangsbuchstaben'; none.onclick = () => { setField(name, 'icon', ''); draw(); }; grid.append(none);
      for (const [k, p] of Object.entries(ICONS)) { const b = node('button', 'metaIcon' + (meta[name]?.icon === k ? ' on' : '')); b.type = 'button'; b.title = k; b.innerHTML = svg(p, 20); b.onclick = () => { setField(name, 'icon', k); draw(); }; grid.append(b); }
      inner.append(grid, node('h3', '', 'Farbe'));
      const cols = node('div', 'metaCols');
      const auto = node('button', 'metaCol auto' + (meta[name]?.color ? '' : ' on'), 'Bereich'); auto.type = 'button'; auto.title = 'Farbe vom Bereich'; auto.onclick = () => { setField(name, 'color', ''); draw(); }; cols.append(auto);
      for (const c of COLORS) { const b = node('button', 'metaCol' + (meta[name]?.color === c ? ' on' : '')); b.type = 'button'; b.style.background = c; b.title = c; b.onclick = () => { setField(name, 'color', c); draw(); }; cols.append(b); }
      inner.append(cols);
    };
    draw();
  }
  function menu(anchor, options, cur, onPick) {
    document.querySelector('.metaMenu')?.remove();
    const m = node('div', 'metaMenu');
    for (const [v, l] of options) { const b = node('button', v === cur ? 'on' : '', l); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); m.remove(); onPick(v); }; m.append(b); }
    document.body.append(m);
    const r = anchor.getBoundingClientRect();
    m.style.left = Math.min(r.left, innerWidth - 180) + 'px'; m.style.top = r.bottom + 6 + 'px';
    setTimeout(() => document.addEventListener('mousedown', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off); } }));
  }
  async function setStatus(name, col) {
    const b = await loadBoard();
    const order = (b.order || []).map(([c, v]) => [c, v.filter((n) => n !== name)]);
    const slot = order.find(([c]) => c === col);
    if (!slot) return;
    slot[1].push(name);
    try { await invoke('board_save', { order }); await loadBoard(); toast(name + ' → ' + col); document.dispatchEvent(new CustomEvent('ordo-meta', { detail: { name } })); }
    catch (e) { toast(String(e), true); }
  }
  // Chips für Projektkopf und Kacheln
  function chips(name, opts = {}) {
    const box = node('span', 'metaChips');
    const st = status(name) || 'Aktiv';
    const s = node('button', 'metaChip st-' + st, st); s.type = 'button'; s.title = 'Status ändern';
    s.onclick = (e) => { e.stopPropagation(); menu(s, STATUS, st, (v) => setStatus(name, v)); };
    const p = prio(name) || areaPrio(name) || ''; // ohne eigene Wahl: Wichtigkeit aus BEREICHE.md
    const pr = node('button', 'metaChip pr-' + (p || 'leer'), p ? 'Priorität ' + p : '+ Priorität'); pr.type = 'button'; pr.title = 'Priorität ändern';
    pr.onclick = (e) => { e.stopPropagation(); menu(pr, [...PRIO.map((x) => [x, x]), ['', 'keine']], p, (v) => setField(name, 'prio', v)); };
    box.append(s, pr);
    if (opts.star !== false && window.OrdoFocus) {
      const on = window.OrdoFocus.has(name);
      const st2 = node('button', 'metaChip star' + (on ? ' on' : ''), on ? '★' : '☆'); st2.type = 'button'; st2.title = on ? 'Aus dem Fokus nehmen' : 'In den Fokus nehmen';
      st2.onclick = (e) => { e.stopPropagation(); const now = window.OrdoFocus.toggle(name); st2.textContent = now ? '★' : '☆'; st2.classList.toggle('on', now); st2.title = now ? 'Aus dem Fokus nehmen' : 'In den Fokus nehmen'; };
      box.append(st2);
    }
    // R8: Vorschlag nach 30 Tagen ohne Aktivität (ändert nie selbst)
    const bp = (board?.projects || []).find((x) => x.name === name);
    if (opts.hint !== false && bp && st === 'Aktiv' && bp.last_days != null && bp.last_days >= 30) {
      const h = node('button', 'metaChip hint', 'Seit ' + bp.last_days + ' Tagen ruhig – pausieren?'); h.type = 'button';
      h.onclick = (e) => { e.stopPropagation(); setStatus(name, 'Pausiert'); };
      box.append(h);
    }
    return box;
  }
  // Klick auf ein Symbol im Projektkopf oder in einer Kachel → Auswahl
  document.addEventListener('click', (e) => {
    const c = e.target.closest?.('.phead .crest, .bcard .crest');
    if (!c) return;
    const name = c.dataset.project || c.closest('h1,h4')?.textContent.trim();
    if (!name) return;
    e.stopPropagation(); e.preventDefault();
    pick(name);
  }, true);
  // Projektkopf: Status, Priorität, ☆ neben dem Titel
  function decorateHead() {
    const row = document.querySelector('#note .phead .phrow');
    if (!row || row.querySelector('.metaChips')) return;
    const h = row.querySelector('h1');
    const name = h?.dataset.name || [...(h?.childNodes || [])].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (!name) return;
    for (const c of row.querySelectorAll('.pchip.muted')) if (/^Wichtigkeit/.test(c.textContent)) c.remove(); // ersetzt durch Priorität
    h.after(chips(name));
  }
  new MutationObserver(decorateHead).observe(document.getElementById('note'), { childList: true, subtree: true });
  document.addEventListener('ordo-meta', () => {
    const row = document.querySelector('#note .phead .phrow');
    row?.querySelector('.metaChips')?.remove(); decorateHead();
    for (const c of document.querySelectorAll('#note .crest[data-project]')) c.replaceWith(mark(c.dataset.project));
  });

  window.OrdoMeta = { ready, mark, pick, chips, prio, areaPrio, status, setStatus, get: (n) => meta[n] || {}, board: () => board, reload: loadBoard, PRIO };
})();
