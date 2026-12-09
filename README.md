# Überbrain

Desktop-App (Tauri 2) als Zentrale für ein „Zweites Gehirn“ aus Markdown-Dateien: Notizen, Ideen, Projekte, Todos und Aufträge an KIs (Claude, Codex, Gemini) an einem Ort.

- Vault-Ansicht mit Baum, Markdown, `[[Links]]`, Rückverweisen und Graph
- Projekte, Todos, Ideen, Mindmaps, Roadmaps
- Aufträge an KI-CLIs starten, Chat und Terminal in der App
- Start-Vault (`vorlage/`) für den ersten Start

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

Unter macOS gibt es den Auftrags-Wächter (automatischer Start von Claude-Aufträgen) noch nicht; Codex- und Gemini-Aufträge lassen sich per ▶ starten.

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
