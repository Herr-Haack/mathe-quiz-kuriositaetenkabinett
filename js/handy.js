/* ==========================================================
   Antwortkarte fürs Handy
   - Grundfunktion: digitale Antworttafel, ohne jede Verbindung
   - Ausbaustufe 2: Fragenummer eingeben → Frage und Antworttexte
     (aus daten/*-ohne-loesung.js, also ohne Lösungen)
   - Ausbaustufe 3 (optional): mit Live-Code wird die Antwort
     zusätzlich an den Beamer geschickt
   Gespeichert wird nur im localStorage dieses Handys.
   ========================================================== */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const SP_TEAM = "mq-handy-team", SP_EINST = "mq-handy-einst";
  const FARBEN = ["#E69F00", "#56B4E9", "#009E73", "#F0E442", "#0072B2", "#D55E00", "#CC79A7", "#BBBBBB"];
  const ANTWORTFARBE = { A: "#E69F00", B: "#56B4E9", C: "#009E73", D: "#F0E442", WAHR: "#3ecf8e", SCHWINDEL: "#e8443a" };
  const BUCHST = ["A", "B", "C", "D"];
  const SYMBOL = { A: "▲", B: "●", C: "■", D: "◆" };
  const HANDY = window.QUIZ_HANDY || {};
  const STUFEN = (window.QUIZ_STUFEN || []).filter(s => Array.isArray(HANDY[s.id]) && HANDY[s.id].length);
  const KATS = window.QUIZ_KATEGORIEN || {};

  function lies(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function schreib(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* egal */ } }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
  function kontrast(hex) {
    const c = hex.replace("#", ""); const r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 140 ? "#111" : "#fff";
  }

  /* ---------- Zustand ---------- */
  let team = lies(SP_TEAM);                         // { farbe, name, idx (Live-Teamnummer), raum }
  const einst = lies(SP_EINST) || { stufe: null, raum: "" };
  const param = new URLSearchParams(location.search);
  if (param.get("stufe") && HANDY[param.get("stufe")]) einst.stufe = param.get("stufe");
  if (param.has("raum")) einst.raum = MQ_LIVE.normCode(param.get("raum"));
  if (!STUFEN.some(s => s.id === einst.stufe)) einst.stufe = STUFEN[0] ? STUFEN[0].id : null;
  schreib(SP_EINST, einst);
  if (team && team.raum !== einst.raum) team.idx = null;   // Teamnummer gilt nur im selben Live-Raum

  let gewaehlt = team ? team.farbe : FARBEN[0];
  let zahl = "", nr = null;
  let liveVerb = null, liveZustand = { text: "", art: "warte" }, hostTeams = null, hostStatus = null, letzteLiveNr = undefined;
  let sendeId = 0, offeneSendung = null;

  function zeige(id) { ["einrichtung", "auswahl", "karte"].forEach(s => $("#" + s).classList.toggle("versteckt", s !== id)); }
  function sichtbar(id) { return !$("#" + id).classList.contains("versteckt"); }
  function liveTeamGueltig() { return !!(einst.raum && team && team.idx != null && hostTeams && hostTeams[team.idx]); }

  /* ---------- Einrichtung ---------- */
  function einrichtung() {
    $("#farben").innerHTML = FARBEN.map(f => `<button data-farbe="${f}" style="background:${f}" class="${f === gewaehlt ? "aktiv" : ""}" aria-label="Farbe"></button>`).join("");
    $("#teamname").value = team ? team.name : "";
    $("#raumcode").value = einst.raum || "";
    $("#stufen-block").classList.toggle("versteckt", STUFEN.length < 2);
    $("#stufen").innerHTML = STUFEN.map(s => `<button data-stufe="${esc(s.id)}" class="${s.id === einst.stufe ? "aktiv" : ""}">${esc(s.symbol || "")} ${esc(s.name)}</button>`).join("");
    renderLiveWahl();
    zeige("einrichtung");
  }
  function renderLiveWahl() {
    const box = $("#live-wahl");
    box.classList.toggle("versteckt", !einst.raum);
    $("#ohne-live-titel").textContent = einst.raum ? "… oder ohne Live-Verbindung" : "Teamfarbe und Teamname";
    if (!einst.raum) return;
    $("#live-wahl-status").innerHTML = "📶 Raum <b>" + esc(einst.raum) + "</b> · " + esc(liveZustand.text || "verbinde …");
    $("#live-teams").innerHTML = hostTeams
      ? "<div style='text-align:center;font-weight:700'>Wählt euer Team:</div>" + hostTeams.map((t, i) =>
        `<button class="lteam" data-liveteam="${i}" style="background:${esc(t.farbe)};color:${kontrast(t.farbe)}">${team && team.idx === i ? "✔ " : ""}${esc(t.name)}</button>`).join("")
      : "";
  }
  $("#farben").addEventListener("click", e => {
    const f = e.target.dataset.farbe; if (!f) return;
    gewaehlt = f; $$("#farben button").forEach(b => b.classList.toggle("aktiv", b.dataset.farbe === f));
  });
  $("#stufen").addEventListener("click", e => {
    const b = e.target.closest("[data-stufe]"); if (!b) return;
    einst.stufe = b.dataset.stufe; schreib(SP_EINST, einst);
    $$("#stufen button").forEach(x => x.classList.toggle("aktiv", x === b));
  });
  $("#live-teams").addEventListener("click", e => {
    const b = e.target.closest("[data-liveteam]"); if (!b) return;
    const i = +b.dataset.liveteam, t = hostTeams[i];
    team = { farbe: t.farbe, name: t.name, idx: i, raum: einst.raum };
    gewaehlt = t.farbe; schreib(SP_TEAM, team);
    auswahl();
  });
  $("#btn-los").addEventListener("click", () => {
    const code = MQ_LIVE.normCode($("#raumcode").value);
    const codeNeu = code !== (einst.raum || "");
    einst.raum = code; schreib(SP_EINST, einst);
    team = { farbe: gewaehlt, name: $("#teamname").value.trim() || "Unser Team", idx: null, raum: code };
    schreib(SP_TEAM, team);
    if (codeNeu) liveStarten();
    if (code && hostTeams && !codeNeu) { renderLiveWahl(); alert("Bitte oben euer Team antippen, damit die Antworten beim richtigen Team ankommen."); return; }
    auswahl();
  });

  /* ---------- Auswahl ---------- */
  function auswahl() {
    $("#k-punkt").style.background = team.farbe;
    $("#k-name").textContent = team.name;
    $("#fragezeile").classList.toggle("versteckt", !einst.stufe);
    renderLivezeile();
    renderFrage();
    zeige("auswahl");
  }
  $("#btn-team").addEventListener("click", einrichtung);
  function waehleTab(t) {
    $$("#tabs button").forEach(b => b.classList.toggle("aktiv", b.dataset.tab === t));
    $$("[data-feld]").forEach(f => f.classList.toggle("versteckt", f.dataset.feld !== t));
  }
  $("#tabs").addEventListener("click", e => { const t = e.target.dataset.tab; if (t) waehleTab(t); });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-zeige]"); if (b && !b.classList.contains("aus")) karte(b.dataset.zeige);
  });

  /* ---------- Ausbaustufe 2: Frage per Nummer ---------- */
  function fragen() { return (einst.stufe && HANDY[einst.stufe]) || []; }
  function setzeNr(n) {
    const liste = fragen();
    nr = n == null || isNaN(n) || !liste.length ? null : Math.min(liste.length, Math.max(1, Math.round(n)));
    zahl = ""; $("#anzeige").textContent = "";
    renderFrage();
  }
  function renderFrage() {
    const f = nr ? fragen()[nr - 1] : null;
    $("#nr").value = nr || "";
    $("#nr").max = fragen().length || "";
    const box = $("#frage-box");
    box.classList.toggle("versteckt", !f);
    const abcd = $("#feld-abcd");
    const opts = f && Array.isArray(f.optionen) ? f.optionen : null;
    abcd.classList.toggle("mit-text", !!opts);
    abcd.innerHTML = BUCHST.map((b, i) => {
      const aus = opts && i >= opts.length;
      return `<button class="${b}${aus ? " aus" : ""}" data-zeige="${b}">${b}${opts && !aus ? `<span class="otext">${opts[i]}</span>` : `<small>${SYMBOL[b]}</small>`}</button>`;
    }).join("");
    if (!f) return;
    const kat = KATS[f.kategorie];
    box.innerHTML = `<div class="fk">Frage Nr. ${f.nr}${kat ? " · " + esc(kat.symbol + " " + kat.name) : ""}</div><div>${f.frage}</div>` +
      (Array.isArray(f.zeilen) ? "<ol>" + f.zeilen.map(z => `<li>${z}</li>`).join("") + "</ol>" : "") +
      (f.typ === "schaetzen" ? `<div class="einheit">Schätzt eine Zahl${f.einheit ? " (in " + esc(f.einheit) + ")" : ""} → Tab „Zahl“</div>` : "") +
      (f.typ === "experiment" ? '<div class="einheit">Live-Experiment – macht mit!</div>' : "");
    box.scrollTop = 0;
    if (f.typ === "wahrschwindel") waehleTab("ws");
    else if (f.typ === "schaetzen") waehleTab("zahl");
    else if (opts) waehleTab("abcd");
  }
  $("#nr").addEventListener("change", e => setzeNr(e.target.value === "" ? null : +e.target.value));
  $("#nr").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
  $("#nr-minus").addEventListener("click", () => setzeNr(nr ? nr - 1 : 1));
  $("#nr-plus").addEventListener("click", () => setzeNr(nr ? nr + 1 : 1));
  $("#nr-weg").addEventListener("click", () => setzeNr(null));

  /* ---------- Ziffernblock ---------- */
  const TASTEN = ["7", "8", "9", "4", "5", "6", "1", "2", "3", ",", "0", "⌫"];
  $("#tasten").innerHTML = TASTEN.map(t => `<button data-taste="${t}">${t}</button>`).join("") + '<button class="ok" data-taste="ok">Zahl zeigen ✔</button>';
  function formatiere(s) {
    const [g, k] = s.split(",");
    const gg = (g || "").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return k !== undefined ? gg + "," + k : gg;
  }
  $("#tasten").addEventListener("click", e => {
    const t = e.target.dataset.taste; if (!t) return;
    if (t === "⌫") zahl = zahl.slice(0, -1);
    else if (t === "ok") { if (zahl) karte(formatiere(zahl), true, zahl); return; }
    else if (t === ",") { if (!zahl.includes(",")) zahl = (zahl || "0") + ","; }
    else if (zahl.replace(",", "").length < 12) zahl = (zahl === "0" ? "" : zahl) + t;
    $("#anzeige").textContent = formatiere(zahl);
  });

  /* ---------- Vollbildkarte ---------- */
  function karte(text, istZahl, roh) {
    const k = $("#karte");
    k.style.background = team.farbe;
    k.style.color = kontrast(team.farbe);
    const rahmen = ANTWORTFARBE[text];
    k.style.boxShadow = rahmen ? "inset 0 0 0 3.5vmin " + rahmen : "none";
    $("#karte-name").textContent = team.name;
    const g = $("#karte-text");
    g.textContent = text;
    g.className = "gross" + (istZahl ? " zahl" : text.length > 1 ? " wort" : "");
    $("#karte-symbol").textContent = SYMBOL[text] || "";
    $("#karte-live").innerHTML = "";
    zeige("karte");
    wachHalten();
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    liveSenden(istZahl ? roh : text);
  }
  $("#karte").addEventListener("click", () => auswahl());

  /* ---------- Ausbaustufe 3: Live-Verbindung ---------- */
  function liveStarten() {
    if (liveVerb) { liveVerb.stop(); liveVerb = null; }
    hostTeams = null; hostStatus = null; letzteLiveNr = undefined;
    if (!einst.raum) { renderLivezeile(); return; }
    liveZustand = { text: "verbinde …", art: "warte" };
    liveVerb = MQ_LIVE.gast(einst.raum, {
      status(text, art) { liveZustand = { text, art }; renderLivezeile(); if (sichtbar("einrichtung")) renderLiveWahl(); },
      nachricht: liveNachricht
    });
  }
  function liveNachricht(d) {
    if (!d || typeof d !== "object") return;
    if (d.typ === "teams" && Array.isArray(d.teams)) {
      hostTeams = d.teams;
      if (team && team.raum === einst.raum && team.idx != null && hostTeams[team.idx]) {
        // Name/Farbe am Beamer geändert? Übernehmen.
        team.name = hostTeams[team.idx].name; team.farbe = hostTeams[team.idx].farbe; schreib(SP_TEAM, team);
        if (sichtbar("auswahl")) { $("#k-punkt").style.background = team.farbe; $("#k-name").textContent = team.name; }
      } else if (team) team.idx = null;
      if (sichtbar("einrichtung")) renderLiveWahl();
      if (!liveTeamGueltig() && !sichtbar("karte")) einrichtung();
      renderLivezeile();
    } else if (d.typ === "status") {
      hostStatus = d;
      if (d.stufe && HANDY[d.stufe] && d.stufe !== einst.stufe) { einst.stufe = d.stufe; schreib(SP_EINST, einst); }
      if (d.nr !== letzteLiveNr) {
        const neueFrage = letzteLiveNr !== undefined;
        letzteLiveNr = d.nr;
        if (d.nr != null) setzeNr(d.nr);
        if (neueFrage && sichtbar("karte")) auswahl();
      }
      renderLivezeile();
    } else if (d.typ === "quittung" && offeneSendung === d.id) {
      offeneSendung = null;
      $("#karte-live").innerHTML = "<span>" + (d.ok ? "📶 ✓ " : "📶 ✗ ") + esc(d.text || "") + "</span>";
    }
  }
  function renderLivezeile() {
    const z = $("#livezeile");
    z.classList.toggle("versteckt", !einst.raum);
    if (!einst.raum) return;
    let text = "📶 " + (liveZustand.text || "verbinde …");
    if (liveZustand.art === "ok") {
      if (!liveTeamGueltig()) text = "📶 verbunden – bitte „Team ändern“ und euer Team wählen";
      else if (hostStatus && hostStatus.offen) text = "📶 verbunden – Antwort antippen, sie geht direkt an den Beamer";
      else if (hostStatus && hostStatus.modus !== "pub") text = "📶 verbunden – Live-Antworten gibt es nur im Pub-Quiz";
      else text = "📶 verbunden – warte auf die nächste Frage";
    }
    z.textContent = text;
    z.className = "livezeile " + liveZustand.art;
  }
  function liveSenden(wert) {
    if (!einst.raum) return;
    const el = $("#karte-live");
    if (!liveVerb || !liveVerb.offen()) { el.innerHTML = "<span>📶 nicht verbunden – nur Karte zeigen</span>"; return; }
    if (!liveTeamGueltig()) { el.innerHTML = "<span>📶 erst Team wählen</span>"; return; }
    offeneSendung = ++sendeId;
    liveVerb.senden({ typ: "antwort", team: team.idx, wert: String(wert), nr: nr, id: offeneSendung });
    el.innerHTML = "<span>📶 wird gesendet …</span>";
  }

  /* ---------- Bildschirm anlassen (Wake Lock) ---------- */
  let sperre = null;
  async function wachHalten() {
    try { if ("wakeLock" in navigator && !sperre) { sperre = await navigator.wakeLock.request("screen"); sperre.addEventListener("release", () => { sperre = null; }); } }
    catch (e) { /* nicht unterstützt oder verweigert */ }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wachHalten(); });

  /* ---------- Start ---------- */
  liveStarten();
  if (team && (!einst.raum || team.idx != null)) auswahl(); else einrichtung();
})();
