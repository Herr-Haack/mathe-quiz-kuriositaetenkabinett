# Mathe-Quiz: Kuriositätenkabinett

Spielerisches Mathe-Quiz für Mittel- und Oberstufe, als statische Web-App (HTML/CSS/JS, ohne Build, ohne Server).

- `index.html`: Moderationsansicht für den Beamer (Klassen-, Runden- und Pub-Quiz-Modus)
- `handy.html`: Antwortkarte fürs Handy (Teamfarbe, A–D, Wahr/Schwindel, Zahl)
- `zettel.html`: Druckvorlage für Antwortzettel und Karten
- `daten/`: Fragen als `.js`-Dateien (`window.QUIZ_FRAGEN.push(...)`)

Starten: `index.html` per Doppelklick öffnen oder über GitHub Pages bereitstellen.

Tasten in der Moderationsansicht: Leertaste/→ weiter, ← zurück, T Timer, L Lehrerpanel, J Joker, P Punkte, M Menü, F Vollbild.

Datenschutz: keine Anmeldung, keine Namen, alle Daten bleiben im Browser (localStorage). Der QR-Code wird über das CDN cdnjs geladen.
