# Tectonic

Web-App, die Tectonic-Rätsel (auch Suguru genannt) erzeugt und gleich im Browser lösen lässt.

**Regeln:** Jede Zone enthält die Zahlen von 1 bis zur Anzahl ihrer Felder. Gleiche Zahlen dürfen sich weder waagrecht, senkrecht noch diagonal berühren.

## Starten

`index.html` im Browser öffnen. Es gibt keinen Build-Schritt und keine Abhängigkeiten.
Alternativ `npm start` und dann <http://localhost:8080>.

## Funktionen

- Stufen leicht, mittel, schwer in den Formaten 4×5, 5×7, 6×8 und 8×10
- Jedes Rätsel hat genau eine Lösung und ist ohne Raten lösbar
- Notizen, Zurück/Vor, Fehler markieren, Prüfen, Tipps mit Begründung, Auflösung
- Spielstand und Bestzeiten bleiben im Browser gespeichert
- Die Adresse enthält die Rätselkennung, z. B. `#mittel-5x7-abc`: gleiche Kennung, gleiches Rätsel

## Stufen

| Stufe | Nötige Logik |
| --- | --- |
| leicht | Nur eine Zahl passt ins Feld, oder eine Zahl passt nur an eine Stelle der Zone |
| mittel | Zusätzlich: Zahlen ausschliessen, die jede mögliche Stelle einer Nachbarzone berühren, und Zahlenpaare |
| schwer | Zusätzlich: eine Annahme zum Widerspruch führen |

## Aufbau

- `engine.js`: Erzeugen, Lösen, Bewerten, Tipps (ohne DOM, läuft auch in Node)
- `app.js`, `style.css`, `index.html`: Oberfläche
- `test/`: `npm test`
