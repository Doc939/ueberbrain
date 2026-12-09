// Überbrain – Graph aller Verknüpfungen (Canvas, einfaches Kraft-Layout, ohne Bibliothek)
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const COLORS = ['#8ab4ff', '#f2a65a', '#7fd19b', '#e58bd1', '#e6d36a', '#7ad3d8', '#c49bff', '#ff8a8a', '#a0c46b', '#d9a57e', '#9fb0c8'];

  let canvas, ctx, data = null, nodes = [], edges = [], adj = [];
  let view = { x: 0, y: 0, k: 1 };
  let hover = -1, currentId = null, onOpen = null;
  let alpha = 0, raf = 0, wired = false;
  let drag = null; // { node, sx, sy, moved, px, py }

  async function load() {
    data = await invoke('graph');
    const groups = [...new Set(data.nodes.map((n) => n.group))].sort();
    const color = Object.fromEntries(groups.map((g, i) => [g, COLORS[i % COLORS.length]]));
    nodes = data.nodes.map((n, i) => {
      const a = (i / data.nodes.length) * Math.PI * 2;
      const r = 150 + Math.random() * 250;
      return { ...n, x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, color: color[n.group], r: 3 + Math.min(9, Math.sqrt(n.links) * 1.6) };
    });
    edges = data.edges;
    adj = nodes.map(() => new Set());
    for (const [a, b] of edges) { adj[a].add(b); adj[b].add(a); }
    const legend = document.getElementById('legend');
    legend.innerHTML = '';
    for (const g of groups) {
      const row = document.createElement('div');
      const dot = document.createElement('span');
      dot.style.background = color[g];
      row.append(dot, document.createTextNode(g));
      legend.append(row);
    }
    alpha = 1;
  }

  function tick() {
    const n = nodes.length;
    // Abstoßung
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y;
        let d2 = dx * dx + dy * dy || 0.01;
        if (d2 > 250000) continue;
        const f = (900 / d2) * alpha;
        const d = Math.sqrt(d2);
        dx /= d; dy /= d;
        a.vx += dx * f; a.vy += dy * f;
        b.vx -= dx * f; b.vy -= dy * f;
      }
    }
    // Federn entlang der Links
    for (const [i, j] of edges) {
      const a = nodes[i], b = nodes[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const f = ((d - 70) / d) * 0.04 * alpha;
      a.vx += dx * f; a.vy += dy * f;
      b.vx -= dx * f; b.vy -= dy * f;
    }
    // Schwerkraft zur Mitte, Bewegung, Reibung
    for (const p of nodes) {
      p.vx -= p.x * 0.004 * alpha;
      p.vy -= p.y * 0.004 * alpha;
      if (drag && drag.node === p) { p.vx = p.vy = 0; continue; }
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
  }

  function toScreen(p) {
    const r = canvas.getBoundingClientRect();
    return [r.width / 2 + (p.x + view.x) * view.k, r.height / 2 + (p.y + view.y) * view.k];
  }

  function draw() {
    const r = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    const focus = hover >= 0 ? hover : nodes.findIndex((p) => p.id === currentId);
    const near = focus >= 0 ? adj[focus] : null;

    ctx.lineWidth = 1;
    for (const [i, j] of edges) {
      const hot = focus >= 0 && (i === focus || j === focus);
      ctx.strokeStyle = hot ? 'rgba(138,180,255,.8)' : (focus >= 0 ? 'rgba(120,130,150,.10)' : 'rgba(120,130,150,.25)');
      const [x1, y1] = toScreen(nodes[i]);
      const [x2, y2] = toScreen(nodes[j]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.font = '12px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    nodes.forEach((p, i) => {
      const [x, y] = toScreen(p);
      const dim = focus >= 0 && i !== focus && !near.has(i);
      ctx.globalAlpha = dim ? 0.25 : 1;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(x, y, p.r * Math.max(0.6, Math.min(1.6, view.k)), 0, Math.PI * 2); ctx.fill();
      if (p.id === currentId) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1; }
      const label = i === focus || (near && near.has(i)) || p.links >= 8 || view.k > 1.8;
      if (label && !dim) {
        ctx.fillStyle = i === focus ? '#fff' : '#c9cfdb';
        ctx.fillText(p.name, x, y - p.r - 4);
      }
    });
    ctx.globalAlpha = 1;
  }

  function loop() {
    if (alpha > 0.02 || drag) tick();
    draw();
    raf = requestAnimationFrame(loop);
  }

  function pick(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    let best = -1, bd = 14 * 14;
    nodes.forEach((p, i) => {
      const [x, y] = toScreen(p);
      const d = (x - mx) ** 2 + (y - my) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    return best;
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
          alpha = Math.max(alpha, 0.3);
        } else {
          view.x += dx / view.k; view.y += dy / view.k;
        }
        drag.sx = ev.clientX; drag.sy = ev.clientY;
      } else if (ev.target === canvas) {
        hover = pick(ev);
        canvas.title = hover >= 0 ? nodes[hover].id : '';
      }
    });
    window.addEventListener('mouseup', () => {
      if (!drag) return;
      if (!drag.moved && drag.idx >= 0 && onOpen) onOpen(nodes[drag.idx].id);
      drag = null;
      canvas.classList.remove('drag');
    });
    canvas.addEventListener('mouseleave', () => { hover = -1; });
    canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      view.k = Math.min(5, Math.max(0.2, view.k * (ev.deltaY < 0 ? 1.15 : 1 / 1.15)));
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
        try { await load(); } catch (e) { document.getElementById('graphInfo').textContent = 'Graph-Fehler: ' + e; return; }
        document.getElementById('graphInfo').textContent =
          `${nodes.length} Notizen · ${edges.length} Verknüpfungen · Ziehen = verschieben · Mausrad = zoomen · Klick = öffnen`;
      }
      // aktuelle Notiz in die Mitte holen
      const cur = nodes.find((p) => p.id === currentId);
      if (cur) { view.x = -cur.x; view.y = -cur.y; }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    },
    stop() { cancelAnimationFrame(raf); raf = 0; drag = null; },
    reset() { data = null; },
  };
})();
