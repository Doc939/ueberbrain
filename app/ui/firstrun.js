// Ordo – geführter erster Weg (Loop 3 F1): „Woran arbeitest du gerade?“ → Projekt mit Schritten → erster Haken.
// Läuft im Einrichtungs-Rahmen (.su-wiz → ohne Leiste/Kopfzeile, siehe ordo.js) und schreibt nur über first_project / toggle_task.
(function () {
  const invoke = (...a) => window.__TAURI__.core.invoke(...a);
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const KEY = 'ordo.first';
  const EXAMPLES = [
    ['Website', ['Inhalte sammeln', 'Design festlegen', 'Seite online stellen']],
    ['Bewerbung', ['Lebenslauf aktualisieren', 'Drei Stellen aussuchen', 'Erste Bewerbung abschicken']],
    ['App bauen', ['Idee in einem Satz aufschreiben', 'Erste Version bauen', 'Von einer Person testen lassen']],
    ['Buch schreiben', ['Gliederung schreiben', 'Erstes Kapitel entwerfen', 'Feedback einholen']],
  ];
  const st = { name: '', steps: ['', '', ''], rel: '' };

  function frame(step) {
    const note = document.getElementById('note');
    note.innerHTML = '';
    window.UBPanels?.clear?.();
    const w = mk('div', 'setup su-wiz fr-wiz');
    const nav = mk('ol', 'su-wsteps');
    ['Dein Projekt', 'Erste Schritte', 'Loslegen'].forEach((s, i) => nav.append(mk('li', i === step ? 'on' : i < step ? 'done' : '', s)));
    w.append(nav);
    const body = mk('div', 'su-wbody');
    w.append(body);
    note.append(w);
    document.getElementById('view').scrollTop = 0;
    return body;
  }
  const btn = (t, primary, fn) => { const b = mk('button', primary ? 'btn primary' : 'btn', t); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const skip = () => { const b = mk('button', 'linkish fr-skip', 'Überspringen – ich schaue mich erst um'); b.type = 'button'; b.addEventListener('click', finish); return b; };

  // 1 · Woran arbeitest du gerade?
  function stepName() {
    const b = frame(0);
    b.append(mk('h1', null, 'Woran arbeitest du gerade?'));
    b.append(mk('p', 'muted', 'Ein Projekt, ein Ziel, eine Sache, die du voranbringen willst. Ein paar Wörter reichen.'));
    const inp = mk('input', 'fr-big'); inp.type = 'text'; inp.maxLength = 60; inp.placeholder = 'z. B. Neue Website'; inp.value = st.name;
    const err = mk('p', 'err fr-err');
    const chips = mk('div', 'fr-chips');
    chips.append(mk('span', 'muted', 'Beispiele:'));
    for (const [n, steps] of EXAMPLES) chips.append(btn(n, false, () => { inp.value = n; st.steps = [...steps]; inp.focus(); }));
    const next = () => {
      const v = inp.value.trim().replace(/\s+/g, ' ');
      if (!v) { err.textContent = 'Schreib kurz, woran du arbeitest.'; return; }
      if (!/^[\p{L}\p{N} ._-]{1,60}$/u.test(v)) { err.textContent = 'Bitte nur Buchstaben, Zahlen, Leerzeichen und - _ . verwenden.'; return; }
      st.name = v; stepSteps();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') next(); });
    const r = mk('div', 'row'); r.append(btn('Weiter →', true, next));
    b.append(inp, err, chips, r, skip());
    setTimeout(() => inp.focus(), 50);
  }

  // 2 · Die nächsten Schritte
  function stepSteps() {
    const b = frame(1);
    b.append(mk('h1', null, 'Was sind die nächsten Schritte?'));
    b.append(mk('p', 'muted', `Für „${st.name}“. Kleine Schritte sind besser als große – du kannst später jederzeit welche hinzufügen.`));
    const list = mk('div', 'fr-steps');
    const inputs = st.steps.map((v, i) => { const x = mk('input'); x.type = 'text'; x.maxLength = 200; x.value = v; x.placeholder = ['Erster Schritt', 'Zweiter Schritt (optional)', 'Dritter Schritt (optional)'][i]; const row = mk('label', 'fr-step'); row.append(mk('span', 'fr-num', String(i + 1)), x); list.append(row); return x; });
    const err = mk('p', 'err fr-err');
    const create = async (ev) => {
      st.steps = inputs.map((x) => x.value);
      const steps = st.steps.map((s) => s.trim()).filter(Boolean);
      if (!steps.length) { err.textContent = 'Mindestens ein Schritt, damit du gleich etwas abhaken kannst.'; return; }
      ev.target.disabled = true;
      try {
        st.rel = await invoke('first_project', { name: st.name, steps, date: today() });
        await addFocus(st.name);
        stepGo();
      } catch (e) { err.textContent = String(e); ev.target.disabled = false; }
    };
    inputs.forEach((x) => x.addEventListener('keydown', (e) => { if (e.key === 'Enter') create({ target: e.target }); }));
    const r = mk('div', 'row'); r.append(btn('← Zurück', false, stepName), btn('Projekt anlegen', true, create));
    b.append(list, err, r);
    setTimeout(() => inputs[0].focus(), 50);
  }

  async function addFocus(name) {
    try {
      const raw = await invoke('vista_layout_load', { scope: 'fokus' });
      let list = []; try { list = JSON.parse(raw || '[]'); } catch { list = []; }
      if (!Array.isArray(list)) list = [];
      list = [{ name, kind: 'arbeiten' }, ...list.filter((e) => e?.name !== name && e?.name !== 'Beispiel')].slice(0, 12); // Übungsprojekt nicht mehr im Fokus
      await invoke('vista_layout_save', { scope: 'fokus', data: JSON.stringify(list) }); localStorage.setItem('ordo.vista.focus', JSON.stringify(list));
    } catch { /* Fokus ist nur Komfort */ }
  }

  // 3 · Erster Haken
  async function stepGo() {
    const b = frame(2);
    b.append(mk('h1', null, `„${st.name}“ ist angelegt`));
    b.append(mk('p', 'muted', 'Das ist dein Projekt. Hast du den ersten Schritt schon erledigt? Dann hak ihn ab – einfach auf den Kreis klicken.'));
    const card = mk('div', 'fr-card');
    const ring = mk('div', 'fr-ring'); const pct = mk('b', null, '0 %'); ring.append(pct);
    const ul = mk('ul', 'fr-tasks');
    const head = mk('div', 'fr-head'); head.append(ring, mk('strong', null, st.name));
    card.append(head, ul);
    b.append(card);
    const msg = mk('p', 'fr-msg');
    const r = mk('div', 'row');
    b.append(msg, r);
    let tasks = [];
    try { tasks = await invoke('tasks', { rel: st.rel }); } catch { tasks = []; }
    const paint = () => {
      const done = tasks.filter((t) => t.done).length, p = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
      ring.style.setProperty('--p', p); pct.textContent = p + ' %';
    };
    for (const t of tasks) {
      const li = mk('li', t.done ? 'done' : '');
      const c = mk('button', 'fr-check'); c.type = 'button'; c.title = 'Abhaken';
      c.addEventListener('click', async () => {
        try {
          const [nt] = await invoke('toggle_task', { rel: st.rel, line: t.line, raw: t.raw, done: !t.done, date: today() });
          Object.assign(t, nt); li.classList.toggle('done', t.done); paint();
          if (t.done) { msg.textContent = '✓ Geschafft! So funktioniert Ordo: Du siehst, was dran ist, und hakst es ab. Der Ring zeigt, wie weit du bist.'; r.innerHTML = ''; r.append(btn('Zur Startseite →', true, finish)); }
        } catch (e) { msg.textContent = String(e); }
      });
      li.append(c, mk('span', null, t.text));
      ul.append(li);
    }
    paint();
    r.append(btn('Noch nichts erledigt – zur Startseite', false, finish));
  }

  function finish() {
    localStorage.setItem(KEY, 'done');
    localStorage.setItem('ub.tour', '1'); // die Checkliste „Erste Schritte“ ersetzt die Tour
    // F6: neu laden, damit Startseite, Fokus und Leiste das neue Projekt kennen (vorher: Fokus zeigte das Übungsprojekt)
    location.reload();
  }

  window.OrdoFirst = {
    show() { st.name = ''; st.steps = ['', '', '']; st.rel = ''; window.UBNav?.enter('first', () => window.OrdoFirst.show()); stepName(); },
    pending() { return localStorage.getItem(KEY) !== 'done'; },
  };
})();
