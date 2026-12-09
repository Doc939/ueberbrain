// Überbrain – Quellen-Eingang (Phase 8): Links/Texte/Dateien einwerfen → holen → Gemini wertet aus
// → Nutzer prüft Ziel und Aktion → erst dann ablegen. Fehler werden sichtbar gemeldet, nie als Erfolg.
(function () {
  const invoke = window.__TAURI__.core.invoke;
  const api = () => window.UBPanels.api;
  const KEY = 'ub.sources.v1';
  const KINDS = [['projekt', 'Projekt'], ['idee', 'Neue Idee'], ['wissen', 'Wissen'], ['mindmap', 'Mindmap'], ['inbox', 'Inbox']];
  const STATE = { wartet: 'wartet', holt: 'holt …', liest: 'KI liest …', bereit: 'prüfen', fehler: 'Fehler', abgelegt: 'abgelegt' };

  let items = load();
  let targets = null, targetsAt = 0, running = false, openId = null, redrawFn = null, draft = '', focused = false;

  function load() {
    try {
      const l = JSON.parse(localStorage.getItem(KEY)) || [];
      for (const it of l) if (['holt', 'liest'].includes(it.state)) { it.state = 'fehler'; it.err = 'Unterbrochen (Programm neu gestartet) – nochmal versuchen'; }
      return l;
    } catch (_) { return []; }
  }
  function persist() {
    items = items.slice(0, 40);
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (_) { /* voll: alte Volltexte verwerfen */
      items.filter((i) => i.state === 'abgelegt').forEach((i) => { delete i.src; delete i.ai; });
      localStorage.setItem(KEY, JSON.stringify(items));
    }
  }
  const redraw = () => { persist(); redrawFn?.(); };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // ---------- Einwerfen ----------
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  function add(input, label) {
    input = input.trim();
    if (!input) return 0;
    const urls = input.split(/\s+/).filter((w) => /^https?:\/\/\S+$/.test(w));
    const onlyUrls = urls.length && input.split(/\s+/).every((w) => /^https?:\/\//.test(w));
    const list = onlyUrls ? urls : [input];
    for (const x of list.reverse()) {
      items.unshift({ id: Date.now() + Math.random(), input: x, label: label || (onlyUrls ? x : x.split('\n')[0].slice(0, 70)), state: 'wartet', at: stamp() });
    }
    redraw();
    run();
    return list.length;
  }

  async function run() {
    if (running) return;
    running = true;
    try {
      let it;
      while ((it = [...items].reverse().find((i) => i.state === 'wartet'))) {
        it.state = 'holt'; it.err = null; redraw();
        try {
          it.src = await invoke('source_fetch', { input: it.input });
          it.label = it.src.title || it.label;
          it.state = 'liest'; redraw();
          it.ai = await invoke('source_analyze', { src: it.src });
          it.kind = it.ai.kind || 'inbox';
          it.target = it.ai.target || '';
          it.short = false;
          it.state = 'bereit';
          if (!openId) openId = it.id;
        } catch (e) {
          it.state = 'fehler';
          it.err = String(e);
        }
        redraw();
      }
    } finally { running = false; }
  }

  async function file(it) {
    if (it.kind !== 'inbox' && !it.target.trim()) return api().toast('Bitte ein Ziel wählen', true);
    it.busy = true; redraw();
    try {
      const [rel, where] = await invoke('source_file', { src: it.src, ai: it.ai, kind: it.kind, target: it.target, short: !!it.short, date: it.at || api().today() });
      Object.assign(it, { state: 'abgelegt', rel, where, busy: false });
      delete it.src.text; // Volltext steht jetzt in der Quellen-Notiz
      openId = items.find((i) => i.state === 'bereit')?.id || null;
      targets = null; // neue Wissensdatei o. Ä.
      api().toast(`Abgelegt → ${where}`);
    } catch (e) {
      it.busy = false;
      api().toast(String(e), true);
    }
    redraw();
  }

  async function loadTargets() {
    if (targets && Date.now() - targetsAt < 60000) return;
    try { targets = await invoke('source_targets'); targetsAt = Date.now(); redraw(); } catch (_) {}
  }
  const optionsFor = (kind) => ({ projekt: targets?.projects, idee: targets?.sections, wissen: targets?.knowledge, mindmap: targets?.mindmaps }[kind] || []);

  // ---------- Darstellung ----------
  function render(b, count, again) {
    redrawFn = again;
    loadTargets();
    const pending = items.filter((i) => i.state === 'bereit').length;
    count.textContent = pending ? `${pending} prüfen` : '';

    const form = el('div', 'srcin');
    const ta = el('textarea');
    ta.rows = 2;
    ta.placeholder = 'Links (YouTube, Websites – einer pro Zeile), Text oder PDF/.txt/.md hierher ziehen … Reddit: Beitragstext kopieren + Link in eine eigene Zeile';
    ta.value = draft;
    ta.addEventListener('input', () => (draft = ta.value));
    ta.addEventListener('focus', () => (focused = true));
    ta.addEventListener('blur', () => (focused = false));
    if (focused) requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); });
    const go = () => { const n = add(ta.value); if (n) { draft = ''; ta.value = ''; api().toast(n === 1 ? 'Quelle eingeworfen' : `${n} Quellen eingeworfen`); } };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });
    form.addEventListener('dragover', (e) => { e.preventDefault(); form.classList.add('over'); });
    form.addEventListener('dragleave', () => form.classList.remove('over'));
    form.addEventListener('drop', async (e) => {
      e.preventDefault();
      form.classList.remove('over');
      const t = e.dataTransfer.getData('text/plain');
      if (t) return add(t);
      for (const f of e.dataTransfer.files) {
        if (/\.pdf$/i.test(f.name)) { // PDF: zwischenspeichern, Gemini liest sie beim Auswerten direkt
          if (f.size > 20e6) { api().toast(`${f.name}: zu groß (max. 20 MB)`, true); continue; }
          try {
            const bytes = new Uint8Array(await f.arrayBuffer());
            let bin = '';
            for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            add(await invoke('source_pdf', { name: f.name, data: btoa(bin), date: api().today() }), f.name);
          } catch (er) { api().toast(String(er), true); }
          continue;
        }
        if (!/\.(txt|md|srt|vtt|csv)$/i.test(f.name)) { api().toast(`${f.name}: nur PDF und Text-Dateien (.txt, .md, .srt, .vtt)`, true); continue; }
        if (f.size > 2e6) { api().toast(`${f.name}: zu groß (max. 2 MB)`, true); continue; }
        add(`${f.name}\n${await f.text()}`, f.name);
      }
    });
    const send = el('button', 'btn primary', 'Einwerfen');
    send.addEventListener('click', go);
    const row = el('div', 'srcrow');
    row.append(el('span', 'hint', 'Strg+Enter · nichts wird abgelegt, bevor du bestätigst'), el('span', 'spacer'), send);
    form.append(ta, row);
    b.append(form);

    const list = el('div', 'srclist');
    for (const it of items) list.append(itemRow(it));
    if (!items.length) list.append(el('p', 'empty', 'Noch keine Quellen. Link oder Text oben einwerfen.'));
    const done = items.filter((i) => i.state === 'abgelegt');
    b.append(list);
    if (done.length > 2) {
      const clr = el('a', 'linkish', `${done.length} abgelegte aus der Liste nehmen`);
      clr.addEventListener('click', () => { items = items.filter((i) => i.state !== 'abgelegt'); redraw(); });
      b.append(clr);
    }
  }

  function itemRow(it) {
    const box = el('div', 'src s-' + it.state + (openId === it.id && it.state === 'bereit' ? ' open' : ''));
    const head = el('div', 'srch');
    head.append(el('span', 'skind', it.src?.kind || (/^https?:/.test(it.input) ? 'Link' : 'Text')));
    head.append(el('span', 'stit', it.ai?.title || it.label));
    head.append(el('span', 'sst', it.state === 'abgelegt' ? '→ ' + it.where : STATE[it.state]));
    if (['fehler', 'abgelegt', 'bereit', 'wartet'].includes(it.state)) {
      const x = el('button', 'sx', '×');
      x.title = it.state === 'bereit' ? 'Verwerfen (nichts wird gespeichert)' : 'Aus der Liste nehmen';
      x.addEventListener('click', (e) => { e.stopPropagation(); items = items.filter((i) => i !== it); if (openId === it.id) openId = null; redraw(); });
      head.append(x);
    }
    if (it.state === 'bereit') head.addEventListener('click', () => { openId = openId === it.id ? null : it.id; redraw(); });
    if (it.state === 'abgelegt' && it.rel) head.addEventListener('click', () => open(it.rel));
    box.append(head);

    if (it.state === 'fehler') {
      const e = el('div', 'serr', it.err);
      const again = el('button', 'btn', 'Nochmal');
      again.addEventListener('click', () => { it.state = 'wartet'; redraw(); run(); });
      e.append(' ', again);
      box.append(e);
    }
    if (it.state === 'bereit' && openId === it.id) box.append(card(it));
    return box;
  }

  function card(it) {
    const c = el('div', 'scard');
    if (it.src.url) {
      const u = el('div', 'surl', it.src.url);
      c.append(u);
    }
    if (it.src.note) c.append(el('div', 'snote', '⚠ ' + it.src.note));
    c.append(el('p', 'ssum', it.ai.summary));
    if (it.ai.points?.length) {
      const ul = el('ul', 'spts');
      for (const p of it.ai.points) ul.append(el('li', null, p));
      c.append(ul);
    }
    if (it.ai.reason) c.append(el('div', 'sreason', 'KI-Vorschlag: ' + it.ai.reason));

    const f = el('div', 'sform');
    const kind = el('select');
    for (const [v, t] of KINDS) { const o = el('option', null, t); o.value = v; kind.append(o); }
    kind.value = it.kind;
    const tgtWrap = el('span');
    const mkTarget = () => {
      tgtWrap.innerHTML = '';
      if (it.kind === 'inbox') return;
      const opts = optionsFor(it.kind);
      if (it.kind === 'wissen') {
        const inp = el('input');
        inp.type = 'text';
        inp.placeholder = 'Thema (vorhanden oder neu)';
        inp.value = it.target;
        const dl = el('datalist');
        dl.id = 'srcdl' + String(it.id).replace('.', '');
        for (const o of opts) { const x = el('option'); x.value = o; dl.append(x); }
        inp.setAttribute('list', dl.id);
        inp.addEventListener('input', () => { it.target = inp.value; persist(); });
        tgtWrap.append(inp, dl);
      } else {
        const sel = el('select');
        if (!opts.includes(it.target)) it.target = opts[0] || '';
        for (const o of opts) { const x = el('option', null, o); x.value = o; sel.append(x); }
        sel.value = it.target;
        sel.addEventListener('change', () => { it.target = sel.value; persist(); });
        if (!opts.length) tgtWrap.append(el('span', 'muted', 'keine vorhanden'));
        else tgtWrap.append(sel);
      }
    };
    kind.addEventListener('change', () => { it.kind = kind.value; it.target = it.kind === it.ai.kind ? it.ai.target : ''; persist(); mkTarget(); });
    mkTarget();
    const act = el('select');
    for (const [v, t] of [['0', 'Auswertung + Volltext speichern'], ['1', 'Nur vormerken (Titel + Link)']]) { const o = el('option', null, t); o.value = v; act.append(o); }
    act.value = it.short ? '1' : '0';
    act.addEventListener('change', () => { it.short = act.value === '1'; persist(); });
    const okB = el('button', 'btn primary', it.busy ? 'Lege ab …' : 'Ablegen');
    okB.disabled = !!it.busy;
    okB.addEventListener('click', () => file(it));
    f.append(el('span', 'muted', 'Ziel'), kind, tgtWrap, act, el('span', 'spacer'), okB);
    c.append(f);
    return c;
  }

  window.UBSources = { render, add };
})();
