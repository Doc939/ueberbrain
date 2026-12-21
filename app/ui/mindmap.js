// Ordo – Mindmap pro Idee/Projekt (Phase 7): Knoten anlegen, ziehen, auf-/zuklappen,
// mit KI ausbauen (Gemini), Vorschläge annehmen/verwerfen, als Projekt starten.
// Gespeichert wird als Markdown-Liste (Obsidian-lesbar), Aufgaben-Knoten sind "- [ ] …".
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const api = () => window.UBPanels.api;
  const LKEY = 'ub.mm.layout';
  let S = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // ---------- Markdown <-> Baum ----------
  let uid = 0;
  const mk = (text, task = null) => ({ id: ++uid, text, task, kids: [], open: true, sug: false, busy: false });

  function parse(md) {
    const lines = md.replace(/\r/g, '').split('\n');
    const head = [];
    let i = 0;
    while (i < lines.length && !/^[-*+] /.test(lines[i])) head.push(lines[i++]);
    let root = null;
    const stack = [];
    for (; i < lines.length; i++) {
      const m = lines[i].match(/^([ \t]*)[-*+] (.*)$/);
      if (!m) continue;
      const ind = m[1].replace(/\t/g, '    ').length;
      let t = m[2].trim(), task = null;
      const tm = t.match(/^\[([ xX])\]\s+(.*)$/);
      if (tm) { task = tm[1] !== ' '; t = tm[2]; }
      const n = mk(t, task);
      while (stack.length && stack[stack.length - 1].ind >= ind) stack.pop();
      if (stack.length) stack[stack.length - 1].n.kids.push(n);
      else if (!root) root = n;
      else root.kids.push(n);
      stack.push({ ind, n });
    }
    while (head.length && !head[head.length - 1].trim()) head.pop();
    if (!root) root = mk('Neue Idee');
    if (!head.length) head.push('# Mindmap: ' + root.text);
    return { head, root };
  }

  function listText(withSug = false) {
    const out = [];
    const walk = (n, d) => {
      if (n.sug && !withSug) return;
      const box = n.task === null ? '' : n.task ? '[x] ' : '[ ] ';
      out.push('\t'.repeat(d) + '- ' + box + n.text.replace(/\s*\n\s*/g, ' '));
      n.kids.forEach((k) => walk(k, d + 1));
    };
    walk(S.root, 0);
    return out.join('\n');
  }
  const serialize = () => S.head.join('\n') + '\n\n' + listText() + '\n';

  function parentOf(n, cur = S.root) {
    for (const k of cur.kids) {
      if (k === n) return cur;
      const p = parentOf(n, k);
      if (p) return p;
    }
    return null;
  }
  const isInside = (a, b) => a === b || b.kids.some((k) => isInside(a, k)); // a in b?
  function pathText(n) {
    const parts = [];
    for (let c = n; c; c = parentOf(c)) parts.unshift(c.text);
    return parts.join(' › ');
  }
  const count = (n) => n.kids.reduce((s, k) => s + 1 + count(k), 0);

  // ---------- Speichern / Rückgängig ----------
  function changed() {
    const text = serialize();
    if (text !== S.last) {
      S.undo.push(S.last);
      if (S.undo.length > 80) S.undo.shift();
      S.last = text;
      status('…');
      clearTimeout(S.timer);
      S.timer = setTimeout(save, 500);
    }
    render();
  }
  async function save() {
    clearTimeout(S.timer);
    S.timer = null;
    const st = S;
    try {
      await invoke('mindmap_save', { rel: st.rel, text: st.last });
      if (S === st) status('gespeichert');
    } catch (e) {
      api().toast(String(e), true);
      if (S === st) status('nicht gespeichert');
    }
  }
  function undo() {
    const prev = S.undo.pop();
    if (prev == null) return api().toast('Nichts zum Rückgängigmachen');
    const p = parse(prev);
    S.head = p.head;
    S.root = p.root;
    S.sel = S.root;
    S.last = prev;
    status('…');
    clearTimeout(S.timer);
    S.timer = setTimeout(save, 300);
    render();
  }
  function status(t) { if (S?.statusEl) S.statusEl.textContent = t; }

  // ---------- Bearbeiten ----------
  function addChild(n, text = '') {
    const k = mk(text, n.task !== null && n !== S.root ? false : null);
    n.kids.push(k);
    n.open = true;
    S.sel = k;
    render();
    edit(k, true);
  }
  function addSibling(n) {
    const p = parentOf(n);
    if (!p) return addChild(n);
    const k = mk('', n.task !== null ? false : null);
    p.kids.splice(p.kids.indexOf(n) + 1, 0, k);
    S.sel = k;
    render();
    edit(k, true);
  }
  function remove(n) {
    const p = parentOf(n);
    if (!p) return api().toast('Die Mitte bleibt – umbenennen geht mit Doppelklick');
    const i = p.kids.indexOf(n);
    p.kids.splice(i, 1);
    S.sel = p.kids[i] || p.kids[i - 1] || p;
    changed();
  }
  function edit(n, fresh = false) {
    const box = S.stage.querySelector(`[data-id="${n.id}"] .tx`);
    if (!box) return;
    S.editing = n;
    box.contentEditable = 'true';
    box.focus();
    document.getSelection().selectAllChildren(box);
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      S.editing = null;
      const t = box.textContent.trim();
      if (keep && t) { n.text = t; changed(); }
      else if (fresh) { const p = parentOf(n); if (p) p.kids.splice(p.kids.indexOf(n), 1); S.sel = p || S.root; render(); }
      else render();
    };
    box.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const had = box.textContent.trim();
        finish(true);
        if (fresh && had) addSibling(n); // schnell mehrere Punkte nacheinander eintippen
      }
      else if (e.key === 'Tab') { e.preventDefault(); finish(true); if (n.text) addChild(n); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    box.addEventListener('blur', () => finish(true));
  }

  async function ai(n, action) {
    if (n.busy) return;
    n.busy = true;
    render();
    const label = { ausbauen: 'Ausbauen', hinterfragen: 'Hinterfragen', schritte: 'Nächste Schritte' }[action];
    try {
      const list = await invoke('mindmap_ai', { outline: listText(), node: pathText(n), action });
      for (const t of list) {
        const k = mk(t, action === 'schritte' ? false : null);
        k.sug = true;
        k.kind = action;
        n.kids.push(k);
      }
      n.open = true;
      S.fitted = false; // neue Vorschläge sichtbar machen
      api().toast(`${label}: ${list.length} Vorschläge – ✓ annehmen, ✕ verwerfen`);
    } catch (e) {
      api().toast(String(e), true);
    } finally {
      n.busy = false;
      render();
    }
  }
  function decide(n, keep) {
    if (keep) { n.sug = false; changed(); return; }
    const p = parentOf(n);
    if (p) p.kids.splice(p.kids.indexOf(n), 1);
    render();
  }
  function decideAll(keep) {
    const walk = (n) => {
      n.kids = n.kids.filter((k) => keep || !k.sug);
      n.kids.forEach((k) => { if (keep) k.sug = false; walk(k); });
    };
    walk(S.root);
    changed();
  }
  const hasSug = (n = S.root) => n.kids.some((k) => k.sug || hasSug(k));

  // ---------- Darstellung ----------
  const VG = 10, HG = 54;

  function render() {
    if (!S) return;
    const stage = S.stage;
    stage.innerHTML = '';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    stage.append(svg);
    const vis = [];
    const walk = (n, depth, color, parent) => {
      n._d = depth; n._c = color; n._p = parent;
      vis.push(n);
      if (n.open) n.kids.forEach((k, i) => walk(k, depth + 1, depth === 0 ? `var(--c${(i % 4) + 1})` : color, n));
    };
    walk(S.root, 0, 'var(--accent)', null);
    for (const n of vis) {
      const d = el('div', 'mmn d' + Math.min(n._d, 3));
      d.dataset.id = n.id;
      d.style.setProperty('--bc', n._c);
      if (n === S.sel) d.classList.add('sel');
      if (n.sug) d.classList.add('sug', 'k-' + (n.kind || 'x'));
      if (n.busy) d.classList.add('busy');
      if (n.task !== null) {
        d.classList.add('task');
        if (n.task) d.classList.add('done');
        const ck = el('span', 'ck', n.task ? '✓' : '');
        ck.title = n.task ? 'Wieder offen' : 'Erledigt';
        ck.addEventListener('pointerdown', (e) => e.stopPropagation());
        ck.addEventListener('click', (e) => { e.stopPropagation(); n.task = !n.task; changed(); });
        d.append(ck);
      }
      d.append(el('span', 'tx', n.text || ' '));
      if (n.kids.length && !n.open) {
        const f = el('span', 'fold', '+' + count(n));
        f.title = 'Aufklappen';
        d.append(f);
      }
      if (n.sug) {
        const y = el('button', 'yes', '✓'), x = el('button', 'no', '✕');
        y.title = 'Annehmen'; x.title = 'Verwerfen';
        for (const b of [y, x]) b.addEventListener('pointerdown', (e) => e.stopPropagation());
        y.addEventListener('click', (e) => { e.stopPropagation(); decide(n, true); });
        x.addEventListener('click', (e) => { e.stopPropagation(); decide(n, false); });
        d.append(y, x);
      }
      d.addEventListener('pointerdown', (e) => nodeDown(e, n, d));
      d.addEventListener('dblclick', (e) => { e.stopPropagation(); S.sel = n; edit(n); });
      stage.append(d);
      n._el = d;
      n._w = d.offsetWidth;
      n._h = d.offsetHeight;
    }
    (S.layout === 'radial' ? layoutRadial : layoutMap)(S.root);
    let paths = '';
    for (const n of vis) {
      n._el.style.left = n._x - n._w / 2 + 'px';
      n._el.style.top = n._y - n._h / 2 + 'px';
      const p = n._p;
      if (!p) continue;
      const w = n._d === 1 ? 2.6 : 1.6;
      let dpath;
      if (S.layout === 'radial') {
        const mx = (p._x + n._x) / 2, my = (p._y + n._y) / 2;
        dpath = `M${p._x},${p._y} Q${mx + (p._y - n._y) * 0.12},${my - (p._x - n._x) * 0.12} ${n._x},${n._y}`;
      } else {
        const s = n._side;
        const x1 = p._x + s * (p._w / 2), x2 = n._x - s * (n._w / 2), mx = (x1 + x2) / 2;
        dpath = `M${x1},${p._y} C${mx},${p._y} ${mx},${n._y} ${x2},${n._y}`;
      }
      paths += `<path d="${dpath}" stroke="${n._c}" stroke-width="${w}" fill="none" stroke-linecap="round"${n.sug ? ' stroke-dasharray="4 5" opacity=".6"' : ''}/>`;
    }
    svg.innerHTML = paths;
    applyView();
    S.bulk.hidden = !hasSug();
    if (S.title) S.title.textContent = S.root.text;
    if (!S.fitted) { S.fitted = true; fit(); }
  }

  function layoutMap(root) {
    const sh = (n) => (n._sh = n.open && n.kids.length ? Math.max(n._h, n.kids.reduce((s, k) => s + sh(k), 0) + VG * (n.kids.length - 1)) : n._h);
    root.kids.forEach(sh);
    const place = (n, x, y, side) => {
      n._x = x; n._y = y; n._side = side;
      if (!n.open || !n.kids.length) return;
      const total = n.kids.reduce((s, k) => s + k._sh, 0) + VG * (n.kids.length - 1);
      let cy = y - total / 2;
      for (const k of n.kids) {
        place(k, x + side * (n._w / 2 + HG + k._w / 2), cy + k._sh / 2, side);
        cy += k._sh + VG;
      }
    };
    root._x = 0; root._y = 0;
    if (!root.open) return;
    const R = [], L = [];
    let hr = 0, hl = 0;
    for (const k of root.kids) {
      if (hr <= hl) { R.push(k); hr += k._sh + VG * 2; } else { L.push(k); hl += k._sh + VG * 2; }
    }
    for (const [group, side] of [[R, 1], [L, -1]]) {
      const total = group.reduce((s, k) => s + k._sh, 0) + VG * 2 * Math.max(0, group.length - 1);
      let cy = -total / 2;
      for (const k of group) {
        place(k, side * (root._w / 2 + HG + 16 + k._w / 2), cy + k._sh / 2, side);
        cy += k._sh + VG * 2;
      }
    }
  }

  function layoutRadial(root) {
    const leaves = (n) => (n._lv = n.open && n.kids.length ? n.kids.reduce((s, k) => s + leaves(k), 0) : 1);
    leaves(root);
    const place = (n, a0, a1, depth) => {
      const a = (a0 + a1) / 2, r = depth === 0 ? 0 : 140 + (depth - 1) * 150;
      n._x = Math.cos(a) * r * 1.45;
      n._y = Math.sin(a) * r;
      if (!n.open) return;
      let s = a0;
      for (const k of n.kids) {
        const span = ((a1 - a0) * k._lv) / n._lv;
        place(k, s, s + span, depth + 1);
        s += span;
      }
    };
    place(root, -Math.PI / 2, Math.PI * 1.5, 0);
    root._x = 0; root._y = 0;
  }

  // ---------- Ansicht: verschieben, zoomen, einpassen ----------
  function applyView() {
    const v = S.view;
    S.stage.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
    placeBar();
  }
  function fit() {
    const ns = [];
    const walk = (n) => { ns.push(n); if (n.open) n.kids.forEach(walk); };
    walk(S.root);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of ns) {
      x0 = Math.min(x0, n._x - n._w / 2); x1 = Math.max(x1, n._x + n._w / 2);
      y0 = Math.min(y0, n._y - n._h / 2); y1 = Math.max(y1, n._y + n._h / 2);
    }
    const W = S.vp.clientWidth, H = S.vp.clientHeight;
    const z = Math.max(0.3, Math.min(1.15, (W - 80) / (x1 - x0 || 1), (H - 190) / (y1 - y0 || 1)));
    S.view = { z, x: W / 2 - ((x0 + x1) / 2) * z, y: (H - 70) / 2 - ((y0 + y1) / 2) * z + 10 };
    applyView();
  }

  function placeBar() {
    const bar = S.bar, n = S.sel;
    if (!n || !n._el || S.editing === n || n.sug) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.querySelector('.tk').textContent = n.task === null ? '☐ Aufgabe' : '✕ keine Aufgabe';
    bar.querySelector('.rm').disabled = n === S.root;
    // feste Werkzeugleiste unten in der Mitte – verdeckt nie Knoten
    bar.querySelector('.who').textContent = n.text.length > 28 ? n.text.slice(0, 27) + '…' : n.text;
  }

  function nodeDown(e, n, d) {
    if (e.button !== 0 || S.editing) return;
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY;
    let drag = false, target = null;
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!drag && Math.hypot(dx, dy) < 6) return;
      if (!drag) {
        if (n === S.root) return; // Mitte bleibt in der Mitte
        drag = true;
        d.classList.add('dragging');
        S.vp.classList.add('dragnode');
      }
      d.style.transform = `translate(${dx / S.view.z}px, ${dy / S.view.z}px)`;
      const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.mmn');
      const t = hit && find(+hit.dataset.id);
      if (target?._el) target._el.classList.remove('drop');
      target = t && t !== n && !isInside(t, n) && !t.sug ? t : null;
      if (target) target._el.classList.add('drop');
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      S.vp.classList.remove('dragnode');
      if (!drag) {
        if (e.target.closest('.fold')) { n.open = true; S.sel = n; render(); return; }
        S.sel = n;
        render();
        return;
      }
      if (target) {
        const p = parentOf(n);
        p.kids.splice(p.kids.indexOf(n), 1);
        target.kids.push(n);
        target.open = true;
        S.sel = n;
        changed();
      } else render();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }
  function find(id, n = S.root) {
    if (n.id === id) return n;
    for (const k of n.kids) { const f = find(id, k); if (f) return f; }
    return null;
  }

  function wireViewport(vp) {
    vp.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.mmbar')) return;
      const sx = e.clientX - S.view.x, sy = e.clientY - S.view.y;
      let moved = false;
      vp.classList.add('pan');
      const move = (ev) => { moved = true; S.view.x = ev.clientX - sx; S.view.y = ev.clientY - sy; applyView(); };
      const up = () => {
        vp.classList.remove('pan');
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        if (!moved) { S.sel = null; render(); }
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
    vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = vp.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top, v = S.view;
      const z = Math.max(0.25, Math.min(2.5, v.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      v.x = mx - ((mx - v.x) * z) / v.z;
      v.y = my - ((my - v.y) * z) / v.z;
      v.z = z;
      applyView();
    }, { passive: false });
  }

  document.addEventListener('keydown', (e) => {
    if (!S || !document.body.contains(S.vp) || S.editing) return;
    if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
    const n = S.sel;
    if (!n) { if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); S.sel = S.root; render(); } return; }
    const p = parentOf(n);
    const go = (m) => { if (m) { S.sel = m; render(); } };
    switch (e.key) {
      case 'Tab': e.preventDefault(); addChild(n); break;
      case 'Enter': e.preventDefault(); addSibling(n); break;
      case 'F2': e.preventDefault(); edit(n); break;
      case 'Delete': case 'Backspace': e.preventDefault(); remove(n); break;
      case ' ': e.preventDefault(); if (n.kids.length) { n.open = !n.open; render(); } break;
      case 'Escape': S.sel = null; render(); break;
      case 'ArrowLeft': e.preventDefault(); go(n._side === -1 && n.open ? n.kids[0] : p); break;
      case 'ArrowRight': e.preventDefault(); go(n._side === -1 ? p : n.open && n.kids[0]); break;
      case 'ArrowUp': if (p) { e.preventDefault(); go(p.kids[p.kids.indexOf(n) - 1]); } break;
      case 'ArrowDown': if (p) { e.preventDefault(); go(p.kids[p.kids.indexOf(n) + 1]); } break;
    }
  });

  // ---------- Seite ----------
  function makeBar() {
    const bar = el('div', 'mmbar');
    bar.append(el('span', 'who'), el('span', 'sep'));
    const b =(label, cls, fn, title) => {
      const x = el('button', cls, label);
      if (title) x.title = title;
      x.addEventListener('click', (e) => { e.stopPropagation(); if (S.sel) fn(S.sel); });
      bar.append(x);
    };
    b('+ Unterpunkt', '', addChild, 'Tab');
    b('☐ Aufgabe', 'tk', (n) => { n.task = n.task === null ? false : null; changed(); }, 'Als Aufgabe markieren – wird beim Projektstart zu TASKS.md');
    bar.append(el('span', 'sep'));
    // R19 (Rami 21.12.): ein KI-Knopf statt drei
    b('✦ Weiterdenken', 'ki', (n) => ai(n, 'ausbauen'), 'KI schlägt Unterpunkte vor (startet nur auf Klick)');
    bar.append(el('span', 'sep'));
    b('Löschen', 'rm', remove, 'Entf');
    bar.addEventListener('pointerdown', (e) => e.stopPropagation());
    return bar;
  }

  function projectName(t) {
    return t.replace(/[^\p{L}\p{N} _.-]/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ').slice(0, 60).replace(/^\.+|\.+$/g, '');
  }

  async function startProject(btn) {
    const row = btn.parentElement;
    const input = el('input', 'mmname');
    input.type = 'text';
    input.value = projectName(S.root.text);
    input.placeholder = 'Projektname';
    const ok = el('button', 'btn primary', 'Anlegen');
    const no = el('button', 'btn', 'Abbrechen');
    btn.replaceWith(input, ok, no);
    input.focus();
    input.select();
    const back = () => { input.remove(); ok.remove(); no.replaceWith(btn); };
    no.addEventListener('click', back);
    const go = async () => {
      const name = input.value.trim();
      if (!name) return input.focus();
      ok.disabled = true;
      try {
        if (S.timer) await save();
        const [readme, st] = await invoke('mindmap_to_project', { rel: S.rel, name, date: api().today() });
        api().toast(`Projekt „${name}“ gestartet · ${st}`);
        open(readme);
      } catch (e) {
        ok.disabled = false;
        api().toast(String(e), true);
      }
    };
    ok.addEventListener('click', go);
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') back(); });
    void row;
  }

  /** Mindmap anzeigen. opts: panel (aktiver Reiter), back (Funktion), backLabel */
  async function show(rel, opts = {}) {
    window.UBNav?.enter('mm:' + rel, () => show(rel, opts));
    if (S?.timer) await save();
    const w = api().begin(opts.panel || 'ideas', 'Mindmap – ' + rel);
    w.classList.add('mmwrap');
    let md;
    try { md = await invoke('mindmap_load', { rel }); } catch (e) { w.append(el('p', 'err', 'Fehler: ' + e)); return; }
    const p = parse(md);
    S = { rel, head: p.head, root: p.root, sel: p.root, undo: [], last: '', timer: null, editing: null, fitted: false,
      layout: localStorage.getItem(LKEY) || 'map', view: { x: 0, y: 0, z: 1 } };
    S.last = serialize();

    const head = el('div', 'mmhead');
    
    S.title = el('h1');
    S.statusEl = el('span', 'mmstat', md ? 'gespeichert' : 'neu');
    const seg = el('div', 'seg');
    for (const [v, t] of [['map', 'Mindmap'], ['radial', 'Radial']]) {
      const b = el('button', v === S.layout ? 'on' : '', t);
      b.addEventListener('click', () => {
        S.layout = v;
        localStorage.setItem(LKEY, v);
        seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        S.fitted = false;
        render();
      });
      seg.append(b);
    }
    const fitB = el('button', 'btn', 'Einpassen');
    fitB.addEventListener('click', fit);
    const file = el('a', 'linkish', 'Datei');
    file.addEventListener('click', async () => { if (S.timer) await save(); open(rel); });
    // R19: schlichter Kopf – Titel, „Als Projekt starten“ oben, „?“ statt Hilfetext
    void seg;
    const q = el('button', 'btn mmq', '?');
    q.title = 'Klick auf einen Punkt und tippen · Enter = Punkt daneben · Tab = Unterpunkt · Doppelklick = umbenennen · Entf = löschen · Ziehen = umhängen · Mausrad = zoomen · Strg+Z = rückgängig';
    q.addEventListener('click', () => S.vp.classList.toggle('showhelp'));
    head.append(S.title);
    if (rel.startsWith(UBPath.mindmaps + '/')) {
      const go = el('button', 'btn primary', '▶ Als Projekt starten');
      go.title = 'Legt ' + UBPath.projects + '/<Name> an: README mit der Gliederung, TASKS.md aus den Aufgaben-Knoten; die Mindmap zieht mit';
      go.addEventListener('click', () => startProject(go));
      head.append(go);
    }
    head.append(el('span', 'spacer'), S.statusEl, fitB, file, q);
    S.bulk = el('div', 'mmbulk');
    const ya = el('button', 'btn', '✓ alle annehmen'), na = el('button', 'btn', '✕ alle verwerfen');
    ya.addEventListener('click', () => decideAll(true));
    na.addEventListener('click', () => decideAll(false));
    S.bulk.append(el('span', null, 'KI-Vorschläge:'), ya, na);

    S.vp = el('div', 'mmvp');
    S.stage = el('div', 'mmstage');
    S.bar = makeBar();
    const help = el('div', 'mmhelp', 'Klick auf einen Punkt und tippen · Enter = Punkt daneben · Tab = Unterpunkt · Doppelklick = umbenennen · Entf = löschen · Ziehen = umhängen · Mausrad = zoomen · Strg+Z = rückgängig');
    S.vp.append(S.stage, S.bar, S.bulk, help);
    wireViewport(S.vp);
    w.append(head, S.vp);
    render();
    if (!md) save(); // neue Datei sofort anlegen
  }

  window.UBMindmap = { show, flush: () => (S?.timer ? save() : null), text: () => S && serialize() };
})();
