# Ordo

Ordo ist eine kostenlose Desktop-App, in der du alle Projekte, Ideen, Todos und Notizen als normale Markdown-Dateien an einem Ort siehst, ähnlich wie in Obsidian. Der Unterschied: Claude, Codex und Gemini arbeiten nach festen Regeln direkt in diesem Vault mit. Sie bekommen Aufträge, übergeben Arbeit aneinander und prüfen sich gegenseitig. Dabei durchläuft eine Sache den ganzen Weg von der Quelle über Idee und Mindmap bis zum fertigen Projekt. Alles läuft lokal, ohne Server und ohne eigene KI-Kosten, weil jeder seine eigenen Abos nutzt.

**➡️ [Herunterladen und installieren: Schritt für Schritt](#herunterladen-und-installieren)**

**Gut zu wissen:**
- Für die KI-Funktionen brauchst du ein eigenes Abo bei mindestens einer KI (Claude, ChatGPT/Codex oder Gemini). Ohne Abo nutzt du Ordo als Übersicht für Projekte, Aufgaben und Ideen.
- Ordo ist Open Source (MIT-Lizenz), hat keinen eigenen Server, kein Konto und sammelt keine Nutzungsdaten. Wenn eine KI arbeitet, gehen die Texte, die sie liest, an ihren Anbieter. Was jede KI darf, zeigt die App unter Einstellungen → „Was darf die KI?“.
- Windows und macOS. Linux-Builds sind noch nicht getestet.

![Heute – hell](docs/heute-hell.png)

- **Heute**: was auf dich wartet, was zuerst dran ist, aktive Projekte mit Fortschritt
- **Projekte**: Kacheln, Board, Etappen, nächster Schritt mit „▶ Weiter mit Claude/Codex/Gemini“
- **KI**: Aufträge per ▶ starten, Ketten („danach prüft Codex“), Rückfragen beantworten, Verbrauch im Blick
- **Notizen**: Baum, Markdown, `[[Links]]`, Rückverweise, Graph, Mindmaps
- **Chat und Terminal** rechts in der App, Übergabe zwischen den KIs
- **Einrichtung** führt durch: Ordner wählen, KI verbinden, prüfen, eigene Richtlinien
- Deutsch und Englisch

## Vista (ab 0.4)

Ordo Vista ist das neue Aussehen: Glasflächen über einer ruhigen Landschaft, gebaut für Einsteiger und Vielnutzer zugleich.

- **Projekte im Fokus**: Auf der Startseite stehen die Projekte, die dir gerade wichtig sind. Du legst je Projekt fest, ob du daran *arbeitest*, es *überwachst* (läuft gerade eine KI?) oder ein *Ziel* verfolgst.
- **Anpassen**: Startseite und Projektseiten bestehen aus Bausteinen, die du verschieben, hinzufügen und entfernen kannst. Die Anordnung liegt als Datei im Vault (`Hub/Vista/`) und wandert so mit.
- **Aussehen**: Hintergrund (neun Szenen oder ein eigenes Bild), Oberfläche (Glas, Matt, Glänzend) und Farbpalette wählst du in den Einstellungen unter „Aussehen“.
- **Strg+K** sucht überall: Seiten, Projekte und Notizen.
- **Projektart**: Jedes Projekt ist *dauerhaft* oder hat ein *Ziel* (mit Monat). Festlegen und ändern jederzeit über den Chip im Projektkopf, nie Pflicht.
- **Mehr sehen, weniger lesen**: Fortschritt als Ringe, Projekte als Kacheln.
- **Terminal und Gruppenchat**: Zwischen KIs wechseln mit Alt+1 … 9 oder Strg+Tab. Im Gruppenchat arbeiten mehrere KIs an einem Projekt, im Dirigenten-Chat steuerst du KIs über alle Projekte. Ordo schickt Nachrichten nur an KIs, die schon laufen; der Verlauf liegt in `Hub/Terminal/`.
- **Graph**: Die Ansicht „Projekte“ zeigt jedes Projekt als Kreis und wie die Projekte zusammenhängen; „Alle Notizen“ zeigt jede Notiz, filterbar nach Ordner.

Was sich geändert hat, steht im [Changelog](CHANGELOG.md).

| Dunkel | Projektseite | Aussehen |
|---|---|---|
| ![Heute – dunkel](docs/heute-dunkel.png) | ![Projekt](docs/projekt-dunkel.png) | ![Aussehen](docs/aussehen.png) |

### English

Ordo is a free desktop app (Windows, macOS) that shows your projects, ideas, to-dos and notes as plain Markdown files in one place, similar to Obsidian. The difference: Claude, Codex and Gemini work directly inside the vault by fixed rules: they take tasks, hand work to each other and review each other. Everything runs locally, no server and no extra AI costs, because everyone uses their own subscriptions (you need your own Claude, ChatGPT/Codex or Gemini plan for the AI features). Ordo is open source (MIT), has no server or account and collects no usage data. Switch the app to English under **Design → Language** or with the globe button in the sidebar.

## Herunterladen und installieren

Alle fertigen Versionen liegen unter **[Releases → neueste Version](https://github.com/Doc939/ueberbrain/releases/latest)**. Ein GitHub-Konto oder eine Einladung ist dafür nicht nötig.

### Windows

1. [Neueste Version öffnen](https://github.com/Doc939/ueberbrain/releases/latest) und unten unter **Assets** die Datei `Ordo_…_x64-setup.exe` anklicken.
2. Die heruntergeladene Datei doppelklicken.
3. Meldet Windows „Der Computer wurde durch Windows geschützt“: **Weitere Informationen → Trotzdem ausführen**. Die Warnung kommt, weil Ordo nicht signiert ist.
4. Installation durchklicken und Ordo starten.

### macOS (Apple Silicon und Intel)

1. [Neueste Version öffnen](https://github.com/Doc939/ueberbrain/releases/latest) und unten unter **Assets** die Datei `Ordo_…_universal.dmg` anklicken.
2. Die Datei öffnen und Ordo in „Programme“ ziehen.
3. Die App ist nicht von Apple signiert. Meldet macOS „beschädigt“ oder „nicht verifiziert“, einmalig im Terminal eingeben:

   ```sh
   xattr -dr com.apple.quarantine /Applications/Ordo.app
   ```

4. Ordo starten.

### Erster Start

1. In der Einrichtung einen eigenen Ordner für Projekte und Notizen wählen.
2. Optional eine KI verbinden, siehe [Voraussetzungen für die KI-Funktionen](#voraussetzungen-für-die-ki-funktionen). Ohne KI funktionieren Projekte, Aufgaben und Notizen trotzdem.

## Voraussetzungen für die KI-Funktionen

Die KI-CLIs werden separat installiert und angemeldet, z. B. `claude`, `codex`, `gemini` (per npm). Ordo startet sie über die Login-Shell bzw. unter Windows über `cmd`, deshalb müssen sie im normalen Terminal funktionieren.

Aufträge an Claude, Codex und Gemini startest du in der App per ▶. Die KI arbeitet im Hintergrund, hakt den Auftrag ab und schreibt das Ergebnis dazu.

## Selbst bauen

```sh
cd app
npm ci
npx tauri dev                    # Entwicklung
npx tauri build                  # Installer für das eigene System
cargo test --manifest-path src-tauri/Cargo.toml
```

Benötigt Node.js und Rust; unter macOS zusätzlich die Xcode Command Line Tools (`xcode-select --install`).

## Daten

Einstellungen liegen unter Windows in `%APPDATA%\Ordo`, unter macOS in `~/Library/Application Support/Ordo`. Der Vault bleibt ein normaler Ordner mit Markdown-Dateien.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
