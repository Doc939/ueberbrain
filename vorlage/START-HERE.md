# START HERE – Regeln für alle KIs

Dieser Ordner ist das **Zweite Gehirn** von {{NAME}}: Notizen, Ideen, Projekte, Todos und Aufträge an KIs als einfache Markdown-Dateien. Das Programm **Ordo** zeigt und verknüpft sie. Claude, Codex, Gemini, ChatGPT und andere KIs arbeiten direkt in diesen Dateien.

## Wo was liegt
| Was | Datei / Ordner |
|---|---|
| Alle Todos (Index + lose Todos) | [[Hub/TODO]] |
| Ideen und Brainstorming | [[Hub/IDEEN]] |
| Aufträge an KIs | [[Hub/AUFTRAEGE]] |
| Projekte (je Ordner `README.md` + `TASKS.md`) | `Projects/` |
| Roadmaps mit „Nächster Schritt“ | `Privat/Roadmap/Projekt-<Name>.md` |
| Wissen, Anleitungen, Notizen | `Wissen/` |

Persönliche Regeln von {{NAME}} stehen in [[MEINE-ARBEITSWEISE]]. Sie gehen vor.

## Formate (bitte genau so, Ordo liest sie)
- Todo: `- [ ] Text` · erledigt: `- [x] Text ✅ JJJJ-MM-TT`
- Idee: `- Text #thema (von <wer>, TT.MM.)`
- Auftrag: `- [ ] **Claude**: Text (von <wer>, TT.MM.)` – ebenso **Codex**, **Gemini**
  - Erledigt: abhaken, oben unter `## Erledigt` einordnen, Ergebnis anhängen: ` — <Ergebnis> (<KI>, TT.MM.)`
  - Unklar: nicht ausführen, anhängen: ` — wartet auf {{NAME}}: <Grund>`
- Verlinken mit `[[Ordner/Datei]]` (ohne `.md`).

## Grenzen
- Nichts löschen, keine Passwörter oder Schlüssel in Dateien schreiben.
- Fremde Änderungen behalten: Datei vor dem Bearbeiten neu lesen.
- Kein Commit, Push oder Deploy ohne OK von {{NAME}}.
- Kurz und klar antworten, immer **ein** nächster Schritt.

## Neue Sitzung (jede KI)
1. Diese Datei lesen.
2. In [[Hub/AUFTRAEGE]] nach offenen Aufträgen für dich schauen und fragen: „Offener Auftrag: … – soll ich das machen?“
3. Nach der Arbeit: siehe unten, „Nach jeder Arbeit“.

## Nach jeder Arbeit (automatisch, ohne Nachfrage) <!-- ordo:festhalten -->
1. Erledigte Todos und Roadmap-Schritte abhaken (`✅ JJJJ-MM-TT`), `▶ Jetzt:` auf den nächsten Schritt setzen.
2. `STAND.md` im Projektordner aktualisieren: Wo stehen wir, was ist offen, nächster Schritt (3–5 Zeilen).
3. Eine Zeile ans Protokoll anhängen (`CHANGE-LOG.md`): `JJJJ-MM-TT · <KI> · <Projekt> · <was gemacht>`.
4. Unfertige Arbeit: in `STAND.md` unter „Übergabe“ kurz notieren, was die nächste KI wissen muss.
