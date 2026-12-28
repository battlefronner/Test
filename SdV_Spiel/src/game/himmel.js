// Himmel aus Panoramen (assets/sky, CC0), Umgebungslicht daraus und Nachbearbeitung (Umgebungsverschattung, Ueberstrahlen, Farbstimmung).
import { tex } from './material.js';
const THREE = window.THREE;

export function makeHimmel(scene) {
  const t = (n) => { const x = tex('sky/' + n + '.jpg', true); x.wrapT = THREE.ClampToEdgeWrapping; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; return x; };
  const u = { tA: { value: t('tag') }, tB: { value: t('regen') }, mixB: { value: 0 }, hell: { value: 1 }, farbe: { value: new THREE.Color(1, 1, 1) }, horizont: { value: new THREE.Color(0.4, 0.4, 0.4) }, nacht: { value: 0 }, sonne: { value: new THREE.Vector3(0, 1, 0) }, sonneK: { value: 1 }, dreh: { value: 0 }, boden: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tA,tB; uniform float mixB,hell,nacht,sonneK,dreh,boden; uniform vec3 farbe,horizont,sonne; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){ vec3 d=normalize(vP); float el=asin(clamp(d.y,-1.0,1.0))/1.5708; vec2 uv=vec2(fract(atan(d.z,d.x)/6.28318+0.5+dreh), clamp(0.0588+el*0.9412,0.004,0.996));
        vec4 a=texture2DLodEXT0(tA,uv), b=texture2DLodEXT0(tB,uv); vec3 c=mix(a.rgb,b.rgb,mixB); c=pow(c,vec3(1.32))*0.86*farbe*hell; // Wolken behalten Zeichnung
       
        vec3 q=floor(d*380.0); c += vec3(0.8,0.85,1.0)*step(0.9982,h(q))*nacht*smoothstep(0.05,0.35,d.y)*0.6*(1.0-smoothstep(0.02,0.2,dot(c,vec3(0.33))));
        float s=max(0.0,dot(d,normalize(sonne))); c += farbe*sonneK*(pow(s,3500.0)*9.0 + pow(s,60.0)*0.16 + pow(s,6.0)*0.10);
        c = mix(horizont, c, smoothstep(-0.02,0.20,d.y)); if (d.y<0.0) c = mix(horizont, horizont*0.32, boden*smoothstep(0.0,-0.25,d.y));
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
export class Nachbild {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.sc = new THREE.Scene(); this.sc.add(this.quad); this.quad.frustumCulled = false; this.w = 0; this.stufe = 'mid';
    const M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.hell = M(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c=vec3(0.0); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.0:1.0, mod(float(i),2.0)<1.0?-1.0:1.0); c+=min(texture2D(t,vUv+o*px).rgb,vec3(12.0)); } c*=0.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(0.9,2.2,l),1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.weich = M(`uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb*0.227; c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*0.316; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*0.0703; gl_FragColor=vec4(c,1.0); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.ao = M(`uniform sampler2D tD; uniform mat4 inv, proj; uniform vec2 px; varying vec2 vUv;
      vec3 P(vec2 uv){ float z=texture2D(tD,uv).x; vec4 p=inv*vec4(vec3(uv,z)*2.0-1.0,1.0); return p.xyz/p.w; }
      void main(){ vec3 p=P(vUv); if(-p.z>90.0){ gl_FragColor=vec4(1.0); return; } vec3 a=P(vUv+vec2(px.x,0.0)),a2=P(vUv-vec2(px.x,0.0)),b=P(vUv+vec2(0.0,px.y)),b2=P(vUv-vec2(0.0,px.y));
        vec3 dx=abs(a.z-p.z)<abs(a2.z-p.z)?a-p:p-a2, dy=abs(b.z-p.z)<abs(b2.z-p.z)?b-p:p-b2; vec3 n=normalize(cross(dx,dy));
        float rnd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*6.2832, o=0.0; float R=0.9; float rs=min(0.12, R*proj[1][1]/-p.z*0.5);
        for(int i=0;i<10;i++){ float t=(float(i)+0.5)/10.0, an=rnd+float(i)*2.4; vec2 uv=vUv+vec2(cos(an)*proj[0][0]/proj[1][1],sin(an))*rs*t; vec3 v=P(uv)-p; float l=length(v); o+=max(0.0,dot(n,v)/(l+1e-4)-0.12)*(1.0-smoothstep(R*0.5,R*1.6,l)); }
        gl_FragColor=vec4(vec3(clamp(1.0-o*0.19,0.0,1.0)),1.0); }`, { tD: { value: null }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() } });
    this.end = M(`uniform sampler2D t,tB1,tB2,tB3,tA; uniform float bloom,mitAO,zeit,bel,sat,rausch; uniform vec3 schatten,licht,strahl; uniform vec2 px; varying vec2 vUv;
      vec3 aces(vec3 x){ const mat3 A=mat3(0.59719,0.076,0.0284,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777),B=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602); x=A*x; x=(x*(x+0.0245786)-0.000090537)/(x*(0.983729*x+0.4329510)+0.238081); return clamp(B*x,0.0,1.0); }
      void main(){ vec3 c=texture2D(t,vUv).rgb;
        // leichte Nachschaerfung
        vec3 n=(texture2D(t,vUv+vec2(px.x,0.0)).rgb+texture2D(t,vUv-vec2(px.x,0.0)).rgb+texture2D(t,vUv+vec2(0.0,px.y)).rgb+texture2D(t,vUv-vec2(0.0,px.y)).rgb)*0.25; c=max(vec3(0.0),c+(min(c,vec3(2.0))-min(n,vec3(2.0)))*0.28);
        if(mitAO>0.5){ float a=0.0; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) a+=texture2D(tA,vUv+vec2(float(x),float(y))*px*2.0).r; c*=mix(1.0,a/9.0,0.92); }
        c+=(texture2D(tB1,vUv).rgb*0.5+texture2D(tB2,vUv).rgb*0.32+texture2D(tB3,vUv).rgb*0.24)*bloom;
        if(strahl.z>0.01){ vec2 d=(strahl.xy-vUv)*0.9/14.0, u=vUv+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); float s=0.0,g=1.0; for(int i=0;i<14;i++){ s+=dot(texture2D(tB1,clamp(u,0.0,1.0)).rgb,vec3(0.33))*g; g*=0.93; u+=d; } c+=vec3(1.0,0.84,0.62)*min(s,8.0)*0.055*strahl.z; }
        c=aces(c*bel);
        float l=dot(c,vec3(0.2126,0.7152,0.0722)); c=mix(vec3(l),c,sat); c*=mix(schatten,licht,smoothstep(0.0,0.65,l)); c=mix(c,c*c*(3.0-2.0*c),0.42);
        vec2 q=vUv-0.5; c*=1.0-dot(q,q)*0.55; c=mix(c*12.92,1.055*pow(max(c,vec3(0.0)),vec3(0.41667))-0.055,step(0.0031308,c));
        c+=(fract(sin(dot(gl_FragCoord.xy+zeit*61.0,vec2(12.9898,78.233)))*43758.5453)-0.5)*rausch; gl_FragColor=vec4(c,1.0); }`,
      { t: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, tA: { value: null }, bloom: { value: 0.55 }, mitAO: { value: 0 }, zeit: { value: 0 }, bel: { value: 1 }, sat: { value: 0.86 }, rausch: { value: 0.028 }, schatten: { value: new THREE.Color(0.93, 0.98, 1.06) }, licht: { value: new THREE.Color(1.04, 1.0, 0.94) }, px: { value: new THREE.Vector2() }, strahl: { value: new THREE.Vector3() } });
  }
  groesse(w, h, stufe) {
    if (w === this.w && h === this.h && stufe === this.stufe && this.rt) return; this.w = w; this.h = h; this.stufe = stufe; for (const r of [this.rt, this.aoRT, ...(this.b || [])]) if (r) { if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); }
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples: stufe === 'high' ? 4 : 2 });
    { this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type); this.rt.depthTexture.format = THREE.DepthStencilFormat; this.rt.stencilBuffer = true; this.aoRT = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { depthBuffer: false }); }
    this.b = []; for (const k of [4, 8, 16]) for (let i = 0; i < 2; i++) this.b.push(new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w / k)), Math.max(1, Math.floor(h / k)), { ...o, depthBuffer: false }));
  }
  pass(m, ziel) { this.quad.material = m; this.r.setRenderTarget(ziel); this.r.render(this.sc, this.cam); }
  render(scene, cam, zeit) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, cam); const info = { calls: r.info.render.calls, triangles: r.info.render.triangles }, sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    let src = this.rt.texture, W = this.w, H = this.h; for (let i = 0; i < 3; i++) { const [a, b] = [this.b[i * 2], this.b[i * 2 + 1]]; if (i === 0) { this.hell.uniforms.t.value = src; this.hell.uniforms.px.value.set(1 / W, 1 / H); this.pass(this.hell, a); } else { this.weich.uniforms.t.value = src; this.weich.uniforms.d.value.set(0, 0); this.pass(this.weich, a); } for (let k = 0; k < 2; k++) { this.weich.uniforms.t.value = a.texture; this.weich.uniforms.d.value.set((1 + k) / a.width, 0); this.pass(this.weich, b); this.weich.uniforms.t.value = b.texture; this.weich.uniforms.d.value.set(0, (1 + k) / a.height); this.pass(this.weich, a); } src = a.texture; }
    const e = this.end.uniforms; if (this.aoRT) { const u = this.ao.uniforms; u.tD.value = this.rt.depthTexture; u.inv.value.copy(cam.projectionMatrixInverse); u.proj.value.copy(cam.projectionMatrix); u.px.value.set(1 / W, 1 / H); this.pass(this.ao, this.aoRT); e.tA.value = this.aoRT.texture; } e.mitAO.value = this.aoRT ? 1 : 0;
    e.t.value = this.rt.texture; e.tB1.value = this.b[0].texture; e.tB2.value = this.b[2].texture; e.tB3.value = this.b[4].texture; e.px.value.set(1 / W, 1 / H); e.zeit.value = zeit % 10; this.pass(this.end, null); r.shadowMap.autoUpdate = sm; this.info = info;
  }
}
