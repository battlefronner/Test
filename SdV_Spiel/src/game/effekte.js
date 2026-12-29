// Flammen, Lampenvorrat, Blutflecken und Teilchen (Blut, Funken, Staub, Rauch).
const THREE = window.THREE;
const flecke = (malen, n = 128) => { const c = document.createElement('canvas'); c.width = c.height = n; malen(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; };

/** Alle Feuer der Welt in einem Zeichenaufruf; liste: [x, hoehe, y, groesse, nurNachts] */
export class Flammen {
  constructor(scene, liste) {
    this.liste = liste; this.max = 90; this.nacht = 0; const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); g.setAttribute('ort', this.a); g.instanceCount = 0; this.g = g;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: `attribute vec4 ort; uniform float t; varying vec2 vUv; varying float vS; void main(){ vUv=uv; vS=fract(ort.x*0.37+ort.z*0.73)*20.0; vec4 c=viewMatrix*vec4(ort.xyz,1.0); vec3 up=(viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz; c.xyz+=vec3(1.0,0.0,0.0)*position.x*ort.w*0.8+up*(position.y+0.45)*ort.w*1.25; c.xyz*=1.0-0.04*ort.w/max(0.5,-c.z); gl_Position=projectionMatrix*c; }`,
      fragmentShader: `uniform float t; varying vec2 vUv; varying float vS; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 u=vUv; float y=u.y; float s=t*1.9+vS; float q=n(vec2(u.x*3.0+vS,y*2.4-s))*0.62+n(vec2(u.x*7.0,y*5.0-s*1.8))*0.38; float x=(u.x-0.5)*2.0+(q-0.5)*y*1.1; float f=1.0-abs(x)/(0.62*(1.0-y*0.86)+0.02); f=clamp(f,0.0,1.0)*smoothstep(0.0,0.10,y)*smoothstep(1.0,0.55,y+q*0.35); f=pow(f,0.8)*(0.55+q*0.8);
        vec3 c=mix(vec3(0.9,0.12,0.01),vec3(1.0,0.45,0.08),smoothstep(0.1,0.5,f)); c=mix(c,vec3(1.0,0.82,0.45),smoothstep(0.45,0.95,f)); gl_FragColor=vec4(c*f*3.2,1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }` });
    const o = new THREE.Mesh(g, this.m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o);
  }
  update(t, px, py, nacht) {
    this.m.uniforms.t.value = t; if (this._t && t - this._t < 0.7) return; this._t = t;
    const nah = []; for (const f of this.liste) { if (f[4] && !nacht) continue; const d = Math.hypot(f[0] - px, f[2] - py); if (d < 260) nah.push([d, f]); } nah.sort((a, b) => a[0] - b[0]);
    const n = Math.min(this.max, nah.length); for (let i = 0; i < n; i++) { const f = nah[i][1]; this.a.setXYZW(i, f[0], f[1], -f[2], f[3]); } this.a.needsUpdate = true; this.g.instanceCount = n;
  }
}
/** Feste Zahl von Punktlichtern (sonst muesste jedes Material neu uebersetzt werden), verteilt auf die naechsten Lampen */
export class LampenVorrat {
  constructor(scene, liste, n = 6) { this.liste = liste; this.p = []; for (let i = 0; i < n; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 1.7); scene.add(l); this.p.push({ l, z: null, k: 0 }); } }
  /** Gespraech: eine Lampe des Vorrats hellt das Gesicht auf (keine zusaetzliche Lichtquelle im Shader); null gibt sie zurueck */
  gesicht(x, y, z, kraft) { const e = this.p[this.p.length - 1]; this.leiht = true; e.l.position.set(x, y, z); e.l.color.setRGB(1, 0.86, 0.68); e.l.distance = 5; e.l.intensity = kraft; }
  zurueck() { if (!this.leiht) return; this.leiht = false; const e = this.p[this.p.length - 1]; e.l.intensity = 0; if (e.z) { e.l.position.set(e.z.x, e.z.h, -e.z.y); e.l.color.copy(e.z.farbe); e.l.distance = e.z.weite; } }
  update(dt, t, px, py, nacht, raum) {
    if (!this._t || t - this._t > 0.4) { this._t = t; const c = []; for (const q of this.liste) { if (q.nacht && !nacht) continue; const d = Math.hypot(q.x - px, q.y - py) - (raum && q.x > raum.minX && q.x < raum.maxX && q.y > raum.minY && q.y < raum.maxY ? 60 : 0) - (raum && this.p.some((e) => e.z === q && !e.weg) ? 7 : 0); /* brennende Lampen haben Vorrang, sonst springt das Licht beim Gehen */ if (d < 75) c.push([d, q]); } c.sort((a, b) => a[0] - b[0]); const wahl = []; if (raum) { /* In Raeumen verteilt waehlen, damit nicht mehrere Kerzen dieselbe Ecke belegen und das ferne Ende dunkel bleibt */ for (const x of c) { if (wahl.length === this.p.length) break; if (x[0] < 0 && !wahl.some((q) => Math.hypot(q.x - x[1].x, q.y - x[1].y) < 6)) wahl.push(x[1]); } } for (const x of c) { if (wahl.length === this.p.length) break; if (!wahl.includes(x[1])) wahl.push(x[1]); } const soll = new Set(wahl); for (const e of this.p) { if (soll.has(e.z)) soll.delete(e.z); else e.weg = true; } const frei = [...soll]; for (const e of this.p) if (e.weg && frei.length) e.neu = frei.shift(); }
    this.p.forEach((e, i) => { if (e.weg) { e.k = Math.max(0, e.k - dt * 4); if (e.k === 0) { e.z = e.neu || null; e.neu = null; e.weg = false; if (e.z) { e.l.position.set(e.z.x, e.z.h, -e.z.y); e.l.color.copy(e.z.farbe); e.l.distance = e.z.weite; } } } else if (e.z) e.k = Math.min(1, e.k + dt * 4); e.l.intensity = e.z ? e.k * e.z.kraft * 1.5 * (0.88 + 0.08 * Math.sin(t * 11 + i * 2) + 0.06 * Math.sin(t * 17.3 + i * 5)) : 0; });
  }
}
/** Blutflecken am Boden: fuenf gemalte Formen, begrenzte Zahl */
export function makeBlut(scene, max = 90) {
  let r = 5; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const mats = [0, 1, 2, 3, 4].map(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(0.022, 0.0016, 0.0012), opacity: 0.9, map: flecke((g, n) => { g.fillStyle = '#fff'; g.translate(n / 2, n / 2); for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = R() * n * 0.13; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, n * (0.05 + R() * 0.11), n * (0.05 + R() * 0.08), R() * 3, 0, 7); g.fill(); } for (let i = 0; i < 46; i++) { const a = R() * 6.28, d = n * (0.16 + Math.pow(R(), 1.6) * 0.32), s = n * (0.004 + R() * 0.022); g.save(); g.rotate(a); g.beginPath(); g.ellipse(d, 0, s * (1 + R() * 2.2), s, 0, 0, 7); g.fill(); g.restore(); } }), transparent: true, roughness: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const geo = new THREE.PlaneGeometry(1.7, 1.7); geo.rotateX(-Math.PI / 2); const pool = []; let i = 0;
  const wachs = new Set(); // Lachen laufen langsam auseinander
  return { add(pos, size = 1, lache = false) { let m = pool[i % max]; if (!m) { m = new THREE.Mesh(geo, mats[i % 5]); m.receiveShadow = true; m.renderOrder = 1; scene.add(m); pool[i % max] = m; } i++; m.position.copy(pos); m.position.y += 0.03; const z = size * (0.75 + Math.random() * 0.5); m.userData.z = z; m.scale.setScalar(lache ? z * 0.2 : z); m.rotation.y = Math.random() * 6.28; if (lache) wachs.add(m); else wachs.delete(m); },
    tick(dt) { for (const m of wachs) { const z = m.userData.z, k = m.scale.x + (z - m.scale.x) * Math.min(1, dt * 0.45); m.scale.setScalar(k); if (z - k < 0.01) wachs.delete(m); } } };
}
/** Klingenspur: durchscheinendes Band zwischen Heft und Spitze, folgt der Waffe waehrend des Hiebs */
export class Klingenspur {
  constructor(scene, n = 5) {
    this.N = 34; this.p = []; this.a = new THREE.Vector3(); this.b = new THREE.Vector3();
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { hell: { value: 1 } }, vertexShader: 'attribute float al; attribute float q; varying float vA, vQ; void main(){ vA=al; vQ=q; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform float hell; varying float vA, vQ; void main(){ float a=vA*vA*smoothstep(0.0,0.75,vQ)*smoothstep(1.0,0.93,vQ)*0.5; if(a<0.004) discard; gl_FragColor=vec4(vec3(0.80,0.84,0.90)*hell,a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' }); this.m = m;
    for (let i = 0; i < n; i++) { const g = new THREE.BufferGeometry(), P = new Float32Array(this.N * 6), A = new Float32Array(this.N * 2), Q = new Float32Array(this.N * 2), I = []; for (let k = 0; k < this.N; k++) { Q[k * 2 + 1] = 1; if (k) { const v = k * 2; I.push(v - 2, v - 1, v, v - 1, v + 1, v); } } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('al', new THREE.BufferAttribute(A, 1)); g.setAttribute('q', new THREE.BufferAttribute(Q, 1)); g.setIndex(I); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = 7; scene.add(o); this.p.push({ o, P, A, h: null, z: new Float32Array(this.N), n: 0 }); }
  }
  folge(h, f, dt) {
    const an = f.attack && h.weapon && !h.steckt && (f.state === 'active' || (f.state === 'windup' && f.t > f.attack.windup * 0.8) || (f.state === 'recovery' && f.t < 0.09)); let s = null; for (const q of this.p) if (q.h === h) s = q; if (!an && !s) return;
    if (!s) { for (const q of this.p) if (!q.h) { s = q; break; } if (!s) return; s.h = h; s.n = 0; s.z.fill(0); }
    if (an) { const w = h.weapon; if (h.klingeL === undefined) { const B = new THREE.Box3(), t = w.parent, p = w.position.clone(), q = w.quaternion.clone(); w.removeFromParent(); w.position.set(0, 0, 0); w.quaternion.identity(); w.updateMatrixWorld(true); B.setFromObject(w); w.position.copy(p); w.quaternion.copy(q); t.add(w); h.klingeL = B.max.y; }
      w.updateWorldMatrix(true, false); this.a.set(0, h.klingeL * 0.3, 0).applyMatrix4(w.matrixWorld); this.b.set(0, h.klingeL, 0).applyMatrix4(w.matrixWorld);
      const S = 5, V = this.neuP || (this.neuP = new Float32Array(6)); this.a.toArray(V, 0); this.b.toArray(V, 3); if (!s.v1) { s.v1 = new Float32Array(6); s.v2 = new Float32Array(6); } if (!s.n) { s.v1.set(V); s.v2.set(V); for (let k = 0; k < this.N; k++) s.P.set(V, k * 6); }
      s.P.copyWithin(S * 6, 0, (this.N - S) * 6); s.z.copyWithin(S, 0, this.N - S); // je Bild fuenf Punkte auf einer Hermite-Kurve durch die letzten drei Lagen
      for (let q = 0; q < S; q++) { const t = (S - q) / S, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 1 - h0, h3 = t3 - t2; for (let i = 0; i < 6; i++) { const p0 = s.v2[i], p1 = s.v1[i], p2 = V[i]; s.P[q * 6 + i] = h0 * p1 + h1 * (p2 - p0) * 0.5 + h2 * p2 + h3 * (p2 - p1); } s.z[q] = 1 - q / S * Math.min(0.3, dt * 6.5); }
      s.v2.set(s.v1); s.v1.set(V); s.n++; }
    let r = 0; for (let k = 0; k < this.N; k++) { s.z[k] = Math.max(0, s.z[k] - dt * 6.5); r += s.z[k]; s.A[k * 2] = s.A[k * 2 + 1] = s.z[k]; } const g = s.o.geometry.attributes; g.position.needsUpdate = g.al.needsUpdate = true; s.o.visible = r > 0.01; if (r <= 0.01 && !an) s.h = null;
  }
}
/** Teilchen: ein Punktnetz, Ringpuffer ohne Speicheranforderung je Bild */
export class Teilchen {
  constructor(scene, n = 700) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.l = new Float32Array(n); this.l0 = new Float32Array(n); this.a0 = new Float32Array(n); this.g = new Float32Array(n); this.w = new Float32Array(n); this.boden = new Float32Array(n);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('farbe', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('gr', new THREE.BufferAttribute(this.s, 1)); this.geo = g; this.lebt = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { hoch: { value: 720 }, hell: { value: 1 } }, vertexShader: 'attribute vec4 farbe; attribute float gr; uniform float hoch; varying vec4 vF; void main(){ vF=farbe; vec4 q=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*q; gl_PointSize=farbe.a>0.0?clamp(gr*hoch/max(0.2,-q.z),1.0,260.0):0.0; }', fragmentShader: 'uniform float hell; varying vec4 vF; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=vF.a*smoothstep(1.0,0.25,d); if(a<0.01) discard; gl_FragColor=vec4(vF.rgb*max(hell,step(1.2,vF.r)),a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' });
    this.m = m; const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o);
  }
  neu(x, y, z, vx, vy, vz, r, g, b, a, gr, leben, fall, wuchs, boden) { const i = this.i; this.i = (i + 1) % this.n; this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz; this.c[i * 4] = r; this.c[i * 4 + 1] = g; this.c[i * 4 + 2] = b; this.c[i * 4 + 3] = a; this.a0[i] = a; this.s[i] = gr; this.l[i] = this.l0[i] = leben; this.g[i] = fall; this.w[i] = wuchs; this.boden[i] = boden; this.lebt = Math.max(this.lebt, leben); }
  blut(x, y, z, n = 14, dx = 0, dz = 0) { for (let k = 0; k < n; k++) this.neu(x, y, z, dx * 2 + (Math.random() - 0.5) * 3.2, Math.random() * 2.6, dz * 2 + (Math.random() - 0.5) * 3.2, 0.16, 0.006, 0.005, 0.95, 0.03 + Math.random() * 0.05, 0.7 + Math.random() * 0.4, 9.8, 0, y - 1.35); }
  funken(x, y, z, n = 12) { for (let k = 0; k < n; k++) this.neu(x, y, z, (Math.random() - 0.5) * 5, Math.random() * 3.4, (Math.random() - 0.5) * 5, 4.5, 2.2, 0.7, 1, 0.022, 0.25 + Math.random() * 0.3, 9.8, 0, y - 1.4); }
  staub(x, y, z, n = 3, k = 1) { for (let q = 0; q < n; q++) this.neu(x + (Math.random() - 0.5) * 0.3, y + 0.08, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.7, 0.25 + Math.random() * 0.3, (Math.random() - 0.5) * 0.7, 0.21, 0.17, 0.13, 0.16, 0.3 * k, 0.9, 0, 0.7, y - 1); }
  qualm(x, y, z, k) { this.neu(x + (Math.random() - 0.5) * k * 0.5, y, z + (Math.random() - 0.5) * k * 0.5, 0.9 + Math.random() * 0.5, 1.5 + Math.random() * 0.7, (Math.random() - 0.5) * 0.3, 0.07, 0.068, 0.066, 0.2, 0.7 + k * 0.45, 8, 0, 0.9, -99); }
  schlot(x, y, z) { this.neu(x, y, z, 0.35 + Math.random() * 0.3, 0.8 + Math.random() * 0.4, (Math.random() - 0.5) * 0.15, 0.20, 0.195, 0.19, 0.10, 0.45, 6, 0, 0.6, -99); }
  rauch(x, y, z) { this.neu(x, y, z, 0.25 + Math.random() * 0.2, 0.7 + Math.random() * 0.4, (Math.random() - 0.5) * 0.2, 0.30, 0.29, 0.28, 0.05, 0.35, 4.6, 0, 0.55, -99); }
  update(dt, hoch, hell) {
    this.m.uniforms.hoch.value = hoch; this.m.uniforms.hell.value = hell; if (this.lebt <= 0) return; let mx = 0;
    for (let i = 0; i < this.n; i++) { if (this.l[i] <= 0) continue; this.l[i] -= dt; const l = this.l[i]; if (l <= 0) { this.c[i * 4 + 3] = 0; continue; } mx = Math.max(mx, l); this.v[i * 3 + 1] -= this.g[i] * dt; for (let k = 0; k < 3; k++) this.p[i * 3 + k] += this.v[i * 3 + k] * dt; if (this.p[i * 3 + 1] < this.boden[i]) { this.p[i * 3 + 1] = this.boden[i]; this.v[i * 3] = this.v[i * 3 + 2] = 0; } this.s[i] += this.w[i] * dt; const q = l / this.l0[i]; this.c[i * 4 + 3] = this.a0[i] * Math.min(1, q * 2) * (this.w[i] ? Math.min(1, (1 - q) * 5) : 1); }
    this.lebt = mx; const a = this.geo.attributes; a.position.needsUpdate = a.farbe.needsUpdate = a.gr.needsUpdate = true;
  }
}
