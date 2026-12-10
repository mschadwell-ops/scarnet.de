"use strict";
/* =====================================================================
   scarnet.de — Rauchfrei: der Himmel
   ---------------------------------------------------------------------
   Ein kleiner 3D-Himmel hinter der Tageszahl: Wolken aus weichen Kugeln,
   die langsam ziehen, ein paar aufsteigende Luftblasen und eine Sonne.
   Reines WebGL, keine Bibliothek — Three.js waeren rund 170 KB, fuer ein
   paar Dutzend Kugeln und einen Farbverlauf ist das zu viel, und es
   muesste ohnehin hier im Repository liegen (nichts von fremden Servern).

   Zwei Dinge haengen an den Zahlen der Anwendung, sonst ist es Kulisse:
   - dunst  0..1  Rauch am ersten Tag. Voll beim Start, weg nach 24 Std.
                  Der Himmel ist dann grau verhangen und klart auf.
   - sonne  0..1  Fortschritt der laufenden 24 Stunden bis zum naechsten
                  freigeschalteten Tag. Die Sonne steigt mit.
   rauchfrei.js setzt beides ueber window.HIMMEL.

   Faellt WebGL aus, bleibt der CSS-Verlauf darunter stehen. Bei
   „Bewegung reduzieren“ wird ein einzelnes, ruhiges Bild gezeichnet und
   nur neu gezeichnet, wenn sich die Zahlen aendern.

   Ladefolge: unabhaengig — legt nur window.HIMMEL an.
   ===================================================================== */

window.HIMMEL = { dunst: 0, sonne: 0.3 };

(function himmel(){
  const leinwand = document.getElementById("himmel");
  if (!leinwand) return;

  let gl = null;
  try {
    gl = leinwand.getContext("webgl", { antialias: true, alpha: false, powerPreference: "low-power" })
      || leinwand.getContext("experimental-webgl");
  } catch (e) { gl = null; }
  if (!gl){ leinwand.hidden = true; return; }

  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Shader ---------- */
  function shader(art, quelle){
    const s = gl.createShader(art);
    gl.shaderSource(s, quelle);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function programm(v, f){
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, v));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, f));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  /* Der Himmel: ein Verlauf ueber den ganzen Schirm, mit Sonnenhof. */
  const HIMMEL_V = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main(){ vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;
  const HIMMEL_F = `
    precision mediump float;
    varying vec2 vUv;
    uniform vec2  uSonne;     // Bildschirmposition 0..1
    uniform float uDunst;
    uniform float uSeite;     // Breite / Hoehe
    void main(){
      vec3 oben   = vec3(.27, .58, .90);
      vec3 mitte  = vec3(.58, .79, .96);
      vec3 unten  = vec3(.95, .975, .99);
      float y = vUv.y;
      vec3 c = mix(unten, mitte, smoothstep(.0, .55, y));
      c = mix(c, oben, smoothstep(.45, 1.05, y));
      vec2 d = (vUv - uSonne) * vec2(uSeite, 1.);
      float r = length(d);
      c += vec3(1., .82, .48) * (.5 * exp(-r * 6.) + .14 * exp(-r * 1.8));
      c = mix(c, vec3(1., .98, .9), smoothstep(.075, .055, r));
      vec3 grau = vec3(.66, .69, .71) + .08 * y;
      c = mix(c, grau, uDunst * .82);
      gl_FragColor = vec4(c, 1.);
    }`;

  /* Die Kugeln. Eine Kugel, viele Male gezeichnet, jede mit eigener Lage
     und Streckung. Licht: Halbkugel (oben hell, unten bläulich), Sonne,
     und ein heller Rand gegen das Licht — das macht sie weich. */
  const KUGEL_V = `
    attribute vec3 aPos;
    uniform mat4 uProj, uBlick;
    uniform vec3 uOrt, uMass;
    varying vec3 vN, vWelt;
    varying float vTiefe;
    void main(){
      vec3 w = aPos * uMass + uOrt;
      vN = normalize(aPos / uMass);
      vWelt = w;
      vec4 b = uBlick * vec4(w, 1.);
      vTiefe = -b.z;
      gl_Position = uProj * b;
    }`;
  const KUGEL_F = `
    precision mediump float;
    varying vec3 vN, vWelt;
    varying float vTiefe;
    uniform vec3 uLicht, uAuge, uFarbe;
    uniform float uDunst, uHauch;
    void main(){
      vec3 n = normalize(vN);
      float halb = n.y * .5 + .5;
      float sonne = max(dot(n, uLicht), 0.);
      vec3 schatten = vec3(.70, .80, .92);
      vec3 hell     = vec3(1., .995, .98);
      vec3 c = mix(schatten, hell, clamp(halb * .55 + sonne * .6, 0., 1.)) * uFarbe;
      vec3 v = normalize(uAuge - vWelt);
      float rand = pow(1. - max(dot(n, v), 0.), 2.2);
      c += vec3(1., .93, .78) * rand * .28;
      vec3 ferne = vec3(.78, .89, .97);
      c = mix(c, ferne, smoothstep(8., 42., vTiefe) * .75);
      vec3 grau = vec3(.60, .63, .65);
      c = mix(c, grau, uDunst * .6);
      gl_FragColor = vec4(c, uHauch);
    }`;

  let pHimmel, pKugel;
  try {
    pHimmel = programm(HIMMEL_V, HIMMEL_F);
    pKugel  = programm(KUGEL_V, KUGEL_F);
  } catch (e) {
    leinwand.hidden = true;
    return;
  }

  /* ---------- Geometrie ---------- */
  const viereck = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, viereck);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

  /* UV-Kugel, 20 × 14 — rund genug fuer weiche Wolken, klein genug fuers Handy. */
  const RINGE = 14, SEG = 20, punkte = [], indizes = [];
  for (let r = 0; r <= RINGE; r++){
    const th = r / RINGE * Math.PI;
    for (let s = 0; s <= SEG; s++){
      const ph = s / SEG * Math.PI * 2;
      punkte.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
    }
  }
  for (let r = 0; r < RINGE; r++) for (let s = 0; s < SEG; s++){
    const a = r * (SEG + 1) + s, b = a + SEG + 1;
    indizes.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const kugelPunkte = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, kugelPunkte);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(punkte), gl.STATIC_DRAW);
  const kugelIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kugelIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indizes), gl.STATIC_DRAW);

  const ort = (p, n) => gl.getUniformLocation(p, n);
  const H = { aPos: gl.getAttribLocation(pHimmel, "aPos"),
              sonne: ort(pHimmel, "uSonne"), dunst: ort(pHimmel, "uDunst"), seite: ort(pHimmel, "uSeite") };
  const K = { aPos: gl.getAttribLocation(pKugel, "aPos"),
              proj: ort(pKugel, "uProj"), blick: ort(pKugel, "uBlick"),
              ort: ort(pKugel, "uOrt"), mass: ort(pKugel, "uMass"),
              licht: ort(pKugel, "uLicht"), auge: ort(pKugel, "uAuge"),
              farbe: ort(pKugel, "uFarbe"), dunst: ort(pKugel, "uDunst"), hauch: ort(pKugel, "uHauch") };

  /* ---------- Szene ----------
     Fester Zufall, damit der Himmel bei jedem Besuch gleich aussieht und
     nicht nervoes wirkt. */
  let saat = 7;
  const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;

  const wolken = [];
  const WOLKEN = 11;
  for (let i = 0; i < WOLKEN; i++){
    const tiefe = 7 + zufall() * 30;                 // Abstand zur Kamera
    const breite = tiefe * 0.95;
    const w = {
      x: (zufall() * 2 - 1) * breite,
      y: 1.2 + zufall() * (tiefe * 0.32) - (i % 3 === 0 ? 3.2 : 0),
      z: -tiefe,
      tempo: 0.05 + zufall() * 0.12,
      phase: zufall() * 6.28,
      groesse: 0.9 + zufall() * 1.1,
      kugeln: []
    };
    /* Eine Wolke: breite, flache Basis, darauf zwei bis vier Buckel. */
    const n = 5 + Math.floor(zufall() * 5);
    for (let k = 0; k < n; k++){
      const t = n === 1 ? 0 : k / (n - 1) - 0.5;
      const r = (0.7 + zufall() * 0.65) * (1 - Math.abs(t) * 0.8);
      w.kugeln.push({
        dx: t * 3.3 + (zufall() - 0.5) * 0.5,
        dy: r * 0.45 + zufall() * 0.25,
        dz: (zufall() - 0.5) * 0.9,
        r
      });
    }
    w.kugeln.push({ dx: 0, dy: -0.05, dz: 0, r: 1.05, flach: true });
    wolken.push(w);
  }
  wolken.sort((a, b) => a.z - b.z);                  // hinten zuerst

  /* Luftblasen: steigen langsam auf, ganz leicht durchsichtig. */
  const blasen = [];
  for (let i = 0; i < 26; i++){
    blasen.push({
      x: (zufall() * 2 - 1) * 7, y: -6 + zufall() * 12, z: -3 - zufall() * 9,
      r: 0.05 + zufall() * 0.12, tempo: 0.18 + zufall() * 0.3, phase: zufall() * 6.28
    });
  }

  /* ---------- Mathematik ---------- */
  function perspektive(fov, seite, nah, fern){
    const f = 1 / Math.tan(fov / 2), nf = 1 / (nah - fern);
    return new Float32Array([f / seite,0,0,0, 0,f,0,0, 0,0,(fern + nah) * nf,-1, 0,0,2 * fern * nah * nf,0]);
  }
  function blickAuf(auge, ziel){
    const z = norm([auge[0]-ziel[0], auge[1]-ziel[1], auge[2]-ziel[2]]);
    const x = norm(kreuz([0,1,0], z)), y = kreuz(z, x);
    return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0,
      -punkt(x,auge), -punkt(y,auge), -punkt(z,auge), 1]);
  }
  function norm(v){ const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0]/l, v[1]/l, v[2]/l]; }
  function kreuz(a, b){ return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  function punkt(a, b){ return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }

  /* ---------- Groesse ---------- */
  let breite = 1, hoehe = 1;
  function anpassen(){
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const r = leinwand.getBoundingClientRect();
    breite = Math.max(1, Math.round(r.width * dpr));
    hoehe  = Math.max(1, Math.round(r.height * dpr));
    if (leinwand.width !== breite || leinwand.height !== hoehe){
      leinwand.width = breite; leinwand.height = hoehe;
    }
    gl.viewport(0, 0, breite, hoehe);
  }

  /* Zeiger und Neigung bewegen die Kamera ein wenig — genug fuer Tiefe,
     zu wenig, um beim Lesen zu stoeren. */
  let zielX = 0, zielY = 0, camX = 0, camY = 0;
  window.addEventListener("pointermove", e => {
    zielX = (e.clientX / window.innerWidth - 0.5) * 2;
    zielY = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  /* ---------- Zeichnen ---------- */
  let zeit = 0, letzte = 0, laeuft = false, sichtbar = true;

  function bild(){
    const H_ = window.HIMMEL;
    const dunst = Math.min(1, Math.max(0, +H_.dunst || 0));
    const sonne = Math.min(1, Math.max(0, +H_.sonne || 0));

    camX += (zielX - camX) * 0.04;
    camY += (zielY - camY) * 0.04;

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    /* Sonnenbahn: unten links aufgehen, oben rechts stehen. */
    const sx = 0.18 + sonne * 0.66;
    const sy = 0.52 + Math.sin(sonne * Math.PI * 0.5) * 0.38;

    gl.useProgram(pHimmel);
    gl.bindBuffer(gl.ARRAY_BUFFER, viereck);
    gl.enableVertexAttribArray(H.aPos);
    gl.vertexAttribPointer(H.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(H.sonne, sx, sy);
    gl.uniform1f(H.dunst, dunst);
    gl.uniform1f(H.seite, breite / hoehe);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(H.aPos);

    const seite = breite / hoehe;
    const auge = [camX * 0.9, 0.6 - camY * 0.5, 6];
    const proj = perspektive(seite < 1 ? 1.05 : 0.8, seite, 0.1, 80);
    const blick = blickAuf(auge, [camX * 0.3, 1.4, -10]);

    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(pKugel);
    gl.bindBuffer(gl.ARRAY_BUFFER, kugelPunkte);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kugelIdx);
    gl.enableVertexAttribArray(K.aPos);
    gl.vertexAttribPointer(K.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(K.proj, false, proj);
    gl.uniformMatrix4fv(K.blick, false, blick);
    gl.uniform3fv(K.licht, norm([sx - 0.5, 0.6 + sy * 0.4, 0.55]));
    gl.uniform3fv(K.auge, auge);
    gl.uniform1f(K.dunst, dunst);
    gl.uniform1f(K.hauch, 1);
    gl.uniform3f(K.farbe, 1, 1, 1);

    const n = indizes.length;
    for (const w of wolken){
      const weite = -w.z * 1.15 + 4;
      let x = w.x + zeit * w.tempo;
      x = ((x + weite) % (2 * weite) + 2 * weite) % (2 * weite) - weite;   // umlaufen
      const y = w.y + Math.sin(zeit * 0.25 + w.phase) * 0.12;
      for (const k of w.kugeln){
        const atem = 1 + Math.sin(zeit * 0.5 + w.phase + k.dx) * 0.025;
        const r = k.r * w.groesse * atem;
        gl.uniform3f(K.ort, x + k.dx * w.groesse, y + k.dy * w.groesse, w.z + k.dz);
        if (k.flach) gl.uniform3f(K.mass, r * 2.1, r * 0.55, r * 1.1);
        else gl.uniform3f(K.mass, r, r * 0.92, r);
        gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0);
      }
    }

    /* Luftblasen zuletzt, leicht durchsichtig. */
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(K.hauch, 0.5);
    gl.uniform3f(K.farbe, 1.04, 1.04, 1.06);
    for (const b of blasen){
      let y = b.y + zeit * b.tempo;
      y = ((y + 6) % 12 + 12) % 12 - 6;
      const x = b.x + Math.sin(zeit * 0.6 + b.phase) * 0.25;
      gl.uniform3f(K.ort, x, y, b.z);
      gl.uniform3f(K.mass, b.r, b.r, b.r);
      gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0);
    }
    gl.depthMask(true);
    gl.disableVertexAttribArray(K.aPos);
  }

  function schleife(t){
    if (!laeuft) return;
    const dt = letzte ? Math.min(0.1, (t - letzte) / 1000) : 0;
    letzte = t;
    zeit += dt;
    bild();
    requestAnimationFrame(schleife);
  }
  function starten(){
    if (laeuft || !sichtbar || document.hidden) return;
    if (ruhig.matches){ anpassen(); bild(); return; }
    laeuft = true; letzte = 0;
    requestAnimationFrame(schleife);
  }
  function anhalten(){ laeuft = false; }

  /* Nur rechnen, wenn man den Himmel auch sieht. */
  if ("IntersectionObserver" in window){
    new IntersectionObserver(e => {
      sichtbar = e[0].isIntersecting;
      sichtbar ? starten() : anhalten();
    }).observe(leinwand);
  }
  document.addEventListener("visibilitychange", () => document.hidden ? anhalten() : starten());
  if ("ResizeObserver" in window) new ResizeObserver(() => { anpassen(); if (!laeuft) bild(); }).observe(leinwand);
  window.addEventListener("resize", anpassen);
  if (ruhig.addEventListener) ruhig.addEventListener("change", () => { anhalten(); starten(); });

  /* Bei reduzierter Bewegung steht der Himmel still. Aendern sich Dunst oder
     Sonne, wird einmal neu gezeichnet — sonst bliebe er am ersten Tag grau. */
  window.HIMMEL.neu = () => { if (!laeuft) bild(); };

  anpassen();
  leinwand.classList.add("bereit");
  starten();
  if (!laeuft) bild();
})();
