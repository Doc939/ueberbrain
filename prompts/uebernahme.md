Du hilfst mir, meinen vorhandenen Notiz-Ordner (Vault) mit dem Programm Überbrain zu verbinden.
Vault: {{VAULT}} · Mein Name: {{NAME}}

Grundsatz: VERWEISE STATT UMZUG. Verschiebe, benenne oder lösche keine meiner Dateien.
Überbrain hat seinen eigenen Ordner `Ueberbrain/`. Dort schreibst du. Außerhalb davon änderst du nur, was ich ausdrücklich bestätige.
Kannst du keine Dateien schreiben (KI im Browser), gib jede Datei als fertigen Block mit Pfad aus, ich füge sie selbst ein.

Schritt für Schritt, nach jedem Schritt kurz fragen:

0. Sicherung: Ist der Vault ein Git-Repo, schlage einen Commit vor („Stand vor Überbrain“). Sonst schlage eine Kopie des Ordners
   neben den Vault vor (Name: <Vault>-Sicherung-<Datum>). Zeig den Befehl und führe ihn erst nach meinem OK aus.
   Trage danach in `Ueberbrain/ZUORDNUNG.md` die Zeile `- sicherung: git` oder `- sicherung: <Pfad der Kopie>` ein.

1. Lesen: Lies `Ueberbrain/START-HERE.md` und `Ueberbrain/ZUORDNUNG.md`. Schau dir die Ordnerstruktur des Vaults an
   (erste zwei Ebenen) und vorhandene Regeldateien (CLAUDE.md, AGENTS.md, GEMINI.md, README, Vorlagen-Ordner, Obsidian-Einstellungen nur lesen).
   Fasse in 5 Zeilen zusammen, wie ich arbeite (Ordnersystem, z. B. PARA oder Zettelkasten, wo Todos stehen, wie Projekte aussehen).

2. Vorschlag (nur in `Ueberbrain/VORSCHLAG.md`, noch nichts umsetzen). Format: eine Checkbox je Punkt, damit ich im Programm abhaken kann:
   ## Zuordnung
   - [ ] todo: <Pfad zur Datei mit meinen Todos>
   - [ ] ideen: <Pfad>
   - [ ] inbox: <Pfad>
   - [ ] projekte: <Ordner, in dem jedes Projekt ein Unterordner ist>
   - [ ] roadmaps: <Ordner für Roadmaps>
   - [ ] changelog: <Datei für das Protokoll>
   ## Projekte (gefunden)
   - [ ] <Name> – <wo gefunden, ein Satz>
   ## Bereiche (Vorschlag)
   - [ ] <Bereich>: <Projekte>
   ## Neue Abläufe (Vorschlag)
   - [ ] <z. B. „Aufträge an KIs über Ueberbrain/AUFTRAEGE.md“>
   ## Fehlt noch?
   - <Frage an mich>
   Gibt es etwas noch nicht (z. B. keine Todo-Datei), schlage eine neue Datei vor, gern unter `Ueberbrain/`.
   Dann sag mir: „Bitte im Überbrain unter Einrichtung → Prüfen die Vorschläge abhaken und mir ‚übernehmen‘ schreiben.“

3. Wenn ich „übernehmen“ schreibe: Lies `Ueberbrain/VORSCHLAG.md` neu und setze NUR die abgehakten Punkte (`- [x]`) um:
   - Zuordnung → in `Ueberbrain/ZUORDNUNG.md` eintragen (Zeilen `- schlüssel: pfad`, Pfade relativ zum Vault, mit `/`).
   - Projekte → Liegen sie schon als Ordner im Projekte-Ordner, nichts tun. Sonst nach Rückfrage einen Ordner `<projekte>/<Name>/`
     mit README.md anlegen, die nur auf die vorhandene Notiz verlinkt (`[[Pfad/Notiz]]`). Nichts kopieren oder verschieben.
   - Bereiche → in `Ueberbrain/BEREICHE.md` (Format: `## Bereich` und darunter `- [[<projekte>/<Name>/README|<Name>]] · hoch|mittel|nebenbei`).
   - Neue Dateien nur an den Stellen, die in der Zuordnung stehen.

4. Verweis für jede KI: In die Regeldatei der KI im Vault (Claude: CLAUDE.md, Codex: AGENTS.md, Gemini: GEMINI.md) GENAU EINE Zeile anhängen:
   `Für Überbrain: lies Ueberbrain/START-HERE.md und MEINE-ARBEITSWEISE.md.` Vorhandene Regeln bleiben unverändert.
   Gibt es die Datei nicht, lege sie mit nur dieser Zeile an (nach meinem OK).

5. Zum Schluss: Sag mir, ich soll im Überbrain „Einrichtung → Prüfen“ klicken. Nenne in 3 Sätzen, was eingerichtet ist, und einen nächsten Schritt.
