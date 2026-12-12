/* ==========================================================
   Antwortkarte fürs Handy – ohne Server, ohne Verbindung.
   Speichert nur Teamfarbe und Teamnamen im localStorage.
   ========================================================== */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const SPEICHER = "mq-handy-team";
  const FARBEN = ["#E69F00", "#56B4E9", "#009E73", "#F0E442", "#0072B2", "#D55E00", "#CC79A7", "#BBBBBB"];
  const ANTWORTFARBE = { A: "#E69F00", B: "#56B4E9", C: "#009E73", D: "#F0E442", WAHR: "#3ecf8e", SCHWINDEL: "#e8443a" };
  const SYMBOL = { A: "▲", B: "●", C: "■", D: "◆" };

  let team = null;
  try { team = JSON.parse(localStorage.getItem(SPEICHER)); } catch (e) { /* egal */ }
  let gewaehlt = team ? team.farbe : FARBEN[0];
  let zahl = "";

  function kontrast(hex) {
    const c = hex.replace("#", ""); const r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 140 ? "#111" : "#fff";
  }
  function zeige(id) { ["einrichtung", "auswahl", "karte"].forEach(s => $("#" + s).classList.toggle("versteckt", s !== id)); }

  /* ---------- Einrichtung ---------- */
  function einrichtung() {
    $("#farben").innerHTML = FARBEN.map(f => `<button data-farbe="${f}" style="background:${f}" class="${f === gewaehlt ? "aktiv" : ""}" aria-label="Farbe"></button>`).join("");
    $("#teamname").value = team ? team.name : "";
    zeige("einrichtung");
  }
  $("#farben").addEventListener("click", e => {
    const f = e.target.dataset.farbe; if (!f) return;
    gewaehlt = f; $$("#farben button").forEach(b => b.classList.toggle("aktiv", b.dataset.farbe === f));
  });
  $("#btn-los").addEventListener("click", () => {
    team = { farbe: gewaehlt, name: $("#teamname").value.trim() || "Unser Team" };
    localStorage.setItem(SPEICHER, JSON.stringify(team));
    auswahl();
  });

  /* ---------- Auswahl ---------- */
  function auswahl() {
    $("#k-punkt").style.background = team.farbe;
    $("#k-name").textContent = team.name;
    zeige("auswahl");
  }
  $("#btn-team").addEventListener("click", einrichtung);
  $("#tabs").addEventListener("click", e => {
    const t = e.target.dataset.tab; if (!t) return;
    $$("#tabs button").forEach(b => b.classList.toggle("aktiv", b.dataset.tab === t));
    $$("[data-feld]").forEach(f => f.classList.toggle("versteckt", f.dataset.feld !== t));
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-zeige]"); if (b) karte(b.dataset.zeige);
  });

  /* ---------- Ziffernblock ---------- */
  const TASTEN = ["7", "8", "9", "4", "5", "6", "1", "2", "3", ",", "0", "⌫"];
  $("#tasten").innerHTML = TASTEN.map(t => `<button data-taste="${t}">${t}</button>`).join("") + '<button class="ok" data-taste="ok">Zahl zeigen ✔</button>';
  function formatiere(s) {
    const [g, k] = s.split(",");
    const gg = (g || "").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return k !== undefined ? gg + "," + k : gg;
  }
  $("#tasten").addEventListener("click", e => {
    const t = e.target.dataset.taste; if (!t) return;
    if (t === "⌫") zahl = zahl.slice(0, -1);
    else if (t === "ok") { if (zahl) karte(formatiere(zahl), true); return; }
    else if (t === ",") { if (!zahl.includes(",")) zahl = (zahl || "0") + ","; }
    else if (zahl.replace(",", "").length < 12) zahl = (zahl === "0" ? "" : zahl) + t;
    $("#anzeige").textContent = formatiere(zahl);
  });

  /* ---------- Vollbildkarte ---------- */
  function karte(text, istZahl) {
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
    zeige("karte");
    wachHalten();
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  }
  $("#karte").addEventListener("click", () => auswahl());

  /* ---------- Bildschirm anlassen (Wake Lock) ---------- */
  let sperre = null;
  async function wachHalten() {
    try { if ("wakeLock" in navigator && !sperre) { sperre = await navigator.wakeLock.request("screen"); sperre.addEventListener("release", () => { sperre = null; }); } }
    catch (e) { /* nicht unterstützt oder verweigert */ }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wachHalten(); });

  if (team) auswahl(); else einrichtung();
})();
