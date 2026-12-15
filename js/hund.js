/* Der Hund auf der Startseite - geht, atmet, schaut und bellt.

   Er ist kein gezeichnetes Modell, sondern der Hund aus Welcome-mobile.jpg:
   ausgeschnitten, in Koerper, Kopf und Kiefer zerlegt, auf Gitter mit echter
   Tiefe gespannt und ueber Gelenke bewegt. In Ruhestellung ergibt das wieder
   das Foto. Der Gang ist nach vorn gerechnet: Jede Pfote wird auf einen festen
   Punkt am Boden gesetzt und bleibt dort, bis sie wieder abhebt - deshalb
   rutscht nichts.

   Reines WebGL2 ohne Bibliothek, nichts von fremden Servern. Faellt es aus
   oder wuenscht der Besucher weniger Bewegung, bleibt das Foto stehen. */
(() => {
"use strict";
const wurzel = document.documentElement, hero = document.querySelector(".hero");
const zurueckZumFoto = () => wurzel.classList.remove("hund-an");
const ORT = new URL("../hund/", document.currentScript.src).href;
const canvas = document.createElement("canvas");
canvas.className = "hund-bild"; canvas.setAttribute("aria-hidden", "true");
const gl = wurzel.classList.contains("hund-an") && canvas.getContext("webgl2", {antialias:true, alpha:false});
if (!gl) { zurueckZumFoto(); return; }
hero.prepend(canvas);

/* ---------- Masse ----------
   Meter. Kamera 0,9 m ueber dem Boden; x rechts, y nach unten, z von der
   Kamera weg. Hundekoordinaten (cx, cy) sind Pixel im Ausschnitt 270/850 des
   Hochformatfotos, von dem auch Brennweite und Fluchtpunkt stammen. */
const F = 1162, H = .9, FX = 455, FY = 785;
const RAUM = {
  quer:{w:1672,h:941, vx:797,vy:468,s:.709, xl:-3.2,xr:1.41,yo:-1.2,zf:8.8, logo:[505,340,650,175]},
  hoch:{w:941,h:1672,vx:455,vy:785,s:1,    xl:-1.8,xr:.78, yo:-.95,zf:9.7, logo:[155,670,630,170]}
};
const klemm = (v,a,b) => v<a?a:v>b?b:v;
const weich = (a,b,v) => { v = klemm((v-a)/(b-a),0,1); return v*v*(3-2*v); };
const misch = (a,b,t) => a+(b-a)*t;
const linie = (p,v) => { for (let i=1;i<p.length;i++) if (v<=p[i][0]) return misch(p[i-1][1],p[i][1],klemm((v-p[i-1][0])/(p[i][0]-p[i-1][0]),0,1)); return p[p.length-1][1]; };
const raumpunkt = (cx,cy,z) => [(270+cx-FX)/F*z, (850+cy-FY)/F*z, z];

/* ---------- Tiefe ---------- */
const ruecken = [[50,2.44],[100,2.32],[160,2.06],[200,1.95],[300,1.88]];
const tiefeKoerper = (cx,cy,rechts) => {
  let z = linie(ruecken,cy);
  z += .09*Math.pow((cx-185)/65,2)*(1-weich(290,350,cy));
  return misch(z, rechts?1.97:1.885, weich(300,440,cy));
};
const tiefeKopf = (cx,cy) => 1.72 + .10*Math.pow((cx-200)/65,2) - .20*weich(195,300,cy)*Math.exp(-Math.pow((cx-200)/30,2));

/* ---------- Gitter ---------- */
function gitter(sp, ze, ort, tiefe, tex) {
  const n=(sp+1)*(ze+1), g={n, c:new Float32Array(n*2), r:new Float32Array(n*3), p:new Float32Array(n*3), uv:new Float32Array(n*2), tex};
  for (let j=0,i=0;j<=ze;j++) for (let k=0;k<=sp;k++,i++) {
    const [cx,cy]=ort(k/sp,j/ze); g.c[2*i]=cx; g.c[2*i+1]=cy;
    g.r.set(raumpunkt(cx,cy,tiefe(cx,cy)),3*i);
    g.uv[2*i]=(cx-tex.x)/tex.w; g.uv[2*i+1]=(cy-tex.y)/tex.h;
  }
  const ix=new Uint16Array(sp*ze*6);
  for (let j=0,o=0;j<ze;j++) for (let k=0;k<sp;k++) { const a=j*(sp+1)+k,b=a+sp+1; ix.set([a,b,a+1,a+1,b,b+1],o); o+=6; }
  g.m=ix.length;
  g.va=gl.createVertexArray(); gl.bindVertexArray(g.va);
  g.bp=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,g.bp); gl.bufferData(gl.ARRAY_BUFFER,g.p,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
  const bu=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,bu); gl.bufferData(gl.ARRAY_BUFFER,g.uv,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ix,gl.STATIC_DRAW);
  return g;
}
const T = {
  koerper:{datei:"koerper.webp",x:80,y:30,w:200,h:480}, kopf:{datei:"kopf.webp",x:90,y:150,w:190,h:180},
  kiefer:{datei:"kiefer.webp",x:170,y:290,w:60,h:70}
};
const trenn = cy => cy<440 ? 187.5 : misch(187.5,190,weich(440,458,cy));   /* Linie zwischen den Vorderpfoten */
const koerperL = gitter(16,92,(u,v)=>{const y=misch(40,505,v);return [misch(98,trenn(y),u),y];},(x,y)=>tiefeKoerper(x,y,false),T.koerper);
const koerperR = gitter(14,92,(u,v)=>{const y=misch(40,505,v);return [misch(trenn(y),262,u),y];},(x,y)=>tiefeKoerper(x,y,y>330),T.koerper);
const kopf   = gitter(38,36,(u,v)=>[misch(91,279,u),misch(151,329,v)],tiefeKopf,T.kopf);
const kiefer = gitter(8,16,(u,v)=>[misch(172,228,u),misch(296,358,v)],()=>1.56,T.kiefer);
/* Hinterbeine: verdeckt das Foto fast ganz - geliehen vom linken Vorderbein */
const hinterbein = () => gitter(6,26,(u,v)=>[misch(130,trenn(misch(335,505,v)),u),misch(335,505,v)],()=>1.885,T.koerper);
const hintenL = hinterbein(), hintenR = hinterbein();

/* ---------- Beine ---------- */
const bein = (pfote,gelenk,z,ab,dx=0,spiegel=1) => {
  const P=raumpunkt(pfote[0],pfote[1],z), W=raumpunkt(gelenk[0],gelenk[1],z);
  return {P,W,S:[W[0],H-.42,z],ab,dx,spiegel,tz:0,ty:0,beta:0};
};
const VL=bein([174,489],[168,424],1.885,.25), VR=bein([202,466],[206,408],1.97,.75);
const HL=bein([174,489],[168,424],1.885,0),   HR=bein([174,489],[168,424],1.885,.5);
HL.ort=[-.082,2.43]; HR.ort=[.004,2.45]; HR.spiegel=-1;
const STANDZEIT=.62, SCHRITT=.52, ZYKLEN=7;
const rest = phi => { const x=ZYKLEN-phi; return SCHRITT*(x>1?x-.5:x>0?x*x/2:0); };  /* Strecke bis zum Ziel */

function setzeBein(b,phi) {
  const q=phi+b.ab, n=Math.floor(q), p=q-n, hier=rest(phi);
  const stand=m=>rest(m+STANDZEIT/2-b.ab);
  if (p<STANDZEIT) { b.tz=stand(n)-hier; b.ty=0; b.beta=0; return; }
  const s=(p-STANDZEIT)/(1-STANDZEIT), a=stand(n), e=stand(n+1), weit=klemm((a-e)/(SCHRITT*.6),0,1);
  b.tz=misch(a,e,weich(0,1,s))-hier;
  b.ty=.115*weit*Math.pow(Math.sin(Math.PI*s),1.25);
  b.beta=.6*weit*Math.sin(Math.PI*Math.pow(s,.75));
}
const aus=[0,0,0];
function beinPunkt(b,x,y,z) {
  const {P,W,S}=b, cb=Math.cos(b.beta), sb=Math.sin(b.beta);
  const py=P[1]-b.ty, pz=P[2]+b.tz, dy=P[1]-W[1];
  const wy=py-dy*cb, wz=pz-dy*sb*.35;                       /* Handgelenk bleibt vorn */
  const ay=W[1]-S[1], by=wy-S[1], bz=wz-S[2], l=Math.hypot(by,bz)/ay, t=Math.atan2(bz,by);
  const ry=y-S[1], rz=z-S[2], c=Math.cos(t), s=Math.sin(t);
  const oy=S[1]+(ry*c*l-rz*s), oz=S[2]+(ry*s*l+rz*c);       /* Ober- und Unterarm */
  const uy=y-W[1], uz=z-W[2], vy=wy+uy*cb-uz*sb, vz=wz+uy*sb+uz*cb;  /* Pfote */
  const w=weich(W[1]-.035,W[1]+.03,y);
  aus[0]=x; aus[1]=misch(oy,vy,w); aus[2]=misch(oz,vz,w);
}

/* ---------- Zustand ---------- */
const Z = {t:0, phi:0, laeuft:true, gang:0, wedel:0, wedelPhase:0, ohr:0, ohrV:0, gier:0, nick:0, zielG:0, zielN:0, kamX:0, kamY:0, blink:-1, naechsterBlick:2,
  bell:[], maul:0, ruck:0, hebt:0, hell:0};
const NACKEN = raumpunkt(196,205,1.92);

function schritt(dt) {
  Z.t+=dt; Z.hell=Math.min(1,Z.hell+dt*1.6);
  if (Z.laeuft) {
    Z.phi+=dt*1.22*(1-.3*weich(ZYKLEN-1.2,ZYKLEN,Z.phi));
    if (Z.phi>ZYKLEN+.55) { Z.laeuft=false; Z.phi=ZYKLEN+2; Z.wedel=1; belle(2,.25); }
  }
  Z.gang=klemm((rest(Z.phi)-rest(Z.phi+.1))/(SCHRITT*.1),0,1);
  /* Bellen: erst kurz ducken, dann hoch und Maul auf */
  let m=0,r=0,d=0;
  Z.bell=Z.bell.filter(b=>Z.t-b.start<.7);
  for (const b of Z.bell) { const t=Z.t-b.start;
    d=Math.max(d,weich(0,.07,t)*(1-weich(.07,.13,t)));
    m=Math.max(m,weich(.06,.12,t)*(1-weich(.2,.36,t)));
    r=Math.max(r,weich(.07,.14,t)*(1-weich(.18,.5,t)));
    if (!b.ton && t>.07) { b.ton=true; ton(b.nr); } }
  const vorher=Z.hebt; Z.maul=m; Z.ruck=r-.35*d; Z.hebt=r;
  const stoss=(Z.hebt-vorher)/Math.max(dt,.001)*.10 + Z.gang*Math.sin(4*Math.PI*Z.phi)*1.6;
  Z.ohrV+=((-Z.ohr)*170-Z.ohrV*11+stoss*26)*dt; Z.ohr=klemm(Z.ohr+Z.ohrV*dt,-1,1);
  const k=1-Math.exp(-dt*4.5); Z.gier+=(Z.zielG-Z.gier)*k; Z.nick+=(Z.zielN-Z.nick)*k;
  const kk=1-Math.exp(-dt*2.2); Z.kamX+=(zeiger.x*.11-Z.kamX)*kk; Z.kamY+=(zeiger.y*.05-Z.kamY)*kk;
  /* Phase aufsummieren statt Zeit mal Tempo: sonst rast der Schwanz, sobald
     sich das Tempo aendert, und zwar umso mehr, je laenger die Seite offen ist. */
  Z.wedelPhase+=dt*2*Math.PI*(.8+.5*Z.wedel*(1-Z.gang));
  if (Z.wedel>.35) Z.wedel=Math.max(.35,Z.wedel-dt*.12);
  if (Z.t>Z.naechsterBlick) { Z.blink=Z.t; Z.naechsterBlick=Z.t+2.2+Math.random()*3.5; }
}

function forme() {
  const g=Z.gang, f=2*Math.PI*Z.phi, R=rest(Z.phi), atem=Math.sin(Z.t*2*Math.PI*1.1)*(1-g);
  const hub=-.011*g*Math.cos(2*f)-.012*Z.ruck, brust=.017*g*Math.sin(f+.6), huefte=-.022*g*Math.sin(f+.1);
  const roll=.045*g*Math.sin(f+.6), hochV=.010*g*Math.sin(f+2.2), vor=-.035*Z.ruck;
  for (const b of [VL,VR,HL,HR]) setzeBein(b,Z.phi);
  const wedel=Math.sin(Z.wedelPhase)*(.018*g+.05*Z.wedel*(1-g));
  const leib=(x,y,z,cx,cy)=>{
    const s=klemm((z-1.88)/.5,0,1), sx=misch(brust,huefte,s), ro=roll*misch(1,-1.1,s);
    const mx=x-.0, my=y-.42, at=1+.012*atem*(1-s)*weich(330,250,cy);
    aus[0]=(mx*at)-my*ro+sx; aus[1]=.42+my+mx*ro+hub*misch(1,.8,s)+hochV*s; aus[2]=z+vor*(1-s);
    const w=weich(146,112,cx)*weich(128,60,cy); aus[0]+=wedel*w; aus[1]-=Math.abs(wedel)*.25*w;
  };
  for (const [k,b,re] of [[koerperL,VL,0],[koerperR,VR,1]]) for (let i=0;i<k.n;i++) {
    const cx=k.c[2*i], cy=k.c[2*i+1], x=k.r[3*i], y=k.r[3*i+1], z=k.r[3*i+2];
    leib(x,y,z,cx,cy); let X=aus[0],Y=aus[1],ZZ=aus[2];
    let w=weich(285,375,cy); if (cy<345) w*=misch(weich(0,26,Math.abs(cx-187.5)),1,weich(325,345,cy));
    if (w>0) { beinPunkt(b,x,y,z); const a=weich(300,430,cy); X=misch(X,aus[0]+(X-x)*(1-a),w); Y=misch(Y,aus[1],w); ZZ=misch(ZZ,aus[2],w); }
    k.p[3*i]=X; k.p[3*i+1]=Y; k.p[3*i+2]=ZZ+R;
  }
  for (const [k,b] of [[hintenL,HL],[hintenR,HR]]) for (let i=0;i<k.n;i++) {
    beinPunkt(b,k.r[3*i],k.r[3*i+1],k.r[3*i+2]);
    const oben=weich(H-.2,H-.3,k.r[3*i+1]);
    k.p[3*i]=(aus[0]-b.P[0])*b.spiegel+b.ort[0]+huefte*oben; k.p[3*i+1]=aus[1]+hub*oben; k.p[3*i+2]=aus[2]-1.885+b.ort[1]+R;
  }
  /* Kopf haengt am Nacken */
  leib(NACKEN[0],NACKEN[1],NACKEN[2],196,205);
  const nx=aus[0],ny=aus[1]+.008*g*Math.sin(2*f+.9),nz=aus[2];
  const gi=Z.gier-.05*g*Math.sin(f+.6), ni=Z.nick+.035*g*Math.sin(2*f+.4)+.19*Z.ruck+.01*atem, ne=-roll*.5+Z.gier*.12;
  const cg=Math.cos(gi),sg=Math.sin(gi),cn=Math.cos(ni),sn=Math.sin(ni),ce=Math.cos(ne),se=Math.sin(ne);
  const hechel=(.5+.5*Math.sin(Z.t*2*Math.PI*3.1))*.16*(1-Z.maul);
  for (const k of [kopf,kiefer]) for (let i=0;i<k.n;i++) {
    const cx=k.c[2*i], cy=k.c[2*i+1];
    let x=k.r[3*i]-NACKEN[0], y=k.r[3*i+1]-NACKEN[1], z=k.r[3*i+2]-NACKEN[2];
    if (k===kopf) {
      const wl=weich(140,106,cx)*weich(232,212,cy), wr=weich(243,266,cx)*weich(236,214,cy), w=wl+wr;
      y-=Z.ohr*.042*w; x+=Z.ohr*.012*(wr-wl); z+=Z.hebt*.02*w;
      const bk=weich(268,315,cy); y-=Z.maul*.004*bk;
    } else {
      const w=weich(315,327,cy), auf=Z.maul+hechel;
      y+=auf*.021*w; z+=auf*.012*w; x=(x-.013)*(1+.10*Z.maul*w)+.013;
    }
    const y1=y*cn+z*sn, z1=z*cn-y*sn;               /* nicken */
    const x2=x*cg-z1*sg, z2=z1*cg+x*sg;             /* drehen */
    k.p[3*i]=nx+x2*ce-y1*se; k.p[3*i+1]=ny+y1*ce+x2*se; k.p[3*i+2]=nz+z2+R;
  }
  for (const k of alle) { gl.bindBuffer(gl.ARRAY_BUFFER,k.bp); gl.bufferSubData(gl.ARRAY_BUFFER,0,k.p); }
  return R;
}
const alle=[hintenL,hintenR,koerperL,koerperR,kiefer,kopf];

/* ---------- Schattierer ---------- */
const prog=(v,f)=>{ const p=gl.createProgram();
  for (const [a,q] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]) { const s=gl.createShader(a); gl.shaderSource(s,"#version 300 es\nprecision highp float;\n"+q); gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p,s); }
  gl.bindAttribLocation(p,0,"p"); gl.bindAttribLocation(p,1,"t"); gl.linkProgram(p);
  const u={}; for (let i=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)-1;i>=0;i--) { const n=gl.getActiveUniform(p,i).name; u[n]=gl.getUniformLocation(p,n); }
  return {p,u}; };
const KAM=`uniform vec4 sicht; uniform vec4 flucht; uniform vec2 kam; const float ZF=1.9;
  vec2 bild(vec3 q){ return flucht.xy+flucht.z*((q.xy-kam)/q.z+kam/ZF); }
  vec4 lage(vec3 q){ vec2 b=(bild(q)-sicht.xy)*sicht.zw; return vec4(b.x,-b.y,0.,1.); }`;
const pRaum=prog(`in vec2 p; out vec2 b; uniform vec4 sicht; void main(){ b=sicht.xy+vec2(p.x,-p.y)/sicht.zw; gl_Position=vec4(p,0.,1.); }`,
 `in vec2 b; out vec4 o; uniform vec4 flucht; uniform vec2 kam; uniform vec4 kasten; uniform vec2 mass; uniform vec4 logo; uniform float hell; uniform sampler2D raum,schrift;
  void main(){
    vec2 d=(b-flucht.xy)/flucht.z-kam/1.9; float z=kasten.w;
    z=min(z,d.x>0.?(kasten.y-kam.x)/max(d.x,1e-5):(kasten.x-kam.x)/min(d.x,-1e-5));
    z=min(z,d.y>0.?(${H}-kam.y)/max(d.y,1e-5):(kasten.z-kam.y)/min(d.y,-1e-5));
    vec2 q=flucht.xy+flucht.z*(kam+d*z)/z; vec3 c=texture(raum,q/mass).rgb;
    vec2 l=(flucht.xy+flucht.z*(kam+d*4.2)/4.2-logo.xy)/logo.zw;
    if(all(greaterThan(l,vec2(0)))&&all(lessThan(l,vec2(1)))) c=mix(c,vec3(1),texture(schrift,l).r);
    o=vec4(c*hell,1.); }`);
const pHund=prog(`in vec3 p; in vec2 t; out vec2 uv; out float hoehe; uniform float spiegel; ${KAM}
  void main(){ vec3 q=p; if(spiegel>0.) q.y=2.*${H}-q.y; uv=t; hoehe=.9-p.y; gl_Position=lage(q); }`,
 `in vec2 uv; in float hoehe; uniform float spiegel,kante; out vec4 o; uniform sampler2D bild; uniform vec4 ton; uniform float lid; uniform float ferne;
  void main(){ vec4 c=texture(bild,uv);
    if(lid>0.){ vec2 k=uv*vec2(190.,180.)+vec2(90.,150.);
      for(int i=0;i<2;i++){ vec2 e=(k-(i==0?vec2(175.5,240.5):vec2(220.,240.5)))/vec2(12.5,9.5);
        float zu=smoothstep(1.,.6,dot(e,e))*smoothstep(.12,-.12,e.y-(-1.+2.1*lid));
        c=mix(c,texture(bild,uv-vec2(0.,(13.+e.y*3.)/180.)),zu); } }
    float f=exp(-ferne*.62);
    vec3 n=c.rgb*mix(vec3(.10,.15,.24),vec3(1),f);
    float a=ton.a; if(spiegel>0.) a*=1.-smoothstep(.0,.30,hoehe); if(kante>0.) a*=smoothstep(kante,kante+.10,uv.y);
    o=vec4(n*ton.rgb,c.a)*a; }`);
const pSchatten=prog(`in vec2 p; out vec2 e; uniform vec4 fleck; ${KAM} void main(){ e=p; gl_Position=lage(vec3(fleck.x+p.x*fleck.z,${H},fleck.y+p.y*fleck.w)); }`,
 `in vec2 e; out vec4 o; uniform float st; void main(){ float r=1.-min(1.,length(e)); o=vec4(0.,0.,0.,st*r*r*(3.-2.*r)); }`);
const vaFlaeche=gl.createVertexArray(); gl.bindVertexArray(vaFlaeche);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);

/* ---------- Bilder ---------- */
const lade = async (datei,alpha) => {
  const i=new Image(); i.src=ORT+datei; await i.decode();
  const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!!alpha);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,i);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,alpha?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return t;
};
const hochkant = matchMedia("(max-width:768px)");
let raum=null, bereit=false, sicht=[0,0,1,1];
const geladen={};
async function waehleRaum() {
  const n=hochkant.matches?"hoch":"quer";
  if (!geladen[n]) geladen[n]=Promise.all([lade("raum-"+n+".jpg"),lade("logo-"+n+".webp")]);
  const [a,b]=await geladen[n]; raum={...RAUM[n],bild:a,schrift:b}; groesse();
}
function groesse() {
  if (!raum) return;
  const d=Math.min(devicePixelRatio||1,2), w=hero.clientWidth, h=hero.clientHeight;
  canvas.width=Math.round(w*d); canvas.height=Math.round(h*d);
  const m=Math.max(w/raum.w,h/raum.h)*1.012;                 /* wie background-size:cover */
  sicht=[raum.w/2,raum.h/2,2*m/w,2*m/h];
}

/* ---------- Zeichnen ---------- */
function male() {
  const R=forme(), fl=[raum.vx,raum.vy,F*raum.s,0], kam=[Z.kamX,Z.kamY];
  gl.viewport(0,0,canvas.width,canvas.height);
  const nimm=P=>{ gl.useProgram(P.p); gl.uniform4fv(P.u.sicht,sicht); gl.uniform4fv(P.u.flucht,fl); gl.uniform2fv(P.u.kam,kam); };
  gl.disable(gl.BLEND); nimm(pRaum); gl.bindVertexArray(vaFlaeche);
  gl.uniform4f(pRaum.u.kasten,raum.xl,raum.xr,raum.yo,raum.zf); gl.uniform2f(pRaum.u.mass,raum.w,raum.h); gl.uniform4fv(pRaum.u.logo,raum.logo); gl.uniform1f(pRaum.u.hell,Z.hell);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,raum.schrift); gl.uniform1i(pRaum.u.schrift,1);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,raum.bild); gl.uniform1i(pRaum.u.raum,0);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);

  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const netz=(k,r,g,b,a)=>{ gl.bindTexture(gl.TEXTURE_2D,k.tex.t); gl.uniform4f(pHund.u.ton,r*Z.hell,g*Z.hell,b*Z.hell,a); gl.bindVertexArray(k.va); gl.drawElements(gl.TRIANGLES,k.m,gl.UNSIGNED_SHORT,0); };
  nimm(pHund); gl.uniform1i(pHund.u.bild,0); gl.uniform1f(pHund.u.ferne,R); gl.uniform1f(pHund.u.lid,0);
  gl.uniform1f(pHund.u.spiegel,1); netz(koerperL,.8,.9,1,.22); netz(koerperR,.8,.9,1,.22);
  gl.uniform1f(pHund.u.spiegel,0);

  nimm(pSchatten); gl.bindVertexArray(vaFlaeche);
  const fleck=(x,z,rx,rz,s)=>{ gl.uniform4f(pSchatten.u.fleck,x,z+R,rx,rz); gl.uniform1f(pSchatten.u.st,s); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); };
  fleck(-.03,2.2,.30,.62,.75);
  for (const b of [HL,HR]) fleck(b.ort[0],b.ort[1]+b.tz,.085,.09,.8*(1-b.ty*4.5));
  for (const b of [VL,VR]) fleck(b.P[0],b.P[2]+b.tz-.005,.085,.085,.9*(1-b.ty*4.5));

  nimm(pHund); gl.uniform1f(pHund.u.ferne,R);
  gl.uniform1f(pHund.u.kante,.637); netz(hintenL,.46,.41,.38,1); netz(hintenR,.46,.41,.38,1); gl.uniform1f(pHund.u.kante,0);
  netz(koerperL,1,1,1,1); netz(koerperR,1,1,1,1); netz(kiefer,1,1,1,1);
  const bl=Z.blink<0?1:(Z.t-Z.blink)/.17; gl.uniform1f(pHund.u.lid,bl<1?.62*Math.sin(Math.PI*bl):0);
  netz(kopf,1,1,1,1);
}

/* ---------- Ton ----------
   Browser geben Ton erst nach einer Beruehrung frei. Bis dahin bellt er stumm. */
let ac=null, proben=null;
function tonFrei() {
  if (!ac) { const A=window.AudioContext||window.webkitAudioContext; if (!A) return;
    ac=new A();
    proben=Promise.all(["wuff1.mp3","wuff2.mp3"].map(d=>fetch(ORT+d).then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)))).catch(()=>null);
    /* Hall: ein langer Raum mit harten Waenden */
    const n=ac.sampleRate*1.3|0, ir=ac.createBuffer(2,n,ac.sampleRate);
    for (let c=0;c<2;c++) { const d=ir.getChannelData(c); let v=0; for (let i=0;i<n;i++) { v+=.35*((Math.random()*2-1)-v); d[i]=v*Math.exp(-5.2*i/n)*(i<900?0:1); } }
    const hall=ac.createConvolver(); hall.buffer=ir; const g=ac.createGain(); g.gain.value=.5; hall.connect(g).connect(ac.destination); ac.hall=hall; }
  if (ac.state!=="running") ac.resume();
}
async function ton(nr) {
  if (!ac||ac.state==="closed") return; const p=await proben; if (!p) return;
  const q=ac.createBufferSource(); q.buffer=p[nr%2]; q.playbackRate.value=.94+Math.random()*.08;
  const g=ac.createGain(); g.gain.value=.8; q.connect(g); g.connect(ac.destination); g.connect(ac.hall); q.start();
}
function belle(anzahl=2,warte=0) { if (Z.bell.length>3) return; for (let i=0;i<anzahl;i++) Z.bell.push({start:Z.t+warte+i*.46,nr:i}); Z.wedel=1; }
function laufe() { Z.phi=0; Z.laeuft=true; Z.hell=0; Z.bell=[]; Z.wedel=0; }

/* ---------- Bedienung ---------- */
const zeiger={x:0,y:0,bis:0};
const stelle=e=>{ const r=canvas.getBoundingClientRect(); return [(e.clientX-r.left)/r.width*2-1,(e.clientY-r.top)/r.height*2-1]; };
const kopfstelle=()=>{ const q=kopf.p, i=3*(18*39+19), k=F*raum.s; return [(raum.vx+k*q[i]/q[i+2]-sicht[0])*sicht[2],(raum.vy+k*q[i+1]/q[i+2]-sicht[1])*sicht[3],k*.3/q[i+2]]; };
addEventListener("pointermove",e=>{ if (!bereit) return; const [x,y]=stelle(e),[kx,ky]=kopfstelle();
  zeiger.x=klemm(x,-1,1); zeiger.y=klemm(y,-1,1); zeiger.bis=Z.t+(e.pointerType==="mouse"?6:2);
  Z.zielG=klemm((x-kx)*.22,-.15,.15); Z.zielN=klemm((ky-y)*.16,-.10,.13); },{passive:true});
hero.addEventListener("click",e=>{ if (!bereit||e.target.closest("a,button")) return; tonFrei();
  const [x,y]=stelle(e),[kx,ky,r]=kopfstelle(); if (Math.abs(x-kx)<r*sicht[2]&&y>ky-r*sicht[3]*1.3&&y<ky+r*sicht[3]*1.7) belle(2); });
const leiste=document.createElement("div"); leiste.className="hund-knoepfe";
for (const [text,tu] of [["Bellen",()=>belle(2)],["Nochmal laufen",laufe]]) { const b=document.createElement("button"); b.type="button"; b.textContent=text; b.onclick=()=>{ tonFrei(); tu(); }; leiste.append(b); }

/* ---------- Schleife ---------- */
let letzte=0;
function bildlauf(jetzt) {
  if (!window.hundTest) { const dt=Math.min(.05,(jetzt-letzte)/1000||.016); letzte=jetzt;
    if (Z.t>zeiger.bis) { zeiger.x*=.96; zeiger.y*=.96; Z.zielG=.10*Math.sin(Z.t*.5)*Math.sin(Z.t*.23); Z.zielN=0; }
    schritt(dt); male(); }
  requestAnimationFrame(bildlauf);
}
canvas.addEventListener("webglcontextlost",()=>{ canvas.remove(); leiste.remove(); zurueckZumFoto(); });
Promise.all([waehleRaum(),...Object.values(T).map(async t=>{ t.t=await lade(t.datei,true); })]).then(()=>{
  bereit=true; hero.append(leiste); addEventListener("resize",groesse); hochkant.addEventListener("change",waehleRaum);
  window.hund={Z,schritt,male,belle,laufe,groesse}; requestAnimationFrame(bildlauf);
}).catch(f=>{ console.error("Hund:",f); canvas.remove(); zurueckZumFoto(); });
})();
