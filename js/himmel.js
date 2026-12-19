"use strict";
/* =====================================================================
   scarnet.de — Rauchfrei: der Himmel
   ---------------------------------------------------------------------
   Ein echter Himmel hinter der Tageszahl: volumetrische Wolken, die
   langsam ziehen und sich dabei verformen, ein Himmelsverlauf mit Dunst
   am Horizont und eine Sonne, deren Licht durch die Wolken streut —
   helle Raender gegen das Licht, dunkle Baeuche, weiche Kanten.

   Seit Fassung 32. Bis dahin waren die Wolken glatte, beleuchtete Kugeln;
   Maik fand das zu comichaft (19.12.2026).

   Wie: Ein einziges Viereck ueber den Schirm. Der Fragment-Shader schickt
   fuer jedes Pixel einen Strahl von der Kamera in eine Wolkenschicht und
   tastet sie schrittweise ab (Raymarching). Die Dichte kommt aus Rauschen
   in mehreren Oktaven (fbm); das Rauschen liest aus einer kleinen, hier
   erzeugten Textur, weil das auf Handys deutlich schneller ist als
   gerechnetes Rauschen. Reines WebGL 1, keine Bibliothek, nichts von
   fremden Servern.

   Kosten: Gerechnet wird in niedriger Aufloesung (Pixelbudget, siehe
   BUDGET) und der Browser skaliert hoch — Wolken sind weich, das sieht
   man nicht. Hoechstens 30 Bilder je Sekunde; die Wolken ziehen langsam.
   Wird es trotzdem zaeh, sinkt das Budget von selbst.

   Zwei Werte kommen aus der Anwendung (rauchfrei.js, window.HIMMEL):
   - dunst  0..1  Rauch am ersten Tag. Voll beim Start, weg nach 24 Std.
                  Der Himmel ist dann grau bedeckt und klart auf.
   - sonne  0..1  Fortschritt der laufenden 24 Stunden bis zum naechsten
                  freigeschalteten Tag. Die Sonne steigt mit.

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
    gl = leinwand.getContext("webgl", { antialias: false, alpha: false, depth: false,
                                        powerPreference: "low-power" })
      || leinwand.getContext("experimental-webgl");
  } catch (e) { gl = null; }
  if (!gl){ leinwand.hidden = true; return; }

  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
  const handy = window.matchMedia("(max-width: 768px), (pointer: coarse)").matches;

  /* Gerechnete Pixel je Bild. Der Rest ist Hochskalieren. */
  const BUDGET = handy ? 150000 : 330000;
  const BUDGET_MIN = 60000;
  let budget = BUDGET;

  /* ---------- Shader ---------- */
  const V = `
    attribute vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0., 1.); }`;

  /* SCHRITTE und OKTAVEN werden vor dem Uebersetzen eingesetzt:
     auf dem Handy weniger, sonst mehr. */
  const F = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2  uAufl;      // Leinwand in Pixeln
    uniform float uZeit;
    uniform vec3  uSonne;     // Richtung zur Sonne, normiert
    uniform float uDunst;
    uniform float uK;         // tan(halbes Sichtfeld)
    uniform float uHeben;     // Blick leicht nach oben
    uniform vec2  uKamera;    // Zeiger, -1..1
    uniform sampler2D uRausch;

    const float UNTEN = 4.0, OBEN = 7.0, WEIT = 70.;

    /* Rauschen aus der Textur: Rot und Gruen sind dieselbe Ebene, um
       (37,17) verschoben — so liest ein Zugriff zwei Schichten. */
    float rausch(vec3 x){
      vec3 p = floor(x), f = fract(x);
      f = f * f * (3. - 2. * f);
      vec2 uv = (p.xy + vec2(37., 17.) * p.z) + f.xy;
      vec2 rg = texture2D(uRausch, (uv + .5) / 256.).yx;
      return mix(rg.x, rg.y, f.z);
    }
    float fbm(vec3 p, const int okt){
      float s = 0., a = .5, n = 0.;
      for (int i = 0; i < 5; i++){
        if (i >= okt) break;
        s += a * rausch(p); n += a;
        p = p * 2.03 + vec3(.11, .37, .23);
        a *= .5;
      }
      return s / n;
    }

    float bedeckung(){ return mix(.50, .98, uDunst); }

    /* Dichte an einem Punkt der Schicht. Grossflaechiges Rauschen setzt
       Wolkenfelder und Luecken, feines formt die Kanten. Unten flach,
       oben gerundet — wie Haufenwolken. */
    float dichte(vec3 p, const int okt){
      float h = (p.y - UNTEN) / (OBEN - UNTEN);
      if (h < 0. || h > 1.) return 0.;
      vec3 wind = vec3(uZeit * .045, -uZeit * .004, uZeit * .012);
      vec3 q = p * .8 + wind;
      float feld = rausch(vec3(q.xz * .085, 3.7 + uZeit * .002));
      float form = fbm(q * vec3(.62, .95, .62), okt);
      float profil = smoothstep(0., .1, h) * smoothstep(1., .35, h);
      float d = feld * .65 + form * .75 - (1.07 - bedeckung() * .62) - h * .22;
      return clamp(d * 4., 0., 1.) * profil;
    }

    float hg(float c, float g){
      float g2 = g * g;
      return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5) * .25;
    }

    vec3 himmelFarbe(vec3 rd){
      float y = max(rd.y, 0.);
      vec3 zenit    = mix(vec3(.24, .50, .86), vec3(.50, .54, .58), uDunst);
      vec3 horizont = mix(vec3(.80, .88, .95), vec3(.74, .76, .77), uDunst);
      vec3 c = mix(horizont, zenit, pow(y, .6));
      float s = max(dot(rd, uSonne), 0.);
      float klar = 1. - uDunst * .75;
      c = mix(c, vec3(1., .93, .80), (pow(s, 10.) * .30 + pow(s, 120.) * .45) * klar);
      c = mix(c, vec3(1., .99, .95), smoothstep(.99985, .99993, s) * (1. - uDunst * .85));
      return c;
    }

    float zufall(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    void main(){
      vec2 p = (gl_FragCoord.xy / uAufl) * 2. - 1.;
      p.x *= uAufl.x / uAufl.y;
      vec3 ro = vec3(uKamera.x * .18, 0., 0.);
      vec3 rd = normalize(vec3(p.x * uK + uKamera.x * .02,
                               p.y * uK + uHeben - uKamera.y * .015, -1.));

      vec3 himmel = himmelFarbe(rd);
      vec3 farbe = vec3(0.);
      float durch = 1.;              // wie viel Himmel noch durchscheint

      if (rd.y > .012){
        float t0 = (UNTEN - ro.y) / rd.y;
        float t1 = min((OBEN - ro.y) / rd.y, WEIT);
        if (t0 < WEIT){
          float schritt = (t1 - t0) / float(SCHRITTE);
          float t = t0 + schritt * zufall(gl_FragCoord.xy);
          float cosS = dot(rd, uSonne);
          float phase = mix(hg(cosS, .5), hg(cosS, -.2), .6) * 2.2 + .4;
          vec3 sonnenLicht = mix(vec3(1., .93, .80), vec3(.80, .80, .80), uDunst)
                           * (1.05 - uDunst * .55);
          vec3 boden = mix(vec3(.52, .60, .72), vec3(.66, .69, .72), uDunst);
          vec3 kopf  = mix(vec3(.88, .93, 1.0), vec3(.90, .91, .92), uDunst);

          for (int i = 0; i < SCHRITTE; i++){
            vec3 pos = ro + rd * t;
            float d = dichte(pos, OKTAVEN);
            if (d > .005){
              /* Wie viel Sonne kommt hier an? Drei kurze Schritte zur Sonne. */
              float licht = 0.;
              for (int j = 1; j <= 3; j++)
                licht += dichte(pos + uSonne * (.4 * float(j)), OKTAVEN - 1);
              float lt = exp(-licht * 1.6);
              float puder = 1. - exp(-d * 5.);
              float h = (pos.y - UNTEN) / (OBEN - UNTEN);
              vec3 c = mix(boden, kopf, smoothstep(0., .9, h)) * .78
                     + sonnenLicht * lt * puder * phase * .75;
              float a = 1. - exp(-d * schritt * 3.);
              /* Ferne Wolken verschwinden im Dunst des Horizonts. */
              float ferne = 1. - exp(-t * .022);
              c = mix(c, himmel, ferne * .85);
              farbe += durch * a * c;
              durch *= 1. - a;
              if (durch < .02) break;
            }
            t += schritt;
            if (t > t1) break;
          }
          /* Kurz vor dem Horizont weich ausblenden. */
          float rand = smoothstep(.012, .06 + uDunst * .1, rd.y);
          farbe *= rand; durch = mix(1., durch, rand);
        }
      }

      vec3 c = min(himmel * durch + farbe, vec3(1.));
      /* Leicht anheben, damit dunkle Schrift darueber lesbar bleibt. */
      c = mix(c, vec3(.93, .96, .99), .06 + uDunst * .12);
      gl_FragColor = vec4(c, 1.);
    }`;

  function shader(art, quelle){
    const s = gl.createShader(art);
    gl.shaderSource(s, quelle);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function programm(schritte, oktaven){
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, V));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER,
      "#define SCHRITTE " + schritte + "\n#define OKTAVEN " + oktaven + "\n" + F));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  let prog;
  try {
    prog = handy ? programm(26, 4) : programm(40, 5);
  } catch (e) {
    leinwand.hidden = true;
    return;
  }

  /* ---------- Rauschtextur ----------
     256 × 256, fester Zufall, damit der Himmel bei jedem Besuch gleich
     aussieht. Gruen = Rot, um (37,17) verschoben (siehe rausch()). */
  let saat = 7;
  const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
  const N = 256, rot = new Uint8Array(N * N), daten = new Uint8Array(N * N * 4);
  for (let i = 0; i < rot.length; i++) rot[i] = Math.floor(zufall() * 256);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){
    const i = (y * N + x) * 4;
    daten[i] = rot[y * N + x];
    daten[i + 1] = rot[((y - 17) & 255) * N + ((x - 37) & 255)];
    daten[i + 3] = 255;
  }
  const textur = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, textur);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, daten);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

  const viereck = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, viereck);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

  const ort = n => gl.getUniformLocation(prog, n);
  const U = { aufl: ort("uAufl"), zeit: ort("uZeit"), sonne: ort("uSonne"), dunst: ort("uDunst"),
              k: ort("uK"), heben: ort("uHeben"), kamera: ort("uKamera"), rausch: ort("uRausch") };
  const aPos = gl.getAttribLocation(prog, "aPos");

  gl.useProgram(prog);
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(U.rausch, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);

  /* ---------- Groesse ----------
     Die Leinwand bleibt per CSS voll gross; gerechnet wird nur so viel,
     wie das Budget hergibt. */
  let breite = 1, hoehe = 1;
  function anpassen(){
    const r = leinwand.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mass = Math.min(dpr, Math.sqrt(budget / (w * h)));
    breite = Math.max(1, Math.round(w * mass));
    hoehe  = Math.max(1, Math.round(h * mass));
    if (leinwand.width !== breite || leinwand.height !== hoehe){
      leinwand.width = breite; leinwand.height = hoehe;
    }
    gl.viewport(0, 0, breite, hoehe);
  }

  /* Zeiger bewegen die Kamera ein wenig — genug fuer Tiefe, zu wenig,
     um beim Lesen zu stoeren. */
  let zielX = 0, zielY = 0, camX = 0, camY = 0;
  if (!handy) window.addEventListener("pointermove", e => {
    zielX = (e.clientX / window.innerWidth - 0.5) * 2;
    zielY = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  /* ---------- Zeichnen ---------- */
  /* Startzeit fest, damit schon das erste Bild ein schoenes Wolkenfeld zeigt. */
  let zeit = 40, letzte = 0, letztesBild = 0, laeuft = false, sichtbar = true;

  function bild(){
    const H_ = window.HIMMEL;
    const dunst = Math.min(1, Math.max(0, +H_.dunst || 0));
    const sonne = Math.min(1, Math.max(0, +H_.sonne || 0));

    camX += (zielX - camX) * 0.05;
    camY += (zielY - camY) * 0.05;

    const seite = breite / hoehe;
    const k = seite < 1 ? 0.60 : 0.42;
    const heben = 0.82 * k;

    /* Sonnenbahn: links tief aufgehen, rechts hoch stehen. Gerechnet in
       Bildschirmlage, damit die Sonne im Bild bleibt. */
    const sxBild = (-0.62 + 1.24 * sonne) * Math.min(seite, 1.5);
    const syBild = -0.05 + Math.sin(sonne * Math.PI * 0.5) * 0.62;
    const l = Math.hypot(sxBild * k, syBild * k + heben, 1);

    gl.uniform2f(U.aufl, breite, hoehe);
    gl.uniform1f(U.zeit, zeit % 20000);
    gl.uniform3f(U.sonne, sxBild * k / l, (syBild * k + heben) / l, -1 / l);
    gl.uniform1f(U.dunst, dunst);
    gl.uniform1f(U.k, k);
    gl.uniform1f(U.heben, heben);
    gl.uniform2f(U.kamera, camX, camY);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* Zaeh-Waechter: liegen die Abstaende zwischen den Bildern dauerhaft
     ueber 50 ms, rechnet er mit weniger Pixeln weiter. */
  let zaeh = 0, gezaehlt = 0;
  function schleife(t){
    if (!laeuft) return;
    requestAnimationFrame(schleife);
    if (letztesBild && t - letztesBild < 32) return;          // ~30 Bilder/s
    const dt = letzte ? Math.min(0.1, (t - letzte) / 1000) : 0;
    if (letzte){
      gezaehlt++;
      if (t - letzte > 50) zaeh++;
      if (gezaehlt >= 40){
        if (zaeh > 24 && budget > BUDGET_MIN){
          budget = Math.max(BUDGET_MIN, budget * 0.7);
          anpassen();
        }
        zaeh = gezaehlt = 0;
      }
    }
    letzte = letztesBild = t;
    zeit += dt;
    bild();
  }
  function starten(){
    if (laeuft || !sichtbar || document.hidden) return;
    if (ruhig.matches){ anpassen(); bild(); return; }
    laeuft = true; letzte = letztesBild = 0;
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

  /* Geht der WebGL-Kontext verloren (Treiber, Speicher), bleibt der
     CSS-Verlauf stehen. */
  leinwand.addEventListener("webglcontextlost", e => { e.preventDefault(); anhalten(); leinwand.hidden = true; });

  /* Bei reduzierter Bewegung steht der Himmel still. Aendern sich Dunst oder
     Sonne, wird einmal neu gezeichnet — sonst bliebe er am ersten Tag grau. */
  window.HIMMEL.neu = () => { if (!laeuft) bild(); };

  anpassen();
  leinwand.classList.add("bereit");
  starten();
  if (!laeuft) bild();
})();
