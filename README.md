# Tectonic

Web-App, die Tectonic-Rätsel (auch Suguru genannt) erzeugt und gleich im Browser lösen lässt.

**Regeln:** Jede Zone enthält die Zahlen von 1 bis zur Anzahl ihrer Felder. Gleiche Zahlen dürfen sich weder waagrecht, senkrecht noch diagonal berühren.

**Spielen:** <https://miltronius.github.io/tectonic-puzzle/>

Die App lässt sich installieren und läuft danach auch ohne Netz: auf Android und am Computer in Chrome über «App installieren» unten auf der Seite, auf dem iPhone in Safari über «Teilen» und «Zum Home-Bildschirm».

## Lokal starten

`index.html` im Browser öffnen. Es gibt keinen Build-Schritt und keine Abhängigkeiten.
Alternativ `npm start` und dann <http://localhost:8080>.

## Funktionen

- Stufen leicht, mittel, schwer in den Formaten 4×5, 5×7, 6×8 und 8×10
- Tagesrätsel: pro Tag und Stufe eines, für alle gleich (leicht 4×5, mittel 5×7, schwer 6×8). Die Serie zählt Tage, an denen mindestens eines gelöst wurde
- Jedes Rätsel hat genau eine Lösung und ist ohne Raten lösbar
- Notizen, Zurück/Vor, Fehler markieren, Prüfen, Pause mit verdecktem Spielfeld, Auflösung
- Tipps in drei Schritten: zuerst der Bereich, dann das Feld mit der Überlegung, dann die Zahl. Der erste Schritt zählt nicht als Hilfe
- Spielstand und Bestzeiten bleiben im Browser gespeichert
- Rekordzeiten je Stufe und Format, gezählt wird nur ohne Hilfe
- Teilen: Link zum Rätsel, nach dem Lösen auch mit der eigenen Zeit. Einträge und Lösung stehen nie im Link
- Die Adresse enthält die Rätselkennung, z. B. `#mittel-5x7-abc`: gleiche Kennung, gleiches Rätsel

## Stufen

| Stufe | Nötige Logik |
| --- | --- |
| leicht | Nur eine Zahl passt ins Feld, oder eine Zahl passt nur an eine Stelle der Zone |
| mittel | Zusätzlich: Zahlen ausschliessen, die jede mögliche Stelle einer Nachbarzone berühren, und Zahlenpaare |
| schwer | Zusätzlich: eine Annahme zum Widerspruch führen |

## Veröffentlichen

Jeder Push auf `main` testet die App und stellt sie auf GitHub Pages (`.github/workflows/pages.yml`).
Einmalig nötig: Settings → Pages → Source: «GitHub Actions».

Der Service Worker (`sw.js`) legt alle Dateien für den Offline-Betrieb ab. Neue Dateien gehören in seine Liste `FILES` und in `build.sh`. Eine neue Version wird im Hintergrund geholt, danach bietet die App «Neu laden» an. Wer die Dateien anders als mit `build.sh` veröffentlicht (Version `dev`), bekommt sie immer zuerst aus dem Netz.

## Mitarbeiten und Releases

Issue, Branch, Pull Request mit Titel wie `feat(TEC-4): add daily puzzle`, dann Squash-Merge. Daraus erstellt release-please Version, [Changelog](CHANGELOG.md) und GitHub-Release. Die Regeln stehen in [CLAUDE.md](CLAUDE.md).

## Aufbau

- `engine.js`: Erzeugen, Lösen, Bewerten, Tipps (ohne DOM, läuft auch in Node)
- `app.js`, `style.css`, `index.html`: Oberfläche
- `sw.js`, `manifest.webmanifest`, `icons/`, `fonts/`: Installation und Offline-Betrieb (Schriften Archivo und Kalam, SIL Open Font License)
- `test/`: `npm test`
