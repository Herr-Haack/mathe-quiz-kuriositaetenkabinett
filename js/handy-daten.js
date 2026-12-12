/* ==========================================================
   Handy-Fragedaten (Ausbaustufe 2)
   Erzeugt aus den vollständigen Fragen eine Fassung OHNE
   Lösungen, Erklärungen, Tipps und Lehrerhinweise, damit auf
   dem Handy niemand im Quelltext spicken kann.
   Jede Frage bekommt pro Stufe eine feste Nummer („Handy-Nr.“),
   die am Beamer angezeigt wird.
   ========================================================== */
window.MQ_HANDY = (function () {
  "use strict";
  const MIT_OPTIONEN = ["mc", "name", "fehler"];

  // kurze Prüfsumme der id: Beamer und Handy-Datei passen zusammen?
  function pruef(s) {
    let h = 7;
    for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return h.toString(36);
  }

  // Reihenfolge = Reihenfolge der Fragen in den Datendateien
  function liste(fragen, stufe) {
    const gesehen = new Set();
    return (fragen || []).filter(f => {
      if (!f || !f.id || !Array.isArray(f.stufen) || !f.stufen.includes(stufe) || gesehen.has(f.id)) return false;
      gesehen.add(f.id); return true;
    });
  }

  function ohneLoesung(f, nr) {
    const o = { nr: nr, p: pruef(f.id), typ: f.typ, kategorie: f.kategorie, frage: f.frage };
    if (MIT_OPTIONEN.includes(f.typ) && Array.isArray(f.optionen)) o.optionen = f.optionen.slice();
    if (Array.isArray(f.zeilen)) o.zeilen = f.zeilen.slice();
    if (f.einheit) o.einheit = f.einheit;
    return o;
  }

  function handyListe(fragen, stufe) { return liste(fragen, stufe).map((f, i) => ohneLoesung(f, i + 1)); }

  function dateiText(fragen, stufe) {
    const daten = handyListe(fragen, stufe);
    return "/* Automatisch erzeugt mit werkzeuge/handy-daten.html – nicht von Hand bearbeiten.\n" +
      "   Fragen für die Handy-Antwortkarte (Stufe „" + stufe + "“), OHNE Lösungen. */\n" +
      "window.QUIZ_HANDY = window.QUIZ_HANDY || {};\n" +
      "window.QUIZ_HANDY[" + JSON.stringify(stufe) + "] = [\n" +
      daten.map(d => "  " + JSON.stringify(d)).join(",\n") + "\n];\n";
  }

  // Passt die geladene Handy-Datei noch zu den Fragen? Liefert null oder einen Fehlertext.
  function abweichung(fragen, stufe) {
    const soll = liste(fragen, stufe).map(f => pruef(f.id));
    const ist = (window.QUIZ_HANDY || {})[stufe];
    if (!soll.length) return null;
    if (!Array.isArray(ist)) return "fehlt";
    if (ist.length !== soll.length || ist.some((d, i) => d.p !== soll[i])) return "veraltet";
    return null;
  }

  return { pruef, liste, handyListe, dateiText, abweichung };
})();
