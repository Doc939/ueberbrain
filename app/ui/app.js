// Überbrain – Oberfläche Prototyp Phase 1 (nur lesen)
const invoke = window.__TAURI__.core.invoke;
// Zuordnung (Phase 14): wo Todos, Ideen, Inbox und Überbrains Dateien in diesem Vault liegen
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
const TOP = { home: 'Heute', projects: 'Projekte', todos: 'Todos', ideas: 'Ideen', orders: 'KI', graph: 'Graph' };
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
  if (show) backBtn.textContent = '← ' + navName(prev.key);
}
window.UBNav = {
  enter(key, restore) {
    if (nav.going) nav.going = false;
    else if (nav.cur && nav.cur.key !== key) { nav.stack.push(nav.cur); if (nav.stack.length > 50) nav.stack.shift(); }
    nav.cur = { key, restore };
    drawBack();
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
  if (e.key === 'Enter' && q.value.trim()) { const t = q.value.trim(); q.value = ''; runSearch(); window.UBJarvisRun?.(t); }
});
q.addEventListener('focus', () => { if (q.value.trim().length >= 2) resultsEl.hidden = false; });
q.addEventListener('blur', () => setTimeout(() => { resultsEl.hidden = true; }, 200));

async function runSearch() {
  const text = q.value.trim();
  if (text.length < 2) { resultsEl.hidden = true; return; }
  const hits = await invoke('search', { query: text });
  resultsEl.innerHTML = '';
  const j = el('div', 'hit jv1');
  j.append(el('div', 'p', 'Enter → Jarvis'), el('div', 't', '› ' + text));
  j.addEventListener('mousedown', (ev) => { ev.preventDefault(); q.value = ''; resultsEl.hidden = true; window.UBJarvisRun?.(text); });
  resultsEl.append(j);
  resultsEl.append(el('div', 'muted', hits.length >= 200 ? '200+ Treffer (erste 200)' : hits.length + ' Treffer'));
  for (const h of hits) {
    const d = el('div', 'hit');
    d.append(el('div', 'p', h.path + (h.line ? ':' + h.line : '')));
    if (h.text) d.append(el('div', 't', h.text));
    d.addEventListener('mousedown', (ev) => { ev.preventDefault(); resultsEl.hidden = true; q.blur(); open(h.path); });
    resultsEl.append(d);
  }
  resultsEl.hidden = document.activeElement !== q;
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
  w.append(el('h1', null, '🧠 Willkommen im Überbrain'));
  w.append(el('p', null, info.vault
    ? 'Aktueller Vault: ' + info.vault + '. Du kannst einen anderen Ordner wählen oder einen neuen aus der Vorlage anlegen.'
    : 'Überbrain zeigt einen Ordner mit Markdown-Notizen (deinen „Vault“). Leg einen neuen aus der Vorlage an oder nimm einen vorhandenen (z. B. deinen Obsidian-Ordner).'));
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
    renderTree(await invoke('tree'), treeEl);
    await window.UBLoadLayout();
    if (window.UBSetup?.pending()) window.UBSetup.show();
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
