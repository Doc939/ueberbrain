# Ordo – Regeln für KIs in diesem Vault

Dieser Vault gehört {{NAME}} und hat ein eigenes Ordnersystem. Das Programm **Ordo** liest ihn über Verweise.

## Grundsatz
- **Verweise statt Umzug:** Dateien von {{NAME}} nicht verschieben, umbenennen oder löschen.
- Ordos eigene Dateien liegen nur in `Ordo/`. Wird der Ordner gelöscht, geht nichts von {{NAME}} verloren.
- Wo Todos, Ideen, Projekte und Roadmaps liegen, steht in [[Ordo/ZUORDNUNG]].
- Persönliche Regeln von {{NAME}}: `MEINE-ARBEITSWEISE.md` im Vault (falls vorhanden). Sie gehen vor.

## Formate (Ordo liest sie)
- Todo: `- [ ] Text` · erledigt: `- [x] Text ✅ JJJJ-MM-TT`
- Idee: `- Text #thema (von <wer>, TT.MM.)`
- Auftrag in [[Ordo/AUFTRAEGE]]: `- [ ] **Claude**: Text (von <wer>, TT.MM.)` – ebenso **Codex**, **Gemini**
  - Erledigt: abhaken, unter `## Erledigt` einordnen, Ergebnis anhängen: ` — <Ergebnis> (<KI>, TT.MM.)`
  - Unklar: nicht ausführen, anhängen: ` — wartet auf {{NAME}}: <Grund>`
- Roadmap: Abschnitt `## Nächster Schritt` mit genau einer Zeile `▶ Jetzt: …`
- Verlinken mit `[[Ordner/Datei]]` (ohne `.md`).

## Grenzen
- Nichts löschen, keine Passwörter oder Schlüssel in Dateien.
- Datei vor dem Bearbeiten neu lesen, fremde Änderungen behalten.
- Kein Commit, Push oder Deploy ohne OK von {{NAME}}.

## Nach jeder Arbeit (automatisch, ohne Nachfrage) <!-- ordo:festhalten -->
1. Erledigte Todos und Roadmap-Schritte abhaken (`✅ JJJJ-MM-TT`), `▶ Jetzt:` auf den nächsten Schritt setzen.
2. `STAND.md` im Projektordner aktualisieren: Wo stehen wir, was ist offen, nächster Schritt (3–5 Zeilen).
3. Eine Zeile ans Protokoll anhängen (Datei unter „changelog“ in [[Ordo/ZUORDNUNG]], sonst `CHANGE-LOG.md`): `JJJJ-MM-TT · <KI> · <Projekt> · <was gemacht>`.
4. Unfertige Arbeit: in `STAND.md` unter „Übergabe“ kurz notieren, was die nächste KI wissen muss.
