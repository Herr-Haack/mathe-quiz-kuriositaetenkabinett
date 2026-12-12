/* ==========================================================
   Effekte: Sounds (Web Audio), Konfetti, Banner, Glücksrad,
   kleine Animationen pro Frage
   ========================================================== */
window.FX = (function () {
  "use strict";

  /* ---------------- Sound ---------------- */
  let ctx = null;
  let stumm = localStorage.getItem("mq-stumm") === "1";

  function audio() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function ton(freq, dauer, typ, vol, start, freqEnde) {
    if (stumm) return;
    const a = audio(); if (!a) return;
    const t = a.currentTime + (start || 0);
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = typ || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (freqEnde) o.frequency.exponentialRampToValueAtTime(freqEnde, t + dauer);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dauer + 0.05);
  }

  function rauschen(dauer, vol) {
    if (stumm) return;
    const a = audio(); if (!a) return;
    const buf = a.createBuffer(1, a.sampleRate * dauer, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const src = a.createBufferSource(); src.buffer = buf;
    const g = a.createGain(); g.gain.value = vol || 0.4;
    const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900;
    src.connect(f).connect(g).connect(a.destination); src.start();
  }

  const sound = {
    tick()    { ton(1400, 0.05, "square", 0.07); },
    tack()    { ton(900, 0.05, "square", 0.07); },
    ding()    { ton(880, 0.7, "sine", 0.25); ton(1320, 0.9, "sine", 0.14, 0.09); },
    moep()    { ton(233, 0.28, "sawtooth", 0.16, 0, 196); ton(175, 0.5, "sawtooth", 0.16, 0.26, 110); },
    tusch()   {
      [523, 659, 784].forEach(f => { ton(f, 0.1, "triangle", 0.12); ton(f, 0.1, "triangle", 0.12, 0.12); });
      [523, 659, 784, 1046].forEach(f => ton(f, 1.1, "triangle", 0.12, 0.26));
    },
    fanfare() {
      [[392, 0, .14], [523, .15, .14], [659, .3, .14], [784, .45, .3], [659, .78, .14], [784, .93, .9]]
        .forEach(([f, s, d]) => { ton(f, d, "sawtooth", 0.07, s); ton(f / 2, d, "triangle", 0.1, s); });
    },
    stempel() { ton(110, 0.18, "square", 0.25, 0, 40); rauschen(0.2, 0.5); },
    gong()    { ton(196, 2.2, "sine", 0.3); ton(392, 1.6, "sine", 0.12); ton(587, 1.0, "sine", 0.06); },
    rad()     { ton(1800, 0.02, "square", 0.05); },
    haha()    { [0, .15, .3].forEach((s, i) => ton(700 - i * 80, 0.12, "square", 0.08, s, 600 - i * 80)); }
  };

  function istStumm() { return stumm; }
  function setStumm(w) { stumm = w; localStorage.setItem("mq-stumm", w ? "1" : "0"); }

  /* ---------------- Konfetti ---------------- */
  let partikel = [], laeuft = false, cv = null, c2 = null;
  const KFARBEN = ["#E69F00", "#56B4E9", "#009E73", "#F0E442", "#ff7eb6", "#f4f1e8", "#D55E00"];

  function konfetti(menge, farben) {
    if (!cv) {
      cv = document.createElement("canvas"); cv.id = "konfetti";
      document.body.appendChild(cv); c2 = cv.getContext("2d");
    }
    cv.width = innerWidth; cv.height = innerHeight;
    const n = menge || 150;
    const fb = farben && farben.length ? farben : KFARBEN;
    for (let i = 0; i < n; i++) {
      const vonLinks = i % 2 === 0;
      partikel.push({
        x: vonLinks ? 0 : cv.width, y: cv.height * (0.5 + Math.random() * 0.4),
        vx: (vonLinks ? 1 : -1) * (6 + Math.random() * 12), vy: -(12 + Math.random() * 14),
        w: 8 + Math.random() * 8, h: 5 + Math.random() * 6,
        r: Math.random() * 6, vr: (Math.random() - .5) * .4,
        f: fb[Math.floor(Math.random() * fb.length)], leben: 0
      });
    }
    if (!laeuft) { laeuft = true; requestAnimationFrame(schritt); }
  }

  function schritt() {
    c2.clearRect(0, 0, cv.width, cv.height);
    partikel.forEach(p => {
      p.vy += 0.35; p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx; p.y += p.vy; p.r += p.vr; p.leben++;
      c2.save(); c2.translate(p.x, p.y); c2.rotate(p.r);
      c2.scale(1, Math.cos(p.leben * 0.15));
      c2.fillStyle = p.f; c2.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      c2.restore();
    });
    partikel = partikel.filter(p => p.y < cv.height + 40 && p.leben < 600);
    if (partikel.length) requestAnimationFrame(schritt);
    else { laeuft = false; c2.clearRect(0, 0, cv.width, cv.height); }
  }

  /* ---------------- Banner ---------------- */
  let bannerTimer = null;
  function banner(html, dauer, klasse) {
    let el = document.getElementById("banner");
    if (!el) { el = document.createElement("div"); el.id = "banner"; document.body.appendChild(el); }
    el.className = klasse || "";
    el.innerHTML = '<div class="inhalt">' + html + "</div>";
    el.classList.remove("versteckt");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.add("versteckt"), dauer || 2000);
  }

  /* ---------------- Glücksrad ---------------- */
  function gluecksrad(teams, fertig) {
    const ov = document.createElement("div");
    ov.className = "overlay";
    ov.innerHTML = '<div class="panel rad-wrap"><h2>Glücksrad: Wer beginnt?</h2>' +
      '<div class="rad-zeiger">▼</div><canvas width="800" height="800"></canvas>' +
      '<div class="rad-ergebnis">Tippen zum Drehen!</div></div>';
    document.body.appendChild(ov);
    const canvas = ov.querySelector("canvas");
    const g = canvas.getContext("2d");
    const n = teams.length, seg = 2 * Math.PI / n;
    let winkel = Math.random() * Math.PI * 2, gedreht = false, fertigGemeldet = false;

    function zeichne() {
      g.clearRect(0, 0, 800, 800);
      for (let i = 0; i < n; i++) {
        const a0 = winkel + i * seg;
        g.beginPath(); g.moveTo(400, 400); g.arc(400, 400, 390, a0, a0 + seg); g.closePath();
        g.fillStyle = teams[i].farbe; g.fill();
        g.lineWidth = 6; g.strokeStyle = "#16211c"; g.stroke();
        g.save(); g.translate(400, 400); g.rotate(a0 + seg / 2);
        g.fillStyle = "#111"; g.font = "bold 34px Segoe UI, sans-serif"; g.textAlign = "right";
        g.fillText(teams[i].name.slice(0, 18), 370, 12); g.restore();
      }
      g.beginPath(); g.arc(400, 400, 50, 0, 2 * Math.PI); g.fillStyle = "#f2c14e"; g.fill();
      g.fillStyle = "#111"; g.font = "bold 44px serif"; g.textAlign = "center"; g.fillText("π", 400, 415);
    }
    zeichne();

    function drehen() {
      if (gedreht) { if (fertigGemeldet) ov.remove(); return; }
      gedreht = true;
      const start = winkel, dauer = 4500, t0 = performance.now();
      const ziel = start + Math.PI * 2 * (5 + Math.random() * 3);
      let letzterSeg = -1;
      function anim(t) {
        const p = Math.min(1, (t - t0) / dauer);
        const e = 1 - Math.pow(1 - p, 4);
        winkel = start + (ziel - start) * e;
        zeichne();
        const s = Math.floor(((winkel % (2 * Math.PI)) / seg));
        if (s !== letzterSeg) { sound.rad(); letzterSeg = s; }
        if (p < 1) requestAnimationFrame(anim);
        else {
          // Zeiger oben (Winkel -π/2)
          const oben = ((-Math.PI / 2 - winkel) % (2 * Math.PI) + 4 * Math.PI) % (2 * Math.PI);
          const idx = Math.floor(oben / seg) % n;
          sound.tusch();
          ov.querySelector(".rad-ergebnis").innerHTML = "🎉 " + escapeHtml(teams[idx].name) + " beginnt! <small style='font-size:1.2rem'>(Tippen zum Schließen)</small>";
          fertigGemeldet = true;
          fertig && fertig(idx);
        }
      }
      requestAnimationFrame(anim);
    }
    ov.addEventListener("click", drehen);
    return ov;
  }

  /* ---------------- Animationen pro Frage ---------------- */
  let animTimer = null;
  function stoppeAnimation() { clearInterval(animTimer); animTimer = null; }

  function kochPunkte(stufe) {
    const h = Math.sqrt(3) / 2;
    let p = [[0, -1], [h, 0.5], [-h, 0.5]];
    for (let s = 0; s < stufe; s++) {
      const neu = [];
      for (let i = 0; i < p.length; i++) {
        const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
        const dx = (x2 - x1) / 3, dy = (y2 - y1) / 3;
        const a = [x1 + dx, y1 + dy], b = [x1 + 2 * dx, y1 + 2 * dy];
        const c = [a[0] + dx * 0.5 + dy * h, a[1] + dy * 0.5 - dx * h];
        neu.push(p[i], a, c, b);
      }
      p = neu;
    }
    return p;
  }

  function animation(schluessel, el) {
    stoppeAnimation();
    if (!el || !schluessel) return;
    if (schluessel === "schneeflocke") {
      el.innerHTML = '<div class="anim"><svg viewBox="-1.1 -1.1 2.2 2.2"><polygon fill="rgba(86,180,233,.25)" stroke="#f4f1e8" stroke-width=".015"/></svg></div>';
      const poly = el.querySelector("polygon");
      let s = 0;
      const male = () => { poly.setAttribute("points", kochPunkte(s).map(q => q.join(",")).join(" ")); s = (s + 1) % 6; };
      male(); animTimer = setInterval(male, 1100);
    } else if (schluessel === "papier") {
      el.innerHTML = '<div class="anim anim-papier"><div class="z"></div><div class="stapel"></div><div class="v"></div></div>';
      const z = el.querySelector(".z"), st = el.querySelector(".stapel"), v = el.querySelector(".v");
      const vergleich = [[0.01, "Blatt"], [10, "Haus"], [368, "Fernsehturm"], [8849, "Mount Everest"], [100000, "Weltraumgrenze"], [384400000, "Mond 🌕"]];
      let n = 0;
      const male = () => {
        const m = 0.0001 * Math.pow(2, n);
        const txt = m < 1 ? (m * 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " mm"
          : m < 1000 ? m.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " m"
          : (m / 1000).toLocaleString("de-DE", { maximumFractionDigits: 0 }) + " km";
        z.textContent = n + "× gefaltet: " + txt;
        st.style.height = Math.max(2, Math.log10(m * 10000 + 1) * 1.6) + "rem";
        let best = vergleich[0][1];
        vergleich.forEach(([h, name]) => { if (m >= h) best = name; });
        v.textContent = "höher als: " + best;
        n++; if (n > 42) n = 0;
      };
      male(); animTimer = setInterval(male, 260);
    } else if (schluessel === "donut-tasse") {
      el.innerHTML = '<div class="anim anim-dt"><span class="donut-tasse"><span>🍩</span><span>☕</span></span></div>';
    } else {
      el.innerHTML = "";
    }
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  return { sound, istStumm, setStumm, konfetti, banner, gluecksrad, animation, stoppeAnimation, escapeHtml };
})();
