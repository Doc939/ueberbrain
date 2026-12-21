// Ordo – Checkliste „Erste Schritte“ auf der Startseite (Loop 3 F2).
// Erkennt den Stand selbst (Projekte, Haken, installierte KI, Aufträge), bleibt bis alles erledigt ist, abschaltbar.
(function () {
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const HIDE = 'ordo.check.hide';
  const openKI = () => document.querySelector('.panelBtn[data-panel="orders"]')?.click();

  async function state() {
    const [projects, ki, orders] = await Promise.all([
      invoke('projects').catch(() => []),
      invoke('ki_installed').catch(() => ({})),
      invoke('orders').catch(() => ({ orders: [] })),
    ]);
    const own = (projects || []).filter((p) => p.name !== 'Beispiel');
    const list = orders?.orders || [];
    return {
      first: own[0],
      steps: [
        { id: 'projekt', t: 'Dein erstes Projekt anlegen', d: 'Ordo fragt, woran du arbeitest, und legt es mit den ersten Schritten an.', ok: own.length > 0, act: ['Projekt anlegen', () => window.OrdoFirst?.show()] },
        { id: 'haken', t: 'Eine Aufgabe abhaken', d: 'Im Projekt auf den Kreis neben einer Aufgabe klicken.', ok: (projects || []).some((p) => p.done > 0 && p.name !== 'Beispiel'), act: ['Projekt öffnen', () => (own[0] ? window.UBPanels?.api?.showProject?.(own[0].name) : window.OrdoFirst?.show())] },
        { id: 'ki', t: 'Eine KI verbinden', d: 'Claude, Codex oder Gemini – mit deinem eigenen Abo. Ordo zeigt dir, wie.', ok: Object.values(ki || {}).some(Boolean), act: ['KI verbinden', () => (window.OrdoKI ? window.OrdoKI.show() : window.UBSetup?.show(null, 2))] },
        { id: 'auftrag', t: 'Der KI einen Auftrag geben', d: 'Zum Beispiel: „Schlag mir die nächsten Schritte für mein Projekt vor.“', ok: list.length > 0, act: ['Auftrag geben', openKI] },
        { id: 'ergebnis', t: 'Das Ergebnis ansehen', d: 'Erledigte Aufträge stehen mit Ergebnis auf der Seite „KI“.', ok: list.some((o) => o.done), act: ['Ansehen', openKI] },
      ],
    };
  }

  async function mount(host, before) {
    if (localStorage.getItem(HIDE) === '1') return;
    const w = host.closest('section.w'); // Startseite: unter der Begrüßung, über allen Bausteinen
    const at = w ? w.parentElement : host;
    (w ? at : host).querySelectorAll(':scope > .ordoCheck').forEach((x) => x.remove());
    const box = mk('section', 'ordoCheck');
    at.insertBefore(box, w || before || host.firstChild);
    let s;
    try { s = await state(); } catch { box.remove(); return; }
    if (!box.isConnected) return;
    const done = s.steps.filter((x) => x.ok).length, all = s.steps.length;
    if (done === all) { box.remove(); localStorage.setItem(HIDE, '1'); return; } // R16: fertig → nie mehr zeigen
    const head = mk('div', 'ocHead');
    const bar = mk('div', 'ocBar'); const fill = mk('i'); fill.style.width = Math.round((done / all) * 100) + '%'; bar.append(fill);
    const hide = mk('button', 'ocHide', done === all ? 'Schließen' : 'Ausblenden'); hide.type = 'button';
    hide.title = 'Die Checkliste kommt nicht wieder. Die Einrichtung findest du unter Einstellungen.';
    hide.addEventListener('click', () => { localStorage.setItem(HIDE, '1'); box.remove(); });
    head.append(mk('h2', null, done === all ? '🎉 Alles eingerichtet' : 'Erste Schritte'), mk('span', 'ocCount', `${done} von ${all}`), bar, hide);
    box.append(head);
    if (done === all) { box.append(mk('p', 'ocDone', 'Du kennst jetzt alles Wichtige. Ab hier wächst Ordo mit dir – mehr Bereiche erscheinen links, sobald du sie brauchst.')); return; }
    const ul = mk('ol', 'ocList');
    const nextId = s.steps.find((x) => !x.ok)?.id;
    for (const x of s.steps) {
      const li = mk('li', x.ok ? 'ok' : x.id === nextId ? 'next' : '');
      const mark = mk('span', 'ocMark', x.ok ? '✓' : '');
      const txt = mk('div', 'ocTxt'); txt.append(mk('b', null, x.t));
      if (x.id === nextId) txt.append(mk('small', null, x.d));
      li.append(mark, txt);
      if (!x.ok) { const b = mk('button', x.id === nextId ? 'btn primary small' : 'btn small', x.act[0]); b.type = 'button'; b.addEventListener('click', x.act[1]); li.append(b); }
      ul.append(li);
    }
    box.append(ul);
  }

  window.OrdoChecklist = { mount, state, reset() { localStorage.removeItem(HIDE); } };
})();
