// Ordo – Projekt-Hub (Phase 15): Projektseite je Projekt frei aufbauen.
// Freies Raster (12 Spalten, Zeilen à 40 px, Lücken erlaubt, nichts rutscht nach oben), Baukasten mit
// benannten Gruppen, Startvorlagen, Einrichtung mit KI. Aufstellung: <hub>/Projekt-Hubs/<Name>.json.
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const api = () => window.UBPanels.api;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const COLS = 12, ROW = 40, GAP = 10;

  // ---------- Baukasten ----------
  // f = eigene Markdown-Datei im Projektordner (wird beim ersten Mal angelegt)
  const fileTpl = (title, lines) => `# ${title}\n\n${lines.join('\n')}\n`;
  const CAT = {
    Kern: {
      next: { name: 'Nächster Schritt', desc: 'Weiter mit KI / Erledigt', w: 6, h: 5, r: rNext },
      weg: { name: 'Aufgaben', desc: 'Etappen der Roadmap', w: 5, h: 10, r: rWeg },
      stand: { name: 'Stand', desc: 'Wiedereinstieg und aktueller Stand', w: 6, h: 7, r: rStand },
      tasks: { name: 'Aufgaben', desc: 'aus TASKS.md, abhaken', w: 6, h: 8, r: rTasks },
      ki: { name: 'KI-Aufträge', desc: 'offen, läuft, wartet', w: 6, h: 6, r: rKi },
    },
    Wissen: {
      mindmap: { name: 'Mindmap', desc: 'Ideen zum Projekt öffnen', w: 3, h: 3, r: rMindmap },
      quellen: { name: 'Quellen', desc: 'eingeworfene Links und PDFs', w: 6, h: 6, r: rQuellen },
      verlauf: { name: 'Verlauf', desc: 'CHANGE-LOG des Projekts', w: 6, h: 7, r: rVerlauf },
      dateien: { name: 'Dateien', desc: 'alle Dateien des Projekts', w: 4, h: 4, r: rDateien },
      datei: { name: 'Eigene Notiz', desc: 'beliebige Datei im Projekt', w: 6, h: 6, multi: true },
    },
    Software: {
      bugs: { name: 'Bugs und Wünsche', desc: 'offene Fehler, Feedback', w: 6, h: 7, f: 'BUGS.md', tpl: ['## Offen', '- [ ] Erster Fehler oder Wunsch'] },
      deploy: { name: 'Deploy und Links', desc: 'Umgebungen, URLs, Status', w: 6, h: 5, f: 'DEPLOY.md', tpl: ['- Live: ', '- Test: ', '- Repo: '] },
      entscheidungen: { name: 'Entscheidungen', desc: 'was festgelegt ist und warum', w: 6, h: 6, f: 'ENTSCHEIDUNGEN.md', tpl: ['- JJJJ-MM-TT · Entscheidung · Grund'] },
    },
    Trading: {
      konten: { name: 'Konten', desc: 'Kontostand, Drawdown, Payouts', w: 12, h: 4, f: 'KONTEN.md', tpl: ['| Konto | Stand | Drawdown | Payout |', '|---|---|---|---|', '|  |  |  |  |'] },
      regeln: { name: 'Regeln und Setups', desc: 'Checkliste vor dem Entry', w: 6, h: 8, f: 'REGELN.md', tpl: ['- [ ] Setup erkannt', '- [ ] Risiko festgelegt'] },
      journal: { name: 'Journal', desc: 'Trades, Fehler, Lehren', w: 6, h: 8, f: 'JOURNAL.md', tpl: ['## JJJJ-MM-TT', '- Trade: ', '- Lehre: '] },
    },
    Lernen: {
      kann: { name: 'Ich-kann-Liste', desc: 'sicher / noch offen', w: 6, h: 9, f: 'ICH-KANN.md', tpl: ['- [ ] Ich kann …'] },
      lernplan: { name: 'Lernplan', desc: 'Themen in Reihenfolge', w: 6, h: 8, f: 'LERNPLAN.md', tpl: ['- [ ] Thema 1', '- [ ] Thema 2'] },
      fragen: { name: 'Offene Fragen', desc: 'was noch unklar ist', w: 6, h: 5, f: 'FRAGEN.md', tpl: ['- [ ] Frage'] },
    },
    Gewerbe: {
      kunden: { name: 'Kunden und Anfragen', desc: 'offen, Angebot, Auftrag', w: 6, h: 8, f: 'KUNDEN.md', tpl: ['| Kunde | Status | Nächster Schritt |', '|---|---|---|', '|  |  |  |'] },
      finanzen: { name: 'Finanzen', desc: 'Einnahmen, Ausgaben, offen', w: 6, h: 8, f: 'FINANZEN.md', tpl: ['| Monat | Einnahmen | Ausgaben |', '|---|---|---|', '|  |  |  |'] },
      angebote: { name: 'Angebote', desc: 'verschickt, angenommen', w: 6, h: 6, f: 'ANGEBOTE.md', tpl: ['- [ ] Angebot an …'] },
    },
  };
  const B = {};
  for (const [g, list] of Object.entries(CAT)) for (const [k, d] of Object.entries(list)) B[k] = Object.assign({ g }, d);

  const P = (...a) => a.map(([t, x, y, w, h]) => ({ t, x, y, w, h }));
  const PRESETS = {
    Standard: P(['next', 0, 0, 7, 5], ['weg', 7, 0, 5, 12], ['stand', 0, 5, 7, 7], ['tasks', 0, 12, 7, 8], ['verlauf', 7, 12, 5, 8]),
    'Software/App': P(['next', 0, 0, 6, 5], ['weg', 6, 0, 6, 9], ['bugs', 0, 5, 6, 7], ['deploy', 6, 9, 6, 5], ['tasks', 0, 12, 6, 8], ['ki', 6, 14, 6, 6]),
    Trading: P(['konten', 0, 0, 12, 4], ['regeln', 0, 4, 6, 8], ['journal', 6, 4, 6, 8], ['next', 0, 12, 6, 5], ['weg', 6, 12, 6, 8]),
    Lernen: P(['kann', 0, 0, 6, 9], ['lernplan', 6, 0, 6, 9], ['next', 0, 9, 6, 5], ['weg', 6, 9, 6, 8], ['fragen', 0, 14, 6, 5]),
    Gewerbe: P(['kunden', 0, 0, 6, 8], ['finanzen', 6, 0, 6, 8], ['next', 0, 8, 6, 5], ['tasks', 6, 8, 6, 8], ['angebote', 0, 13, 6, 6]),
    Leer: [],
  };

  // ---------- Zustand ----------
  let S = null; // { host, p, ctx, items, saved, editing, preview, aiOpen, gridEl }
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const ident = (it) => it.t + (it.f ? ':' + it.f : '');

  function sanitize(list) {
    const out = [], seen = new Set();
    for (const r of Array.isArray(list) ? list : []) {
      const d = B[r?.t];
      if (!d) continue;
      const it = { t: r.t };
      if (d.multi) {
        if (!/^[\p{L}\p{N}_-]{1,60}\.md$/u.test(r.f || '')) continue;
        it.f = r.f;
        it.title = String(r.title || r.f.replace(/\.md$/, '')).slice(0, 60);
      }
      if (seen.has(ident(it))) continue;
      seen.add(ident(it));
      it.w = Math.max(2, Math.min(COLS, Math.round(+r.w || d.w)));
      it.h = Math.max(2, Math.min(24, Math.round(+r.h || d.h)));
      it.x = Math.max(0, Math.min(COLS - it.w, Math.round(+r.x || 0)));
      it.y = Math.max(0, Math.min(200, Math.round(+r.y || 0)));
      while (out.some((o) => hits(o, it))) it.y++; // Überlappung: nach unten schieben
      out.push(it);
    }
    return out;
  }
  const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const free = (it, skip) => S.items.every((o) => o === skip || o === it || !hits(o, it));
  function freeSpot(w, h, x0 = 0, y0 = 0) {
    for (let y = y0; y < 400; y++) for (let dx = 0; dx < COLS; dx++) {
      const x = (x0 + dx) % COLS;
      if (x + w > COLS) continue;
      const t = { x, y, w, h };
      if (free(t)) return t;
    }
    return { x: 0, y: 0, w, h };
  }

  let saveTimer = null;
  function save() {
    if (S.preview) return; // KI-Vorschlag erst nach „Übernehmen“
    clearTimeout(saveTimer);
    const name = S.p.name, data = JSON.stringify(S.items);
    S.saved = true;
    saveTimer = setTimeout(() => invoke('hub_save', { name, data }).catch((e) => api().toast(String(e), true)), 300);
  }

  // ---------- Einstieg (von panels.js: showProject) ----------
  async function render(host, p, ctx) {
    let items = null, saved = false;
    try {
      const raw = await invoke('hub_load', { name: p.name });
      if (raw.trim()) { items = sanitize(JSON.parse(raw)); saved = true; }
    } catch (e) { api().toast('Hub-Aufstellung unlesbar, Standard wird gezeigt: ' + e, true); }
    if (!host.isConnected) return;
    const keep = S && S.p.name === p.name ? S : null;
    S = { host, p, ctx, items: items || clone(PRESETS.Standard), saved, editing: keep?.editing || false, preview: null, aiOpen: false };
    if (window.Vista) { window.Vista.project(host, p, ctx, B, PRESETS, fill); return; }
    draw();
  }

  function draw() {
    const { host } = S;
    host.innerHTML = '';
    host.className = 'hub' + (S.editing ? ' editing' : '');
    // Werkzeugleiste
    const tool = el('div', 'hubtool');
    if (S.preview) {
      tool.append(el('span', 'ttl', 'Vorschlag der KI – so könnte dein Hub aussehen'), el('span', 'spacer'),
        btn('Übernehmen', () => { S.preview = null; S.editing = true; save(); draw(); api().toast('Hub übernommen'); }, 'primary'),
        btn('Verwerfen', () => { S.items = S.preview; S.preview = null; S.editing = S.wasEditing; draw(); }));
    } else if (S.editing) {
      tool.append(el('span', 'ttl', 'Anpassen – Bausteine frei ziehen, Ecke unten rechts = Größe, zurück in den Baukasten = entfernen'), el('span', 'spacer'));
      const sel = el('select');
      sel.append(el('option', null, 'Startvorlage …'));
      for (const k of Object.keys(PRESETS)) sel.append(el('option', null, k));
      sel.addEventListener('change', () => {
        const k = sel.value;
        if (!PRESETS[k]) return;
        if (S.items.length && !confirm(`Aufstellung durch die Vorlage „${k}“ ersetzen?`)) { sel.selectedIndex = 0; return; }
        S.items = clone(PRESETS[k]); save(); draw();
      });
      tool.append(sel, btn('Mit KI einrichten', () => { S.aiOpen = !S.aiOpen; draw(); }),
        btn('Zurücksetzen', () => {
          if (!confirm('Eigene Aufstellung löschen und die Standard-Ansicht zeigen? (Baustein-Dateien bleiben)')) return;
          clearTimeout(saveTimer);
          invoke('hub_save', { name: S.p.name, data: '' }).catch((e) => api().toast(String(e), true));
          S.items = clone(PRESETS.Standard); S.saved = false; draw();
        }),
        btn('Fertig', () => { S.editing = false; S.aiOpen = false; draw(); }, 'primary'));
    } else {
      tool.append(el('span', 'spacer'));
      if (window.UBTerminal) {
        const ki = el('select');
        ki.title = 'Welche KI im Terminal?';
        for (const k of window.UBTerminal.kis()) ki.append(el('option', null, k));
        ki.value = localStorage.getItem('ub.term.last') && window.UBTerminal.kis().includes(localStorage.getItem('ub.term.last')) ? localStorage.getItem('ub.term.last') : 'Claude';
        const th = btn('Terminal hier', () => window.UBTerminal.openProject(S.p.name, ki.value));
        th.title = 'KI im Ordner dieses Projekts starten (oder im Code-Ordner, wenn in der Projektnotiz „code: …“ steht)';
        tool.append(ki, th);
      }
      tool.append(btn('Mit KI einrichten', () => { S.aiOpen = !S.aiOpen; draw(); }), btn('Anpassen', () => { S.editing = true; draw(); }));
    }
    host.append(tool);
    if (S.aiOpen && !S.preview) host.append(aiBox());
    if (!S.saved && !S.editing && !S.preview && !S.aiOpen) {
      const hint = el('div', 'hubhint');
      hint.append(el('span', null, 'Standard-Ansicht. Bau dir den Hub für dieses Projekt selbst („Anpassen“) oder lass die KI fragen, wie du ihn dir vorstellst.'));
      host.append(hint);
    }
    const body = el('div', 'hubbody');
    if (S.editing && !S.preview) body.append(palette());
    S.gridEl = grid();
    body.append(S.gridEl);
    host.append(body);
  }

  function btn(label, fn, cls = '') { const b = el('button', 'btn ' + cls, label); b.addEventListener('click', fn); return b; }

  // ---------- Raster ----------
  function grid() {
    const g = el('div', 'hubgrid');
    const bottom = S.items.reduce((m, it) => Math.max(m, it.y + it.h), 0);
    const rows = Math.max(S.editing ? bottom + 8 : bottom, S.editing ? 16 : 1);
    g.style.gridTemplateRows = `repeat(${rows}, ${ROW}px)`;
    if (!S.items.length) {
      const e = el('div', 'hubempty', S.editing ? 'Bausteine aus dem Baukasten links hierher ziehen' : 'Leer. Unter „Anpassen“ Bausteine hineinziehen.');
      e.style.gridArea = '1 / 1 / 4 / -1';
      g.append(e);
    }
    for (const it of S.items) g.append(block(it));
    return g;
  }
  function place(sec, it) { sec.style.gridArea = `${it.y + 1} / ${it.x + 1} / span ${it.h} / span ${it.w}`; }
  function cellAt(g, cx, cy) {
    const r = g.getBoundingClientRect();
    const cw = (r.width + GAP) / COLS;
    return { x: Math.floor((cx - r.left) / cw), y: Math.floor((cy - r.top) / (ROW + GAP)), cw };
  }

  function block(it) {
    const d = B[it.t];
    const sec = el('section', 'hb');
    place(sec, it);
    const head = el('div', 'hbh');
    head.append(el('span', 'wt', it.title || d.name));
    if (S.editing) head.append(el('span', 'hbg', d.g));
    head.append(el('span', 'spacer'));
    const body = el('div', 'hbb');
    sec.append(head, body);
    if (S.editing && !S.preview) {
      const x = el('button', 'x', '×');
      x.title = 'Entfernen (zurück in den Baukasten)';
      x.addEventListener('pointerdown', (e) => e.stopPropagation());
      x.addEventListener('click', () => { S.items = S.items.filter((o) => o !== it); save(); draw(); });
      head.append(x);
      head.addEventListener('pointerdown', (e) => dragItem(e, sec, it));
      const res = el('div', 'hbres');
      res.title = 'Größe ändern';
      res.addEventListener('pointerdown', (e) => resizeItem(e, sec, it));
      sec.append(res);
    }
    if (S.editing) body.append(el('p', 'muted small', d.desc + (d.f || it.f ? ' · ' + (it.f || d.f) : '')));
    else fill(body, it, d);
    return sec;
  }

  async function fill(body, it, d) {
    try {
      if (d.r) await d.r(body, it);
      else await rFile(body, it, d);
    } catch (e) { body.append(el('p', 'err', String(e))); }
  }

  // Baustein im Raster verschieben (frei; nur auf freie Felder)
  function dragItem(e, sec, it) {
    if (e.button !== 0 || e.target.closest('button,input,select,a')) return;
    e.preventDefault();
    const g = S.gridEl, start = cellAt(g, e.clientX, e.clientY);
    const ox = start.x - it.x, oy = start.y - it.y;
    const orig = { x: it.x, y: it.y };
    sec.classList.add('moving');
    const move = (ev) => {
      const c = cellAt(g, ev.clientX, ev.clientY);
      const t = { x: Math.max(0, Math.min(COLS - it.w, c.x - ox)), y: Math.max(0, c.y - oy), w: it.w, h: it.h };
      const pal = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.hubpal');
      sec.classList.toggle('bad', !pal && !free(t, it));
      sec.classList.toggle('out', !!pal);
      Object.assign(it, { x: t.x, y: t.y });
      place(sec, it);
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const pal = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.hubpal');
      if (pal) S.items = S.items.filter((o) => o !== it);
      else if (!free(it, it)) Object.assign(it, orig);
      save(); draw();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function resizeItem(e, sec, it) {
    e.preventDefault(); e.stopPropagation();
    const orig = { w: it.w, h: it.h };
    const move = (ev) => {
      const c = cellAt(S.gridEl, ev.clientX, ev.clientY);
      it.w = Math.max(2, Math.min(COLS - it.x, c.x - it.x + 1));
      it.h = Math.max(2, Math.min(24, c.y - it.y + 1));
      sec.classList.toggle('bad', !free(it, it));
      place(sec, it);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (!free(it, it)) Object.assign(it, orig);
      save(); draw();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // ---------- Baukasten (links, nur beim Anpassen) ----------
  function palette() {
    const pal = el('div', 'hubpal');
    pal.append(el('div', 'hubpalt', 'Baukasten'));
    const used = new Set(S.items.map(ident));
    for (const [g, list] of Object.entries(CAT)) {
      pal.append(el('div', 'sec', g));
      for (const [k, d] of Object.entries(list)) {
        const on = !d.multi && used.has(k);
        const li = el('div', 'hubli' + (on ? ' used' : ''));
        li.append(el('b', null, d.name), el('span', 'muted', d.desc));
        li.title = on ? 'Schon im Hub' : 'Ins Raster ziehen (oder klicken = an freie Stelle)';
        if (!on) li.addEventListener('pointerdown', (e) => dragNew(e, k, li));
        pal.append(li);
      }
    }
    return pal;
  }

  function dragNew(e, t, li) {
    if (e.button !== 0) return;
    e.preventDefault();
    const d = B[t];
    const ghost = el('div', 'hubghost', d.name);
    document.body.append(ghost);
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const pos = (ev) => { ghost.style.left = ev.clientX + 8 + 'px'; ghost.style.top = ev.clientY + 8 + 'px'; };
    pos(e);
    const move = (ev) => { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 4) moved = true; pos(ev); };
    const up = async (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      ghost.remove();
      const g = S.gridEl, r = g.getBoundingClientRect();
      const inGrid = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      if (moved && !inGrid) return;
      const it = { t };
      if (d.multi) {
        const n = prompt('Name der Notiz (wird als Datei im Projektordner angelegt), z. B. Marketing', '');
        if (!n || !n.trim()) return;
        const f = n.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
        if (!f) return;
        Object.assign(it, { f: f.toUpperCase() + '.md', title: n.trim().slice(0, 60) });
        if (S.items.some((o) => ident(o) === ident(it))) return api().toast('Diese Notiz ist schon im Hub', true);
      }
      let spot;
      if (moved) {
        const c = cellAt(g, ev.clientX, ev.clientY);
        const y = Math.max(0, c.y), x0 = Math.max(0, Math.min(COLS - 2, c.x));
        // an der Ablagestelle bleiben: notfalls schmaler (bis 3 Spalten), erst dann eine freie Stelle suchen
        for (let w = d.w; w >= 3 && !spot; w--) {
          const t = { x: Math.min(x0, COLS - w), y, w, h: d.h };
          if (free(t)) spot = t;
        }
        spot = spot || freeSpot(d.w, d.h, x0, y);
      } else spot = freeSpot(d.w, d.h);
      S.items.push(Object.assign(it, spot));
      save(); draw();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // ---------- Mit KI einrichten ----------
  function catalogText() {
    const lines = [];
    for (const [k, d] of Object.entries(B)) if (!d.multi) lines.push(`${k} – ${d.name} (${d.g}) – ${d.desc} · Standardgröße ${d.w}x${d.h}`);
    return lines.join('\n');
  }
  function infoText() {
    const p = S.p, rm = S.ctx.rm;
    const parts = [];
    if (rm?.goal || p.stage?.goal) parts.push('Endstand: ' + (rm?.goal || p.stage.goal));
    if (p.areas?.length) parts.push('Bereiche: ' + p.areas.map((a) => a.filter(Boolean).join(' ')).join(', '));
    if (rm?.phases?.length) parts.push('Etappen: ' + rm.phases.map((x) => x.name).join(' → '));
    if (S.ctx.next) parts.push('Nächster Schritt: ' + S.ctx.next);
    parts.push(p.open + p.done ? `${p.open} offene Aufgaben` : 'keine TASKS.md');
    return parts.join(' · ');
  }
  function aiBox() {
    const box = el('div', 'hubai');
    box.append(el('div', 'rlabel', 'Mit KI einrichten'));
    box.append(el('p', 'muted small', 'Sag kurz, worum es in diesem Projekt geht und was du auf einen Blick sehen willst. Leer lassen = die KI entscheidet nach Hauptnotiz und Roadmap. Gespeichert wird erst, wenn du den Vorschlag übernimmst.'));
    const ta = el('textarea');
    ta.rows = 3;
    ta.placeholder = 'Mir ist wichtig: Kunden im Blick, offene Angebote, was diese Woche ansteht …';
    const err = el('p', 'err');
    err.hidden = true;
    const row = el('div', 'row');
    const go = btn('Vorschlag mit Gemini', async () => {
      go.disabled = true; go.textContent = 'Gemini denkt … (bis 2 Min.)'; err.hidden = true;
      try { showPreview(await invoke('hub_ai', { name: S.p.name, wish: ta.value, catalog: catalogText(), info: infoText() })); }
      catch (e) { err.textContent = String(e); err.hidden = false; go.disabled = false; go.textContent = 'Vorschlag mit Gemini'; }
    }, 'primary');
    const cp = btn('Prompt kopieren (andere KI)', async () => {
      try {
        await navigator.clipboard.writeText(await invoke('hub_prompt', { name: S.p.name, wish: ta.value, catalog: catalogText(), info: infoText() }));
        api().toast('Prompt kopiert – in Claude, ChatGPT o. Ä. einfügen, Antwort unten einfügen');
        paste.hidden = false;
      } catch (e) { err.textContent = String(e); err.hidden = false; }
    });
    row.append(go, cp);
    const paste = el('div', 'row');
    paste.hidden = true;
    const pi = el('textarea');
    pi.rows = 2;
    pi.placeholder = 'Antwort der KI hier einfügen ([{"t":"next", …}])';
    paste.append(pi, btn('Einlesen', async () => {
      if (!pi.value.trim()) { err.textContent = 'Erst die Antwort der KI einfügen.'; err.hidden = false; return; }
      try { showPreview(await invoke('hub_parse', { text: pi.value })); } catch (e) { err.textContent = String(e); err.hidden = false; }
    }));
    box.append(ta, row, paste, err);
    return box;
  }
  function showPreview(json) {
    const list = sanitize(JSON.parse(json));
    if (!list.length) throw new Error('Der Vorschlag enthält keine bekannten Bausteine.');
    S.preview = S.items; // alte Aufstellung für „Verwerfen“
    S.wasEditing = S.editing;
    S.items = list;
    S.aiOpen = false;
    S.editing = false;
    draw();
  }

  // ---------- Inhalte der Bausteine ----------
  function rNext(b) {
    const n = el('div', 'pnext hubnext');
    b.append(n);
    return S.ctx.nextCard(n, S.p, S.ctx.next, S.ctx.reload);
  }
  function rWeg(b) {
    if (S.ctx.rm?.phases?.length && window.UBRoadmap?.path) return window.UBRoadmap.path(b, S.ctx.rm, S.ctx.reload);
    // Ohne Etappen: die Aufgaben des Projekts sind der Weg
    if (S.ctx.hasTasks) return rTasks(b);
    b.append(el('p', 'muted', 'Noch keine Etappen oder Aufgaben. Leg in TASKS.md Aufgaben an oder lass die KI eine Roadmap vorschlagen.'));
  }
  function rStand(b) {
    if (window.UBReport) return window.UBReport.render(b, S.p, { hideNext: true });
  }
  async function rTasks(b) {
    if (!S.ctx.hasTasks) { b.append(el('p', 'muted', 'Dieses Projekt hat keine TASKS.md.')); return; }
    const t = el('div', 'tools');
    S.ctx.doneToggle(t, S.ctx.reload);
    b.append(t);
    S.ctx.taskList(b, S.ctx.tasksFile, await invoke('tasks', { rel: S.ctx.tasksFile }));
  }
  async function rKi(b) {
    const o = await invoke('orders');
    const mine = o.orders.filter((x) => x.text.includes(S.p.name));
    const open = mine.filter((x) => !x.done);
    if (!open.length) b.append(el('p', 'muted', 'Keine offenen KI-Aufträge zu diesem Projekt.'));
    // Neuer Auftrag direkt hier: landet in AUFTRAEGE.md, gestartet wird erst über „KI-Aufträge“ bzw. den Wächter.
    const f = el('div', 'kiNew');
    const sel = el('select');
    for (const a of ['Claude', 'Codex', 'Gemini']) { const o = el('option', null, a); o.value = a; sel.append(o); }
    const inp = el('input');
    inp.type = 'text';
    inp.placeholder = 'Neuer Auftrag an die KI …';
    const add = el('button', 'btn small', 'Anlegen');
    const go = async () => {
      if (!inp.value.trim()) return inp.focus();
      add.disabled = true;
      try {
        await invoke('add_order', { agent: sel.value, text: S.p.name + ': ' + inp.value.trim(), date: window.UBPanels.api.shortDate() });
        window.UBPanels.toast('Auftrag an ' + sel.value + ' angelegt');
        b.replaceChildren(); rKi(b);
      } catch (e) { add.disabled = false; window.UBPanels.toast(String(e), true); }
    };
    add.addEventListener('click', go);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    f.append(sel, inp, add);
    b.append(f);
    for (const x of open.concat(mine.filter((x) => x.done).slice(0, open.length ? 0 : 3))) {
      const live = o.runs.some((r) => r.status === 'läuft' && r.order === x.raw);
      const d = el('div', 'lrow');
      d.append(el('span', 'agent ' + x.agent, x.agent), el('span', 'tx', x.text), el('span', 'rt', x.done ? 'erledigt' : live ? 'läuft' : x.waiting != null ? 'wartet' : 'offen'));
      b.append(d);
    }
  }
  function rMindmap(b) {
    b.append(btn('Mindmap öffnen', async () => {
      try {
        const rel = await invoke('project_mindmap', { name: S.p.name });
        window.UBMindmap.show(rel, { panel: 'projects', back: S.ctx.reload, backLabel: S.p.name });
      } catch (e) { api().toast(String(e), true); }
    }));
  }
  async function rQuellen(b) {
    const d = await S.ctx.getDigest();
    if (!d.sources.length) return b.append(el('p', 'muted', 'Noch keine Quellen. In der Zentrale unter „Quellen“ einwerfen.'));
    const ul = el('ul');
    for (const s of d.sources) ul.append(el('li', null, s));
    b.append(ul);
  }
  async function rVerlauf(b) {
    const d = await S.ctx.getDigest();
    if (!d.log.length) return b.append(el('p', 'muted', 'Noch keine Einträge im CHANGE-LOG.'));
    const ul = el('ul', 'plog');
    for (const s of d.log.slice(0, 40)) ul.append(el('li', null, s));
    b.append(ul);
  }
  function rDateien(b) {
    const t = el('div', 'tools');
    for (const f of S.p.files) t.append(api().fileLink(f, f.split('/').pop().replace(/\.md$/, '')));
    if (S.p.roadmap) t.append(api().fileLink(S.p.roadmap, 'Roadmap'));
    b.append(t);
  }
  // Baustein mit eigener Datei: Aufgaben zum Abhaken, sonst die Notiz als Text
  async function rFile(b, it, d) {
    const file = it.f || d.f, title = it.title || d.name;
    const rel = await invoke('hub_note', { name: S.p.name, file, tpl: null });
    if (!rel) {
      b.append(el('p', 'muted', `Noch keine ${file} im Projektordner.`));
      b.append(btn('Anlegen', async () => {
        try { await invoke('hub_note', { name: S.p.name, file, tpl: fileTpl(title, d.tpl || ['']) }); b.innerHTML = ''; rFile(b, it, d); }
        catch (e) { api().toast(String(e), true); }
      }));
      return;
    }
    const tools = el('div', 'tools');
    tools.append(api().fileLink(rel, 'Datei öffnen'));
    b.append(tools);
    const list = await invoke('tasks', { rel }).catch(() => []);
    if (list.length) return S.ctx.taskList(b, rel, list);
    const note = await invoke('open_note', { rel });
    const h = el('div', 'hbnote');
    h.innerHTML = note.html; h.setAttribute('translate', 'no');
    h.querySelector('h1')?.remove();
    b.append(h);
  }

  window.UBHub = { render, B, PRESETS };
})();
