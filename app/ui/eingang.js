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

  function close() { pop?.remove(); pop = null; btn.classList.remove('on'); }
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
  // R14: zweiter Klick schließt. Alter Klick-Weg (direkt zur Inbox auf Start) wird abgefangen.
  btn.addEventListener('click', (e) => { e.stopImmediatePropagation(); pop ? close() : open(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop) close(); });
  document.addEventListener('mousedown', (e) => { if (pop && !pop.contains(e.target) && !btn.contains(e.target)) close(); });
  window.OrdoEingang = { open, close };
})();
