// Projektart (Leitbild 20.12.2026): dauerhaft oder mit Ziel. Freiwillig, jederzeit änderbar.
// Gespeichert im Vault: <Hub>/Vista/Projektarten.json  {"<Projekt>": {"art":"dauerhaft"|"ziel","ziel":"…","bis":"2027-06"}}
(function () {
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const KEY = 'ordo.vista.arten';
  let map = {};
  try { map = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { map = {}; }
  const ready = invoke('vista_layout_load', { scope: 'arten' })
    .then((v) => { if (v) { map = JSON.parse(v) || {}; localStorage.setItem(KEY, JSON.stringify(map)); } })
    .catch(() => {});

  const LABEL = { dauerhaft: 'Dauerhaft', ziel: 'Mit Ziel' };
  const DESC = {
    dauerhaft: 'Läuft ohne festes Ende – z. B. eine App pflegen, Haushalt, Gesundheit.',
    ziel: 'Hat ein Ziel und ist dann fertig – z. B. Bewerbung, Prüfung, Umzug.',
  };
  const ICON = { dauerhaft: '∞', ziel: '◎' };
  const node = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

  function get(name) { return map[name] || null; }
  async function set(name, entry) {
    if (entry) map[name] = entry; else delete map[name];
    const s = JSON.stringify(map);
    localStorage.setItem(KEY, s);
    try { await invoke('vista_layout_save', { scope: 'arten', data: s }); }
    catch (e) { window.UBPanels?.toast('Projektart nicht im Vault gespeichert: ' + e, true); }
    document.dispatchEvent(new CustomEvent('ordo-kinds', { detail: { name, entry } }));
  }
  const untilText = (bis) => {
    const m = /^(\d{4})-(\d{2})/.exec(bis || '');
    return m ? 'bis ' + m[2] + '/' + m[1] : '';
  };

  // Dialog: Art wählen (zwei große Karten), bei „Mit Ziel“ Ziel + Monat
  function edit(name, opts = {}) {
    const cur = get(name) || {};
    let art = cur.art || '';
    const d = document.createElement('dialog'); d.className = 'vd kindDlg';
    const inner = node('div', 'vdin');
    const head = node('div', 'vrow'), close = node('button', 'vi', '×');
    close.title = 'Schließen'; close.onclick = () => d.close();
    head.append(node('h2', '', 'Art von „' + name + '“'), close);
    const choices = node('div', 'kindChoices');
    const goalBox = node('div', 'kindGoal');
    const goal = node('input', 'vf'); goal.placeholder = 'Ziel, z. B. „Job als Entwickler“'; goal.maxLength = 300;
    goal.value = cur.ziel || opts.goal || '';
    const bis = node('input', 'vf'); bis.type = 'month'; bis.title = 'Bis wann (freiwillig)'; bis.value = cur.bis || '';
    const bisRow = node('label', 'kindBis'); bisRow.append(node('span', '', 'Bis wann (freiwillig)'), bis);
    goalBox.append(goal, bisRow);
    const paint = () => {
      for (const b of choices.children) b.classList.toggle('on', b.dataset.art === art);
      goalBox.hidden = art !== 'ziel';
    };
    for (const a of ['dauerhaft', 'ziel']) {
      const b = node('button', 'kindChoice'); b.type = 'button'; b.dataset.art = a;
      b.append(node('i', '', ICON[a]), node('strong', '', LABEL[a]), node('small', '', DESC[a]));
      b.onclick = () => { art = a; paint(); if (a === 'ziel') goal.focus(); };
      choices.append(b);
    }
    const foot = node('div', 'vrow kindFoot');
    const clear = node('button', 'vb', 'Keine Art');
    clear.title = 'Art entfernen – Ordo zeigt das Projekt dann ganz normal';
    clear.onclick = async () => { await set(name, null); d.close(); };
    const save = node('button', 'vb solid', 'Speichern');
    save.onclick = async () => {
      if (!art) { d.close(); return; }
      const e = { art };
      if (art === 'ziel') { if (goal.value.trim()) e.ziel = goal.value.trim(); if (bis.value) e.bis = bis.value; }
      await set(name, e); d.close();
    };
    goal.onkeydown = (ev) => { if (ev.key === 'Enter') save.click(); };
    foot.append(node('span', 'kindHint', 'Jederzeit änderbar.'), clear, save);
    inner.append(choices, goalBox, foot);
    d.append(head, inner); document.body.append(d);
    d.onclose = () => d.remove(); d.onclick = (e) => { if (e.target === d) d.close(); };
    paint(); d.showModal();
  }

  // Kleiner Knopf (Chip) für Projektkopf und Kacheln
  function chip(name, opts = {}) {
    const k = get(name);
    const b = node('button', 'kindChip' + (k ? ' set' : ''));
    b.type = 'button'; b.dataset.art = k?.art || '';
    b.append(node('i', '', k ? ICON[k.art] : '＋'), node('span', '', k ? LABEL[k.art] : 'Dauerhaft oder Ziel?'));
    b.title = k ? 'Projektart ändern' : 'Festlegen, ob das Projekt dauerhaft läuft oder ein Ziel hat (freiwillig)';
    b.onclick = (e) => { e.stopPropagation(); edit(name, opts); };
    return b;
  }

  // Fortschrittsring (E2 „mehr sehen“): ring(62) → <span class="oring"><svg/><b>62</b></span>
  function ring(pct, o = {}) {
    const size = o.size || 44, sw = o.stroke || Math.max(3, Math.round(size / 10)), r = (size - sw) / 2, c = 2 * Math.PI * r;
    const v = Math.max(0, Math.min(100, Math.round(pct || 0)));
    const box = node('span', 'oring' + (v >= 100 ? ' full' : '') + (o.cls ? ' ' + o.cls : ''));
    box.style.setProperty('--rs', size + 'px');
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`); svg.setAttribute('aria-hidden', 'true');
    for (const [cls, dash] of v > 0 ? [['ort', null], ['orf', c * v / 100]] : [['ort', null]]) {
      const ci = document.createElementNS(ns, 'circle');
      ci.setAttribute('cx', size / 2); ci.setAttribute('cy', size / 2); ci.setAttribute('r', r);
      ci.setAttribute('stroke-width', sw); ci.setAttribute('class', cls);
      if (dash != null) { ci.setAttribute('stroke-dasharray', `${dash} ${c}`); ci.setAttribute('transform', `rotate(-90 ${size / 2} ${size / 2})`); }
      svg.append(ci);
    }
    box.append(svg);
    if (o.center) box.append(o.center);
    else if (o.label !== false) { const b = node('b', '', String(v)); b.append(node('small', '', '%')); box.append(b); }
    box.setAttribute('role', 'img'); box.setAttribute('aria-label', o.title || v + ' %');
    if (o.title) box.title = o.title;
    return box;
  }

  window.OrdoRing = ring;
  window.OrdoKinds = { ready, get, set, edit, chip, LABEL, ICON, untilText };
})();
