// Ordo – „Was darf die KI?“ (Nutzertest 20.12.2026: Rechte, Datenfluss und Protokoll an einer Stelle erklären)
// Inhalt entspricht dem Code: chat.rs (chat_args) und main.rs (Auftrag starten).
(function () {
  const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const ROWS = [
    ['Dateien im Ordner lesen und ändern', 'ja', 'ja', 'ja'],
    ['Dateien außerhalb des Ordners ändern', 'nein', 'nein (Sandbox)', 'nein'],
    ['Programme / Befehle ausführen', 'nur nach deiner Freigabe', 'ja, aber nur im Ordner und ohne Internet', 'nur nach deiner Freigabe'],
    ['Im Internet suchen oder Seiten abrufen', 'nur nach deiner Freigabe', 'nein', 'nur nach deiner Freigabe'],
  ];
  function show() {
    document.querySelector('.trustDlg')?.remove();
    const ov = mk('div', 'trustDlg');
    const card = mk('div', 'trustCard');
    const x = mk('button', 'oclose', '×'); x.title = 'Schließen (Esc)'; x.onclick = () => ov.remove();
    const head = mk('div', 'trustHead'); head.append(mk('h2', null, 'Was darf die KI?'), x);
    card.append(head);
    card.append(mk('p', null, 'Ordo ist selbst keine KI. Es startet Claude, Codex oder Gemini auf deinem Rechner – mit deinem eigenen Abo – und zwar nur in deinem Ordo-Ordner. So viel dürfen sie, wenn Ordo sie im Hintergrund oder im Chat startet:'));
    const t = mk('table', 'trustTable');
    const hr = mk('tr'); for (const h of ['', 'Claude', 'Codex', 'Gemini']) hr.append(mk('th', null, h)); t.append(hr);
    for (const r of ROWS) { const tr = mk('tr'); r.forEach((c, i) => tr.append(mk(i ? 'td' : 'th', null, c))); t.append(tr); }
    card.append(t);
    card.append(mk('p', 'muted', 'Im Chat zeigt Ordo dir, wenn eine KI etwas ausführen wollte, und du entscheidest. Hintergrund-Aufträge bekommen keine Freigaben – was eine Freigabe bräuchte, lassen sie weg. In der Terminal-Ansicht gelten die normalen Rückfragen des jeweiligen Programms.'));
    card.append(mk('h3', null, 'Wohin gehen meine Daten?'));
    const ul = mk('ul');
    for (const li of [
      'Ordo hat keinen eigenen Server, kein Konto und sammelt keine Nutzungsdaten.',
      'Wenn eine KI arbeitet, schickt sie die Texte, die sie dafür liest, an ihren Anbieter (Anthropic, OpenAI oder Google) – wie bei jeder Nutzung dieser KIs.',
      'Ordo selbst geht nur ins Internet für die Update-Suche (in den Einstellungen abschaltbar), wenn du einen Link als Quelle speicherst und für Ordo Mobil.',
    ]) ul.append(mk('li', null, li));
    card.append(ul);
    card.append(mk('h3', null, 'Wo sehe ich, was passiert ist?'));
    const ul2 = mk('ul');
    for (const li of [
      'Jeder Auftrag steht mit Ergebnis in der Auftragsliste (Seite „KI“).',
      'Verläufe aus Terminal und Gruppenchat liegen als Textdateien unter Hub/Terminal/.',
      'KIs tragen nach jeder Arbeit ein, was sie geändert haben (Projekt-Stand und Protokoll).',
      'Für eine lückenlose Versionsgeschichte kannst du in der Einrichtung eine Git-Sicherung einrichten lassen.',
    ]) ul2.append(mk('li', null, li));
    card.append(ul2);
    ov.append(card);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { ov.remove(); document.removeEventListener('keydown', esc); } });
    document.body.append(ov);
  }
  window.OrdoTrust = { show };
})();
