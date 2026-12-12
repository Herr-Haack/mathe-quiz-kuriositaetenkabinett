/* ==========================================================
   Live-Verbindung (Ausbaustufe 3, optional, standardmäßig aus)
   Handys schicken ihre Antwort direkt an den Beamer.
   Vermittlung über den öffentlichen PeerJS-Server (0.peerjs.com),
   danach WebRTC-Datenverbindung zwischen Handy und Beamer-Rechner.
   Die Bibliothek wird erst geladen, wenn die Verbindung
   eingeschaltet wird.
   Übertragen werden nur: Teamnummer, Antwort, Fragennummer.
   ========================================================== */
window.MQ_LIVE = (function () {
  "use strict";
  const PEER_URL = "https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.5/peerjs.min.js";
  const PREFIX = "mathe-kabinett-";
  const ZEICHEN = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ohne 0/O, 1/I
  let ladend = null;

  function lade() {
    if (window.Peer) return Promise.resolve();
    if (!ladend) ladend = new Promise((ok, fehler) => {
      const s = document.createElement("script");
      s.src = PEER_URL;
      s.onload = ok;
      s.onerror = () => { ladend = null; s.remove(); fehler(new Error("Die Live-Bibliothek (PeerJS) konnte nicht geladen werden – kein Internet?")); };
      document.head.appendChild(s);
    });
    return ladend;
  }

  function neuerCode() { let s = ""; for (let i = 0; i < 5; i++) s += ZEICHEN[Math.floor(Math.random() * ZEICHEN.length)]; return s; }
  function normCode(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8); }

  /* ---------- Beamer (Gastgeber) ----------
     cb.status(text, ok) · cb.neu(conn) · cb.nachricht(conn, daten) · cb.anzahl(n) */
  function gastgeber(raum, cb) {
    let peer = null, aus = false, wiederholung = null, belegtVersuche = 0;
    const verbindungen = new Set();
    const melde = () => cb.anzahl(verbindungen.size);

    function start() {
      lade().then(() => {
        if (aus) return;
        cb.status("verbinde mit Vermittler …", false);
        peer = new Peer(PREFIX + raum, { debug: 0 });
        peer.on("open", () => { belegtVersuche = 0; cb.status("bereit – Handys können sich verbinden", true); });
        peer.on("connection", c => {
          c.on("open", () => { verbindungen.add(c); melde(); cb.neu(c); });
          c.on("data", d => cb.nachricht(c, d));
          const weg = () => { verbindungen.delete(c); melde(); };
          c.on("close", weg); c.on("error", weg);
        });
        peer.on("disconnected", () => {
          if (aus || peer.destroyed) return;
          cb.status("Verbindung zum Vermittler unterbrochen – neuer Versuch …", false);
          setTimeout(() => { try { if (!aus && !peer.destroyed) peer.reconnect(); } catch (e) { neustart(); } }, 2000);
        });
        peer.on("error", e => {
          if (e.type === "unavailable-id") {
            // meist der eigene, gerade geschlossene Tab – kurz warten
            belegtVersuche++;
            cb.status(belegtVersuche > 3 ? "Raumcode ist belegt – bitte „neuer Code“ wählen" : "Raumcode noch belegt – neuer Versuch …", false);
            if (belegtVersuche <= 3) neustart();
          } else if (["network", "server-error", "socket-error", "socket-closed", "browser-incompatible"].includes(e.type)) {
            cb.status(e.type === "browser-incompatible" ? "Dieser Browser unterstützt keine Live-Verbindung" : "Vermittler nicht erreichbar (Internet/Schul-WLAN?) – neuer Versuch …", false);
            if (e.type !== "browser-incompatible") neustart();
          }
          // "peer-unavailable" o. Ä. betrifft einzelne Handys – ignorieren
        });
      }).catch(e => cb.status(e.message, false));
    }
    function neustart() {
      clearTimeout(wiederholung);
      wiederholung = setTimeout(() => { if (aus) return; try { peer && peer.destroy(); } catch (e) { /* egal */ } start(); }, 5000);
    }
    start();
    return {
      senden(d, an) { (an ? [an] : Array.from(verbindungen)).forEach(c => { try { if (c.open) c.send(d); } catch (e) { /* egal */ } }); },
      anzahl: () => verbindungen.size,
      stop() { aus = true; clearTimeout(wiederholung); try { peer && peer.destroy(); } catch (e) { /* egal */ } verbindungen.clear(); }
    };
  }

  /* ---------- Handy (Gast) ----------
     cb.status(text, zustand: "ok" | "warte" | "fehler") · cb.nachricht(daten) */
  function gast(raum, cb) {
    let peer = null, conn = null, aus = false, timer = null;

    function verbinde() {
      if (aus) return;
      if (conn && conn.open) return;
      if (!peer || peer.destroyed) {
        cb.status("verbinde …", "warte");
        peer = new Peer({ debug: 0 });
        peer.on("open", oeffne);
        peer.on("error", e => {
          cb.status(e.type === "peer-unavailable" ? "Raum " + raum + " nicht gefunden – läuft das Quiz am Beamer?" : "keine Verbindung (" + e.type + ")", "fehler");
          spaeter();
        });
        peer.on("disconnected", () => { try { if (!aus && !peer.destroyed) peer.reconnect(); } catch (e) { /* egal */ } });
      } else if (peer.open) oeffne();
      else spaeter();
    }
    function oeffne() {
      if (aus || (conn && conn.open)) return;
      cb.status("verbinde mit Raum " + raum + " …", "warte");
      const c = peer.connect(PREFIX + raum, { reliable: true });
      conn = c;
      c.on("open", () => { cb.status("verbunden", "ok"); c.send({ typ: "hallo" }); });
      c.on("data", d => cb.nachricht(d));
      c.on("close", () => { if (conn === c) { cb.status("getrennt – neuer Versuch …", "fehler"); spaeter(); } });
      c.on("error", () => { if (conn === c) spaeter(); });
    }
    function spaeter() { clearTimeout(timer); timer = setTimeout(verbinde, 4000); }

    lade().then(verbinde).catch(e => cb.status(e.message, "fehler"));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !aus) verbinde(); });
    return {
      senden(d) { if (conn && conn.open) { conn.send(d); return true; } return false; },
      offen: () => !!(conn && conn.open),
      stop() { aus = true; clearTimeout(timer); try { peer && peer.destroy(); } catch (e) { /* egal */ } }
    };
  }

  return { gastgeber, gast, neuerCode, normCode };
})();
