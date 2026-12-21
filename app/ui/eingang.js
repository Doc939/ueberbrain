// Ordo – Eingang am Brief-Symbol (Wunschrunde 1, R13/R14, Rami 21.12.2026):
// ein einziger Eingang für Notizen, Links und Texte. Links gehen in den Quellen-Eingang (KI liest + schlägt Ziel vor),
// alles andere in die Inbox. Darunter das Unsortierte. Zweiter Klick auf ✉ schließt.
(function () {
  const $ = (id) => document.getElementById(id);
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const api = () => window.UBPanels.api;
  const btn = $('inboxBtn');
  if (!btn) return;
  let pop = null;

  function close() { if (pop) setTimeout(() => refresh(), 300); pop?.remove(); pop = null; btn.classList.remove('on'); }
  async function open() {
    close();
    pop = el('div', 'eingang');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Eingang');
    const head = el('div', 'egHead');
    head.append(el('h3', null, 'Eingang'));
    const x = el('button', 'egX', '×'); x.type = 'button'; x.title = 'Schließen'; x.addEventListener('click', close);
    head.append(x);
    const inp = el('textarea', 'egIn');
    inp.rows = 2;
    inp.placeholder = 'Notiz, Link oder Text einwerfen … (Enter)';
    const hint = el('div', 'egHint', 'Links: KI liest und schlägt einen Ablageort vor. Alles andere landet in der Inbox.');
    inp.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || e.shiftKey || !inp.value.trim()) return;
      e.preventDefault();
      const t = inp.value.trim();
      inp.disabled = true;
      try {
        if (/https?:\/\/\S+/.test(t) && window.UBSources) { window.UBSources.add(t); api().toast('Quelle eingeworfen'); }
        else { await invoke('capture', { text: t, date: api().shortDate() }); api().toast('In der Inbox gemerkt'); }
        inp.value = '';
        draw();
      } catch (er) { api().toast(String(er), true); }
      inp.disabled = false; inp.focus();
    });
    const src = el('div', 'egSrc');
    const list = el('div', 'egList');
    pop.append(head, inp, hint, src, list);
    document.body.append(pop);
    btn.classList.add('on');
    const r = btn.getBoundingClientRect();
    pop.style.top = r.bottom + 10 + 'px';
    pop.style.right = Math.max(12, window.innerWidth - r.right - 60) + 'px';
    inp.focus();
    const sortBox = el('div', 'egSort');
    pop.insertBefore(sortBox, src);
    async function drawSort() {
      const q = await invoke('sort_queue').catch(() => []);
      if (!pop) return;
      sortBox.replaceChildren();
      count(q.length);
      if (!q.length) return;
      const files = {};
      for (const it of q) files[it.rel] = (files[it.rel] || 0) + 1;
      sortBox.append(el('div', 'egLab', `Zum Einsortieren · ${q.length}`),
        el('div', 'egHint', Object.entries(files).map(([f, n]) => `${f.split('/').slice(-2).join('/')} (${n})`).join(' · ')));
      const go = el('button', 'vb solid', 'Mit KI einsortieren'); go.type = 'button';
      go.title = 'Öffnet Claude im Terminal mit einem fertigen Auftrag. Claude schlägt vor, du nickst ab, erst dann wird geschrieben.';
      go.addEventListener('click', () => { close(); startSort(q); });
      sortBox.append(go);
    }
    drawSort();
    async function draw() {
      if (!pop) return;
      // Quellen, die gerade gelesen werden oder geprüft werden wollen
      src.replaceChildren();
      if (window.UBSources) { const cnt = el('span'); const box = el('div'); window.UBSources.render(box, cnt, draw); if (box.querySelector('.srclist .src')) { box.querySelector('.srcin')?.remove(); src.append(el('div', 'egLab', 'Quellen'), box); } }
      const v = await invoke('inbox').catch(() => null);
      if (!pop) return;
      list.replaceChildren();
      const items = v?.items || [];
      if (!items.length) { list.append(el('p', 'egEmpty', 'Alles einsortiert.')); return; }
      list.append(el('div', 'egLab', `Unsortiert · ${items.length}`));
      const box = el('div', 'egItems');
      for (const it of items) { const r = el('div', 'egItem'); r.append(el('span', 'egDate', it.date || ''), el('span', 'egText', it.text)); box.append(r); }
      const sort = el('button', 'vb solid', 'Einsortieren (mit Vorschlag)'); sort.type = 'button';
      sort.addEventListener('click', () => { close(); window.UBJarvis?.inbox(); });
      list.append(box, sort);
    }
    draw();
  }
  // W15 (Rami 21.12.): Zähler am Brief-Symbol – ohne KI, alle 5 Minuten und nach dem Schließen
  // ersetzt den alten Inbox-Zähler aus ordo.js (zählt jetzt alles, was eingeordnet werden will)
  function count(n) { const b = $('cntInbox'); if (b) b.textContent = n ? String(n) : ''; btn.classList.toggle('has', n > 0); btn.title = n ? n + ' neue Einträge zum Einsortieren' : 'Eingang – alles einsortiert'; }
  async function refresh() { count((await invoke('sort_queue').catch(() => [])).length); }
  setTimeout(refresh, 2500);
  setInterval(refresh, 61000);
  window.addEventListener('focus', refresh);
  function startSort(q) {
    if (!window.UBTerminal?.askVault) { api().toast('Terminal nicht verfügbar', true); return; }
    const files = [...new Set(q.map((x) => x.rel))];
    const msg = 'Einsortieren (Ordo-Knopf): Lies zuerst START-HERE.md und die Regeln zu „Inbox verarbeiten“. ' +
      'Prüfe dann jeden Eintrag mit der Marke „(von Ordo …)“ in diesen Dateien: ' + files.join(', ') + ' (' + q.length + ' Einträge; in der Inbox alle Einträge, auch ohne Marke; Aufträge an KIs (**Name**:) und Erledigtes nicht). ' +
      'Für jeden Eintrag: Was ist es (Todo, Idee, Aufgabe für ein Projekt, Notiz, weg)? Wohin gehört es (Projekt/Bereich/Abschnitt)? Muss es umgewandelt oder umformuliert werden? ' +
      'Zeig mir ZUERST eine kurze nummerierte Vorschlagsliste (Eintrag → Ziel → Änderung) und schreib noch nichts. ' +
      'Erst wenn ich „passt“ sage oder korrigiere: verschieben/umwandeln, dabei die Marke „(von Ordo …)“ entfernen (das Datum darf bleiben), nichts ohne Rückfrage löschen, und am Ende eine Zeile ins CHANGE-LOG.';
    window.UBTerminal.askVault(msg, 'Claude');
  }
  // R14: zweiter Klick schließt. Alter Klick-Weg (direkt zur Inbox auf Start) wird abgefangen.
  btn.addEventListener('click', (e) => { e.stopImmediatePropagation(); pop ? close() : open(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop) close(); });
  document.addEventListener('mousedown', (e) => { if (pop && !pop.contains(e.target) && !btn.contains(e.target)) close(); });
  window.OrdoEingang = { open, close, refresh };
})();
