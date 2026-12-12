/* ==========================================================
   Stufen und Kategorien
   Neue Stufe: Eintrag hier ergänzen, Fragedatei anlegen und
   in index.html per <script> einbinden.
   Neue Kategorie: unten in QUIZ_KATEGORIEN registrieren.
   ========================================================== */

window.QUIZ_FRAGEN = window.QUIZ_FRAGEN || [];

window.QUIZ_STUFEN = [
  { id: "mittelstufe", name: "Mittelstufe", untertitel: "Klasse 7/8", farbe: "#E69F00", symbol: "🧮" },
  { id: "oberstufe",   name: "Oberstufe",   untertitel: "Klasse 11 · Grundkurs", farbe: "#56B4E9", symbol: "∞" }
];

/* Reihenfolge hier = Reihenfolge der Runden (wenn nicht gemischt) */
window.QUIZ_KATEGORIEN = {
  "wahr-schwindel": { name: "Wahr oder Schwindel",           symbol: "🤥" },
  "lustige-namen":  { name: "Sätze mit lustigen Namen",      symbol: "🍔" },
  "zahlenmonster":  { name: "Zahlen mit Persönlichkeit",     symbol: "🧛" },
  "schaetzen":      { name: "Schätz mal!",                   symbol: "🎯" },
  "fehler":         { name: "Finde den Fehler",              symbol: "🔍" },
  "unendlich":      { name: "Unendlich verrückt",            symbol: "♾️" },
  "analysis":       { name: "Analysis-Monster",              symbol: "📈" },
  "menschen":       { name: "Menschen und Rekorde",          symbol: "🏆" },
  "experiment":     { name: "Live-Experiment",               symbol: "🧪" }
};
