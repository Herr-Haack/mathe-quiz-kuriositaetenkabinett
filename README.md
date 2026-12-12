# Mathe-Quiz: Kuriositätenkabinett

Spielerisches Mathe-Quiz für Mittel- und Oberstufe, als statische Web-App (HTML/CSS/JS, ohne Build, ohne Server).

- `index.html`: Moderationsansicht für den Beamer (Klassen-, Runden- und Pub-Quiz-Modus)
- `handy.html`: Antwortkarte fürs Handy (Teamfarbe, A–D, Wahr/Schwindel, Zahl)
- `zettel.html`: Druckvorlage für Antwortzettel und Karten
- `daten/`: Fragen als `.js`-Dateien (`window.QUIZ_FRAGEN.push(...)`)
- `daten/*-ohne-loesung.js`: Fragen für die Handy-Karte, ohne Lösungen (erzeugt mit `werkzeuge/handy-daten.html`)

Starten: `index.html` per Doppelklick öffnen oder über GitHub Pages bereitstellen.

Tasten in der Moderationsansicht: Leertaste weiter, ←/→ Frage zurück/vor, T Timer, L Lehrerpanel, J Joker, P Punkte, M Ton, F Vollbild.

## Alles oder nichts (Pub-Quiz)

Auf dem Startbildschirm einschaltbar (ab zwei Runden). Vor der letzten Runde setzt jedes Team einen Teil seiner Punkte (0 bis alles).
Wer in der letzten Runde mindestens die Hälfte der Fragen richtig hat, bekommt den Einsatz dazu, sonst wird er abgezogen.

## Handy-Karte: Fragetext (Ausbaustufe 2)

Am Beamer steht bei jeder Frage „📱 Nr. …“. Die Teams tippen diese Nummer auf der Handy-Karte ein und sehen Frage und Antworttexte.
Die Handy-Karte lädt nur `daten/*-ohne-loesung.js`, im Quelltext stehen also keine Lösungen.

**Nach dem Ändern von Fragen:** `werkzeuge/handy-daten.html` öffnen, die Dateien herunterladen und in `daten/` ersetzen.
Die Moderationsansicht warnt in der Warnleiste, wenn die Handy-Dateien nicht mehr passen.

## Live-Verbindung (Ausbaustufe 3, optional)

Standardmäßig **aus**. Einschalten im Startbildschirm unter dem QR-Code („📶 Live-Verbindung“).
Dann enthält der QR-Code einen Raumcode, die Handys wählen ihr Team aus der Liste des Beamers, und im Pub-Quiz landen ihre Antworten automatisch in der Leiste: verdeckt bis „Karten hoch!“, danach von der Lehrkraft änderbar.
Die Handy-Karte folgt außerdem automatisch der aktuellen Frage.

Technik und Datenschutz: Die Bibliothek PeerJS wird erst beim Einschalten von cdnjs geladen. Die Verbindung wird über den öffentlichen PeerJS-Server (0.peerjs.com) vermittelt, danach laufen die Daten per WebRTC direkt zwischen Handy und Beamer-Rechner (bei Bedarf über einen Relay-Server von PeerJS).
Übertragen werden nur Teamnummer, Antwort und Fragennummer. Die Dienste sehen aber die IP-Adressen. Vor dem Einsatz mit der Schule klären. Schul-WLANs blockieren WebRTC manchmal.

## Datenschutz

Keine Anmeldung, keine Namen von Schülerinnen und Schülern, alle Daten bleiben im Browser (localStorage).
Der QR-Code wird über das CDN cdnjs geladen. Ohne Live-Verbindung verlässt nichts das Handy.
