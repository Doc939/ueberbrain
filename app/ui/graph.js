// Ordo – Graph (Canvas, einfaches Kraft-Layout, ohne Bibliothek)
// E6 (20.12.2026): Ansicht „Projekte“ (Standard) – ein Kreis je Projekt, Farbe = Bereich, Linie = Verweise
// zwischen Projekten (dicker = mehr). „Alle Notizen“ wie bisher, mit Filter per Legende und ohne überlappende Namen.
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const COLORS = ['#8ab4ff', '#f2a65a', '#7fd19b', '#e58bd1', '#e6d36a', '#7ad3d8', '#c49bff', '#ff8a8a', '#a0c46b', '#d9a57e', '#9fb0c8'];
  const MKEY = 'ub.graph.mode';

  let canvas, ctx, data = null, projs = null, nodes = [], edges = [], adj = [];
  let view = { x: 0, y: 0, k: 1 };
  let hover = -1, currentId = null, onOpen = null, filter = null;
  let alpha = 0, raf = 0, wired = false, dirty = true;
  // W12 (Rami 21.12.): ruhiger Graph – Lage wird gemerkt, vorab eingeschwungen, nur bei Bedarf neu gezeichnet
  const cache = { projekte: new Map(), alle: new Map() };
  const seed = (id) => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 10000) / 10000; };
  const place = (id, i, n, r0, r1) => { const c = cache[mode].get(id); if (c) return { x: c.x, y: c.y }; const a = (i / n) * Math.PI * 2, r = r0 + seed(id) * r1; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; };
  const remember = () => { const m = cache[mode]; for (const p of nodes) m.set(p.id, { x: p.x, y: p.y }); };
  function settle() {
    const known = nodes.length && nodes.every((p) => cache[mode].has(p.id));
    alpha = known ? 0 : 1;
    const t0 = performance.now();
    while (alpha > 0.02 && performance.now() - t0 < 350) tick();
    alpha = Math.min(alpha, 0.15); // Rest läuft sanft aus
    remember();
    dirty = true;
  }
  let drag = null; // { node, sx, sy, moved }
  let mode = localStorage.getItem(MKEY) === 'alle' ? 'alle' : 'projekte';

  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

  function ownerOf(id) {
    for (const p of projs || []) {
      const base = (p.path || '').replace(/\.md$/, '');
      if (!base) continue;
      if (id === base + '.md' || id.startsWith(base + '/')) return p;
    }
    return null;
  }

  async function load() {
    data = await invoke('graph');
    try { projs = await invoke('projects'); } catch { projs = []; }
  }

  function legendRow(color, label, onClick, on) {
    const row = el('div', onClick ? 'lgrow click' + (on ? ' on' : '') : 'lgrow');
    const dot = el('span'); dot.style.background = color;
    row.append(dot, document.createTextNode(label));
    if (onClick) { row.title = 'Nur diese zeigen (nochmal klicken = alle)'; row.onclick = onClick; }
    return row;
  }

  function build() {
    const legend = document.getElementById('legend');
    legend.innerHTML = '';
    hover = -1;
    if (mode === 'alle') {
      const groups = [...new Set(data.nodes.map((n) => n.group))].sort();
      const color = Object.fromEntries(groups.map((g, i) => [g, COLORS[i % COLORS.length]]));
      nodes = data.nodes.map((n, i) => {
        const q = place(n.id, i, data.nodes.length, 150, 250);
        return { ...n, x: q.x, y: q.y, vx: 0, vy: 0, color: color[n.group], r: 3 + Math.min(9, Math.sqrt(n.links) * 1.6) };
      });
      edges = data.edges.map(([a, b]) => [a, b, 1]);
      for (const g of groups) legend.append(legendRow(color[g], g, () => { filter = filter === g ? null : g; build(); }, filter === g));
      info(`${nodes.length} Notizen · ${edges.length} Verknüpfungen · Legende anklicken = nur diesen Ordner · Klick = öffnen`);
    } else {
      const agg = new Map(); // Schlüssel → Knoten
      const keyOf = data.nodes.map((n) => {
        const p = ownerOf(n.id);
        const key = p ? 'p:' + p.name : 'o:' + n.group;
        if (!agg.has(key)) {
          const area = p?.areas?.[0]?.[0] || '';
          agg.set(key, p
            ? { id: key, name: p.name, kind: 'projekt', area, color: (area && window.UBArea?.color(area)) || '#7fd19b', count: 0, open: p.open, done: p.done }
            : { id: key, name: n.group === '(Wurzel)' ? 'Hauptordner' : n.group, kind: 'ordner', group: n.group, color: '#9fb0c8', count: 0 });
        }
        agg.get(key).count++;
        return key;
      });
      const list = [...agg.values()].filter((x) => x.kind === 'projekt' || x.count >= 2);
      const index = new Map(list.map((x, i) => [x.id, i]));
      const weight = new Map();
      for (const [a, b] of data.edges) {
        const ka = index.get(keyOf[a]), kb = index.get(keyOf[b]);
        if (ka == null || kb == null || ka === kb) continue;
        const k = ka < kb ? ka + ',' + kb : kb + ',' + ka;
        weight.set(k, (weight.get(k) || 0) + 1);
      }
      nodes = list.map((x, i) => {
        const q = place(x.id, i, list.length, 120, 160);
        return { ...x, x: q.x, y: q.y, vx: 0, vy: 0, r: Math.min(26, 7 + Math.sqrt(x.count) * 2.2), links: 0 };
      });
      edges = [...weight.entries()].map(([k, w]) => { const [a, b] = k.split(',').map(Number); return [a, b, w]; });
      const areas = new Map();
      for (const n of nodes) if (n.kind === 'projekt') areas.set(n.area || 'Ohne Bereich', n.color);
      for (const [a, c] of [...areas.entries()].sort()) legend.append(legendRow(c, a));
      legend.append(legendRow('#9fb0c8', 'Weitere Ordner (z. B. Wissen)'));
      const np = nodes.filter((n) => n.kind === 'projekt').length;
      info(`Wie deine Projekte zusammenhängen: ${np} Projekte · ${edges.length} Verbindungen · Größe = Anzahl Notizen · Linie = Verweise (dicker = mehr) · Klick = öffnen`);
    }
    adj = nodes.map(() => new Set());
    for (const [a, b] of edges) { adj[a].add(b); adj[b].add(a); }
    nodes.forEach((n, i) => { n.links = adj[i].size; });
    settle();
    drawBar();
  }

  function info(t) { const i = document.getElementById('graphInfo'); if (i) i.textContent = t; }

  function drawBar() {
    let bar = document.getElementById('graphBar');
    if (!bar) {
      bar = el('div', 'graphBar'); bar.id = 'graphBar';
      document.getElementById('graphView').append(bar);
    }
    bar.innerHTML = '';
    for (const [m, label] of [['projekte', 'Projekte'], ['alle', 'Alle Notizen']]) {
      const b = el('button', 'gbtn' + (mode === m ? ' on' : ''), label);
      b.type = 'button';
      b.onclick = () => { if (mode === m) return; mode = m; filter = null; localStorage.setItem(MKEY, m); view = { x: 0, y: 0, k: 1 }; build(); };
      bar.append(b);
    }
  }

  function tick() {
    const n = nodes.length, big = mode === 'projekte';
    const rep = big ? 5200 : 900, rest = big ? 150 : 70;
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y;
        let d2 = dx * dx + dy * dy || 0.01;
        if (d2 > 250000) continue;
        const f = (rep / d2) * alpha;
        const d = Math.sqrt(d2);
        dx /= d; dy /= d;
        a.vx += dx * f; a.vy += dy * f;
        b.vx -= dx * f; b.vy -= dy * f;
      }
    }
    for (const [i, j] of edges) {
      const a = nodes[i], b = nodes[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const f = ((d - rest) / d) * 0.04 * alpha;
      a.vx += dx * f; a.vy += dy * f;
      b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const p of nodes) {
      p.vx -= p.x * 0.004 * alpha;
      p.vy -= p.y * 0.004 * alpha;
      if (drag && drag.node === p) { p.vx = p.vy = 0; continue; }
      const v = Math.hypot(p.vx, p.vy); if (v > 6) { p.vx *= 6 / v; p.vy *= 6 / v; } // keine Sprünge
      p.x += p.vx; p.y += p.vy;
      p.vx *= 0.6; p.vy *= 0.6;
    }
    alpha *= 0.985;
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, r.width * dpr);
    canvas.height = Math.max(1, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dirty = true;
  }

  function toScreen(p) {
    const r = canvas.getBoundingClientRect();
    return [r.width / 2 + (p.x + view.x) * view.k, r.height / 2 + (p.y + view.y) * view.k];
  }

  function draw() {
    const r = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    const big = mode === 'projekte';
    const focus = hover >= 0 ? hover : nodes.findIndex((p) => p.id === currentId);
    const near = focus >= 0 ? adj[focus] : null;
    const out = (i) => !!filter && nodes[i].group !== filter;

    for (const [i, j, w] of edges) {
      const hot = focus >= 0 && (i === focus || j === focus);
      const faded = (focus >= 0 && !hot) || out(i) || out(j);
      ctx.lineWidth = big ? Math.min(7, 1 + Math.log2(1 + w) * 1.4) : 1;
      ctx.strokeStyle = hot ? 'rgba(138,180,255,.85)' : faded ? 'rgba(120,130,150,.08)' : big ? 'rgba(160,170,190,.38)' : 'rgba(120,130,150,.25)';
      const [x1, y1] = toScreen(nodes[i]);
      const [x2, y2] = toScreen(nodes[j]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.textAlign = 'center';
    nodes.forEach((p, i) => {
      const [x, y] = toScreen(p);
      const dim = (focus >= 0 && i !== focus && !near.has(i)) || out(i);
      ctx.globalAlpha = dim ? 0.22 : 1;
      ctx.fillStyle = p.color;
      const rr = p.r * Math.max(0.6, Math.min(1.6, view.k));
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
      if (big && p.kind === 'projekt' && p.open + p.done > 0 && p.done > 0) {
        // Fortschritt als Ring um das Projekt
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x, y, rr + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.done / (p.open + p.done)); ctx.stroke(); ctx.lineWidth = 1;
      }
      if (p.id === currentId) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; }
      p._sx = x; p._sy = y; p._rr = rr; p._dim = dim;
    });
    ctx.globalAlpha = 1;
    // Wichtige zuerst beschriften (Fokus, Nachbarn, große Knoten) – überlappende Namen fallen weg
    const boxes = [];
    const free = (x, y, w, h) => !boxes.some((b) => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]);
    const rank = (i) => (i === focus ? 3 : 0) + (near && near.has(i) ? 2 : 0);
    const order = nodes.map((p, i) => i).sort((a, b) => rank(b) - rank(a) || nodes[b].r - nodes[a].r);
    for (const i of order) {
      const p = nodes[i];
      if (p._dim) continue;
      const must = i === focus;
      const want = must || big || (near && near.has(i)) || p.links >= 3 || !!filter || view.k > 1.4; // überlappende Namen fallen ohnehin weg
      if (!want) continue;
      ctx.font = (big && p.kind === 'projekt' ? '600 13px' : '12px') + ' Segoe UI, sans-serif';
      const w = ctx.measureText(p.name).width + 12, h = 19, lx = p._sx - w / 2, ly = p._sy - p._rr - (big ? 9 : 5) - h + 4;
      if (!must && !free(lx, ly, w, h)) continue;
      boxes.push([lx, ly, w, h]);
      if (big) { ctx.fillStyle = 'rgba(10,16,26,.55)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(lx, ly, w, h, 9); else ctx.rect(lx, ly, w, h); ctx.fill(); }
      ctx.fillStyle = must ? '#fff' : big && p.kind === 'ordner' ? '#b9c2d3' : '#dfe4ee';
      ctx.fillText(p.name, p._sx, ly + 14);
    }
  }

  function loop() {
    if (alpha > 0.02 || (drag && drag.node)) { tick(); dirty = true; if (alpha <= 0.02 && !drag) remember(); }
    if (dirty) { dirty = false; draw(); }
    raf = requestAnimationFrame(loop);
  }

  function pick(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    let best = -1, bd = Infinity;
    nodes.forEach((p, i) => {
      const [x, y] = toScreen(p);
      const d = (x - mx) ** 2 + (y - my) ** 2, hit = Math.max(14, (p._rr || p.r) + 4);
      if (d < hit * hit && d < bd) { bd = d; best = i; }
    });
    return best;
  }

  function openNode(p) {
    if (mode === 'alle') { onOpen?.(p.id); return; }
    if (p.kind === 'ordner') { mode = 'alle'; filter = p.group; localStorage.setItem(MKEY, mode); view = { x: 0, y: 0, k: 1 }; build(); return; }
    // Projekt: Graph schließen, Projektseite öffnen
    document.getElementById('graphView').hidden = true;
    document.getElementById('view').hidden = false;
    document.getElementById('graphBtn')?.classList.remove('on');
    window.UBGraph.stop();
    const api = window.UBPanels?.api;
    if (api) { api.setProjects(projs); api.showProject(p.name); }
  }

  function wire() {
    if (wired) return;
    wired = true;
    window.addEventListener('resize', () => { if (raf) resize(); });
    canvas.addEventListener('mousedown', (ev) => {
      const i = pick(ev);
      drag = { node: i >= 0 ? nodes[i] : null, idx: i, sx: ev.clientX, sy: ev.clientY, moved: false };
      canvas.classList.add('drag');
    });
    window.addEventListener('mousemove', (ev) => {
      if (!raf) return;
      if (drag) {
        const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        if (drag.node) {
          drag.node.x += dx / view.k; drag.node.y += dy / view.k;
          alpha = Math.max(alpha, 0.06); // nur Nachbarn geben nach, der Rest bleibt ruhig
        } else {
          view.x += dx / view.k; view.y += dy / view.k;
        }
        dirty = true;
        drag.sx = ev.clientX; drag.sy = ev.clientY;
      } else if (ev.target === canvas) {
        const h = pick(ev); if (h !== hover) { hover = h; dirty = true; }
        const p = nodes[hover];
        canvas.title = !p ? '' : p.kind === 'projekt' ? `${p.name} · ${p.count} Notizen · ${p.open} offen · ${p.links} Verbindungen` : p.kind === 'ordner' ? `${p.name} · ${p.count} Notizen` : p.id;
      }
    });
    window.addEventListener('mouseup', () => {
      if (!drag) return;
      if (!drag.moved && drag.idx >= 0) openNode(nodes[drag.idx]);
      else if (drag.node) remember();
      drag = null;
      canvas.classList.remove('drag');
    });
    canvas.addEventListener('mouseleave', () => { hover = -1; dirty = true; });
    canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      view.k = Math.min(5, Math.max(0.2, view.k * (ev.deltaY < 0 ? 1.15 : 1 / 1.15)));
      dirty = true;
    }, { passive: false });
  }

  window.UBGraph = {
    async show(current, open) {
      canvas = document.getElementById('graph');
      ctx = canvas.getContext('2d');
      currentId = current; onOpen = open; hover = -1;
      wire();
      resize();
      if (!data) {
        try { await load(); } catch (e) { info('Graph-Fehler: ' + e); return; }
        build();
      } else drawBar();
      const cur = nodes.find((p) => p.id === currentId);
      if (cur) { view.x = -cur.x; view.y = -cur.y; }
      dirty = true;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    },
    stop() { cancelAnimationFrame(raf); raf = 0; drag = null; },
    reset() { data = null; },
    mode: () => mode,
    nodes: () => nodes.map((n) => ({ name: n.name, kind: n.kind, count: n.count, links: n.links, sx: n._sx, sy: n._sy })),
  };
})();
