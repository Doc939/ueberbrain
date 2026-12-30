# Changelog

## 0.4.1

### Neu
- **Live-Aktualisierung**: Ändert eine KI oder ein anderes Programm Dateien im Vault, zieht die offene Ansicht in etwa einer Sekunde nach. Während du tippst, markierst oder etwas anpasst, wartet Ordo damit.
- **Backup-Probleme am Sync-Symbol**: Liegt im Vault eine `Hub/SYNC-PROBLEM.json`, wird das Symbol rot und zeigt die Meldung.

### Behoben
- **Freigaben im Chat (Mac)**: Befehle mit Leerzeichen im Pfad, Anführungszeichen oder Verkettungen lassen sich jetzt direkt im Chat erlauben. Der Befehl wird vollständig angezeigt.
- Eine früher gespeicherte, nicht erlaubbare Freigabe blockiert nicht mehr jede weitere Nachricht. Was nur im Terminal erlaubt werden kann, sagt Ordo dazu.

## 0.4.0 – Ordo Vista

Neues Design und neue Startseite. Alle Funktionen aus 0.3 bleiben erhalten.

### Neu
- **Vista-Design**: ruhige Oberfläche mit Glasflächen über einer Berglandschaft, hell und dunkel.
- **Aussehen** (in den Einstellungen): neun Hintergründe (Berge, Dämmerung, Ozean, Wald, Wüste, Polarlicht, Graphit, Hell oder ein eigenes Bild), drei Oberflächen (Glas, Matt, Glänzend) und sechs Farbpaletten.
- **Projekte im Fokus** auf der Startseite: Jedes Projekt bekommt eine Art – *Arbeiten* (Fortschritt, nächster Schritt), *Überwachen* (arbeitet gerade eine KI, letzte Änderung) oder *Ziel* (Etappe aus der Roadmap). Die Auswahl liegt im Vault unter `Hub/Vista/Fokus.json`.
- **Anpassbare Startseite und Projektseiten**: Bausteine ziehen, hinzufügen, entfernen, rückgängig machen. Die Anordnung wird im Vault gespeichert (`Hub/Vista/`).
- **Projekt-Notizblock** schreibt in `NOTIZEN.md` im Projektordner.
- **Notizen direkt bearbeiten** mit Schutz vor Überschreiben, wenn die Datei inzwischen woanders geändert wurde.
- **Suche als Befehlspalette** (Strg+K): Seiten, Projekte und Notizen, mit Pfeiltasten bedienbar; Protokolle stehen hinten.
- **Neuer KI-Auftrag direkt im Projekt** anlegen.
- **Rückgängig** nach dem Abhaken auf der Startseite.
- **Projektart** dauerhaft oder *Mit Ziel* (Ziel und Monat), jederzeit über den Chip im Projektkopf festlegbar und änderbar; liegt in `Hub/Vista/Projektarten.json`.
- **Fortschrittsringe** auf Fokus-Karten, Projektkacheln, Board und Projektseite.
- **Terminal**: Reiter zeigen, ob eine KI arbeitet oder Neues hat; Wechsel mit Alt+1 … 9 und Strg+Tab.
- **Gruppenchat**: mehrere KIs an einem Projekt; **Dirigenten-Chat** für KIs in verschiedenen Projekten mit einer Karte je KI. Nachrichten gehen nur an laufende KIs, der Verlauf liegt in `Hub/Terminal/`.
- **Graph „Projekte“**: ein Kreis je Projekt (Farbe = Bereich, Ring = Fortschritt), Linien zeigen, wie die Projekte zusammenhängen; „Alle Notizen“ mit Ordner-Filter.
- **Schwebendes Terminal** auf jeder Seite, Höhe frei ziehbar, einklappbar; mehrere Sitzungen je Projekt, Dateien in den Chat ziehen.
- **Workflow je Projekt** als Schrittliste (`WORKFLOW.md`), und **„Mit KI anpassen“** direkt an der jeweiligen Stelle.
- **Ideen Projekten zuordnen** und im Projekt als Aufgabe übernehmen.
- **Projekte abschließen, archivieren und wiederherstellen.**
- **Roadmap je Projekt** per Klick auf den Fortschrittsring.
- **Bausteine im eigenen Fenster** mit vertiefter Ansicht, bleiben aktuell.
- **Eingang** neben der Suche, **Pflege-Check** und **Sync-Symbol** in der Kopfzeile.
- **Start-Klang**: eigene Audiodatei, abschaltbar.
- **KI-Aufträge verwerfen**, solange sie warten oder offen sind.

### Verbessert
- Schlankere Leiste und Startseite; „Notizen“ und „Zusammenhänge“ sind jetzt eine Seite „Vault“.
- Links, Prompts und Tagesplan liegen als Dateien im Vault statt im App-Speicher; bisherige Einträge werden einmalig übernommen.
- Kein weißes Fenster mehr beim Start.
- Verständliche Meldungen statt Systemfehlern: Ordner nicht erreichbar, Datei in einem anderen Programm geöffnet, keine Berechtigung, Speicher voll.
- Ordo prüft vor dem Start eines Auftrags, ob die gewählte KI installiert ist.
- Erster Start: Die Tour wartet, bis ein Ordner verbunden ist; Seiten ohne Ordner führen zur Einrichtung.
- Seitenwechsel mit sofortiger Rückmeldung; schmale Fenster (ab 900 px) und sehr breite Fenster sauber.
- Wiki-Links im „nächsten Schritt“ werden als lesbarer Name angezeigt.
- Englische Oberfläche vollständig übersetzt.

### Behoben
- Alte Notizen aus dem App-Speicher gingen verloren, wenn das Projekt schon eine `NOTIZEN.md` hatte.
