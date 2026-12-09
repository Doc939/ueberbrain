# Überbrain – Regeln für KIs in diesem Vault

Dieser Vault gehört {{NAME}} und hat ein eigenes Ordnersystem. Das Programm **Überbrain** liest ihn über Verweise.

## Grundsatz
- **Verweise statt Umzug:** Dateien von {{NAME}} nicht verschieben, umbenennen oder löschen.
- Überbrains eigene Dateien liegen nur in `Ueberbrain/`. Wird der Ordner gelöscht, geht nichts von {{NAME}} verloren.
- Wo Todos, Ideen, Projekte und Roadmaps liegen, steht in [[Ueberbrain/ZUORDNUNG]].
- Persönliche Regeln von {{NAME}}: `MEINE-ARBEITSWEISE.md` im Vault (falls vorhanden). Sie gehen vor.

## Formate (das Überbrain liest sie)
- Todo: `- [ ] Text` · erledigt: `- [x] Text ✅ JJJJ-MM-TT`
- Idee: `- Text #thema (von <wer>, TT.MM.)`
- Auftrag in [[Ueberbrain/AUFTRAEGE]]: `- [ ] **Claude**: Text (von <wer>, TT.MM.)` – ebenso **Codex**, **Gemini**
  - Erledigt: abhaken, unter `## Erledigt` einordnen, Ergebnis anhängen: ` — <Ergebnis> (<KI>, TT.MM.)`
  - Unklar: nicht ausführen, anhängen: ` — wartet auf {{NAME}}: <Grund>`
- Roadmap: Abschnitt `## Nächster Schritt` mit genau einer Zeile `▶ Jetzt: …`
- Verlinken mit `[[Ordner/Datei]]` (ohne `.md`).

## Grenzen
- Nichts löschen, keine Passwörter oder Schlüssel in Dateien.
- Datei vor dem Bearbeiten neu lesen, fremde Änderungen behalten.
- Kein Commit, Push oder Deploy ohne OK von {{NAME}}.
