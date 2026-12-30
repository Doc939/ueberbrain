// Ordo – KI-Terminal, Ansicht „Modern“ (Phase 16): Chat wie in den Apps für Claude, Codex, Gemini.
// Jede Nachricht = eine Runde über die JSON-Ausgabe der CLI (Rust chat_turn), Sitzung wird fortgesetzt.
// Werkzeuge als Karten, Freigaben als Knöpfe, Verbrauch/Kontext nach jeder Antwort. Wird von terminal.js genutzt.
(function () {
  const { invoke, Channel } = window.__TAURI__.core;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const MODERN = ['Claude', 'Codex', 'Gemini'];
  const LONG_CONTEXT = 120000; // ab hier „lang – frisch starten?“
  const KEY = (n) => 'ub.chat.' + n;
  // W18: Projekt-Sitzungen (z. B. „Claude · Pierre“) haben eigene Chats: p.key speichert, p.ki ist die CLI
  const kid = (p) => p.key || p.name;
  const ki = (p) => p.ki || p.name;

  function load(p) {
    if (p.chat) return p.chat;
    let c = {};
    try { c = JSON.parse(localStorage.getItem(KEY(kid(p))) || '{}'); } catch (_) {}
    p.chat = { session: c.session || null, dir: c.dir || '', dirLabel: c.dirLabel || 'Workspace', msgs: Array.isArray(c.msgs) ? c.msgs : [], allow: c.allow || [], context: c.context || 0, tot: c.tot || null, busy: false, run: null };
    return p.chat;
  }
  function save(p) {
    const c = p.chat;
    localStorage.setItem(KEY(kid(p)), JSON.stringify({ session: c.session, dir: c.dir, dirLabel: c.dirLabel, msgs: c.msgs.slice(-80), allow: c.allow, context: c.context, tot: c.tot }));
  }
  const isLong = (p) => (p.chat?.context || 0) >= LONG_CONTEXT;

  // ---------- Text mit einfachem Markdown (sicher: erst escapen) ----------
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function md(text) {
    const parts = String(text).split(/```[^\n]*\n?/);
    let html = '';
    parts.forEach((part, i) => {
      if (i % 2) { html += `<pre>${esc(part.replace(/\n$/, ''))}</pre>`; return; }
      html += esc(part)
        .replace(/`([^`\n]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
        .replace(/^#{1,4}\s+(.+)$/gm, '<b>$1</b>')
        .replace(/^\s*[-*]\s+(.+)$/gm, '• $1')
        .split(/\n{2,}/).map((x) => x.trim() ? `<p>${x.replace(/\n/g, '<br>')}</p>` : '').join('');
    });
    return html;
  }

  // ---------- Anzeige ----------
  function mount(p, host, ctx) {
    load(p);
    if (!p.cel) {
      p.cel = el('div', 'tdchat');
      host.append(p.cel);
    }
    p.ctx = ctx;
    render(p);
    return p.cel;
  }

  function render(p) {
    const c = p.chat, box = p.cel;
    if (!box) return;
    const keepScroll = box.querySelector('.chlist');
    const atBottom = !keepScroll || keepScroll.scrollHeight - keepScroll.scrollTop - keepScroll.clientHeight < 40;
    const draft = box.querySelector('textarea')?.value || '';
    box.innerHTML = '';
    const list = el('div', 'chlist'); list.setAttribute('translate', 'no');
    if (!c.msgs.length) {
      const e = el('div', 'chempty');
      e.append(el('p', null, `Chat mit ${p.name}`), el('p', 'muted small', `Ordner: ${c.dirLabel}. Jede Nachricht läuft als eigene Runde, die Sitzung wird fortgesetzt. Freigaben erscheinen als Knöpfe.`));
      list.append(e);
    }
    const results = {};
    for (const m of c.msgs) if (m.t === 'result') results[m.id] = m;
    for (const m of c.msgs) {
      if (m.t === 'me') { if (!m.hide) list.append(el('div', 'chme', m.text)); }
      else if (m.t === 'ai') { const d = el('div', 'chai'); d.innerHTML = md(m.text); list.append(d); }
      else if (m.t === 'tool') list.append(toolCard(m, results[m.id]));
      else if (m.t === 'denied') list.append(deniedCard(p, m));
      else if (m.t === 'error') list.append(el('div', 'cherr', m.text));
      else if (m.t === 'login') list.append(el('div', 'cherr chlogin', '🔑 ' + m.text));
      else if (m.t === 'info') list.append(el('div', 'chinfo', m.text));
    }
    if (c.busy) { const b = el('div', 'chbusy'); b.append(el('i'), el('i'), el('i'), el('span', null, `${p.name} arbeitet …`)); list.append(b); }
    const form = el('div', 'chform');
    const ta = el('textarea');
    ta.rows = 2;
    ta.placeholder = c.busy ? 'Antwort läuft … (du kannst schon weiterschreiben)' : `Nachricht an ${p.name} (Enter = senden, Umschalt+Enter = neue Zeile)`;
    ta.value = draft;
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } });
    const go = () => { const t = ta.value.trim(); if (!t || c.busy) return; ta.value = ''; send(p, t); };
    const btn = c.busy ? button('Abbrechen', () => cancel(p)) : button('Senden', go, 'primary');
    form.append(ta, btn);
    dropFiles(form, ta, () => c.dir);
    box.append(list, form);
    if (atBottom) list.scrollTop = list.scrollHeight;
    else list.scrollTop = keepScroll.scrollTop;
  }
  // W18: Dateien in den Chat ziehen → <Ordner>/uploads/, Pfad landet in der Nachricht
  function dropFiles(zone, ta, dir) {
    zone.title = 'Dateien hierher ziehen: sie landen im Ordner uploads/ und der Pfad kommt in die Nachricht';
    zone.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); zone.classList.add('chdrop'); } });
    zone.addEventListener('dragleave', () => zone.classList.remove('chdrop'));
    zone.addEventListener('drop', async (e) => {
      e.preventDefault(); zone.classList.remove('chdrop');
      for (const f of e.dataTransfer?.files || []) {
        try {
          const data = Array.from(new Uint8Array(await f.arrayBuffer()));
          const path = await invoke('chat_upload', { dir: dir() || null, name: f.name, data });
          ta.value = (ta.value ? ta.value.replace(/\s*$/, '\n') : '') + 'Datei: ' + path;
        } catch (er) { window.UBPanels?.toast(String(er), true); }
      }
      ta.focus();
    });
  }
  function button(label, fn, cls = '') { const b = el('button', 'btn small ' + cls, label); b.addEventListener('click', fn); return b; }

  function toolCard(m, r) {
    const d = el('details', 'chtool' + (r ? (r.ok ? ' ok' : ' bad') : ' run'));
    const s = el('summary');
    s.append(el('span', 'chtn', r ? (r.ok ? '✓' : '✕') : '⋯'), el('b', null, m.name), el('span', 'chtd', m.detail));
    d.append(s);
    if (r?.output) d.append(el('pre', null, r.output));
    return d;
  }

  function deniedCard(p, m) {
    const d = el('div', 'chdeny');
    d.append(el('div', null, `${p.name} möchte ausführen:`), el('code', null, m.detail || m.rule));
    if (m.answered) { d.append(el('div', 'muted small', m.answered)); return d; }
    const row = el('div', 'row');
    if (m.ok === false) { // Sonderzeichen: nicht als Freigabe übergebbar (chat.rs rule_ok) → nie speichern, ans Terminal verweisen
      d.append(el('div', 'muted small', 'Diesen Befehl kannst du nur im Terminal erlauben (Sonderzeichen). Stell die Aufgabe dort noch einmal.'));
      if (!p.session && p.ctx?.terminal) row.append(button('Terminal öffnen', () => p.ctx.terminal(p), 'primary'));
      row.append(button('Ablehnen', () => { m.answered = 'Abgelehnt'; save(p); send(p, `Nicht erlaubt: ${m.detail || m.rule}. Finde einen anderen Weg oder frag mich.`); }));
      d.append(row);
      return d;
    }
    const answer = (label, allow, keep) => {
      m.answered = label;
      if (keep && !p.chat.allow.includes(m.rule)) p.chat.allow.push(m.rule);
      save(p);
      if (allow) send(p, `Erlaubt: ${m.detail || m.rule}. Bitte führe es jetzt aus und mach weiter.`, { allow: [m.rule] });
      else send(p, `Nicht erlaubt: ${m.detail || m.rule}. Finde einen anderen Weg oder frag mich.`);
    };
    row.append(button('Erlauben', () => answer('Einmal erlaubt', true, false), 'primary'), button('Immer erlauben', () => answer('Für diesen Chat erlaubt', true, true)), button('Ablehnen', () => answer('Abgelehnt', false, false)));
    d.append(row);
    return d;
  }

  // ---------- Senden ----------
  async function send(p, text, opts = {}) {
    const c = load(p);
    if (c.busy) return;
    c.msgs.push(opts.hide ? { t: 'me', text, at: Date.now(), hide: true } : { t: 'me', text, at: Date.now() });
    c.busy = true;
    p.status = 'läuft';
    save(p); render(p); p.ctx?.changed();
    const ch = new Channel();
    let lastAi = null;
    ch.onmessage = (ev) => {
      if (ev.kind === 'session') c.session = ev.id;
      else if (ev.kind === 'text') {
        if (ev.delta && lastAi) lastAi.text += ev.text;
        else { lastAi = { t: 'ai', text: ev.text, at: Date.now() }; c.msgs.push(lastAi); }
      } else if (ev.kind === 'tool') { lastAi = null; c.msgs.push({ t: 'tool', id: ev.id, name: ev.name, detail: ev.detail }); }
      else if (ev.kind === 'result') c.msgs.push({ t: 'result', id: ev.id, ok: ev.ok, output: ev.output });
      else if (ev.kind === 'denied') { lastAi = null; c.msgs.push({ t: 'denied', tool: ev.tool, detail: ev.detail, rule: ev.rule, ok: ev.ok }); }
      else if (ev.kind === 'usage') {
        c.context = ev.context;
        if (ki(p) === 'Gemini') {
          // Gemini zeigt kein Kontingent in % → Zähler „dieser Chat“ + Tageszähler (Leiste: terminal.js)
          const t = c.tot || (c.tot = { n: 0, i: 0, o: 0 });
          t.n++; t.i += ev.context || 0; t.o += ev.output || 0;
          p.ctx?.gemini?.(t, { i: ev.context || 0, o: ev.output || 0 });
        } // Claude/Codex: Kontext steht im Chat-Kopf, die Leiste zeigt nur Kontingent-Balken
      }
      else if (ev.kind === 'limits') p.ctx?.limits(ki(p), ev.items);
      else if (ev.kind === 'error') c.msgs.push({ t: 'error', text: ev.text });
      else if (ev.kind === 'login') { c.msgs.push({ t: 'login', text: ev.hint }); p.ctx?.login(ki(p), ev.hint); }
      else if (ev.kind === 'quota') { p.status = 'kontingent'; p.ctx?.quota(ki(p)); }
      else if (ev.kind === 'done') {
        c.busy = false; c.run = null;
        if (p.status !== 'kontingent') p.status = 'bereit';
        save(p); render(p); p.ctx?.changed(); p.ctx?.done?.(ki(p));
        return;
      }
      render(p);
    };
    try {
      c.run = await invoke('chat_turn', { ki: ki(p), session: c.session, dir: c.dir || null, text, allow: [...new Set(c.allow.concat(opts.allow || []))], on: ch });
    } catch (e) {
      c.busy = false;
      c.msgs.push({ t: 'error', text: String(e) });
      p.status = 'bereit';
      save(p); render(p); p.ctx?.changed();
    }
  }

  function cancel(p) {
    const c = p.chat;
    if (c?.run) invoke('chat_cancel', { run: c.run }).catch(() => {});
    if (c) { c.msgs.push({ t: 'info', text: 'Abgebrochen.' }); }
  }

  // Neuer Chat (Sitzung vergessen); optional im anderen Ordner, optional mit erster Nachricht
  function reset(p, opts = {}) {
    const c = load(p);
    if (c.busy) cancel(p);
    Object.assign(c, { session: null, msgs: [], allow: [], context: 0, tot: null, busy: false, run: null });
    if (opts.dir !== undefined) { c.dir = opts.dir; c.dirLabel = opts.dirLabel || 'Workspace'; }
    save(p); render(p); p.ctx?.changed();
    if (ki(p) === 'Gemini') p.ctx?.gemini?.(null); // Chat-Zähler neu, Tageszähler bleibt
    if (opts.first) send(p, opts.first, { hide: !!opts.hideFirst });
  }

  function lastText(p) {
    const m = [...(p.chat?.msgs || [])].reverse().find((x) => x.t === 'ai' || x.t === 'tool' || x.t === 'me');
    return m ? (m.t === 'tool' ? `[${m.name}] ${m.detail}` : m.text).replace(/\s+/g, ' ') : '';
  }

  window.UBChat = { MODERN, mount, render, send, reset, cancel, load, isLong, lastText, md, dropFiles };
})();
