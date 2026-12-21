// Ordo – W21 „✦ Mit KI anpassen“ (Rami 21.12.): überall dieselbe Hilfe direkt an der Stelle.
// Die KI kennt Stelle, Stand und Regeln, fragt zuerst gezielt nach, zeigt dann einen Vorschlag
// (Block ```ordo … ```). Übernommen wird erst auf Klick – die KI selbst ändert nichts.
// Nutzung: OrdoHelp.open({ title, place, about, context, format, apply(text), dir })
//          OrdoHelp.button(opts | () => opts)  → fertiger Knopf „✦ Mit KI anpassen“
(function () {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const KIS = ['Claude', 'Codex', 'Gemini'];
  const KKEY = 'ordo.help.ki';
  const COLORS = { Claude: '#d97757', Codex: '#10a37f', Gemini: '#4285f4' };
  const toast = (t, bad) => window.UBPanels?.toast(t, bad);

  function prompt(o) {
    return `Du bist die Hilfe in der App Ordo an der Stelle „${o.place}“.
${o.about || ''}

Aktueller Stand:
\`\`\`
${o.context || '(leer)'}
\`\`\`

So läuft es:
1. Stell mir zuerst 1–3 kurze, gezielte Fragen (nummeriert), was ich ändern oder erreichen möchte. Einfache Worte, keine Fachbegriffe. Dann warte auf meine Antwort.
2. Wenn klar ist, was ich will: Sag in 1–2 Sätzen, was du änderst. Danach gib den KOMPLETTEN neuen Stand in genau einem Block, der mit \`\`\`ordo beginnt und mit \`\`\` endet.
   Format im Block: ${o.format}
3. Wenn ich danach etwas anders haben will, frag kurz nach und gib wieder einen vollständigen \`\`\`ordo-Block.
Ändere selbst keine Dateien und führe keine Befehle aus – Ordo übernimmt den Vorschlag erst, wenn ich auf „Übernehmen“ klicke. Antworte auf Deutsch und kurz.`;
  }

  // letzter Vorschlag der KI (```ordo … ```)
  function proposal(p) {
    const msgs = window.UBChat.load(p).msgs;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.t === 'me' && !m.hide) return null; // nach meiner letzten Nachricht noch kein neuer Vorschlag
      if (m.t !== 'ai') continue;
      const hit = m.text.match(/```ordo[^\n]*\n([\s\S]*?)```/);
      if (hit) return hit[1].trim();
    }
    return null;
  }

  function open(o) {
    if (!window.UBChat) { toast('Die Chat-Ansicht fehlt', true); return; }
    const ki = KIS.includes(localStorage.getItem(KKEY)) ? localStorage.getItem(KKEY) : 'Claude';
    const d = el('dialog', 'okhelp');
    const head = el('div', 'okhead');
    const ttl = el('div', 'okttl');
    ttl.append(el('b', null, '✦ Mit KI anpassen'), el('span', null, o.title || o.place));
    const sel = el('select');
    sel.title = 'Welche KI hilft';
    for (const k of KIS) { const op = el('option', null, k); op.value = k; sel.append(op); }
    sel.value = ki;
    const x = el('button', 'btn small', '×');
    x.title = 'Schließen (nichts wird geändert)';
    x.onclick = () => d.close();
    head.append(ttl, sel, x);
    const host = el('div', 'okchat');
    const bar = el('div', 'okbar');
    bar.hidden = true;
    d.append(head, host, bar);
    document.body.append(d);
    let p = null, last = '';
    const check = () => {
      if (!p) return;
      const v = proposal(p);
      if (v === last) return;
      last = v;
      bar.replaceChildren();
      bar.hidden = !v;
      if (!v) return;
      const take = el('button', 'btn small primary', 'Übernehmen');
      take.onclick = async () => {
        try { const r = await o.apply(v); toast(typeof r === 'string' ? r : 'Übernommen'); d.close(); }
        catch (e) { toast('Konnte den Vorschlag nicht übernehmen: ' + (e?.message || e), true); }
      };
      const again = el('button', 'btn small', 'Nochmal ändern');
      again.onclick = () => { const ta = host.querySelector('textarea'); if (ta) { ta.placeholder = 'Was soll anders sein? In eigenen Worten …'; ta.focus(); } };
      bar.append(el('span', null, 'Vorschlag bereit'), again, take);
    };
    const start = (k) => {
      if (p) { window.UBChat.cancel(p); p.cel?.remove(); }
      localStorage.setItem(KKEY, k);
      p = { name: k, ki: k, key: 'hilfe.' + k, color: COLORS[k], status: 'bereit' };
      window.UBChat.mount(p, host, { changed: check, done: check, limits() {}, login() {}, quota() {}, gemini() {} });
      last = '';
      window.UBChat.reset(p, { dir: o.dir || '', dirLabel: o.dirLabel || 'Workspace', first: prompt(o), hideFirst: true });
    };
    sel.onchange = () => start(sel.value);
    const tick = setInterval(check, 800);
    d.addEventListener('close', () => { clearInterval(tick); if (p && window.UBChat.load(p).busy) window.UBChat.cancel(p); d.remove(); });
    d.showModal();
    start(ki);
  }

  function button(opts, cls = 'btn small', label = '✦ Mit KI anpassen') {
    const b = el('button', cls + ' okbtn', label);
    b.type = 'button';
    b.title = 'Hilfe von der KI direkt hier: sie fragt nach, was du willst, und macht einen Vorschlag';
    b.onclick = async () => window.OrdoHelp.open(typeof opts === 'function' ? await opts() : opts);
    return b;
  }

  window.OrdoHelp = { open, button };
})();
