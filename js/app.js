/* ==========================================================
   Das Mathe-Kuriositätenkabinett – Spiellogik Moderation
   ========================================================== */
(function () {
  "use strict";

  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = FX.escapeHtml;

  const SPEICHER = "mq-spielstand-v1";
  const TEAMFARBEN = ["#E69F00", "#56B4E9", "#009E73", "#F0E442", "#0072B2", "#D55E00", "#CC79A7", "#BBBBBB"];
  const ZUFALLSNAMEN = ["Die Unendlichen", "Team π-rat", "Die Nullteiler", "Gauß' Gang", "Wurzelzwerge", "Die Primadonnen",
    "Bruchpiloten", "Die Kurvendiskutierer", "Team Hypotenuse", "Die Ausreißer", "Planlos im Koordinatensystem", "Die Möbiusbande",
    "Ex und Hopp", "Die Fraktalen", "Sinus-Kurven-Gang", "Die Teilerfremden"];
  const BUCHST = ["A", "B", "C", "D"];
  const SYMBOL = ["▲", "●", "■", "◆"];
  const MODI = [
    { id: "klasse", name: "Klassenmodus", text: "Gemeinsames Unterrichtsgespräch – ohne Punkte, Abstimmen per Handzeichen", symbol: "🗣️" },
    { id: "runden", name: "Rundenmodus", text: "Teams nacheinander: richtig 2 Punkte, sonst darf das nächste Team klauen (1 Punkt)", symbol: "🔄" },
    { id: "pub", name: "Pub-Quiz", text: "Alle Teams gleichzeitig mit Countdown, dann „Karten hoch!“", symbol: "🍻" }
  ];
  const OPTIONSTYPEN = ["mc", "name", "fehler"];
  const FRAGESCHRITTE = ["frage", "timer", "karten", "klau"];

  const FRAGEN = window.QUIZ_FRAGEN || [];
  const STUFEN = window.QUIZ_STUFEN || [];
  const KATS = window.QUIZ_KATEGORIEN || {};
  const NACH_ID = {};
  FRAGEN.forEach(f => { if (f && f.id) NACH_ID[f.id] = f; });

  let S = null;                        // gesamter Spielstand (wird gespeichert)
  const ui = { lehrer: false, timerId: null, timerRest: null, stempelPos: null, maskottchenBild: false };
  const live = { verb: null, raum: null, anzahl: 0, status: "", ok: false, zuletzt: "" };

  /* ======================================================
     Hilfsfunktionen
     ====================================================== */
  function mische(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function speichern() { try { localStorage.setItem(SPEICHER, JSON.stringify(S)); } catch (e) { /* voll/gesperrt */ } liveAbgleich(); }
  function istOptionsTyp(f) { return OPTIONSTYPEN.includes(f.typ); }
  function korrektIdx(f) { return f.typ === "wahrschwindel" ? (f.loesung ? 0 : 1) : f.loesung; }
  function modus() { return S.setup.modus; }
  function hatTeams() { return modus() !== "klasse"; }
  function aktFrage() { const e = S.ablauf[S.pos]; return e ? NACH_ID[e.id] : null; }
  function aktRunde() { return S.runden[S.ablauf[S.pos].r]; }
  function istLetzteInRunde() { const n = S.ablauf[S.pos + 1]; return !n || n.r !== S.ablauf[S.pos].r; }
  function istLetzteUeberhaupt() { return S.pos >= S.ablauf.length - 1; }
  function aktivesTeam() { return (S.startTeam + S.pos) % S.teams.length; }
  function zahl(v) { return Number(v).toLocaleString("de-DE"); }
  function kontrast(hex) {
    const c = hex.replace("#", ""); const r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 140 ? "#111" : "#fff";
  }
  function punkte(t) {
    let p = S.teams[t].manuell || 0;
    Object.values(S.awards).forEach(a => { p += a[t] || 0; });
    return p;
  }
  function rangfolge() { return S.teams.map((t, i) => ({ i, t, p: punkte(i) })).sort((a, b) => b.p - a.p); }

  function aktStufe() { return S.phase === "spiel" && S.spielStufe ? S.spielStufe : S.setup.stufe; }
  // feste Nummer der Frage auf der Handy-Antwortkarte (Ausbaustufe 2), null falls keine Handy-Datei
  function handyNr(f) {
    const st = aktStufe();
    if (!f || !window.MQ_HANDY || !window.QUIZ_HANDY || !window.QUIZ_HANDY[st]) return null;
    const i = MQ_HANDY.liste(FRAGEN, st).indexOf(f);
    return i < 0 ? null : i + 1;
  }

  function loesungText(f) {
    if (f.typ === "wahrschwindel") return f.loesung ? "WAHR" : "SCHWINDEL";
    if (f.typ === "schaetzen") return zahl(f.loesung) + (f.einheit ? " " + f.einheit : "");
    if (f.typ === "experiment") return "–";
    return BUCHST[f.loesung] + ": " + f.optionen[f.loesung];
  }

  /* ======================================================
     Datenprüfung
     ====================================================== */
  function pruefeDaten() {
    const fehler = [], ids = new Set(), stufenIds = STUFEN.map(s => s.id);
    const typen = ["mc", "wahrschwindel", "name", "schaetzen", "fehler", "experiment"];
    FRAGEN.forEach((f, i) => {
      const n = (f && f.id) || ("Frage Nr. " + (i + 1));
      if (!f || typeof f !== "object") { fehler.push(n + ": kein Objekt"); return; }
      ["id", "stufen", "kategorie", "typ", "frage"].forEach(k => { if (f[k] == null || f[k] === "") fehler.push(n + ": Feld „" + k + "“ fehlt"); });
      if (f.id && ids.has(f.id)) fehler.push(n + ": id doppelt vergeben");
      ids.add(f.id);
      if (f.typ && !typen.includes(f.typ)) fehler.push(n + ": unbekannter Typ „" + f.typ + "“");
      if (f.kategorie && !KATS[f.kategorie]) fehler.push(n + ": Kategorie „" + f.kategorie + "“ ist nicht in stufen.js registriert");
      if (Array.isArray(f.stufen)) f.stufen.forEach(s => { if (!stufenIds.includes(s)) fehler.push(n + ": unbekannte Stufe „" + s + "“"); });
      else if (f.stufen) fehler.push(n + ": „stufen“ muss eine Liste sein");
      if (OPTIONSTYPEN.includes(f.typ)) {
        if (!Array.isArray(f.optionen) || f.optionen.length < 2 || f.optionen.length > 4) fehler.push(n + ": braucht 2–4 Optionen");
        else if (!Number.isInteger(f.loesung) || f.loesung < 0 || f.loesung >= f.optionen.length) fehler.push(n + ": Lösungsindex außerhalb der Optionen");
      }
      if (f.typ === "wahrschwindel" && typeof f.loesung !== "boolean") fehler.push(n + ": Lösung muss true oder false sein");
      if (f.typ === "schaetzen" && typeof f.loesung !== "number") fehler.push(n + ": Lösung muss eine Zahl sein");
      if (f.typ === "fehler" && !Array.isArray(f.zeilen)) fehler.push(n + ": Feld „zeilen“ (Beweisschritte) fehlt");
    });
    if (window.MQ_HANDY) STUFEN.forEach(s => {
      const abw = MQ_HANDY.abweichung(FRAGEN, s.id);
      if (abw) fehler.push("Handy-Datei daten/" + s.id + "-ohne-loesung.js " + (abw === "fehlt" ? "fehlt" : "passt nicht mehr zu den Fragen") +
        " – mit werkzeuge/handy-daten.html neu erzeugen (sonst stimmen die Fragenummern auf den Handys nicht)");
    });
    if (fehler.length) {
      const w = $("#warnleiste");
      w.innerHTML = '<button onclick="this.parentNode.classList.add(\'versteckt\')">✕</button><b>⚠ Datenprüfung: ' + fehler.length + " Problem(e)</b><br>" + fehler.map(esc).join("<br>");
      w.classList.remove("versteckt");
    }
  }

  /* ======================================================
     Startbildschirm
     ====================================================== */
  function standardSetup() {
    const namen = mische(ZUFALLSNAMEN.slice());
    return {
      stufe: STUFEN[0] ? STUFEN[0].id : null, modus: "pub", kategorien: Object.keys(KATS),
      proRunde: 5, reihenfolge: "gemischt", timerSek: 60, allesOderNichts: false, live: false, raum: null,
      teams: [0, 1, 2, 3].map(i => ({ name: namen[i], farbe: TEAMFARBEN[i] }))
    };
  }

  function fragenFuer(stufe, kat) { return FRAGEN.filter(f => f && Array.isArray(f.stufen) && f.stufen.includes(stufe) && f.kategorie === kat && NACH_ID[f.id] === f); }

  function renderSetup() {
    const st = S.setup;
    $("#stufen-kacheln").innerHTML = STUFEN.map(s =>
      `<button class="kachel ${st.stufe === s.id ? "aktiv" : ""}" data-stufe="${esc(s.id)}" style="border-left:.6rem solid ${esc(s.farbe || "#888")}">
        <span class="k-symbol">${esc(s.symbol || "")}</span><span class="k-name">${esc(s.name)}</span><span class="k-text">${esc(s.untertitel || "")} · ${FRAGEN.filter(f => f.stufen && f.stufen.includes(s.id)).length} Fragen</span></button>`).join("");

    $("#modus-kacheln").innerHTML = MODI.map(m =>
      `<button class="kachel ${st.modus === m.id ? "aktiv" : ""}" data-modus="${m.id}"><span class="k-symbol">${m.symbol}</span><span class="k-name">${m.name}</span><span class="k-text">${m.text}</span></button>`).join("");

    $("#kat-liste").innerHTML = Object.keys(KATS).map(k => {
      const n = fragenFuer(st.stufe, k).length;
      return `<label class="kat ${n ? "" : "leer"}"><input type="checkbox" data-kat="${esc(k)}" ${st.kategorien.includes(k) && n ? "checked" : ""} ${n ? "" : "disabled"}>
        <span>${KATS[k].symbol} ${esc(KATS[k].name)}</span><span class="anz">${n}</span></label>`;
    }).join("");

    $$(".stepper").forEach(sp => { $("output", sp).textContent = st[sp.dataset.feld]; });
    $$("#reihenfolge button").forEach(b => b.classList.toggle("aktiv", b.dataset.wert === st.reihenfolge));
    $("#timer-einstellung").classList.toggle("versteckt", st.modus !== "pub");
    $("#aon-einstellung").classList.toggle("versteckt", st.modus !== "pub");
    $$("#aon button").forEach(b => b.classList.toggle("aktiv", (b.dataset.wert === "an") === !!st.allesOderNichts));
    $("#live-an").checked = !!st.live;
    $("#live-info").classList.toggle("versteckt", !st.live);
    renderLiveInfo();
    $("#team-abschnitt").classList.toggle("versteckt", st.modus === "klasse");

    $("#team-liste").innerHTML = st.teams.map((t, i) =>
      `<div class="team-zeile" data-team="${i}">
        <div class="farbwahl">${TEAMFARBEN.map(c => `<button class="farbpunkt ${t.farbe === c ? "aktiv" : ""}" data-farbe="${c}" style="background:${c}" aria-label="Farbe ${c}"></button>`).join("")}</div>
        <input type="text" value="${esc(t.name)}" maxlength="28" aria-label="Teamname">
        <button class="klein-btn" data-loeschen="${i}" ${st.teams.length <= 2 ? "disabled" : ""} aria-label="Team entfernen">✕</button>
      </div>`).join("");
    $("#btn-team-plus").disabled = st.teams.length >= 8;
  }

  function bindeSetup() {
    $("#stufen-kacheln").addEventListener("click", e => { const b = e.target.closest("[data-stufe]"); if (!b) return; S.setup.stufe = b.dataset.stufe; renderSetup(); qrNeu(); speichern(); });
    $("#modus-kacheln").addEventListener("click", e => { const b = e.target.closest("[data-modus]"); if (!b) return; S.setup.modus = b.dataset.modus; renderSetup(); speichern(); });
    $("#kat-liste").addEventListener("change", e => {
      const k = e.target.dataset.kat; if (!k) return;
      const set = new Set(S.setup.kategorien); e.target.checked ? set.add(k) : set.delete(k);
      S.setup.kategorien = Array.from(set); speichern();
    });
    $$(".stepper").forEach(sp => {
      const [minus, plus] = $$("button", sp);
      const aendern = d => {
        const f = sp.dataset.feld, min = +sp.dataset.min, max = +sp.dataset.max;
        S.setup[f] = Math.min(max, Math.max(min, S.setup[f] + d * (+sp.dataset.schritt)));
        $("output", sp).textContent = S.setup[f]; speichern();
      };
      minus.addEventListener("click", e => { e.preventDefault(); aendern(-1); });
      plus.addEventListener("click", e => { e.preventDefault(); aendern(1); });
    });
    $("#reihenfolge").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; e.preventDefault(); S.setup.reihenfolge = b.dataset.wert; renderSetup(); speichern(); });
    $("#aon").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; e.preventDefault(); S.setup.allesOderNichts = b.dataset.wert === "an"; renderSetup(); speichern(); });
    $("#live-an").addEventListener("change", e => {
      S.setup.live = e.target.checked;
      if (S.setup.live && !S.setup.raum) S.setup.raum = MQ_LIVE.neuerCode();
      liveStarten(); renderSetup(); qrNeu(); speichern();
    });
    $("#live-neu").addEventListener("click", () => {
      S.setup.raum = MQ_LIVE.neuerCode(); liveStarten(); renderSetup(); qrNeu(); speichern();
    });

    const tl = $("#team-liste");
    tl.addEventListener("input", e => { const z = e.target.closest(".team-zeile"); if (z && e.target.matches("input")) { S.setup.teams[+z.dataset.team].name = e.target.value; speichern(); } });
    tl.addEventListener("click", e => {
      const z = e.target.closest(".team-zeile"); if (!z) return;
      const i = +z.dataset.team;
      if (e.target.dataset.farbe) {
        const neu = e.target.dataset.farbe;
        const andere = S.setup.teams.findIndex((t, j) => j !== i && t.farbe === neu);
        if (andere >= 0) S.setup.teams[andere].farbe = S.setup.teams[i].farbe; // Farben tauschen
        S.setup.teams[i].farbe = neu; renderSetup(); speichern();
      } else if (e.target.dataset.loeschen != null) {
        S.setup.teams.splice(i, 1); renderSetup(); speichern();
      }
    });
    $("#btn-team-plus").addEventListener("click", () => {
      const t = S.setup.teams; if (t.length >= 8) return;
      const farbe = TEAMFARBEN.find(c => !t.some(x => x.farbe === c));
      const name = mische(ZUFALLSNAMEN.filter(n => !t.some(x => x.name === n)))[0] || ("Team " + (t.length + 1));
      t.push({ name, farbe }); renderSetup(); speichern();
    });
    $("#btn-zufallsnamen").addEventListener("click", () => {
      const namen = mische(ZUFALLSNAMEN.slice());
      S.setup.teams.forEach((t, i) => { t.name = namen[i]; }); FX.sound.tick(); renderSetup(); speichern();
    });
    $("#btn-start").addEventListener("click", spielStarten);
    $("#btn-fortsetzen").addEventListener("click", zeigeSpiel);
    $("#btn-verwerfen").addEventListener("click", () => { S.phase = "setup"; speichern(); $("#fortsetzen").classList.add("versteckt"); });
  }

  /* ---------------- QR-Code ---------------- */
  function handyUrl() { return localStorage.getItem("mq-handy-url") || new URL("handy.html", location.href).href; }
  function qrMalen(el, url, groesse) {
    el.innerHTML = "";
    if (typeof QRCode === "undefined") { el.innerHTML = '<p style="color:#333;font-size:1rem;margin:0">QR-Bibliothek nicht geladen<br>(offline?)</p>'; return; }
    new QRCode(el, { text: url, width: groesse, height: groesse, correctLevel: QRCode.CorrectLevel.M });
  }
  // Adresse im QR-Code: Grundadresse + Stufe (für die Fragetexte) + ggf. Live-Raumcode
  function qrZiel() {
    const basis = handyUrl();
    const param = "stufe=" + encodeURIComponent(aktStufe() || "") + (S.setup.live && S.setup.raum ? "&raum=" + S.setup.raum : "");
    return basis + (basis.includes("?") ? "&" : "?") + param;
  }
  function qrNeu() { if (ui.qrMalen) ui.qrMalen(); }
  function initQr() {
    const inp = $("#qr-url"); inp.value = handyUrl();
    const malen = ui.qrMalen = () => {
      qrMalen($("#qr-klein"), qrZiel(), 300);
      $("#qr-hinweis").textContent = inp.value.startsWith("file:")
        ? "Hinweis: Die Seite ist lokal geöffnet – Handys erreichen diese Adresse nicht. Nach der Veröffentlichung (z. B. GitHub Pages) funktioniert der Code. Die Adresse lässt sich unten anpassen."
        : "Scannen, Teamfarbe wählen, fertig. Keine Anmeldung, keine Daten verlassen das Handy.";
    };
    inp.addEventListener("change", () => { localStorage.setItem("mq-handy-url", inp.value); malen(); });
    malen();
  }

  /* ======================================================
     Live-Verbindung (Ausbaustufe 3, optional)
     ====================================================== */
  function liveStarten() {
    if (live.verb && (!S.setup.live || live.raum !== S.setup.raum)) { live.verb.stop(); live.verb = null; live.anzahl = 0; live.ok = false; live.status = ""; }
    if (!S.setup.live || live.verb || !window.MQ_LIVE) return;
    live.raum = S.setup.raum; live.zuletzt = "";
    live.verb = MQ_LIVE.gastgeber(live.raum, {
      status(text, ok) { live.status = text; live.ok = ok; liveAnzeige(); },
      anzahl(n) { live.anzahl = n; liveAnzeige(); },
      neu(c) { live.verb.senden(liveTeams(), c); live.verb.senden(liveStatus(), c); },
      nachricht: liveNachricht
    });
  }
  function liveAnzeige() {
    renderLiveInfo();
    if (S.phase === "spiel" && !$("#spiel").classList.contains("versteckt")) renderKopf();
  }
  function renderLiveInfo() {
    const el = $("#live-status"); if (!el) return;
    $("#live-code").textContent = S.setup.raum || "–";
    el.innerHTML = S.setup.live ? `<span class="${live.ok ? "gruen" : "gelb"}">●</span> ${esc(live.status || "startet …")} · ${live.anzahl} ${live.anzahl === 1 ? "Handy" : "Handys"} verbunden` : "";
  }
  function liveTeams() {
    const teams = S.phase === "spiel" && S.teams.length ? S.teams : S.setup.teams;
    return { typ: "teams", teams: teams.map(t => ({ name: (t.name || "").trim() || "Team", farbe: t.farbe })) };
  }
  function liveStatus() {
    const imSpiel = S.phase === "spiel" && S.ablauf && S.ablauf[S.pos];
    const f = imSpiel ? aktFrage() : null;
    const frageSchritt = imSpiel && ["frage", "timer", "karten", "klau", "aufgeloest", "erklaerung"].includes(S.schritt);
    return {
      typ: "status", stufe: aktStufe(), modus: S.setup.modus,
      nr: frageSchritt ? handyNr(f) : null,
      offen: !!(frageSchritt && modus() === "pub" && f.typ !== "experiment" && ["frage", "timer", "karten"].includes(S.schritt) && !S.q.aufgeloest)
    };
  }
  // nach jeder Änderung: geänderten Stand an alle Handys schicken
  function liveAbgleich() {
    if (!live.verb || !S) return;
    const a = JSON.stringify([liveTeams(), liveStatus()]);
    if (a === live.zuletzt) return;
    live.zuletzt = a;
    live.verb.senden(liveTeams()); live.verb.senden(liveStatus());
  }
  function liveNachricht(c, d) {
    if (!d || typeof d !== "object") return;
    const antwort = (ok, text) => live.verb.senden({ typ: "quittung", ok, text, id: d.id }, c);
    if (d.typ === "hallo") { live.verb.senden(liveTeams(), c); live.verb.senden(liveStatus(), c); return; }
    if (d.typ !== "antwort") return;
    const st = liveStatus(), t = +d.team;
    if (!st.offen) return antwort(false, "Gerade werden keine Antworten angenommen");
    if (!Number.isInteger(t) || t < 0 || t >= S.teams.length) return antwort(false, "Team unbekannt – bitte Team neu wählen");
    if (st.nr != null && d.nr != null && +d.nr !== st.nr) return antwort(false, "Am Beamer läuft Frage Nr. " + st.nr);
    const f = aktFrage(), w = String(d.wert == null ? "" : d.wert).toUpperCase();
    let wert = null;
    if (f.typ === "wahrschwindel") wert = w === "WAHR" ? 0 : w === "SCHWINDEL" ? 1 : null;
    else if (f.typ === "schaetzen") { const z = parseFloat(w.replace(/\s/g, "").replace(",", ".")); wert = isNaN(z) ? null : z; }
    else { const k = BUCHST.indexOf(w); wert = k >= 0 && k < f.optionen.length ? k : null; }
    if (wert == null) return antwort(false, f.typ === "wahrschwindel" ? "Bitte WAHR oder SCHWINDEL wählen" : f.typ === "schaetzen" ? "Bitte eine Zahl schicken" : "Bitte A–" + BUCHST[f.optionen.length - 1] + " wählen");
    S.q.antworten[t] = wert;
    S.q.live = S.q.live || {}; S.q.live[t] = true;
    FX.sound.tick();
    renderLeiste(); speichern();
    antwort(true, "Antwort ist angekommen");
  }

  /* ======================================================
     Spielstart
     ====================================================== */
  function spielStarten() {
    const st = S.setup;
    if (hatTeamsSetup() && st.teams.length < 2) { alert("Bitte mindestens zwei Teams anlegen."); return; }
    const runden = [], ablauf = [];
    Object.keys(KATS).filter(k => st.kategorien.includes(k)).forEach(k => {
      let pool = fragenFuer(st.stufe, k);
      if (!pool.length) return;
      if (st.reihenfolge === "gemischt") pool = mische(pool.slice());
      let auswahl = pool.slice(0, st.proRunde);
      const gaussDaten = pool.find(f => f.gaussfrage);
      if (gaussDaten && !auswahl.includes(gaussDaten)) auswahl[auswahl.length - 1] = gaussDaten;
      // Gauß-Frage der Runde: markierte Frage, sonst zufällig (keine Experimente)
      let gIdx = auswahl.findIndex(f => f.gaussfrage);
      if (gIdx < 0) {
        const kandidaten = auswahl.map((f, i) => i).filter(i => auswahl[i].typ !== "experiment");
        gIdx = kandidaten.length ? kandidaten[Math.floor(Math.random() * kandidaten.length)] : -1;
      }
      const r = runden.length;
      runden.push({ kategorie: k });
      auswahl.forEach((f, i) => ablauf.push({ id: f.id, r, gauss: i === gIdx && st.modus !== "klasse" }));
    });
    if (!ablauf.length) { alert("Bitte mindestens eine Kategorie mit Fragen auswählen."); return; }

    S.phase = "spiel";
    S.runden = runden; S.ablauf = ablauf; S.pos = 0; S.schritt = "rundenstart";
    S.awards = {}; S.q = neuesQ(); S.startTeam = 0; S.spielStufe = st.stufe;
    // „Alles oder nichts“ vor der letzten Runde (nur Pub-Quiz, ab zwei Runden)
    S.aon = st.modus === "pub" && st.allesOderNichts && runden.length >= 2 ? { werte: {}, ergebnis: null } : null;
    S.teams = st.modus === "klasse" ? [] : st.teams.map(t => ({ name: t.name.trim() || "Team", farbe: t.farbe, manuell: 0, joker: { fifty: true, gauss: true, doppelt: true } }));
    speichern();
    zeigeSpiel();
    if (st.modus === "runden") setTimeout(oeffneRad, 400);
  }
  function hatTeamsSetup() { return S.setup.modus !== "klasse"; }

  function zeigeSpiel() {
    $("#start").classList.add("versteckt");
    $("#spiel").classList.remove("versteckt");
    render();
  }
  function zeigeStart() {
    stopTimer(); FX.stoppeAnimation();
    $("#spiel").classList.add("versteckt");
    $("#start").classList.remove("versteckt");
    $("#fortsetzen").classList.toggle("versteckt", S.phase !== "spiel");
    $("#lehrerpanel").classList.add("versteckt"); ui.lehrer = false;
    renderSetup();
  }

  function neuesQ() { return { antworten: {}, live: {}, versteckt: [], tipp: false, doppelt: {}, striche: [0, 0, 0, 0], falsch: [], klauTeam: null, aufgeloest: false, bewertet: false }; }

  /* ---------------- Alles oder nichts ---------------- */
  function istLetzteRunde() { return S.ablauf[S.pos] && S.ablauf[S.pos].r === S.runden.length - 1; }
  // Übergang in eine neue Runde: vor der letzten Runde ggf. erst Einsätze setzen
  function neueRunde() {
    S.pos++; S.q = neuesQ();
    if (S.aon && istLetzteRunde()) {
      S.schritt = "einsatz";
      S.teams.forEach((t, i) => { S.aon.werte[i] = Math.min(Math.max(0, S.aon.werte[i] || 0), Math.max(0, punkte(i))); });
      FX.sound.tusch();
    } else S.schritt = "rundenstart";
  }
  // Auswertung am Ende der letzten Runde: mindestens die Hälfte richtig → Einsatz dazu, sonst weg
  function aonAuswerten() {
    if (!S.aon) return;
    const r = S.runden.length - 1;
    const idx = S.ablauf.map((e, i) => i).filter(i => S.ablauf[i].r === r && NACH_ID[S.ablauf[i].id].typ !== "experiment");
    delete S.awards.einsatz;
    const aw = {}, erg = {};
    S.teams.forEach((t, ti) => {
      const e = Math.max(0, S.aon.werte[ti] || 0);
      const richtig = idx.filter(i => ((S.awards[i] || {})[ti] || 0) > 0).length;
      const geschafft = idx.length > 0 && richtig * 2 >= idx.length;
      aw[ti] = geschafft ? e : -e;
      erg[ti] = { richtig, von: idx.length, e, geschafft };
    });
    S.awards.einsatz = aw; S.aon.ergebnis = erg;
  }

  /* ======================================================
     Ablaufsteuerung
     ====================================================== */
  function geheZu(pos, schritt) {
    stopTimer(); ui.timerRest = null;
    S.pos = Math.max(0, Math.min(pos, S.ablauf.length - 1));
    S.q = neuesQ();
    if (S.awards) delete S.awards.einsatz;      // „Alles oder nichts“ wird am Ende neu ausgewertet
    S.schritt = schritt || "frage";
    if (S.schritt === "frage") frageAnkuendigen();
    render(); speichern();
  }
  function frageAnkuendigen() {
    if (S.ablauf[S.pos].gauss) {
      FX.sound.fanfare();
      FX.banner("👑 Gauß-Frage! <small>Diese Frage zählt doppelt</small>", 2600);
    }
  }

  function weiter() {
    const f = aktFrage();
    switch (S.schritt) {
      case "einsatz":
        S.schritt = "rundenstart"; FX.sound.gong(); break;
      case "rundenstart":
        S.schritt = "frage"; S.q = neuesQ(); frageAnkuendigen(); break;
      case "frage":
        if (modus() === "pub" && f.typ !== "experiment") { S.schritt = "timer"; starteTimer(true); }
        else return aufloesen();
        break;
      case "timer":
        stopTimer(); return kartenHoch();
      case "karten":
      case "klau":
        return aufloesen();
      case "aufgeloest":
        S.schritt = "erklaerung"; break;
      case "erklaerung":
        if (istLetzteInRunde()) { if (istLetzteUeberhaupt()) aonAuswerten(); S.schritt = "rundenende"; rundenEndeEffekte(); }
        else return geheZu(S.pos + 1);
        break;
      case "rundenende":
        if (istLetzteUeberhaupt()) { S.schritt = "ende"; endeEffekte(); }
        else neueRunde();
        break;
      case "ende":
        return neuesSpiel();
    }
    render(); speichern();
  }

  function zurueck() {
    if (S.schritt === "ende" || S.schritt === "rundenende") return geheZu(S.pos);
    geheZu(S.pos > 0 ? S.pos - 1 : 0);
  }
  function vor() {
    if (S.schritt === "ende") return;
    if (S.schritt === "einsatz") { S.schritt = "rundenstart"; render(); speichern(); return; }
    if (S.schritt === "rundenstart") return geheZu(S.pos);
    if (istLetzteUeberhaupt()) { stopTimer(); aonAuswerten(); S.schritt = "ende"; endeEffekte(); render(); speichern(); return; }
    if (istLetzteInRunde()) { stopTimer(); neueRunde(); render(); speichern(); return; }
    geheZu(S.pos + 1);
  }

  function kartenHoch() {
    S.schritt = "karten";
    FX.sound.gong();
    FX.banner("Karten hoch! ✋<small>Handy oder Zettel zeigen</small>", 2400);
    render(); speichern();
  }

  /* ---------------- Punkte ---------------- */
  function punkteFuer(t, basis) {
    let m = S.ablauf[S.pos].gauss ? 2 : 1;
    if (S.q.doppelt[t]) m *= 2;
    return basis * m;
  }
  function vergib(obj) {
    if (!S.q.bewertet) { S.awards[S.pos] = {}; S.q.bewertet = true; }
    Object.assign(S.awards[S.pos], obj);
  }

  function aufloesen() {
    const f = aktFrage();
    stopTimer();
    const vorher = S.q.bewertet;
    let jemandRichtig = true;
    if (modus() === "pub") jemandRichtig = pubBewerten(f);
    if (modus() === "runden" && !vorher) jemandRichtig = true; // ohne Antippen aufgelöst
    S.q.aufgeloest = true;
    S.schritt = "aufgeloest";

    if (f.typ === "wahrschwindel") {
      setTimeout(FX.sound.stempel, 150);
      if (modus() === "pub") setTimeout(() => (jemandRichtig ? FX.sound.ding() : FX.sound.moep()), 700);
    } else if (modus() === "pub" && f.typ !== "experiment") {
      jemandRichtig ? FX.sound.ding() : FX.sound.moep();
    } else if (!(modus() === "runden" && vorher)) {
      FX.sound.ding();
    }
    if (f.fangfrage) setTimeout(() => { FX.sound.haha(); FX.banner("HAHA, reingelegt! 😜", 2300, "haha"); }, 1500);
    render(); speichern();
  }

  function pubBewerten(f) {
    const a = S.q.antworten, aw = {};
    if (f.typ === "experiment") return true;
    if (f.typ === "schaetzen") {
      const liste = Object.keys(a).filter(t => a[t] !== "" && a[t] != null && !isNaN(a[t])).map(t => [+t, Math.abs(+a[t] - f.loesung)]);
      if (liste.length) {
        const min = Math.min(...liste.map(x => x[1]));
        liste.forEach(([t, d]) => { if (d === min) aw[t] = punkteFuer(t, d === 0 ? 3 : 2); });
      }
    } else {
      const k = korrektIdx(f);
      Object.keys(a).forEach(t => { if (a[t] === k) aw[+t] = punkteFuer(+t, 1); });
    }
    S.awards[S.pos] = aw; S.q.bewertet = true;
    return Object.keys(aw).length > 0;
  }

  function rundenTipp(i) {
    const f = aktFrage(), k = korrektIdx(f), n = S.teams.length;
    if (S.schritt === "frage") {
      const t = aktivesTeam();
      if (i === k) { vergib({ [t]: punkteFuer(t, 2) }); FX.sound.ding(); return aufloesen(); }
      S.q.falsch.push(i); vergib({ [t]: 0 }); FX.sound.moep();
      starteKlau(f, n, t);
    } else if (S.schritt === "klau") {
      if (S.q.falsch.includes(i)) return;
      const t = S.q.klauTeam;
      if (i === k) { vergib({ [t]: punkteFuer(t, 1) }); FX.sound.ding(); }
      else { S.q.falsch.push(i); FX.sound.moep(); }
      aufloesen();
    }
  }
  function starteKlau(f, n, t) {
    if (f.typ === "wahrschwindel" || n < 2) { FX.banner("Leider falsch!<small>Bei Wahr/Schwindel gibt es nichts zu klauen 😉</small>", 2000); return aufloesen(); }
    S.q.klauTeam = (t + 1) % n; S.schritt = "klau";
    FX.banner("🦝 Klauen!<small>" + esc(S.teams[S.q.klauTeam].name) + " darf antworten</small>", 2000);
    render(); speichern();
  }
  function rundenUrteil(richtig) {           // für Schätzfragen im Rundenmodus
    const f = aktFrage(), n = S.teams.length;
    if (S.schritt === "frage") {
      const t = aktivesTeam();
      if (richtig) { vergib({ [t]: punkteFuer(t, 2) }); FX.sound.ding(); return aufloesen(); }
      vergib({ [t]: 0 }); FX.sound.moep(); starteKlau(f, n, t);
    } else if (S.schritt === "klau") {
      const t = S.q.klauTeam;
      if (richtig) { vergib({ [t]: punkteFuer(t, 1) }); FX.sound.ding(); } else FX.sound.moep();
      aufloesen();
    }
  }

  /* ---------------- Effekte Runden-/Spielende ---------------- */
  function rundenEndeEffekte() {
    if (!hatTeams()) { FX.sound.tusch(); FX.konfetti(80); return; }
    const r = rangfolge(), best = r[0].p;
    const sieger = r.filter(x => x.p === best);
    FX.sound.tusch();
    FX.konfetti(140, sieger.map(x => x.t.farbe));
  }
  function endeEffekte() {
    FX.sound.fanfare();
    const farben = hatTeams() ? [rangfolge()[0].t.farbe, "#f2c14e", "#f4f1e8"] : null;
    FX.konfetti(250, farben);
    setTimeout(() => FX.konfetti(250, farben), 900);
    setTimeout(() => FX.konfetti(250, farben), 1900);
  }

  /* ---------------- Timer ---------------- */
  function starteTimer(neu) {
    if (neu || ui.timerRest == null) ui.timerRest = S.setup.timerSek;
    clearInterval(ui.timerId);
    ui.timerId = setInterval(() => {
      ui.timerRest--;
      if (ui.timerRest <= 10 && ui.timerRest > 0) (ui.timerRest % 2 ? FX.sound.tack : FX.sound.tick)();
      if (ui.timerRest <= 0) {
        stopTimer(); ui.timerRest = 0;
        if (modus() === "pub" && S.schritt === "timer") return kartenHoch();
        FX.sound.gong(); FX.banner("Zeit um! ⏰", 1800);
      }
      zeichneTimer();
    }, 1000);
    zeichneTimer();
  }
  function stopTimer() { clearInterval(ui.timerId); ui.timerId = null; zeichneTimer(); }
  function timerTaste() {
    if (S.phase !== "spiel") return;
    if (modus() === "pub" && S.schritt === "frage" && aktFrage().typ !== "experiment") return weiter();
    if (!FRAGESCHRITTE.includes(S.schritt)) return;
    if (ui.timerId) stopTimer(); else starteTimer(ui.timerRest == null || ui.timerRest <= 0);
  }
  function zeichneTimer() {
    const el = $("#k-timer"); if (!el) return;
    if (ui.timerRest == null) { el.textContent = ""; el.className = "timer"; return; }
    const m = Math.floor(ui.timerRest / 60), s = ui.timerRest % 60;
    el.textContent = "⏱ " + m + ":" + String(s).padStart(2, "0");
    el.className = "timer" + (ui.timerRest <= 10 ? " knapp" : "") + (ui.timerId ? "" : " pausiert");
  }

  /* ======================================================
     Rendering Spielansicht
     ====================================================== */
  function render() {
    if (S.phase !== "spiel") return;
    FX.stoppeAnimation();
    renderKopf();
    const b = $("#buehne");
    b.className = "";
    if (["einsatz", "rundenstart", "rundenende", "ende"].includes(S.schritt)) { stopTimer(); ui.timerRest = null; }
    if (S.schritt === "einsatz") b.innerHTML = htmlEinsatz();
    else if (S.schritt === "rundenstart") b.innerHTML = htmlRundenstart();
    else if (S.schritt === "rundenende") b.innerHTML = htmlRundenende();
    else if (S.schritt === "ende") b.innerHTML = htmlEnde();
    else { b.innerHTML = htmlFrage(); const f = aktFrage(); if (S.schritt === "erklaerung" && f.animation) FX.animation(f.animation, $("#anim-platz")); }
    renderLeiste();
    renderSteuer();
    if (ui.lehrer) renderLehrer();
    zeichneTimer();
  }

  function renderKopf() {
    const r = aktRunde(), kat = KATS[r.kategorie] || { name: r.kategorie, symbol: "" };
    $("#k-runde").textContent = "Runde " + (S.ablauf[S.pos].r + 1) + "/" + S.runden.length + " · " + kat.symbol + " " + kat.name;
    const zwischen = ["einsatz", "rundenstart", "rundenende", "ende"].includes(S.schritt);
    const hnr = zwischen ? null : handyNr(aktFrage());
    $("#k-nummer").innerHTML = zwischen ? "" : "Frage " + (S.pos + 1) + " von " + S.ablauf.length +
      (hnr ? ' <span class="handy-nr" title="Nummer zum Eintippen auf der Handy-Antwortkarte">📱 Nr. ' + hnr + "</span>" : "");
    let badges = "";
    if (S.setup.live) badges += `<span class="pille live ${live.ok ? "" : "aus"}" title="${esc(live.status)}">📶 ${live.anzahl}</span> `;
    if (S.ablauf[S.pos].gauss && !zwischen) badges += '<span class="pille gauss">👑 Gauß-Frage ×2</span> ';
    Object.keys(S.q.doppelt).forEach(t => { badges += `<span class="pille doppelt">🃏 Doppelt: ${esc(S.teams[t].name)}</span> `; });
    $("#k-badges").innerHTML = badges;
    let dran = "";
    if (modus() === "runden" && S.schritt === "frage") { const t = S.teams[aktivesTeam()]; dran = `<span class="pille team" style="background:${t.farbe};color:${kontrast(t.farbe)}">▶ dran: ${esc(t.name)}</span>`; }
    if (modus() === "runden" && S.schritt === "klau") { const t = S.teams[S.q.klauTeam]; dran = `<span class="pille team" style="background:${t.farbe};color:${kontrast(t.farbe)}">🦝 klaut: ${esc(t.name)}</span>`; }
    if (S.schritt === "karten") dran = '<span class="pille" style="background:#f4f1e8;color:#111">✋ Karten hoch!</span>';
    $("#k-dran").innerHTML = dran;
  }

  function htmlRundenstart() {
    const r = aktRunde(), kat = KATS[r.kategorie] || { name: r.kategorie, symbol: "❓" };
    const anz = S.ablauf.filter(e => e.r === S.ablauf[S.pos].r).length;
    return `<div class="zentriert"><div class="runden-symbol">${kat.symbol}</div>
      <p>Runde ${S.ablauf[S.pos].r + 1} von ${S.runden.length}</p><h2>${esc(kat.name)}</h2>
      <p>${anz} ${anz === 1 ? "Frage" : "Fragen"}${hatTeams() && r.kategorie !== "experiment" ? " · irgendwo lauert eine 👑 Gauß-Frage" : ""}</p></div>`;
  }

  function htmlEinsatz() {
    return `<div class="zentriert einsatz"><div class="runden-symbol">🎲</div><h2>Alles oder nichts!</h2>
      <p>Vor der letzten Runde darf jedes Team einen Teil seiner Punkte setzen.<br>
      Wer in der letzten Runde <b>mindestens die Hälfte</b> der Fragen richtig hat, bekommt den Einsatz dazu – sonst ist er weg.</p>
      <div class="einsatz-liste ${S.teams.length > 4 ? "zwei" : ""}">${S.teams.map((t, i) => {
        const p = Math.max(0, punkte(i)), e = S.aon.werte[i] || 0;
        return `<div class="einsatz-zeile" style="border-color:${t.farbe}">
          <span class="tn">${esc(t.name)}</span><span class="hat">${punkte(i)} Pkt.</span>
          <button class="klein-btn" data-einsatz="${i}" data-setze="0">0</button>
          <button class="klein-btn" data-einsatz="${i}" data-d="-1" ${e <= 0 ? "disabled" : ""}>−</button>
          <span class="wert">${e}</span>
          <button class="klein-btn" data-einsatz="${i}" data-d="1" ${e >= p ? "disabled" : ""}>+</button>
          <button class="klein-btn alles" data-einsatz="${i}" data-setze="${p}" ${p ? "" : "disabled"}>Alles!</button></div>`;
      }).join("")}</div></div>`;
  }
  function htmlAonErgebnis() {
    const erg = S.aon && S.aon.ergebnis; if (!erg) return "";
    return '<div class="aon-ergebnis"><h3>🎲 Alles oder nichts</h3>' + S.teams.map((t, i) => {
      const x = erg[i]; if (!x) return "";
      const txt = x.e ? (x.geschafft ? "+" + x.e : "−" + x.e) : "±0";
      return `<div class="${x.e ? (x.geschafft ? "gewonnen" : "verloren") : ""}"><i style="background:${t.farbe}"></i>${esc(t.name)}: ${x.richtig}/${x.von} richtig · Einsatz ${x.e} → <b>${txt}</b></div>`;
    }).join("") + "</div>";
  }

  function htmlRangliste() {
    return '<div class="rangliste' + (S.teams.length > 4 ? ' zwei' : '') + '">' + rangfolge().map((x, n) =>
      `<div class="rang" style="background:${x.t.farbe};color:${kontrast(x.t.farbe)};animation-delay:${n * 0.12}s"><span class="platz">${n + 1}.</span><span>${esc(x.t.name)}</span><span class="pkt">${x.p}</span></div>`).join("") + "</div>";
  }
  function htmlRundenende() {
    const nr = S.ablauf[S.pos].r + 1;
    if (!hatTeams()) return `<div class="zentriert"><div class="runden-symbol">🏁</div><h2>Runde ${nr} geschafft!</h2><p>${istLetzteUeberhaupt() ? "Das war die letzte Runde." : "Weiter geht's mit der nächsten Runde."}</p></div>`;
    const aon = istLetzteUeberhaupt() ? htmlAonErgebnis() : "";
    return `<div class="zentriert"><h2>${istLetzteUeberhaupt() ? "Endstand nach Runde " + nr : "Zwischenstand nach Runde " + nr}</h2>${aon ? '<div class="end-zeile">' + aon + htmlRangliste() + '</div>' : htmlRangliste()}</div>`;
  }
  function htmlEnde() {
    if (!hatTeams()) return `<div class="zentriert"><div class="runden-symbol">🎓</div><h2>Ende des Kabinetts!</h2><p>Danke fürs Mitknobeln. Was war die verrückteste Tatsache?</p></div>`;
    const r = rangfolge();
    const pod = [r[1], r[0], r[2]].map((x, n) => {
      if (!x) return "<div style='visibility:hidden'></div>";
      const h = [14, 20, 10][n];
      return `<div style="height:${h}rem;background:${x.t.farbe};color:${kontrast(x.t.farbe)};animation-delay:${[0.4, 0.8, 0][n]}s">${n === 1 ? '<span class="krone">👑</span>' : ""}<span class="pp">${x.p}</span><span>${esc(x.t.name)}</span><span>${[2, 1, 3][n]}. Platz</span></div>`;
    }).join("");
    return `<div class="zentriert"><h2>Siegerehrung</h2><div class="podest">${pod}</div></div>`;
  }

  function htmlBadge(i, ws) {
    if (ws) return `<span class="badge ${i === 0 ? "W" : "S"}">${i === 0 ? "W" : "S"}</span>`;
    return `<span class="badge ${BUCHST[i]}">${BUCHST[i]}<small>${SYMBOL[i]}</small></span>`;
  }

  function htmlFrage() {
    const f = aktFrage(), q = S.q, aufg = q.aufgeloest;
    const kat = KATS[f.kategorie] || { name: f.kategorie, symbol: "" };
    const ws = f.typ === "wahrschwindel";
    let h = `<div class="${ws ? "ws" : ""}" style="position:relative;display:flex;flex-direction:column;flex:1">`;
    h += `<div class="frage-kategorie">${kat.symbol} ${esc(kat.name)} · ${typName(f.typ)}</div>`;
    h += `<div class="frage-text ${f.frage.length > 170 ? "lang" : ""}">${f.frage}</div>`;

    if (f.typ === "fehler" && Array.isArray(f.zeilen)) h += '<ol class="beweis">' + f.zeilen.map(z => `<li>${z}</li>`).join("") + "</ol>";

    if (istOptionsTyp(f) || ws) {
      const opts = ws ? ["Wahr", "Schwindel"] : f.optionen;
      const k = korrektIdx(f);
      h += '<div class="optionen">' + opts.map((o, i) => {
        const cls = ["option"];
        if (aufg) cls.push(i === k ? "richtig" : "daneben");
        else if (q.falsch.includes(i)) cls.push("falsch-geraten");
        if (q.versteckt.includes(i) && !(aufg && i === k)) cls.push("weg");
        let extra = "";
        if (modus() === "klasse" && q.striche[i]) extra += `<span class="striche">${q.striche[i]}</span>`;
        if (modus() === "pub" && aufg) {
          const wer = Object.keys(q.antworten).filter(t => q.antworten[t] === i);
          if (wer.length) extra += '<span class="tipper">' + wer.map(t => `<i style="background:${S.teams[t].farbe}" title="${esc(S.teams[t].name)}"></i>`).join("") + "</span>";
        }
        return `<button class="${cls.join(" ")}" data-opt="${i}">${htmlBadge(i, ws)}<span>${o}</span>${extra}</button>`;
      }).join("") + "</div>";
    } else if (f.typ === "schaetzen") {
      if (aufg) {
        h += `<div class="schaetz-loesung"><span class="zahl">${zahl(f.loesung)}</span><span class="einh">${esc(f.einheit || "")}</span></div>`;
        if (modus() === "pub") {
          const aw = S.awards[S.pos] || {};
          h += '<div class="schaetz-tabelle">' + S.teams.map((t, i) => {
            const v = q.antworten[i];
            if (v == null || v === "") return "";
            return `<div class="${aw[i] ? "gewinner" : ""}" style="background:${t.farbe};color:${kontrast(t.farbe)}">${esc(t.name)}: ${zahl(v)}${aw[i] ? " (+" + aw[i] + ")" : ""}</div>`;
          }).join("") + "</div>";
        }
      } else h += `<div class="schaetz-frage">🤔 ? ${esc(f.einheit || "")}</div>`;
    } else if (f.typ === "experiment") {
      h += '<div class="experiment-box">🧪🪑</div>';
    }

    if (aufg && ws) {
      const pos = S.pos, animiert = ui.stempelPos !== pos;
      ui.stempelPos = pos;
      h += `<div class="stempel ${f.loesung ? "gruen" : "rot"}" ${animiert ? "" : 'style="animation:none"'}>${f.loesung ? "WAHR!" : "SCHWINDEL!"}</div>`;
    }

    if (q.tipp && f.tipp && !aufg) h += htmlMaskottchen("<b>Gauß flüstert:</b> " + f.tipp, "👑");

    if (S.schritt === "erklaerung") {
      h += `<div class="erklaerung"><div><div class="loesung-zeile">✔ ${f.typ === "experiment" ? "Auflösung" : "Lösung: " + loesungText(f)}</div>${f.erklaerung || ""}</div><div id="anim-platz"></div></div>`;
      if (f.wusstest_du) h += htmlMaskottchen("<b>Wusstest du schon?</b> " + f.wusstest_du);
    }
    h += "</div>";
    return h;
  }

  function htmlMaskottchen(text, ersatz) {
    const figur = ui.maskottchenBild && !ersatz ? '<img src="bilder/maskottchen.png" alt="Maskottchen">' : (ersatz || "🦉");
    return `<div class="maskottchen"><div class="figur">${figur}</div><div class="sprechblase">${text}</div></div>`;
  }

  function typName(t) {
    return { mc: "Multiple Choice", wahrschwindel: "Wahr oder Schwindel?", name: "Was besagt der Satz?", schaetzen: "Schätzfrage", fehler: "Finde den Fehler", experiment: "Live-Experiment" }[t] || t;
  }

  /* ---------------- Leiste über der Steuerung ---------------- */
  function renderLeiste() {
    const el = $("#publeiste"), f = aktFrage();
    el.innerHTML = "";
    if (!f || !["frage", "timer", "karten", "klau", "aufgeloest", "erklaerung"].includes(S.schritt)) return;

    if (modus() === "pub" && f.typ !== "experiment") {
      const aufg = S.q.aufgeloest, aw = S.awards[S.pos] || {};
      const verdeckt = S.schritt === "frage" || S.schritt === "timer";   // Live-Antworten erst bei „Karten hoch!“ zeigen
      el.innerHTML = S.teams.map((t, i) => {
        const v = S.q.antworten[i];
        let knoepfe = "";
        if (verdeckt && S.q.live && S.q.live[i] && v != null) {
          knoepfe = '<span class="live-ok" title="Antwort per Handy eingegangen – sichtbar ab „Karten hoch!“">📶 ✓ abgegeben</span>';
        } else if (f.typ === "schaetzen") {
          knoepfe = `<input type="text" inputmode="decimal" data-zahl="${i}" value="${v == null ? "" : String(v).replace(".", ",")}" placeholder="Zahl" ${aufg ? "disabled" : ""}>`;
        } else {
          const labels = f.typ === "wahrschwindel" ? ["W", "S"] : f.optionen.map((_, j) => BUCHST[j]);
          const farben = f.typ === "wahrschwindel" ? ["var(--w)", "var(--s)"] : ["var(--a)", "var(--b)", "var(--c)", "var(--d)"];
          knoepfe = labels.map((l, j) => `<button data-team="${i}" data-wahl="${j}" class="${v === j ? "gewaehlt" : ""}" style="${v === j ? "background:" + farben[j] : ""}" ${aufg ? "disabled" : ""}>${l}</button>`).join("");
        }
        const erg = aufg ? `<span class="ergebnis">${aw[i] ? "+" + aw[i] : "0"}</span>` : "";
        return `<div class="pub-team" style="border-color:${t.farbe}"><span class="tn" title="${esc(t.name)}">${esc(t.name)}</span>${knoepfe}${erg}</div>`;
      }).join("");
    } else if (modus() === "runden" && !S.q.aufgeloest && (S.schritt === "frage" || S.schritt === "klau") && f.typ !== "experiment") {
      const t = S.schritt === "frage" ? S.teams[aktivesTeam()] : S.teams[S.q.klauTeam];
      if (f.typ === "schaetzen") {
        el.innerHTML = `<div class="runden-urteil">Antwort von <b style="color:${t.farbe}">${esc(t.name)}</b>:
          <button class="btn" data-urteil="1">✔ Richtig (+${S.schritt === "frage" ? 2 : 1})</button>
          <button class="btn" data-urteil="0">✘ Falsch</button></div>`;
      } else {
        el.innerHTML = `<div class="runden-urteil">👆 Tippe die Antwort von <b style="color:${t.farbe}">${esc(t.name)}</b> an.${S.schritt === "klau" ? " (Klauen: 1 Punkt)" : " (Richtig: 2 Punkte)"}</div>`;
      }
    } else if (modus() === "klasse" && !S.q.aufgeloest && (istOptionsTyp(f) || f.typ === "wahrschwindel")) {
      el.innerHTML = `<div class="runden-urteil">✋ Abstimmung per Handzeichen – Antwort antippen zählt einen Strich. <button class="btn" data-striche-weg>Striche löschen</button></div>`;
    }
  }

  function renderSteuer() {
    const f = aktFrage();
    const labels = {
      einsatz: "Einsätze stehen – letzte Runde ▶",
      rundenstart: "Los geht's ▶",
      frage: modus() === "pub" && f && f.typ !== "experiment" ? "Timer starten ⏱" : "Auflösen ✨",
      timer: "Karten hoch! ✋", karten: "Auflösen ✨", klau: "Auflösen ✨",
      aufgeloest: "Erklärung 💡",
      erklaerung: istLetzteInRunde() ? "Rundenende 🏁" : "Nächste Frage ▶",
      rundenende: istLetzteUeberhaupt() ? "Siegerehrung 🏆" : "Nächste Runde ▶",
      ende: "Neues Spiel ↺"
    };
    $("#btn-weiter").innerHTML = labels[S.schritt] + "<kbd>Leertaste</kbd>";
    $("#btn-punkte").classList.toggle("versteckt", !hatTeams());
    $("#btn-ton .ico").textContent = FX.istStumm() ? "🔇" : "🔊";
  }

  /* ---------------- Lehrerhinweis ---------------- */
  function renderLehrer() {
    const el = $("#lehrerpanel"), f = aktFrage();
    if (!ui.lehrer || !f) { el.classList.add("versteckt"); return; }
    el.innerHTML = `<h4>🎓 Nur für die Lehrkraft <small>(L schließt)</small></h4>
      <p><b>Lösung:</b> ${loesungText(f)}</p>
      ${f.erklaerung ? `<p><b>Hintergrund:</b> ${f.erklaerung}</p>` : ""}
      ${f.lehrerhinweis ? `<p><b>Hinweis:</b> ${f.lehrerhinweis}</p>` : ""}
      ${f.fangfrage ? "<p>😜 Fangfrage</p>" : ""}
      <p style="opacity:.6;font-size:.9rem">${esc(f.id)} · Schwierigkeit ${"★".repeat(f.schwierigkeit || 1)}</p>`;
    el.classList.remove("versteckt");
  }
  function toggleLehrer() { ui.lehrer = !ui.lehrer; if (ui.lehrer) renderLehrer(); else $("#lehrerpanel").classList.add("versteckt"); }

  /* ======================================================
     Overlays
     ====================================================== */
  function schliesseOverlays() { $$(".overlay").forEach(o => o.remove()); }
  function overlay(html) {
    schliesseOverlays();
    const ov = document.createElement("div");
    ov.className = "overlay";
    ov.innerHTML = '<div class="panel"><button class="schliessen" aria-label="Schließen">✕</button>' + html + "</div>";
    ov.addEventListener("click", e => { if (e.target === ov || e.target.closest(".schliessen")) ov.remove(); });
    document.body.appendChild(ov);
    return ov;
  }

  function oeffnePunkte() {
    if (!hatTeams()) return;
    const malen = ov => {
      $(".punkt-inhalt", ov).innerHTML = S.teams.map((t, i) =>
        `<div class="punkt-zeile"><span class="farbe" style="background:${t.farbe}"></span><span>${esc(t.name)}</span>
         <button class="klein-btn" data-korr="${i}" data-d="-1">−</button><span class="p">${punkte(i)}</span><button class="klein-btn" data-korr="${i}" data-d="1">+</button></div>`).join("");
    };
    const ov = overlay('<h2>🏆 Punktestand</h2><div class="punkt-inhalt"></div><p style="color:var(--kreide-2);font-size:1rem">Mit + / − lassen sich Punkte von Hand korrigieren.</p>');
    malen(ov);
    ov.addEventListener("click", e => {
      const b = e.target.closest("[data-korr]"); if (!b) return;
      const t = +b.dataset.korr;
      S.teams[t].manuell += +b.dataset.d;
      if (S.schritt === "einsatz" && S.aon) S.aon.werte[t] = Math.min(S.aon.werte[t] || 0, Math.max(0, punkte(t)));
      speichern(); malen(ov);
      if (["einsatz", "rundenende", "ende"].includes(S.schritt)) render();
    });
  }

  function jokerMoeglich(art) {
    const f = aktFrage();
    if (!f || !FRAGESCHRITTE.includes(S.schritt) || S.q.aufgeloest) return false;
    if (art === "fifty") return istOptionsTyp(f) && f.optionen.length >= 3 && S.q.versteckt.length === 0;
    if (art === "gauss") return !!f.tipp && !S.q.tipp;
    if (art === "doppelt") return f.typ !== "experiment";
    return false;
  }
  function oeffneJoker() {
    if (S.phase !== "spiel") return;
    const namen = { fifty: "✂️ 50:50", gauss: "👑 Frag den Gauß", doppelt: "🎲 Doppelt oder nichts" };
    let inhalt;
    if (!hatTeams()) {
      inhalt = `<h2>🃏 Klassen-Joker</h2><div class="joker-tabelle"><div class="joker-zeile" style="grid-template-columns:repeat(2,1fr)">
        <button data-joker="fifty" ${jokerMoeglich("fifty") ? "" : "disabled"}>${namen.fifty}</button>
        <button data-joker="gauss" ${jokerMoeglich("gauss") ? "" : "disabled"}>${namen.gauss}</button></div></div>`;
    } else {
      inhalt = '<h2>🃏 Joker <small style="font-size:1rem;color:var(--kreide-2)">jedes Team einmal pro Spiel</small></h2><div class="joker-tabelle">' +
        S.teams.map((t, i) => `<div class="joker-zeile"><span class="tn" style="background:${t.farbe};color:${kontrast(t.farbe)}">${esc(t.name)}</span>` +
          ["fifty", "gauss", "doppelt"].map(a => `<button data-team="${i}" data-joker="${a}" ${t.joker[a] && jokerMoeglich(a) && !(a === "doppelt" && S.q.doppelt[i]) ? "" : "disabled"}>${namen[a]}</button>`).join("") +
          "</div>").join("") + "</div>";
    }
    if (!FRAGESCHRITTE.includes(S.schritt) || S.q.aufgeloest) inhalt += '<p style="color:var(--kreide-2)">Joker gibt es nur, solange eine Frage noch nicht aufgelöst ist.</p>';
    const ov = overlay(inhalt);
    ov.addEventListener("click", e => {
      const b = e.target.closest("[data-joker]"); if (!b || b.disabled) return;
      setzeJoker(b.dataset.team != null ? +b.dataset.team : null, b.dataset.joker);
      ov.remove();
    });
  }
  function setzeJoker(t, art) {
    const f = aktFrage();
    if (t != null) S.teams[t].joker[art] = false;
    const wer = t != null ? " <small>" + esc(S.teams[t].name) + "</small>" : "";
    if (art === "fifty") {
      const k = korrektIdx(f);
      const falsche = mische(f.optionen.map((_, i) => i).filter(i => i !== k));
      S.q.versteckt = falsche.slice(0, f.optionen.length >= 4 ? 2 : 1);
      FX.banner("✂️ 50:50" + wer, 1600);
    } else if (art === "gauss") {
      S.q.tipp = true; FX.banner("👑 Frag den Gauß" + wer, 1600);
    } else if (art === "doppelt") {
      S.q.doppelt[t] = true; FX.banner("🎲 Doppelt oder nichts!" + wer, 1600);
    }
    FX.sound.tusch(); render(); speichern();
  }

  function oeffneRad() {
    if (!hatTeams()) return;
    schliesseOverlays();
    FX.gluecksrad(S.teams, idx => {
      // Team idx soll bei der aktuellen Frage dran sein
      S.startTeam = ((idx - S.pos) % S.teams.length + S.teams.length) % S.teams.length;
      speichern(); render();
    });
  }

  function oeffneQr() {
    const code = S.setup.live && S.setup.raum ? '<p style="font-size:1.6rem">📶 Live-Raumcode: <b style="color:var(--gold);letter-spacing:.15em">' + S.setup.raum + "</b></p>" : "";
    const ov = overlay('<h2>📱 Antwortkarte öffnen</h2><div style="text-align:center"><div class="qr-gross"></div>' + code + '<p style="font-size:1.2rem;word-break:break-all">' + esc(handyUrl()) + "</p></div>");
    qrMalen($(".qr-gross", ov), qrZiel(), 600);
  }

  function oeffneMenue() {
    const ov = overlay(`<h2>☰ Menü</h2><div style="display:grid;gap:.8rem;min-width:30rem">
      <button class="btn" data-m="qr">📱 QR-Code für die Antwortkarte</button>
      ${hatTeams() ? '<button class="btn" data-m="rad">🎡 Glücksrad: Wer beginnt?</button><button class="btn" data-m="punkte">🏆 Punktestand / korrigieren</button>' : ""}
      <a class="btn" href="zettel.html" target="_blank" style="text-decoration:none;text-align:center">🖨️ Antwortzettel drucken</a>
      <button class="btn" data-m="start">⚙️ Zurück zum Startbildschirm (Spiel bleibt gespeichert)</button>
      <button class="btn" data-m="neu" style="border-color:var(--rot)">↺ Neues Spiel (Spielstand löschen)</button></div>`);
    ov.addEventListener("click", e => {
      const b = e.target.closest("[data-m]"); if (!b) return;
      const m = b.dataset.m; ov.remove();
      if (m === "qr") oeffneQr();
      if (m === "rad") oeffneRad();
      if (m === "punkte") oeffnePunkte();
      if (m === "start") zeigeStart();
      if (m === "neu") neuesSpiel();
    });
  }

  function neuesSpiel() {
    if (S.phase === "spiel" && S.schritt !== "ende" && !confirm("Spielstand wirklich löschen und neu beginnen?")) return;
    S.phase = "setup"; S.awards = {}; speichern();
    zeigeStart();
  }

  function vollbild() {
    if (!document.fullscreenElement) (document.documentElement.requestFullscreen || function () {}).call(document.documentElement);
    else document.exitFullscreen && document.exitFullscreen();
  }
  function tonUmschalten() { FX.setStumm(!FX.istStumm()); renderSteuer(); if (!FX.istStumm()) FX.sound.ding(); }

  /* ======================================================
     Ereignisse Spielansicht
     ====================================================== */
  function bindeSpiel() {
    $("#steuer").addEventListener("click", e => {
      const b = e.target.closest("[data-aktion]"); if (!b) return;
      b.blur();
      ({
        zurueck, weiter, vor, timer: timerTaste, joker: oeffneJoker, punkte: oeffnePunkte,
        lehrer: toggleLehrer, menue: oeffneMenue, ton: tonUmschalten, vollbild
      })[b.dataset.aktion]();
    });

    $("#buehne").addEventListener("click", e => {
      const ein = e.target.closest("[data-einsatz]");
      if (ein && S.schritt === "einsatz") {
        const t = +ein.dataset.einsatz, max = Math.max(0, punkte(t));
        const neu = ein.dataset.setze != null ? +ein.dataset.setze : (S.aon.werte[t] || 0) + (+ein.dataset.d);
        S.aon.werte[t] = Math.min(max, Math.max(0, neu));
        FX.sound.tick(); render(); speichern(); return;
      }
      const b = e.target.closest("[data-opt]"); if (!b || S.q.aufgeloest) return;
      const i = +b.dataset.opt;
      if (S.q.versteckt.includes(i)) return;
      if (modus() === "klasse") { S.q.striche[i]++; FX.sound.tick(); render(); speichern(); }
      else if (modus() === "runden" && (S.schritt === "frage" || S.schritt === "klau")) rundenTipp(i);
    });

    const leiste = $("#publeiste");
    leiste.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.wahl != null) {
        const t = +b.dataset.team, w = +b.dataset.wahl;
        S.q.antworten[t] = S.q.antworten[t] === w ? null : w;
        if (S.q.live) delete S.q.live[t];
        FX.sound.tick(); renderLeiste(); speichern();
      } else if (b.dataset.urteil != null) rundenUrteil(b.dataset.urteil === "1");
      else if (b.hasAttribute("data-striche-weg")) { S.q.striche = [0, 0, 0, 0]; render(); speichern(); }
    });
    leiste.addEventListener("input", e => {
      const i = e.target.dataset.zahl; if (i == null) return;
      const v = e.target.value.replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
      S.q.antworten[+i] = v === "" || isNaN(v) ? null : parseFloat(v);
      if (S.q.live) delete S.q.live[+i];
      speichern();
    });

    document.addEventListener("keydown", e => {
      if (S.phase !== "spiel" || $("#spiel").classList.contains("versteckt")) return;
      if (e.target.matches("input, textarea, select")) { if (e.key === "Enter" || e.key === "Escape") e.target.blur(); return; }
      const k = e.key.toLowerCase();
      if (e.key === "Escape") { schliesseOverlays(); return; }
      if ($(".overlay") && k !== "j" && k !== "p") {
        // Glücksrad per Leertaste drehen
        if (e.key === " ") { e.preventDefault(); const ov = $(".overlay.rad, .overlay"); ov && ov.click(); }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const aktionen = {
        " ": weiter, arrowleft: zurueck, arrowright: vor, t: timerTaste, l: toggleLehrer,
        j: () => ($(".overlay") ? schliesseOverlays() : oeffneJoker()),
        p: () => ($(".overlay") ? schliesseOverlays() : oeffnePunkte()),
        m: tonUmschalten, f: vollbild
      };
      if (aktionen[k]) { e.preventDefault(); aktionen[k](); }
    });
  }

  /* ======================================================
     Start
     ====================================================== */
  function init() {
    pruefeDaten();
    let gespeichert = null;
    try { gespeichert = JSON.parse(localStorage.getItem(SPEICHER)); } catch (e) { /* kaputt */ }
    S = gespeichert && gespeichert.setup ? gespeichert : { phase: "setup", setup: standardSetup() };
    if (!STUFEN.some(s => s.id === S.setup.stufe) && STUFEN[0]) S.setup.stufe = STUFEN[0].id;
    // Spielstand mit inzwischen gelöschten Fragen? Dann lieber neu.
    if (S.phase === "spiel" && (!S.ablauf || S.ablauf.some(e => !NACH_ID[e.id]))) S.phase = "setup";

    const img = new Image();
    img.onload = () => { ui.maskottchenBild = true; };
    img.src = "bilder/maskottchen.png";

    bindeSetup(); bindeSpiel(); initQr(); renderSetup(); liveStarten();
    if (S.phase === "spiel") zeigeSpiel();   // nach versehentlichem Neuladen direkt weiter
  }

  init();
})();
