// Überbrain – Wiedereinstieg-Bericht + „Aktueller Stand“ (Phase 10) oben auf der Projektseite.
// Feste Daten seit dem letzten Besuch kommen sofort (project_digest); die KI-Zusammenfassung (project_report)
// startet von selbst nach ≥ 3 Tagen Pause oder beim ersten Besuch, sonst auf Knopfdruck. Ergebnis wird gemerkt.
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const api = () => window.UBPanels.api;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const VKEY = 'ub.visits', RKEY = 'ub.reports', AUTO_DAYS = 3;
  const sessionSince = {}; // Projekt → letzter Besuch vor dieser Sitzung (null = noch nie)
  const running = {};
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (_) { return {}; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const dayNo = (iso) => Math.floor(Date.parse(iso + 'T12:00:00') / 864e5);
  const isoMinus = (iso, n) => new Date((dayNo(iso) - n) * 864e5 + 432e5).toISOString().slice(0, 10);
  const dm = (iso) => iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.';

  function visit(name) {
    if (!(name in sessionSince)) {
      const v = load(VKEY);
      sessionSince[name] = v[name] || null;
      v[name] = api().today();
      save(VKEY, v);
    }
    return sessionSince[name];
  }

  function render(host, p, opts = {}) {
    const today = api().today();
    const prev = visit(p.name);
    const away = prev ? dayNo(today) - dayNo(prev) : null;
    const since = prev && away > 0 ? prev : isoMinus(today, 14);
    const box = el('section', 'rep');
    host.append(box);

    const head = el('div', 'rephead');
    head.append(el('b', null, away == null ? 'Wiedereinstieg · erster Besuch hier' : away === 0 ? 'Stand des Projekts' : `Willkommen zurück · zuletzt hier vor ${away} ${away === 1 ? 'Tag' : 'Tagen'}`));
    const again = el('button', 'btn', '↻ KI-Bericht');
    head.append(el('span', 'spacer'), again);
    box.append(head);
    const aiBox = el('div', 'repai');
    const facts = el('div', 'repfacts');
    box.append(aiBox, facts);

    const stand = el('section', 'stand');
    host.append(stand);

    let digest = null;
    const key = p.name + '|' + since;
    const cached = load(RKEY)[p.name];
    const showAi = (r) => {
      aiBox.innerHTML = '';
      aiBox.append(el('p', 'repstand', r.stand));
      if (r.seit?.length) {
        const ul = el('ul', 'repseit');
        for (const s of r.seit) ul.append(el('li', null, s));
        aiBox.append(el('div', 'rlabel', away ? `Seit deinem letzten Besuch (${dm(since)})` : 'Zuletzt passiert'), ul);
      }
      if (r.next && !opts.hideNext) aiBox.append(el('div', 'rnext', '▶ ' + r.next));
      drawStand(stand, p, digest?.stand || [], r.stand);
    };
    const runAi = async () => {
      if (running[key]) return;
      running[key] = true;
      again.disabled = true;
      aiBox.innerHTML = '';
      aiBox.append(el('p', 'muted busyline', 'KI fasst zusammen, wo das Projekt steht …'));
      try {
        const r = await invoke('project_report', { name: p.name, roadmap: p.roadmap || null, since });
        const all = load(RKEY);
        all[p.name] = { key, at: today, r };
        save(RKEY, all);
        if (box.isConnected) showAi(r);
      } catch (e) {
        if (box.isConnected) { aiBox.innerHTML = ''; aiBox.append(el('p', 'err', String(e))); }
      } finally { running[key] = false; again.disabled = false; }
    };
    again.addEventListener('click', runAi);

    (async () => {
      try { digest = await invoke('project_digest', { name: p.name, roadmap: p.roadmap || null, since }); } catch (e) { facts.append(el('p', 'err', String(e))); }
      drawFacts(facts, digest, since);
      drawStand(stand, p, digest?.stand || [], cached?.key === key ? cached.r.stand : null);
      if (cached?.key === key) showAi(cached.r);
      else if (away == null || away >= AUTO_DAYS) runAi();
      else if (cached) { // kurze Pause: letzten Bericht zeigen, als älter markiert
        showAi(cached.r);
        aiBox.prepend(el('div', 'muted small', `Bericht vom ${dm(cached.at)} – ↻ für einen neuen`));
      } else aiBox.append(el('p', 'muted', 'Für eine kurze Zusammenfassung: ↻ KI-Bericht.'));
    })();
  }

  // Feste Daten, ohne KI: was seit dem Besuch passiert ist
  function drawFacts(box, d, since) {
    box.innerHTML = '';
    if (!d) return;
    const n = d.log.length + d.done.length + d.sources.length;
    const det = el('details', 'repdet');
    det.append(el('summary', null, n ? `${d.log.length} Einträge im CHANGE-LOG · ${d.done.length} Schritte erledigt · ${d.sources.length} neue Quellen seit ${dm(since)}` : `Seit ${dm(since)} keine Änderungen erfasst`));
    const add = (title, list) => {
      if (!list.length) return;
      det.append(el('div', 'rlabel', title));
      const ul = el('ul');
      for (const x of list.slice(0, 20)) ul.append(el('li', null, x));
      det.append(ul);
    };
    add('CHANGE-LOG', d.log);
    add('Erledigt', d.done);
    add('Neue Quellen', d.sources);
    box.append(det);
  }

  // „Aktueller Stand“: fortlaufend ergänzt (Projects/X/STAND.md, neueste oben)
  function drawStand(box, p, entries, aiStand) {
    box.innerHTML = '';
    const h = el('div', 'rephead');
    h.append(el('b', null, 'Aktueller Stand'));
    box.append(h);
    const list = el('div', 'standlist');
    if (!entries.length) list.append(el('p', 'muted', 'Noch kein Eintrag. Kurz festhalten, wo du stehst – wird fortlaufend ergänzt.'));
    const showAll = box.dataset.all === '1';
    for (const [d, t] of entries.slice(0, showAll ? 50 : 3)) {
      const r = el('div', 'standrow');
      r.append(el('span', 'rdue', dm(d) + d.slice(2, 4)), el('span', null, t));
      list.append(r);
    }
    if (entries.length > 3 && !showAll) {
      const more = el('a', 'linkish', `alle ${entries.length} Einträge`);
      more.addEventListener('click', () => { box.dataset.all = '1'; drawStand(box, p, entries, aiStand); });
      list.append(more);
    }
    box.append(list);
    const form = el('div', 'standform');
    const inp = el('input');
    inp.type = 'text';
    inp.placeholder = 'Stand ergänzen, z. B. „Login läuft, als Nächstes Fragenkatalog“ …';
    const ok = el('button', 'btn primary', 'Ergänzen');
    const addEntry = async (text) => {
      if (!text.trim()) return inp.focus();
      ok.disabled = true;
      try {
        const s = await invoke('stand_add', { name: p.name, date: api().today(), text });
        api().toast('Stand ergänzt');
        drawStand(box, p, s, null);
      } catch (e) { ok.disabled = false; api().toast(String(e), true); }
    };
    ok.addEventListener('click', () => addEntry(inp.value));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') addEntry(inp.value); });
    form.append(inp, ok);
    if (aiStand) {
      const take = el('button', 'btn', 'KI-Stand übernehmen');
      take.title = aiStand;
      take.addEventListener('click', () => addEntry(aiStand));
      form.append(take);
    }
    box.append(form);
  }

  window.UBReport = { render };
})();
