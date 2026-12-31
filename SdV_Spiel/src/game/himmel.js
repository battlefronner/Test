// Himmel aus Panoramen (assets/sky, CC0), Umgebungslicht daraus und Nachbearbeitung (Umgebungsverschattung, Ueberstrahlen, Farbstimmung).
import { tex } from './material.js';
const THREE = window.THREE;

export function makeHimmel(scene) {
  const t = (n) => { const x = tex('sky/' + n + '.jpg', true); x.wrapT = THREE.ClampToEdgeWrapping; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; return x; };
  const u = { tA: { value: t('tag') }, tB: { value: t('regen') }, mixB: { value: 0 }, hell: { value: 1 }, farbe: { value: new THREE.Color(1, 1, 1) }, horizont: { value: new THREE.Color(0.4, 0.4, 0.4) }, nacht: { value: 0 }, sonne: { value: new THREE.Vector3(0, 1, 0) }, sonneK: { value: 1 }, dreh: { value: 0 }, boden: { value: 0 }, dunst: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tA,tB; uniform float mixB,hell,nacht,sonneK,dreh,boden,dunst; uniform vec3 farbe,horizont,sonne; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){ vec3 d=normalize(vP); float el=asin(clamp(d.y,-1.0,1.0))/1.5708; vec2 uv=vec2(fract(atan(d.z,d.x)/6.28318+0.5+dreh), clamp(0.0588+el*0.9412,0.004,0.996));
        vec4 a=texture2DLodEXT0(tA,uv), b=texture2DLodEXT0(tB,uv); vec3 c=mix(a.rgb,b.rgb,mixB); c=pow(c,vec3(1.12))*1.12*farbe*hell; // Wolken behalten Zeichnung
       
        vec3 q=floor(d*380.0); c += vec3(0.8,0.85,1.0)*step(0.9982,h(q))*nacht*smoothstep(0.05,0.35,d.y)*0.6*(1.0-smoothstep(0.02,0.2,dot(c,vec3(0.33))));
        float s=max(0.0,dot(d,normalize(sonne))); c += farbe*sonneK*(pow(s,3500.0)*9.0 + pow(s,60.0)*0.16 + pow(s,6.0)*0.10);
        c = mix(horizont*(1.0+farbe*sonneK*pow(s,8.0)*0.9), c, smoothstep(-0.02+0.10*dunst,0.24+0.66*dunst,d.y)); /* im Dunst reicht die Horizontfarbe ueber die Berge, sonst stehen sie heller als der Himmel */ if (d.y<0.0) c = mix(horizont, horizont*0.32, boden*smoothstep(0.0,-0.25,d.y));
        gl_FragColor=vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`.replace(/texture2DLodEXT0/g, 'texture2D') });
  const m = new THREE.Mesh(new THREE.SphereGeometry(2600, 40, 20), mat); m.renderOrder = -10; m.frustumCulled = false; scene.add(m);
  m.userData.tex = { tag: t('tag'), regen: t('regen'), abend: t('abend'), nacht: t('nacht'), klar: t('klar') };
  return m;
}
/** Umgebungslicht: Himmel in kleine Wuerfelkarte, vorgefiltert; wird nur bei geaendertem Licht neu gebaut */
export class Umgebung {
  constructor(renderer, himmel) { this.r = renderer; this.p = new THREE.PMREMGenerator(renderer); this.s = new THREE.Scene(); this.k = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), himmel.material); this.s.add(this.k); this.rt = null; this.key = null; }
  update(scene, key, t, geladen, unten) { if (unten) { if (!this.schwarz) this.schwarz = this.p.fromScene(new THREE.Scene(), 0, 0.1, 100); scene.environment = this.schwarz.texture; this.key = key; return; } if (key === this.key && geladen === this.g) return; if (this.t && t - this.t < 2 && this.key !== null) return; this.t = t; this.key = key; this.g = geladen; const u = this.k.material.uniforms, sk = u.sonneK.value; u.sonneK.value = sk * 0.15; u.boden.value = 1; const alt = this.rt; this.rt = this.p.fromScene(this.s, 0.02, 0.1, 100); u.sonneK.value = sk; u.boden.value = 0; scene.environment = this.rt.texture; if (alt) alt.dispose(); }
}

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
const NULL = new THREE.Vector3(0, 1, 0);
export class Nachbild {
  constructor(renderer) {
    this.sonne = new THREE.Vector3(0, 1, 0); this.licht = null; this.kontakt = false; this.nass = -1; /* von licht() gesetzt */ this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.sc = new THREE.Scene(); this.sc.add(this.quad); this.quad.frustumCulled = false; this.w = 0; this.stufe = 'mid';
    const M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.hell = M(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c=vec3(0.0); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.0:1.0, mod(float(i),2.0)<1.0?-1.0:1.0); c+=min(texture2D(t,vUv+o*px).rgb,vec3(12.0)); } c*=0.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(0.9,2.2,l),1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.weich = M(`uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb*0.227; c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*0.316; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*0.0703; gl_FragColor=vec4(c,1.0); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.ao = M(`uniform sampler2D tD; uniform mat4 inv, proj; uniform vec2 px; uniform vec3 sv; varying vec2 vUv;
      vec3 P(vec2 uv){ uv=(floor(uv/px+0.02)+0.5)*px; /* Bildpunktmitte: sonst passen Tiefe und Ort nicht zusammen, Rundungen bekommen Streifen */ float z=texture2D(tD,uv).x; vec4 p=inv*vec4(vec3(uv,z)*2.0-1.0,1.0); return p.xyz/p.w; }
      void main(){ vec3 p=P(vUv); if(-p.z>90.0){ gl_FragColor=vec4(1.0); return; } vec3 a=P(vUv+vec2(px.x,0.0)),a2=P(vUv-vec2(px.x,0.0)),b=P(vUv+vec2(0.0,px.y)),b2=P(vUv-vec2(0.0,px.y));
        vec3 dx=abs(a.z-p.z)<abs(a2.z-p.z)?a-p:p-a2, dy=abs(b.z-p.z)<abs(b2.z-p.z)?b-p:p-b2; vec3 n=normalize(cross(dx,dy));
        float rnd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*6.2832, o=0.0; float R=0.9; float rs=min(0.12, R*proj[1][1]/-p.z*0.5);
        for(int i=0;i<10;i++){ float t=(float(i)+0.5)/10.0, an=rnd+float(i)*2.4; vec2 uv=vUv+vec2(cos(an)*proj[0][0]/proj[1][1],sin(an))*rs*t; vec3 v=P(uv)-p; float l=length(v); o+=max(0.0,dot(n,v)/(l+1e-4)-0.12)*(1.0-smoothstep(R*0.5,R*1.6,l)); }
        // Kontaktschatten: kurzer Strahl zur Sonne, erdet Fuesse, Halme und Steine unterhalb der Aufloesung der Schattenkarte
        float k=1.0, weit=-p.z; if(dot(sv,sv)>0.5&&weit<45.0&&dot(n,sv)>0.05){ float L=0.10+weit*0.022; for(int i=0;i<8;i++){ vec3 q=p+n*0.012*(1.0+weit*0.15)+sv*L*(float(i)+fract(rnd*0.7+0.3))/8.0; vec4 c=proj*vec4(q,1.0); vec2 uv=c.xy/c.w*0.5+0.5; if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) break; float dz=P(uv).z-q.z; if(dz>0.004*(1.0+weit*0.4)&&dz<0.12+weit*0.02){ k=0.0; break; } } k=mix(1.0,k,smoothstep(0.08,0.38,dot(n,sv))*(1.0-smoothstep(25.0,45.0,weit))); /* streifendes Licht: der Strahl traefe sonst die eigene Flaeche */ }
        gl_FragColor=vec4(clamp(1.0-o*0.19,0.0,1.0),k,0.0,1.0); }`, { tD: { value: null }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, sv: { value: new THREE.Vector3() } });
    // Spiegelung im Bildraum: Pfuetzen (Alphakanal) und regennasse, ebene Flaechen. rgb = Spiegelbild, a = Staerke
    this.spiegel = M(`uniform sampler2D tD, t; uniform mat4 inv, proj, welt; uniform vec2 px; uniform vec3 hF, oben; uniform float nass, schritte; varying vec2 vUv;
      vec3 P(vec2 uv){ uv=(floor(uv/px+0.02)+0.5)*px; vec4 p=inv*vec4(vec3(uv,texture2D(tD,uv).x)*2.0-1.0,1.0); return p.xyz/p.w; }
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ gl_FragColor=vec4(0.0); vec3 p=P(vUv); if(-p.z>70.0) return; float m=1.0-texture2D(t,vUv).a; if(m<0.02&&nass<0.02) return;
        vec3 a=P(vUv+vec2(px.x,0.0)),a2=P(vUv-vec2(px.x,0.0)),b=P(vUv+vec2(0.0,px.y)),b2=P(vUv-vec2(0.0,px.y)); vec3 dx=abs(a.z-p.z)<abs(a2.z-p.z)?a-p:p-a2, dy=abs(b.z-p.z)<abs(b2.z-p.z)?b-p:p-b2; vec3 n=normalize(cross(dx,dy)); float eben=smoothstep(0.93,0.985,dot(n,oben));
        vec2 w=(welt*vec4(p,1.0)).xz; float fl=smoothstep(0.35,0.75,n2(w*0.55)*0.6+n2(w*2.3)*0.4), glatt=smoothstep(0.3,0.8,m); m=max(m,nass*(0.30+0.60*fl))*eben; if(m<0.02) return;
        vec2 q=vec2(n2(w*7.0)-0.5,n2(w*7.0+31.0)-0.5)*mix(0.02+0.04*(1.0-fl),0.004,glatt); n=normalize(n+(vec4(q.x,0.0,q.y,0.0)*welt).xyz); vec3 v=normalize(p), r=reflect(v,n); if(r.z>0.4) return;
        float fr=0.05+0.95*pow(1.0-clamp(-dot(v,n),0.0,1.0),4.0), rnd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); vec3 c=hF; float tv=0.0; bool ja=false; vec2 uv=vUv;
        for(int i=0;i<40;i++){ if(float(i)>=schritte) break; float s=(float(i)+0.4+rnd*0.6)/schritte, t1=0.08+s*s*45.0; vec3 k=p+r*t1; vec4 e=proj*vec4(k,1.0); uv=e.xy/e.w*0.5+0.5; if(k.z>-0.1||uv.x<0.0||uv.x>1.0||uv.y>1.0||uv.y<0.0) break; float d=P(uv).z-k.z; if(d>0.0&&d<0.4+(t1-tv)*1.3){ float lo=tv, hi=t1; for(int j=0;j<5;j++){ float mi=(lo+hi)*0.5; vec3 g=p+r*mi; vec4 e2=proj*vec4(g,1.0); uv=e2.xy/e2.w*0.5+0.5; if(P(uv).z>g.z) hi=mi; else lo=mi; } ja=true; break; } tv=t1; }
        if(ja){ vec2 rd=smoothstep(vec2(0.0),vec2(0.08),uv)*smoothstep(vec2(0.0),vec2(0.08),1.0-uv); c=mix(hF,min(texture2D(t,uv).rgb,vec3(6.0)),rd.x*rd.y); }
        gl_FragColor=vec4(c,clamp(m*fr*1.15,0.0,0.85)*smoothstep(70.0,45.0,-p.z)); }`, { tD: { value: null }, t: { value: null }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, welt: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, hF: { value: new THREE.Color(0, 0, 0) }, oben: { value: new THREE.Vector3() }, nass: { value: 0 }, schritte: { value: 16 } });
    // Raeumlicher Dunst: Hoehennebel, Streulicht zur Sonne hin und Lichtbahnen aus der Schattenkarte. rgb = Streulicht, a = Durchlass
    this.dunst = M(`#include <packing>
      uniform sampler2D tD, tS; uniform mat4 inv, welt, sM; uniform vec3 sonne, sF, hF; uniform vec4 maß; uniform float schritte; varying vec2 vUv; // maß: Dichte, Bodenhoehe, Schichthoehe, Schatten vorhanden
      float frei(vec3 w){ vec4 q=sM*vec4(w,1.0); vec3 c=q.xyz/q.w; if(maß.w<0.5||c.x<0.0||c.y<0.0||c.x>1.0||c.y>1.0||c.z>1.0) return 1.0; return step(c.z-0.0015,unpackRGBAToDepth(texture2D(tS,c.xy))); }
      void main(){ float z=texture2D(tD,vUv).x; vec4 p=inv*vec4(vec3(vUv,z)*2.0-1.0,1.0); vec3 o=welt[3].xyz, w=(welt*vec4(p.xyz/p.w,1.0)).xyz-o; float L=length(w); vec3 d=w/L; if(z>0.99999) L=1600.0; L=min(L,1600.0);
        float k=max(1e-4,abs(d.y))*sign(d.y+1e-6)/maß.z, a=maß.x*exp(-max(-6.0,o.y-maß.y)/maß.z), tief=a*(1.0-exp(clamp(-k*L,-60.0,12.0)))/k, T=exp(-min(tief,12.0));
        float mu=dot(d,sonne), ph=0.10+0.90*pow(max(0.0,mu*0.5+0.5),9.0)+0.7*pow(max(0.0,mu),40.0);
        float nah=min(L,80.0), rnd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))), sicht=0.0, sum=1e-5; for(int i=0;i<20;i++){ if(float(i)>=schritte) break; float t=(float(i)+rnd)/schritte; t=t*t*nah; vec3 q=o+d*t; float g=exp(-max(-6.0,q.y-maß.y)/maß.z)*sqrt(t/nah+0.02); sicht+=g*frei(q); sum+=g; } sicht/=sum;
        float tn=a*(1.0-exp(clamp(-k*nah,-60.0,12.0)))/k, fern=max(0.0,exp(-tn)-T), vorn=1.0-exp(-tn*3.2); // nahe Lichtbahnen etwas betont
        gl_FragColor=vec4(hF*(1.0-T)+sF*ph*(vorn*sicht+fern),T); }`.replace(/maß/g, 'mass'), { tD: { value: null }, tS: { value: null }, inv: { value: new THREE.Matrix4() }, welt: { value: new THREE.Matrix4() }, sM: { value: new THREE.Matrix4() }, sonne: { value: new THREE.Vector3(0, 1, 0) }, sF: { value: new THREE.Color(0, 0, 0) }, hF: { value: new THREE.Color(0, 0, 0) }, mass: { value: new THREE.Vector4(0, 0, 12, 0) }, schritte: { value: 8 } });
    // Auge: mittlere Helligkeit des fertigen Bildes (mit Dunst) auf einem einzigen Bildpunkt, traege nachgefuehrt. r = Faktor fuer die Belichtung
    this.mess = M(`uniform sampler2D t,tN,tV; uniform float mitDunst,bel,zug; varying vec2 vUv;
      void main(){ float s=0.0,g=0.0; for(int x=0;x<12;x++) for(int y=0;y<8;y++){ vec2 u=(vec2(float(x),float(y))+0.5)/vec2(12.0,8.0); vec3 c=texture2D(t,u).rgb; if(mitDunst>0.5){ vec4 n=texture2D(tN,u); c=c*n.a+n.rgb; } c=min(max(c,vec3(0.0)),vec3(30.0)); vec2 q=u-0.5; float w=1.0-dot(q,q)*1.2; s+=w*log(0.02+dot(c,vec3(0.2126,0.7152,0.0722))*bel); g+=w; }
        float ist=exp(s/g)-0.02, ziel=clamp(pow(0.20/max(ist,0.01),0.72),0.30,1.15), v=texture2D(tV,vec2(0.5)).r; if(!(v>0.05&&v<4.0)) v=ziel; gl_FragColor=vec4(mix(v,ziel,zug),0.0,0.0,1.0); }`, { t: { value: null }, tN: { value: null }, tV: { value: null }, mitDunst: { value: 0 }, bel: { value: 1 }, zug: { value: 1 } });
    { const o = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }; this.auge = [new THREE.WebGLRenderTarget(1, 1, o), new THREE.WebGLRenderTarget(1, 1, o)]; this.messZeit = -1; }
    this.end = M(`uniform sampler2D t,tB1,tB2,tB3,tA,tN,tD,tR; uniform float mitSpiegel, knapp; uniform vec2 nf; uniform float mitDunst; uniform float bloom,mitAO,zeit,bel,sat,rausch,mitMess; uniform sampler2D tM; uniform vec3 schatten,licht,strahl; uniform vec2 px; varying vec2 vUv;
      vec3 aces(vec3 x){ const mat3 A=mat3(0.59719,0.076,0.0284,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777),B=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602); x=A*x; x=(x*(x+0.0245786)-0.000090537)/(x*(0.983729*x+0.4329510)+0.238081); return clamp(B*x,0.0,1.0); }
      void main(){ vec3 c=texture2D(t,vUv).rgb;
        // leichte Nachschaerfung
        vec3 n=(texture2D(t,vUv+vec2(px.x,0.0)).rgb+texture2D(t,vUv-vec2(px.x,0.0)).rgb+texture2D(t,vUv+vec2(0.0,px.y)).rgb+texture2D(t,vUv-vec2(0.0,px.y)).rgb)*0.25; c=max(vec3(0.0),c+(min(c,vec3(2.0))-min(n,vec3(2.0)))*0.28);
        if(mitAO>0.5){ float a=0.0, k=0.0, g=0.0; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ if(knapp>0.5&&x*y!=0) continue; g+=1.0; vec2 q=texture2D(tA,vUv+vec2(float(x),float(y))*px*2.0).rg; a+=q.r; k+=q.g; } c*=mix(1.0,a/g,0.92)*mix(1.0,k/g,0.5); }
        if(mitSpiegel>0.5){ vec4 S=vec4(0.0); float g=0.0; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ if(knapp>0.5&&x*y!=0) continue; g+=1.0; vec4 q=texture2D(tR,vUv+vec2(float(x),float(y))*px*1.5); S+=vec4(q.rgb*q.a,q.a); } S/=g; c=c*(1.0-S.a)+S.rgb; }
        if(mitDunst>0.5){ float z0=nf.x*nf.y/(nf.y-texture2D(tD,vUv).x*(nf.y-nf.x)), wS=1e-4; vec4 S=vec4(0.0); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ if(knapp>0.5&&x*y!=0) continue; vec2 u=vUv+vec2(float(x),float(y))*px*2.0; float z=nf.x*nf.y/(nf.y-texture2D(tD,u).x*(nf.y-nf.x)), w=1.0/(0.02+abs(z-z0)/z0); S+=texture2D(tN,u)*w; wS+=w; } S/=wS; c=c*S.a+S.rgb; }
        c+=(texture2D(tB1,vUv).rgb*0.5+texture2D(tB2,vUv).rgb*0.32+texture2D(tB3,vUv).rgb*0.24)*bloom;
        if(strahl.z>0.01){ vec2 d=(strahl.xy-vUv)*0.9/14.0, u=vUv+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); float s=0.0,g=1.0; for(int i=0;i<14;i++){ s+=dot(texture2D(tB1,clamp(u,0.0,1.0)).rgb,vec3(0.33))*g; g*=0.93; u+=d; } c+=vec3(1.0,0.84,0.62)*min(s,8.0)*0.055*strahl.z; }
        if(mitMess>0.5) c*=texture2D(tM,vec2(0.5)).r;
        c=aces(min(max(c,vec3(0.0)),vec3(60.0))*bel);
        float l=dot(c,vec3(0.2126,0.7152,0.0722)); c=mix(vec3(l),c,sat); c*=mix(schatten,licht,smoothstep(0.0,0.65,l)); c=mix(c,c*c*(3.0-2.0*c),0.42);
        vec2 q=vUv-0.5; c*=1.0-dot(q,q)*0.42; c=mix(c*12.92,1.055*pow(max(c,vec3(0.0)),vec3(0.41667))-0.055,step(0.0031308,c));
        c+=(fract(sin(dot(gl_FragCoord.xy+zeit*61.0,vec2(12.9898,78.233)))*43758.5453)-0.5)*rausch; gl_FragColor=vec4(c,1.0); }`,
      { t: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, tA: { value: null }, tN: { value: null }, tD: { value: null }, nf: { value: new THREE.Vector2(0.1, 1000) }, mitDunst: { value: 0 }, tR: { value: null }, mitSpiegel: { value: 0 }, knapp: { value: 0 }, bloom: { value: 0.32 }, tM: { value: null }, mitMess: { value: 0 }, mitAO: { value: 0 }, zeit: { value: 0 }, bel: { value: 1 }, sat: { value: 0.86 }, rausch: { value: 0.014 }, schatten: { value: new THREE.Color(0.88, 0.97, 1.10) }, licht: { value: new THREE.Color(1.06, 1.0, 0.92) }, px: { value: new THREE.Vector2() }, strahl: { value: new THREE.Vector3() } });
  }
  groesse(w, h, stufe) {
    if (w === this.w && h === this.h && stufe === this.stufe && this.rt) return; this.w = w; this.h = h; this.stufe = stufe; for (const r of [this.rt, this.aoRT, this.dRT, this.sRT, ...(this.b || [])]) if (r) { if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); }
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples: stufe === 'high' || stufe === 'ultra' ? 4 : 2 });
    { const fein = stufe === 'ultra', a = fein ? 0 : 1; this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type); this.rt.depthTexture.format = THREE.DepthStencilFormat; this.rt.stencilBuffer = true; this.aoRT = new THREE.WebGLRenderTarget(w >> a, h >> a, { depthBuffer: false }); this.dRT = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { ...o, depthBuffer: false }); this.dunst.uniforms.schritte.value = fein ? 20 : stufe === 'high' ? 14 : 8; this.sRT = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { ...o, depthBuffer: false }); this.spiegel.uniforms.schritte.value = fein ? 40 : stufe === 'high' ? 26 : 14; this.end.uniforms.knapp.value = fein || stufe === 'high' ? 0 : 1; }
    this.b = []; for (const k of [4, 8, 16]) for (let i = 0; i < 2; i++) this.b.push(new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w / k)), Math.max(1, Math.floor(h / k)), { ...o, depthBuffer: false }));
  }
  pass(m, ziel) { this.quad.material = m; this.r.setRenderTarget(ziel); this.r.render(this.sc, this.cam); }
  render(scene, cam, zeit) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, cam); const info = { calls: r.info.render.calls, triangles: r.info.render.triangles }, sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    let src = this.rt.texture, W = this.w, H = this.h; for (let i = 0; i < 3; i++) { const [a, b] = [this.b[i * 2], this.b[i * 2 + 1]]; if (i === 0) { this.hell.uniforms.t.value = src; this.hell.uniforms.px.value.set(1 / W, 1 / H); this.pass(this.hell, a); } else { this.weich.uniforms.t.value = src; this.weich.uniforms.d.value.set(0, 0); this.pass(this.weich, a); } for (let k = 0; k < 2; k++) { this.weich.uniforms.t.value = a.texture; this.weich.uniforms.d.value.set((1 + k) / a.width, 0); this.pass(this.weich, b); this.weich.uniforms.t.value = b.texture; this.weich.uniforms.d.value.set(0, (1 + k) / a.height); this.pass(this.weich, a); } src = a.texture; }
    const e = this.end.uniforms; if (this.aoRT) { const u = this.ao.uniforms; u.tD.value = this.rt.depthTexture; u.inv.value.copy(cam.projectionMatrixInverse); u.proj.value.copy(cam.projectionMatrix); u.px.value.set(1 / W, 1 / H); u.sv.value.copy(this.kontakt ? this.sonne : NULL).transformDirection(cam.matrixWorldInverse); if (!this.kontakt) u.sv.value.set(0, 0, 0); this.pass(this.ao, this.aoRT); e.tA.value = this.aoRT.texture; }
    e.mitSpiegel.value = this.nass >= 0 ? 1 : 0; if (this.nass >= 0) { const u = this.spiegel.uniforms; u.tD.value = this.rt.depthTexture; u.t.value = this.rt.texture; u.inv.value.copy(cam.projectionMatrixInverse); u.proj.value.copy(cam.projectionMatrix); u.welt.value.copy(cam.matrixWorld); u.px.value.set(1 / W, 1 / H); u.oben.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); u.nass.value = this.nass; u.hF.value.copy(this.dunst.uniforms.hF.value); this.pass(this.spiegel, this.sRT); e.tR.value = this.sRT.texture; }
    { const u = this.dunst.uniforms, L = this.licht, an = u.mass.value.x > 0; e.mitDunst.value = an ? 1 : 0; if (an) { u.tD.value = e.tD.value = this.rt.depthTexture; u.inv.value.copy(cam.projectionMatrixInverse); u.welt.value.copy(cam.matrixWorld); u.sonne.value.copy(this.sonne); e.nf.value.set(cam.near, cam.far); const m = L && L.castShadow && L.shadow.map; u.mass.value.w = m ? 1 : 0; if (m) { u.tS.value = m.texture; u.sM.value.copy(L.shadow.matrix); } this.pass(this.dunst, this.dRT); e.tN.value = this.dRT.texture; } }
    e.mitAO.value = this.aoRT ? 1 : 0;
    { const u = this.mess.uniforms, [alt, neu] = this.auge, dt = zeit - this.messZeit; u.t.value = this.rt.texture; u.tN.value = this.dRT.texture; u.mitDunst.value = e.mitDunst.value; u.bel.value = e.bel.value; u.tV.value = alt.texture; u.zug.value = this.messZeit < 0 || dt < 0 || dt > 1 ? 1 : 1 - Math.exp(-dt * 2.2); this.messZeit = zeit; this.pass(this.mess, neu); this.auge.reverse(); e.tM.value = neu.texture; e.mitMess.value = 1; }
    e.t.value = this.rt.texture; e.tB1.value = this.b[0].texture; e.tB2.value = this.b[2].texture; e.tB3.value = this.b[4].texture; e.px.value.set(1 / W, 1 / H); e.zeit.value = zeit % 10; this.pass(this.end, null); r.shadowMap.autoUpdate = sm; this.info = info;
  }
}
