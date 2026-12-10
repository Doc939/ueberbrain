# Überbrain

Überbrain ist eine kostenlose Desktop-App, in der du alle Projekte, Ideen, Todos und Notizen als normale Markdown-Dateien an einem Ort siehst, ähnlich wie in Obsidian. Der Unterschied: Claude, Codex und Gemini arbeiten nach festen Regeln direkt in diesem Vault mit. Sie bekommen Aufträge, übergeben Arbeit aneinander und prüfen sich gegenseitig. Dabei durchläuft eine Sache den ganzen Weg von der Quelle über Idee und Mindmap bis zum fertigen Projekt. Alles läuft lokal, ohne Server und ohne eigene KI-Kosten, weil jeder seine eigenen Abos nutzt.

![Heute – hell](docs/heute-hell.png)

- **Heute**: was auf dich wartet, was zuerst dran ist, aktive Projekte mit Fortschritt
- **Projekte**: Kacheln, Board, Etappen, nächster Schritt mit „▶ Weiter mit Claude/Codex/Gemini“
- **KI**: Aufträge per ▶ starten, Ketten („danach prüft Codex“), Rückfragen beantworten, Verbrauch im Blick
- **Notizen**: Baum, Markdown, `[[Links]]`, Rückverweise, Graph, Mindmaps
- **Chat und Terminal** rechts in der App, Übergabe zwischen den KIs
- **Einrichtung** führt durch: Ordner wählen, KI verbinden, prüfen, eigene Richtlinien
- Design „Überbrain“ (hell/dunkel/System, Akzentfarbe) plus weitere Designs · Deutsch und Englisch

| Dunkel | Projektseite |
|---|---|
| ![Heute – dunkel](docs/heute-dunkel.png) | ![Projekt](docs/projekt-dunkel.png) |

### English

Überbrain is a free desktop app (Windows, macOS) that shows your projects, ideas, to-dos and notes as plain Markdown files in one place, similar to Obsidian. The difference: Claude, Codex and Gemini work directly inside the vault by fixed rules: they take tasks, hand work to each other and review each other. Everything runs locally, no server and no extra AI costs, because everyone uses their own subscriptions. Switch the app to English under **Design → Language** or with the globe button in the sidebar.

## Herunterladen

Fertige Versionen gibt es unter **Releases** bzw. als Artefakt im Reiter **Actions** (Workflow „Build“):

- **macOS** (Apple Silicon und Intel): `Ueberbrain_…_universal.dmg`
- **Windows**: `Ueberbrain_…_x64-setup.exe`

### macOS: erster Start

Die App ist nicht von Apple signiert. macOS meldet deshalb „beschädigt“ oder „nicht verifiziert“. Einmalig nach dem Kopieren in „Programme“ im Terminal:

```sh
xattr -dr com.apple.quarantine /Applications/Ueberbrain.app
```

Danach startet sie normal.

## Voraussetzungen für die KI-Funktionen

Die KI-CLIs werden separat installiert und angemeldet, z. B. `claude`, `codex`, `gemini` (per npm). Überbrain startet sie über die Login-Shell bzw. unter Windows über `cmd`, deshalb müssen sie im normalen Terminal funktionieren.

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

Einstellungen liegen unter Windows in `%APPDATA%\Ueberbrain`, unter macOS in `~/Library/Application Support/Ueberbrain`. Der Vault bleibt ein normaler Ordner mit Markdown-Dateien.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
