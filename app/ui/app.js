// Ordo – Oberfläche Prototyp Phase 1 (nur lesen)
const invoke = window.__TAURI__.core.invoke;
// Zuordnung (Phase 14): wo Todos, Ideen, Inbox und Ordos Dateien in diesem Vault liegen
window.UBPath = {
  todo: 'Hub/TODO.md', ideas: 'Hub/IDEEN.md', inbox: 'Hub/INBOX.md', projects: 'Projects', hub: 'Hub',
  get orders() { return this.hub + '/AUFTRAEGE.md'; },
  get mindmaps() { return this.hub + '/Mindmaps'; },
};
window.UBLoadLayout = async () => {
  try { const l = await invoke('layout_info'); for (const k of ['todo', 'ideas', 'inbox', 'projects', 'hub']) window.UBPath[k] = l[k]; } catch {}
};
const $ = (id) => document.getElementById(id);
const treeEl = $('tree'), resultsEl = $('results'), noteEl = $('note');
const q = $('q'), crumb = $('crumb'), backBtn = $('back');

let current = null;

// ---------- Gemeinsamer Verlauf für alle Ansichten (Zurück-Pfeil, Alt+←) ----------
// Jede Ansicht meldet sich beim Öffnen mit einem Schlüssel und einer Funktion, die sie wiederherstellt.
const nav = { cur: null, stack: [], going: false };
// Phase 17: Hauptseiten erreicht man über die linke Leiste → dort kein Zurück.
// Nur in Unterseiten (Projekt, Mindmap, Ziel, Notiz …) erscheint „← <vorige Seite>“.
const TOP = { home: 'Home', projects: 'Projekte', todos: 'Todos', ideas: 'Ideen', orders: 'KI', graph: 'Graph' };
function navName(key) {
  if (TOP[key]) return TOP[key];
  const [k, ...r] = key.split(':'); const v = r.join(':');
  if (k === 'project') return v;
  if (k === 'note') return v.split('/').pop().replace(/\.md$/, '');
  return { mm: 'Mindmap', goal: 'Ziel', setup: 'Einrichtung' }[k] || 'Zurück';
}
function drawBack() {
  const prev = nav.stack[nav.stack.length - 1];
  backBtn.disabled = !prev;
  const show = !!prev && !!nav.cur && !TOP[nav.cur.key];
  backBtn.hidden = !show;
  const label = show ? 'Zurück zu ' + navName(prev.key) : 'Zurück';
  backBtn.title = label; backBtn.setAttribute('aria-label', label);
}
window.UBNav = {
  enter(key, restore) {
    if (nav.going) nav.going = false;
    else if (nav.cur && nav.cur.key !== key) { nav.stack.push(nav.cur); if (nav.stack.length > 50) nav.stack.shift(); }
    nav.cur = { key, restore };
    drawBack();
  },
  key: () => nav.cur?.key || '',
  // W34: aktuelle Ansicht neu aufbauen (Live-Aktualisierung), ohne den Verlauf zu ändern
  refresh() {
    if (!nav.cur) return;
    nav.going = true;
    try { nav.cur.restore(); } finally { nav.going = false; }
  },
  back() {
    const prev = nav.stack.pop();
    drawBack();
    if (!prev) return;
    nav.going = true;
    try { prev.restore(); } finally { nav.going = false; }
  },
};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function renderTree(nodes, parent) {
  for (const n of nodes) {
    if (n.dir) {
      const d = el('details');
      const s = el('summary', 'item', n.name);
      s.title = n.path;
      d.append(s);
      const kids = el('div', 'kids');
      d.append(kids);
      // Inhalt erst beim Aufklappen bauen (der Vault ist groß)
      let built = false;
      d.addEventListener('toggle', () => {
        if (d.open && !built) { renderTree(n.children, kids); built = true; }
      });
      d.dataset.path = n.path;
      parent.append(d);
    } else {
      const isMd = n.name.toLowerCase().endsWith('.md');
      const a = el('div', 'item file' + (isMd ? '' : ' other'), isMd ? n.name.slice(0, -3) : n.name);
      a.title = n.path;
      a.dataset.path = n.path;
      a.addEventListener('click', () => open(n.path));
      parent.append(a);
    }
  }
}

function markActive() {
  treeEl.querySelectorAll('.file.active').forEach((x) => x.classList.remove('active'));
  if (!current) return;
  const hit = [...treeEl.querySelectorAll('.file')].find((x) => x.dataset.path === current);
  if (hit) { hit.classList.add('active'); hit.scrollIntoView({ block: 'nearest' }); }
}

/** Ordner des Pfads im Baum aufklappen, damit die Datei sichtbar ist. */
function reveal(path) {
  const parts = path.split('/');
  let acc = '';
  for (let i = 0; i < parts.length - 1; i++) {
    acc = acc ? acc + '/' + parts[i] : parts[i];
    const d = [...treeEl.querySelectorAll('details')].find((x) => x.dataset.path === acc);
    if (d && !d.open) d.open = true; // toggle-Event baut die Kinder
  }
}

async function open(path) {
  window.UBNav.enter('note:' + path, () => open(path));
  try {
    const note = await invoke('open_note', { rel: path });
    current = note.path;
    crumb.textContent = note.path.replace(/\.md$/, '').split('/').join(' › ');
    noteEl.innerHTML = note.html; noteEl.setAttribute('translate', 'no');
    if (note.kind === 'md') noteEl.prepend(editBar(note.path));
    showGraph(false);
    $('view').scrollTop = 0;
    wireLinks();
    reveal(note.path);
    setTimeout(markActive, 0);
    loadBacklinks(note.path, note.kind === 'md');
    window.UBPanels?.clear();
  } catch (e) {
    noteEl.innerHTML = '';
    noteEl.append(el('p', 'err', 'Fehler: ' + e));
  }
}

window.UBOpen = (p) => open(p);

/** Leiste über einer Notiz: „Bearbeiten“ schaltet auf Textfeld, Speichern mit Konfliktschutz. */
function editBar(path) {
  const bar = el('div', 'noteEdit');
  const b = el('button', 'btn small', 'Bearbeiten');
  b.title = 'Diese Notiz direkt in Ordo ändern (Strg+S speichert)';
  b.addEventListener('click', () => editNote(path));
  bar.append(b);
  return bar;
}

async function editNote(path) {
  let src, stamp;
  try { [src, stamp] = await invoke('note_source', { rel: path }); } catch (e) { window.UBPanels?.toast(String(e), true); return; }
  const wrap = el('div', 'noteEditor');
  const ta = el('textarea', 'noteText');
  ta.value = src; ta.spellcheck = true;
  const row = el('div', 'noteEdit');
  const hint = el('span', 'muted small', 'Markdown · Strg+S speichert · Esc bricht ab');
  const cancel = el('button', 'btn small', 'Abbrechen');
  const save = el('button', 'btn small primary', 'Speichern');
  let armed = false;
  const leave = () => {
    if (ta.value === src || armed) { open(path); return; }
    armed = true; cancel.textContent = 'Wirklich verwerfen?';
    setTimeout(() => { armed = false; cancel.textContent = 'Abbrechen'; }, 3000);
  };
  const doSave = async () => {
    save.disabled = true;
    try { stamp = await invoke('note_save', { rel: path, text: ta.value, stamp }); src = ta.value; window.UBPanels?.toast('Gespeichert'); open(path); }
    catch (e) { save.disabled = false; window.UBPanels?.toast(String(e), true); }
  };
  cancel.addEventListener('click', leave);
  save.addEventListener('click', doSave);
  ta.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); doSave(); }
    if (e.key === 'Escape') { e.preventDefault(); leave(); }
  });
  row.append(hint, cancel, save);
  wrap.append(row, ta);
  noteEl.replaceChildren(wrap);
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.max(360, ta.scrollHeight + 4) + 'px'; };
  ta.addEventListener('input', fit); fit(); ta.focus();
}

function wireLinks() {
  noteEl.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    if (a.classList.contains('wl')) {
      a.addEventListener('click', (ev) => { ev.preventDefault(); follow(a.dataset.target, a); });
    } else if (/^(https?:|mailto:)/i.test(href)) {
      a.title = href + ' (externe Links öffnet der Prototyp noch nicht)';
      a.addEventListener('click', (ev) => ev.preventDefault());
    } else if (href && !href.startsWith('#')) {
      a.addEventListener('click', (ev) => { ev.preventDefault(); follow(decodeURIComponent(href), a); });
    }
  });
}

async function follow(target, a) {
  const path = await invoke('resolve', { target, from: current });
  if (path) open(path);
  else { a.classList.add('missing'); a.title = 'Nicht gefunden: ' + target; }
}

let searchTimer;
q.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(runSearch, 250);
});
q.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { q.value = ''; runSearch(); q.blur(); }
  // Enter = an Jarvis (Merk dir …, Stand …, Fragen); Treffer öffnet man per Klick
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); markHit(hitSel + (e.key === 'ArrowDown' ? 1 : -1)); }
  if (e.key === 'Enter' && q.value.trim()) {
    e.preventDefault();
    const rows = hitRows();
    if (e.shiftKey || !rows.length || resultsEl.hidden) { const t = q.value.trim(); q.value = ''; runSearch(); window.UBJarvisRun?.(t); }
    else rows[Math.max(0, hitSel)]._go();
  }
});
q.addEventListener('focus', () => { if (q.value.trim().length >= 2) resultsEl.hidden = false; });
q.addEventListener('blur', () => setTimeout(() => { resultsEl.hidden = true; }, 200));

/** Suche = Befehlspalette: Projekte und Seiten zuerst, dann Notizen; Protokolle hinten. Pfeiltasten + Enter. */
const PAGES = [
  ['Startseite', () => window.UBPanels?.home()],
  ['Projekte', () => window.UBPanels?.api.showProjects()],
  ['Todos', () => window.UBPanels?.api.showTodos()],
  ['Ideen', () => window.UBPanels?.api.showIdeas()],
  ['KI-Aufträge', () => window.UBPanels?.api.showOrders()],
  ['Chats & Terminal', () => window.UBTerminal?.toggle(true)],
  ['Einstellungen', () => window.UBSettings?.open()],
];
let projCache = null, hitSel = -1;
const noisy = (p) => /^(CHANGE-LOG|ACTIVE-WORK|Archive|Setup\/Auftrag-Waechter\/logs)/i.test(p) || /(^|\/)(DAILY-CHECKUP|UEBERSICHT)\./.test(p);
function hitRows() { return [...resultsEl.querySelectorAll('.hit')]; }
function markHit(n) {
  const rows = hitRows();
  if (!rows.length) return;
  hitSel = (n + rows.length) % rows.length;
  rows.forEach((r, k) => r.classList.toggle('sel', k === hitSel));
  rows[hitSel].scrollIntoView({ block: 'nearest' });
}
function hitRow(kind, title, sub, go) {
  const d = el('div', 'hit');
  d.append(el('span', 'hsKind', kind));
  const b = el('div', 'hsBody');
  b.append(el('div', 't', title));
  if (sub) b.append(el('div', 'p', sub));
  d.append(b);
  d._go = () => { resultsEl.hidden = true; q.value = ''; q.blur(); go(); };
  d.addEventListener('mousedown', (ev) => { ev.preventDefault(); d._go(); });
  return d;
}

async function runSearch() {
  const text = q.value.trim();
  hitSel = -1;
  if (text.length < 2) { resultsEl.hidden = true; return; }
  const low = text.toLowerCase();
  if (!projCache) { try { projCache = (await invoke('projects')).map((p) => p.name); } catch { projCache = []; } }
  const hits = await invoke('search', { query: text });
  if (q.value.trim() !== text) return; // veraltet
  resultsEl.innerHTML = '';
  const head = (t) => resultsEl.append(el('div', 'hsec', t));
  const projs = projCache.filter((n) => n.toLowerCase().includes(low)).slice(0, 5);
  const pages = PAGES.filter(([n]) => n.toLowerCase().includes(low));
  if (projs.length || pages.length) {
    head('Springen zu');
    for (const n of projs) resultsEl.append(hitRow('Projekt', n, '', () => window.UBPanels?.api.showProject(n)));
    for (const [n, f] of pages) resultsEl.append(hitRow('Seite', n, '', f));
  }
  const main = hits.filter((h) => !noisy(h.path)), rest = hits.filter((h) => noisy(h.path));
  const files = [];
  const seen = new Set();
  for (const h of main) { if (!seen.has(h.path)) { seen.add(h.path); files.push(h); } }
  if (files.length) {
    head('Notizen · ' + (hits.length >= 200 ? '200+' : hits.length) + ' Treffer');
    for (const h of files.slice(0, 30)) {
      const name = h.path.split('/').pop().replace(/\.md$/, '');
      resultsEl.append(hitRow('Notiz', name, (h.text ? h.text.trim() + ' · ' : '') + h.path + (h.line ? ':' + h.line : ''), () => open(h.path)));
    }
  }
  if (rest.length) {
    head('Protokolle');
    for (const h of rest.slice(0, 8)) resultsEl.append(hitRow('Log', (h.text || '').trim() || h.path, h.path + (h.line ? ':' + h.line : ''), () => open(h.path)));
  }
  head('Oder als Befehl an Ordo');
  resultsEl.append(hitRow('Befehl', '› ' + text, 'z. B. „Merk dir …“ oder „Wie ist der Stand?“ – Ordo legt es ab oder fragt deine KI (Umschalt+Enter)', () => window.UBJarvisRun?.(text)));
  resultsEl.hidden = false;
  markHit(0);
}

backBtn.addEventListener('click', goBack);
function goBack() { window.UBNav.back(); }
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); q.focus(); q.select(); }
  if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goBack(); }
});

// ---------- Phase 6/14: Erststart / Einrichtung (setup.js) ----------
async function showSetup(info) {
  if (window.UBSetup) return window.UBSetup.show(info);
  noteEl.innerHTML = '';
  const w = el('div', 'setup');
  w.append(el('h1', null, '🧠 Willkommen in Ordo'));
  w.append(el('p', null, info.vault
    ? 'Aktueller Vault: ' + info.vault + '. Du kannst einen anderen Ordner wählen oder einen neuen aus der Vorlage anlegen.'
    : 'Ordo zeigt einen Ordner mit Markdown-Notizen (deinen „Vault“). Leg einen neuen aus der Vorlage an oder nimm einen vorhandenen (z. B. deinen Obsidian-Ordner).'));
  const name = el('input'); name.type = 'text'; name.placeholder = 'Dein Vorname (für „wartet auf …“)'; name.value = info.name || '';
  const path = el('input'); path.type = 'text'; path.value = info.vault || info.suggestion; path.placeholder = 'Vollständiger Pfad';
  const mk = el('button', 'btn', 'Neuen Vault aus Vorlage anlegen');
  const use = el('button', null, 'Vorhandenen Ordner nutzen');
  const msg = el('p', 'muted');
  const f1 = el('label', null, 'Name'); f1.append(name);
  const f2 = el('label', null, 'Ordner'); f2.append(path);
  const row = el('div', 'row'); row.append(mk, use);
  w.append(f1, f2, row, msg);
  noteEl.append(w);
  const go = async (create) => {
    if (!name.value.trim()) return name.focus();
    mk.disabled = use.disabled = true;
    try {
      await invoke('setup_vault', { path: path.value, name: name.value, create });
      location.reload();
    } catch (e) { msg.textContent = String(e); msg.className = 'err'; mk.disabled = use.disabled = false; }
  };
  mk.addEventListener('click', () => go(true));
  use.addEventListener('click', () => go(false));
  name.focus();
}

(async function init() {
  try {
    $('vault').textContent = 'Vault: ' + (await invoke('vault_info'));
    $('vault').title = 'Klicken: Einrichtung (Vault wechseln, KI verbinden, prüfen, Richtlinien)';
    $('vault').addEventListener('click', async () => showSetup(await invoke('setup_info')));
    const tree = await invoke('tree');
    renderTree(tree, treeEl);
    await window.UBLoadLayout();
    // Leerer Ordner (z. B. frisch angelegt): direkt zur Einrichtung statt Fehlermeldung + Tour (Nutzertest 20.12.)
    const empty = Array.isArray(tree) ? tree.length === 0 : !(tree?.children || []).length;
    if (empty && window.UBSetup) { const info = await invoke('setup_info'); window.UBSetup.show({ ...info, empty: true }, 0); }
    else if (window.UBSetup?.pending()) window.UBSetup.show();
    else if (window.UBPanels?.home) window.UBPanels.home(); else open('START-HERE.md');
    document.querySelector('.brand').addEventListener('click', () => window.UBPanels?.home());
  } catch (e) {
    showSetup(await invoke('setup_info'));
  }
})();

// ---------- Phase 2: Rückverweise ----------
const blEl = $('backlinks');
async function loadBacklinks(path, isMd) {
  blEl.hidden = true;
  blEl.innerHTML = '';
  if (!isMd) return;
  let list;
  try { list = await invoke('backlinks', { rel: path }); } catch { return; }
  if (current !== path) return; // inzwischen andere Notiz geöffnet
  blEl.append(el('h3', null, list.length ? `Verlinkt von (${list.length})` : 'Noch keine Rückverweise'));
  for (const b of list) {
    const d = el('div', 'hit');
    d.append(el('div', 'p', b.path + ':' + b.line));
    d.append(el('div', 't', b.text));
    d.addEventListener('click', () => open(b.path));
    blEl.append(d);
  }
  blEl.hidden = false;
}

// ---------- Phase 2: Graph ----------
const graphBtn = $('graphBtn');
function showGraph(on) {
  $('graphView').hidden = !on;
  $('view').hidden = on;
  graphBtn.classList.toggle('on', on);
  if (on) { window.UBNav.enter('graph', () => showGraph(true)); window.UBPanels?.clear(); crumb.textContent = 'Graph – alle Verknüpfungen'; window.UBGraph.show(current, open); }
  else { window.UBGraph?.stop(); if (current) crumb.textContent = current; }
}
// Graph schließen = zurück zur Ansicht davor (über den Verlauf)
function toggleGraph() { if ($('graphView').hidden) showGraph(true); else if (backBtn.disabled) showGraph(false); else window.UBNav.back(); }
graphBtn.addEventListener('click', toggleGraph);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') { e.preventDefault(); toggleGraph(); }
});

// ---------- Seitenleiste ein-/ausklappen (Strg+B, wird gemerkt) ----------
function setSide(show) {
  document.body.classList.toggle('noside', !show);
  $('sideBtn').classList.toggle('on', show);
  localStorage.setItem('ub.side', show ? '1' : '0');
  window.dispatchEvent(new Event('resize')); // Graph passt seine Größe an
}
setSide(localStorage.getItem('ub.side') === '1'); // Phase 17: Dateibaum nur auf Wunsch
$('sideBtn').addEventListener('click', () => setSide(document.body.classList.contains('noside')));
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); setSide(document.body.classList.contains('noside')); }
});
