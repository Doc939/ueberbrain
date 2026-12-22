// Ordo – W35 (Rami 22.12.): Projekt abschließen, archivieren (Ordner → Archive/Projekte) und wiederherstellen.
(function () {
  const invoke = (c, a) => window.__TAURI__.core.invoke(c, a);
  const api = () => window.UBPanels.api;
  const toast = (m, bad) => api().toast(m, bad);
  const today = () => api().today();
  const NOTE = (n) => 'ordo.closeNote.' + n;
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const btn = (t, cls, fn) => { const b = el('button', cls, t); b.type = 'button'; b.addEventListener('click', fn); return b; };

  // kleiner Dialog im Ordo-Stil
  function modal(title, build) {
    const d = el('dialog', 'vd oarch');
    const inner = el('div', 'vdin');
    const top = el('div', 'oarchTop');
    top.append(el('h2', null, title), btn('×', 'vi', () => d.close()));
    d.append(top, inner);
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    build(inner, d);
    d.showModal();
    return d;
  }
  const refreshAll = async () => {
    try { api().setProjects(await invoke('projects')); } catch {}
    await window.OrdoMeta?.reload?.();
  };

  // ---------- Abschließen ----------
  function close(p, after) {
    modal('Projekt abschließen', (inner, d) => {
      inner.append(el('p', 'oarchLead', `„${p.name}“ wird als fertig markiert.`));
      const ta = el('textarea', 'oarchText');
      ta.placeholder = 'Was ist rausgekommen? (optional, landet im Stand)';
      ta.rows = 3;
      const hint = el('p', 'small muted', '');
      const ok = btn('✓ Abschließen', 'vb solid', async () => {
        ok.disabled = true;
        try {
          const text = ta.value.replace(/\s+/g, ' ').trim();
          if (text) {
            await invoke('stand_add', { name: p.name, date: today(), text: 'Abgeschlossen: ' + text });
            try { localStorage.setItem(NOTE(p.name), text); } catch {}
          }
          await window.OrdoMeta.setStatus(p.name, 'Fertig');
          if (window.OrdoFocus?.has(p.name)) window.OrdoFocus.toggle(p.name);
          d.close();
          toast('Abgeschlossen · ' + p.name);
          after?.();
        } catch (e) { ok.disabled = false; hint.textContent = String(e); }
      });
      const acts = el('div', 'oarchActs');
      acts.append(btn('Abbrechen', 'vb', () => d.close()), ok);
      inner.append(ta, hint, acts);
      setTimeout(() => ta.focus(), 50);
    });
  }

  // ---------- Archivieren ----------
  function archive(p) {
    modal('Projekt archivieren', async (inner, d) => {
      const lead = el('p', 'oarchLead', 'Verweise werden gezählt …');
      inner.append(lead);
      let check;
      try { check = await invoke('project_archive_check', { name: p.name, roadmap: p.roadmap || null }); }
      catch (e) { lead.textContent = String(e); return; }
      lead.textContent = `„${p.name}“ wandert nach Archive/Projekte/${p.name}` + (p.roadmap ? ' (mit Roadmap).' : '.');
      const facts = el('ul', 'oarchFacts');
      facts.append(
        el('li', null, check.refs ? `${check.refs} Verweis${check.refs === 1 ? '' : 'e'} in ${check.files} Datei${check.files === 1 ? '' : 'en'} werden auf den neuen Ort umgeschrieben.` : 'Keine anderen Dateien verweisen auf den Ordner.'),
        el('li', null, 'Es verschwindet aus Bibliothek, Fokus und Start.'),
        el('li', null, 'Unter „Archivierte Projekte“ holst du es jederzeit zurück.'),
      );
      const hint = el('p', 'small muted', '');
      const ok = btn('Archivieren', 'vb solid', async () => {
        ok.disabled = true;
        hint.textContent = 'Wird verschoben …';
        try {
          if (window.OrdoFocus?.has(p.name)) window.OrdoFocus.toggle(p.name);
          let note = '';
          try { note = localStorage.getItem(NOTE(p.name)) || ''; } catch {}
          await invoke('project_archive', { name: p.name, roadmap: p.roadmap || null, date: today(), note });
          try { localStorage.removeItem(NOTE(p.name)); } catch {}
          window.OrdoLive?.ping?.();
          await refreshAll();
          d.close();
          toast('Archiviert · ' + p.name);
          api().showProjects();
        } catch (e) { ok.disabled = false; hint.textContent = String(e); }
      });
      const acts = el('div', 'oarchActs');
      acts.append(btn('Abbrechen', 'vb', () => d.close()), ok);
      inner.append(facts, hint, acts);
    });
  }

  // ---------- Archivierte Projekte ----------
  const fmt = (iso) => (iso || '').replace(/^(\d{4})-(\d{2})-(\d{2}).*/, '$3.$2.$1');
  async function page() {
    const w = api().begin('projects', 'Projekte › Archiv');
    window.UBNav?.enter('archive', page);
    const head = el('div', 'oarchHead');
    head.append(el('h2', null, 'Archivierte Projekte'), btn('← Zur Bibliothek', 'vb', () => api().showProjects()));
    w.append(head);
    let list = [];
    try { list = await invoke('archived_projects'); } catch (e) { w.append(el('p', 'err', String(e))); return; }
    if (!w.isConnected) return;
    if (!list.length) { w.append(el('p', 'bempty ordoEmpty', 'Noch nichts archiviert. Fertige Projekte archivierst du über ⋯ auf der Projektseite.')); return; }
    w.append(el('p', 'small muted oarchSub', `${list.length} Projekt${list.length === 1 ? '' : 'e'} · liegen in Archive/Projekte`));
    const grid = el('div', 'oarchGrid');
    for (const a of list) {
      const c = el('article', 'oarchCard');
      const top = el('div', 'oarchCardTop');
      top.append(el('span', 'oarchCheck', '✓'), el('h3', null, a.name));
      c.append(top);
      if (a.note) c.append(el('p', 'oarchNote', a.note));
      c.append(el('div', 'small muted', 'archiviert am ' + fmt(a.date)));
      const r = btn('Wiederherstellen', 'btn small', () => restore(a));
      c.append(r);
      grid.append(c);
    }
    w.append(grid);
  }
  function restore(a) {
    modal('Wiederherstellen', (inner, d) => {
      inner.append(el('p', 'oarchLead', `„${a.name}“ kommt zurück nach Projects und steht wieder als „Fertig“ in der Bibliothek. Verweise werden zurückgeschrieben.`));
      const hint = el('p', 'small muted', '');
      const ok = btn('Wiederherstellen', 'vb solid', async () => {
        ok.disabled = true;
        try {
          await invoke('project_restore', { name: a.name });
          await refreshAll();
          await window.OrdoMeta?.setStatus(a.name, 'Fertig');
          window.OrdoLive?.ping?.();
          d.close();
          toast('Wiederhergestellt · ' + a.name);
          api().showProject(a.name);
        } catch (e) { ok.disabled = false; hint.textContent = String(e); }
      });
      const acts = el('div', 'oarchActs');
      acts.append(btn('Abbrechen', 'vb', () => d.close()), ok);
      inner.append(hint, acts);
    });
  }
  // Link unten in der Bibliothek
  async function link(host) {
    let n = 0;
    try { n = (await invoke('archived_projects')).length; } catch {}
    if (!n || !host.isConnected) return;
    const a = btn(`Archivierte Projekte · ${n}`, 'oarchLink', page);
    host.append(a);
  }

  window.OrdoArchive = { close, archive, page, link };
})();
