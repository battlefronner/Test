// Haeuser, Mauern, Marktstaende und Einrichtung: Bauteile in Ortskoordinaten (x Ost, y Hoehe, z = -Nord), je Material zu einem Netz verschmolzen.
import { pbr, setFor, wandMat, gestein, blockMaterial } from './material.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
const THREE = window.THREE;
const BASE = new URL('../../assets/', import.meta.url).href;

export function worldUV(geo, w, h, d, unit = 3) {
  const uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / unit, uv.getY(i) * dims[f][1] / unit); }
  uv.needsUpdate = true; return geo;
}
// Balken: Maserung laengs, je Balken genau ein Brett der Aufnahme (Mitte und Breite der neun Bretter in Kachelanteilen), sonst liefen die Bretterfugen quer ueber das Holz
const BRETT = [0.06, 0.18, 0.295, 0.405, 0.515, 0.615, 0.72, 0.83, 0.94], KACHEL = 2.2 / 3;
function balkenUV(geo, w, h, d, s) {
  const uv = geo.attributes.uv, D = [w, h, d], L = w >= h && w >= d ? 0 : h >= d ? 1 : 2, ACHSE = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]], n = Math.floor(s * 97) % 9;
  for (let f = 0; f < 6; f++) { const [a, b] = ACHSE[f], m = BRETT[(n + (f >> 1)) % 9]; for (let k = 0; k < 4; k++) { const i = f * 4 + k, x = uv.getX(i), y = uv.getY(i), quer = a === L ? y : x, l = a === L ? x * D[L] : b === L ? y * D[L] : y * 0.12; uv.setXY(i, (m + (quer - 0.5) * 0.08) * KACHEL, l / 3 + s * 5.3); } }
  uv.needsUpdate = true; return geo;
}
/** Schmales, langes Holz? */
export const istBalken = (mat, w, h, d) => { if (!mat.userData || mat.userData.pbr !== 'bretter') return false; const l = Math.max(w, h, d), k = Math.min(w, h, d), m = w + h + d - l - k; return m <= 0.36 && l > m * 1.6; };
export const FENSTER = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.18, metalness: 0.1, emissive: 0xff9a3c, emissiveIntensity: 0 });
// Innenseite der Scheiben: tags Himmelslicht (Staerke setzt die Lichtsteuerung)
export const FENSTER_INNEN = new THREE.MeshBasicMaterial({ color: 0xffffff });
// Schmiedeeisen: dunkel, narbig, mit Rost in den Mulden
export const EISEN = new THREE.MeshStandardMaterial({ color: 0x1f1d1c, roughness: 0.82, metalness: 0.45 });
EISEN.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEp=(modelMatrix*vec4(position,1.0)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp; float eh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); } float en(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(eh(i),eh(i+vec3(1,0,0)),f.x),mix(eh(i+vec3(0,1,0)),eh(i+vec3(1,1,0)),f.x),f.y),mix(mix(eh(i+vec3(0,0,1)),eh(i+vec3(1,0,1)),f.x),mix(eh(i+vec3(0,1,1)),eh(i+vec3(1,1,1)),f.x),f.y),f.z); }')
    .replace('#include <map_fragment>', '#include <map_fragment>\nfloat rost = smoothstep(0.45,0.72,en(vEp*3.1)*0.55+en(vEp*13.0)*0.45); diffuseColor.rgb = mix(diffuseColor.rgb*(0.65+0.7*en(vEp*27.0)), vec3(0.085,0.036,0.016), rost*0.75);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0-0.8*rost; roughnessFactor = mix(roughnessFactor,0.95,rost);');
};
EISEN.customProgramCacheKey = () => 'eisen1';
/** Wettergegerbtes Tuch: gedeckte Farbe, Webstreifen, Flecken und dunkle Saeume in Weltkoordinaten */
function plane(c) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear().multiplyScalar(1.15), roughness: 0.97, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTp=(modelMatrix*vec4(position,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp; float th(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float tn(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }')
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 q=vTp.xz+vTp.y*0.7; float bahn=step(0.5,fract(vTp.x*0.62)); float fl=tn(q*1.3)*0.6+tn(q*4.1)*0.4, w=mix(0.5,tn(vec2(q.x*60.0,q.y*9.0)),1.0-smoothstep(0.004,0.012,length(fwidth(q)))); diffuseColor.rgb*=(0.62+0.6*fl)*(0.86+0.26*w)*mix(1.0,0.74,bahn); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.045,0.036,0.026),smoothstep(0.62,0.9,tn(q*0.9+9.0))*0.55); }');
  };
  return m;
}
const TUCH = new Map(); const tuch = (c) => { if (!TUCH.has(c)) TUCH.set(c, plane(c)); return TUCH.get(c); };

/** Sammelt Geometrien je Material */
const SAMMEL = new Map();
function sammel(mat) {
  const k = mat && mat.userData && mat.userData.sammel; if (!k) return mat; if (SAMMEL.has(k)) return SAMMEL.get(k);
  const m = mat.clone(); m.onBeforeCompile = mat.onBeforeCompile; m.customProgramCacheKey = mat.customProgramCacheKey; /* clone() laesst den Schluessel weg, sonst teilen sich Holz und Mauer einen Shader */ m.color.setRGB(1, 1, 1); m.vertexColors = true; m.userData = { ...mat.userData, sammel: null }; SAMMEL.set(k, m); return m;
}
/** Gemeinsame Normalen an Eckpunkten gleicher Lage: Findlinge ohne Facetten */
const glaette = (g) => { const p = g.attributes.position, n = g.attributes.normal, m = new Map(), key = (i) => Math.round(p.getX(i) * 2000) + ',' + Math.round(p.getY(i) * 2000) + ',' + Math.round(p.getZ(i) * 2000), S = []; g.computeVertexNormals(); const q = g.attributes.normal || n; for (let i = 0; i < p.count; i++) { const k = key(i), v = m.get(k) || [0, 0, 0]; v[0] += q.getX(i); v[1] += q.getY(i); v[2] += q.getZ(i); m.set(k, v); S.push(v); } S.forEach((v, i) => { const l = Math.hypot(...v) || 1; q.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }); q.needsUpdate = true; };
/** Fuehrt eine haeppchenweise Arbeit am Stueck aus */
export const zuEnde = (i) => { let r; while (!(r = i.next()).done); return r.value; };
export class Satz {
  constructor() { this.m = new Map(); this.o = new THREE.Object3D(); this.versatz = 0; }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { const o = this.o; o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); return this.roh(geo, mat, o.matrix); }
  roh(geo, mat, matrix) { if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push([geo, matrix.clone()]); return this; }
  box(mat, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d), s = (this.versatz = (this.versatz + 0.37) % 1); if (istBalken(mat, w, h, d)) return this.add(balkenUV(g, w, h, d, s), mat, x, y, z, rx, ry, rz);
    worldUV(g, w, h, d); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + s, uv.getY(i) + s * 0.6); return this.add(g, mat, x, y, z, rx, ry, rz);
  }
  /** Teile eines anderen Satzes versetzt uebernehmen */
  uebernehme(z, x, y, zz) { const v = new THREE.Matrix4().makeTranslation(x, y, zz); for (const [m, l] of z.m) { if (!this.m.has(m)) this.m.set(m, []); const t = this.m.get(m); for (const [g, q] of l) t.push([g, q.premultiply(v)]); } }
  /** -> [[material, geometrie]] */
  bauen() { return zuEnde(this.bauenG()); }
  /** dasselbe in Haeppchen: gibt zwischendurch ab, damit kein Bild haengt */
  *bauenG() {
    // Bauteile gleicher Oberflaeche in verschiedenen Toenungen: Farbe in die Eckpunkte, ein Material, ein Zeichenaufruf
    const m0 = this.m, ton = new Map(); this.m = new Map(); for (const [mat, l] of m0) { const g = sammel(mat); if (!this.m.has(g)) this.m.set(g, []); const q = this.m.get(g); for (const e of l) { if (g !== mat) ton.set(e, mat.color); q.push(e); } }
    let takt = 0; const out = []; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const [mat, list] of this.m) {
      let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = mat.vertexColors ? new Float32Array(nv * 3) : null, I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let a = 0, b = 0;
      for (const e of list) { const [g, m] = e, fc = C && ton.get(e); if (fc) for (let i = 0; i < g.attributes.position.count; i++) C.set([fc.r, fc.g, fc.b], (a + i) * 3); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; nm.getNormalMatrix(m);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.set([v.x, v.y, v.z], (a + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], (a + i) * 3); if (u) { U[(a + i) * 2] = u.getX(i); U[(a + i) * 2 + 1] = u.getY(i); } }
        const spiegel = m.determinant() < 0; if (g.index) { for (let i = 0; i < g.index.count; i += 3) { const t = [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)]; if (spiegel) t.reverse(); I[b++] = t[0] + a; I[b++] = t[1] + a; I[b++] = t[2] + a; } } else for (let i = 0; i < p.count; i++) I[b++] = i + a;
        a += p.count; if ((takt += p.count) > 1200) { takt = 0; yield; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); out.push([mat, g]);
    }
    return out;
  }
  in(group, x = 0, y = 0, z = 0) { zuEnde(this.inG(group, x, y, z)); }
  *inG(group, x = 0, y = 0, z = 0) { for (const [m, g] of yield* this.bauenG()) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; group.add(o); } }
}

const holz = () => pbr('bretter', 0x4a3424), dunkel = () => pbr('bretter', 0x33251b);
/** Satteldach: First entlang der langen Seite; Dachueberstand 0,55 m */
export function satteldach(s, w, d, h, dach, wand, { quer = d > w, k = 1 } = {}) {
  // quer: First laeuft entlang z. k: Hoehenanteil des Giebels, darueber (oder ab der Traufe bei 0) ein Walm; 1 = reiner Giebel
  const L = quer ? d : w, B = quer ? w : d, f = Math.min(7.5, B * 0.52), u = 0.55, dm = pbr(setFor(dach, 'roof'), dach), t = f / (B / 2), A = L / 2 + u, zA = B / 2 + u, sl = Math.hypot(zA, t * zA), win = Math.atan(t), bh = holz(), ye = h + f - t * zA;
  const c = k < 1 ? Math.min(A * 0.96, (1 - k) * zA) : 0, dy = (1 - k) * t * zA, yk = h + f - dy, R = new THREE.Matrix4().makeRotationY(quer ? Math.PI / 2 : 0), ex = new THREE.Vector3(), ey = new THREE.Vector3(), ez = new THREE.Vector3();
  const tafel = (P, mt, tief, ox, oy, oz) => { const f2 = new THREE.Shape(); P.forEach(([a, b], n) => (n ? f2.lineTo(a, b) : f2.moveTo(a, b))); f2.closePath(); const g = new THREE.ExtrudeGeometry(f2, { depth: tief, bevelEnabled: false }), uv = g.attributes.uv; for (let n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) / 3, uv.getY(n) / 3); s.roh(g, mt, new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(ox, oy, oz).premultiply(R)); };
  for (const q of [1, -1]) { ex.set(q, 0, 0); ey.set(0, Math.sin(win), -q * Math.cos(win)); ez.set(0, Math.cos(win), q * Math.sin(win)); tafel(k < 1 ? (k > 0.02 ? [[-A, 0], [A, 0], [A, k * sl], [A - c, sl], [c - A, sl], [-A, k * sl]] : [[-A, 0], [A, 0], [A - c, sl], [c - A, sl]]) : [[-A, 0], [A, 0], [A, sl], [-A, sl]], dm, 0.16, 0, ye - 0.03, q * zA); }
  if (k < 1) for (const e of [1, -1]) { const n = Math.hypot(c, dy), b = (1 - k) * zA; ex.set(0, 0, -e); ey.set(-e * c / n, dy / n, 0); ez.set(e * dy / n, c / n, 0); tafel([[-b, 0], [b, 0], [0, n]], dm, 0.16, e * A, yk - 0.03, 0); }
  // Giebelwand (0,3 m stark, von innen sichtbar), unter dem Walm gekappt, und Balken
  const oben = k < 1 ? Math.max(0.05, yk + (u / c) * dy - h - 0.2) : f; if (oben > 0.1) { const b = B / 2, bo = Math.max(0, b * (1 - oben / f)); for (const e of [1, -1]) { ex.set(0, 0, -e); ey.set(0, 1, 0); ez.set(e, 0, 0); tafel(bo > 0.05 ? [[-b, 0], [b, 0], [bo, oben], [-bo, oben]] : [[-b, 0], [b, 0], [0, f]], wand, 0.3, e * (L / 2 - 0.3), h, 0); } }
  const ry = quer ? Math.PI / 2 : 0; if (A - c > 0.3) s.box(bh, 2 * (A - c) + 0.1, 0.16, 0.16, 0, h + f + 0.12, 0, ry);
  if (k > 0.1) for (const q of [1, -1]) for (const e of [1, -1]) { const l = sl * k, m = new THREE.Matrix4().makeRotationX(e * win).premultiply(new THREE.Matrix4().makeTranslation(q * A, ye + (l / 2) * Math.sin(win) + 0.02, e * (zA - (l / 2) * Math.cos(win)))).premultiply(R); s.roh(balkenUV(new THREE.BoxGeometry(0.07, 0.26, l), 0.07, 0.26, l, (q + 1) * 0.2 + (e + 1) * 0.13), bh, m); }
  return f;
}
/** Verziert ein Haus: Sockel, Fachwerk oder Eckquader, Fenster, Tuer, Dach, Schornstein.
 *  o: {w, d, floors, wand, dach, tuer: 'n|s|e|w', offen, seed, innen} */
/** Schleppgaube auf der Strassenseite; vorn: Flucht der Hauswand, t: Dachneigung, y0: Dachhoehe an dieser Flucht */
export function gaube(s, x, vorn, y0, t, wand, dach, b = 1.5) {
  const zurueck = 1.1, z0 = vorn - zurueck, yb = y0 + zurueck * t + 0.1, H = 1.2, n = 0.3, l = H / (t - n), f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(0, H); f.lineTo(l, H + n * l); f.closePath();
  const g = new THREE.ExtrudeGeometry(f, { depth: b, bevelEnabled: false }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3); s.add(g, wand, x - b / 2, yb, z0, 0, Math.PI / 2); // Profil laeuft nach hinten
  const L = Math.hypot(l + 0.35, n * (l + 0.35)); s.box(pbr(setFor(dach, 'roof'), dach), b + 0.4, 0.12, L, x, yb + H + 0.08 + n * (l - 0.35) / 2, z0 - (l - 0.35) / 2, 0, Math.atan(n)); s.box(FENSTER, b * 0.6, 0.7, 0.06, x, yb + 0.68, z0 + 0.01); for (const e of [-1, 1]) s.box(holz(), 0.12, 1.05, 0.1, x + e * (b / 2 - 0.06), yb + 0.6, z0 + 0.03); s.box(holz(), b, 0.12, 0.12, x, yb + 0.24, z0 + 0.04); s.box(holz(), 0.05, 0.7, 0.09, x, yb + 0.68, z0 + 0.02);
}
/** Dach eines Buergerhauses samt Vorkragung und Gauben, fuer Nah- und Fernfassung gleich. w, d: Aussenmass */
export function hausdach(s, w, d, h, dach, wm, { giebel = false, walm = 1, vor = 0, gauben = 0 } = {}) {
  const t = new Satz(), f = satteldach(t, w, d + vor, h, dach, wm, { quer: giebel, k: walm }), D = d + vor; if (!giebel && gauben) for (let i = 0; i < gauben; i++) gaube(t, gauben > 1 ? (i - 0.5) * w * 0.46 : 0, D / 2, h, f / (D / 2), wm, dach); s.uebernehme(t, 0, 0, vor / 2); return f;
}
export function hausDeko(s, o) {
  const { w, d, floors, wand, dach, tuer = 's', offen = true, vor = 0 } = o; let r = (o.seed || 1) * 9301 + 49297; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 3; i++) R();
  const h = floors * 3, set = setFor(wand), wm = wandMat(wand), fach = set === 'putz' || set === 'bretter' || (floors <= 2 && ((wand >> 16) & 255) - (wand & 255) >= 0x14), st = pbr('mauer', 0x6b655c), bh = R() < 0.5 ? holz() : dunkel(), T = 0.25;
  const seiten = { n: [w, 0, -d / 2 - 0, 0], s: [w, 0, d / 2, Math.PI], e: [d, w / 2, 0, -Math.PI / 2], w: [d, -w / 2, 0, Math.PI / 2] };
  for (const [k, [len, x, z, ry]] of Object.entries(seiten)) {
    // Seitensystem: a laengs der Wand, y Hoehe, v nach aussen
    const nx = k === 'e' ? 1 : k === 'w' ? -1 : 0, nz = k === 's' ? 1 : k === 'n' ? -1 : 0, tx = nz ? 1 : 0, tz = nx ? 1 : 0; void ry;
    const put = (m, a, y, v, l, hh, dd, rz = 0) => { if (vor && k === 's' && y > 2.85 && m !== wm) v += vor; const X = x + tx * a + nx * (T + v), Z = z + tz * a + nz * (T + v); s.box(m, l, hh, dd, X, y, Z, nx ? Math.PI / 2 : 0, 0, nx ? -rz : rz); };
    const istTuer = k === tuer, tw = 1.3;
    // Sockel
    if (istTuer) { const l = (len + 0.5 - tw) / 2; for (const e of [-1, 1]) put(st, e * (tw / 2 + l / 2), 0.28, 0.05, l, 0.7, 0.22); } else put(st, 0, 0.28, 0.05, len + 0.7, 0.7, 0.22);
    // Balkenwerk
    if (fach) {
      for (const e of [-1, 1]) if (vor) { put(bh, e * (len / 2 + 0.12), 1.7, 0.02, 0.24, 2.2, 0.16); put(bh, e * (len / 2 + 0.12), (h + 3) / 2, 0.02, 0.24, h - 3, 0.16); } else put(bh, e * (len / 2 + 0.12), h / 2 + 0.3, 0.02, 0.24, h - 0.6, 0.16);
      for (let f = 1; f <= floors; f++) put(bh, 0, f * 3 - 0.1, 0.03, len + 0.5, 0.22, 0.18);
      const n = Math.max(2, Math.round(len / 2.6)); for (let f = 0; f < floors; f++) for (let i = 1; i < n; i++) { const a = -len / 2 + i * len / n; if (istTuer && f === 0 && Math.abs(a) < 1.1) continue; put(bh, a, f * 3 + 1.75, 0.01, 0.17, 2.3, 0.13); if (i === 1 || i === n - 1) put(bh, a + (i === 1 ? -1 : 1) * len / n / 2, f * 3 + 1.7, 0, Math.hypot(len / n, 2.2) - 0.25, 0.15, 0.11, (i === 1 ? 1 : -1) * Math.atan2(2.2, len / n)); }
    } else for (const e of [-1, 1]) for (let i = 0; i < h / 0.6; i++) put(st, e * (len / 2 + 0.06 - (i % 2) * 0.1), 0.9 + i * 0.6 - 0.3, 0.02, 0.55 + (i % 2) * 0.24, 0.5, 0.14);
    if (o.kirche) { // Kirchenbau: Strebepfeiler, hohe Spitzbogenfenster, Rosenfenster ueber dem Portal
      const n = Math.max(2, Math.round(len / 4.6)), b = len / n, fu = 2.6, fo = h - 2.4, fm = (fu + fo) / 2, fl = fo - fu, ei = glatt(0x141416);
      for (let i = 0; i <= n; i++) { const a = -len / 2 + i * b; if (istTuer && Math.abs(a) < 1.7) continue; put(st, a, h * 0.36, 0.42, 0.8, h * 0.72, 0.85); put(st, a, h * 0.72 + 0.5, 0.2, 0.7, 1.2, 0.5); put(st, a, h * 0.72 + 0.05, 0.42, 0.95, 0.2, 1); }
      for (let i = 0; i < n; i++) { const a = -len / 2 + (i + 0.5) * b; if (istTuer && Math.abs(a) < 2.6) continue; put(FENSTER, a, fm, -0.05, 1.3, fl, 0.13); if (offen) { const I = -2 * T; put(FENSTER_INNEN, a, fm, I - 0.02, 1.3, fl, 0.02); for (let q = 0; q < 5; q++) put(FENSTER_INNEN, a, fo + 0.13 + q * 0.26, I - 0.02, 1.3 * Math.cos((q + 0.6) / 5 * 1.45), 0.27, 0.02); put(st, a, fm + 0.3, I - 0.06, 0.12, fl + 0.9, 0.12); put(st, a, fu - 0.12, I - 0.12, 1.9, 0.22, 0.3); for (const e of [-1, 1]) { put(st, a + e * 0.76, fm, I - 0.08, 0.24, fl + 0.2, 0.2); put(st, a + e * 0.42, fo + 0.72, I - 0.08, 1.62, 0.24, 0.2, -e * 1.08); put(ei, a + e * 0.32, fm, I - 0.045, 0.03, fl, 0.03); } for (let y = fu + 0.45; y < fo + 0.4; y += 0.45) put(ei, a, y, I - 0.045, 1.3, 0.03, 0.03); }
        for (let q = 0; q < 5; q++) { const bb = 1.3 * Math.cos((q + 0.6) / 5 * 1.45); put(FENSTER, a, fo + 0.13 + q * 0.26, -0.05, bb, 0.27, 0.13); } for (const e of [-1, 1]) { put(st, a + e * 0.76, fm, 0.04, 0.22, fl + 0.2, 0.26); put(st, a + e * 0.42, fo + 0.72, 0.05, 1.62, 0.24, 0.26, -e * 1.08); }
        put(st, a, fu - 0.12, 0.1, 1.9, 0.22, 0.4); put(st, a, fm + 0.3, 0.02, 0.1, fl + 0.9, 0.1); for (let y = fu + 0.7; y < fo; y += 0.7) put(ei, a, y, 0.03, 1.3, 0.035, 0.05); }
      put(st, 0, h - 0.5, 0.12, len + 0.6, 0.3, 0.4);
      if (istTuer) { const y = h * 0.62; for (let i = 0; i < 6; i++) put(FENSTER, 0, y, -0.03 - i * 0.002, 3.0, 0.8, 0.14, i * Math.PI / 6); for (let i = 0; i < 12; i++) { const w2 = i * Math.PI / 6; put(st, Math.cos(w2) * 1.62, y + Math.sin(w2) * 1.62, 0.06, 0.95, 0.24, 0.3, w2 + Math.PI / 2); if (i < 6) put(st, 0, y, 0.04, 3.1, 0.09, 0.1, w2); } put(st, 0, y, 0.07, 0.42, 0.42, 0.14, Math.PI / 4); for (const e of [-1, 1]) { put(st, e * 1.05, 1.5, 0.28, 0.5, 3, 0.6); put(st, e * 0.62, 3.55, 0.28, 1.75, 0.3, 0.6, -e * 0.85); } }
      continue;
    }
    // Fenster
    const n = Math.max(1, Math.floor(len / (fach ? 2.6 : 3.4))), bh2 = fach ? bh : dunkel();
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const nn = fach ? Math.max(2, Math.round(len / 2.6)) : n, a = -len / 2 + (i + 0.5) * len / nn; if (i >= nn || (istTuer && f === 0 && Math.abs(a) < 1.6) || R() < 0.22 || o.blind || (fach && (i === 0 || i === nn - 1))) continue;
      const y = f * 3 + 1.75, fw = 0.8, fh = fach ? 1 : 1.25; put(FENSTER, a, y, -0.05, fw, fh, 0.13); if (offen && !o.stadt) { put(FENSTER_INNEN, a, y, -2 * T - 0.02, fw, fh, 0.02); for (const q of [-1, 1]) { put(bh2, a + q * (fw / 2 + 0.05), y, -2 * T - 0.04, 0.12, fh + 0.2, 0.08); put(bh2, a, y + q * (fh / 2 + 0.05), -2 * T - 0.05, fw + 0.2, 0.12, 0.1); } put(bh2, a, y, -2 * T - 0.04, 0.05, fh, 0.05); put(bh2, a, y, -2 * T - 0.04, fw, 0.05, 0.05); }
      put(bh2, a, y + fh / 2 + 0.06, 0.03, fw + 0.26, 0.13, 0.12); put(fach ? bh2 : st, a, y - fh / 2 - 0.06, 0.07, fw + 0.32, 0.12, 0.24); for (const e of [-1, 1]) put(bh2, a + e * (fw / 2 + 0.05), y, 0.03, 0.1, fh, 0.11); put(bh2, a, y, 0.03, 0.05, fh, 0.05); put(bh2, a, y, 0.03, fw, 0.05, 0.05);
      if (R() < 0.6) for (const e of [-1, 1]) put(pbr('bretter', 0x3d3a30), a + e * (fw + 0.12), y, 0.05, fw / 2 + 0.04, fh + 0.06, 0.05);
    }
    // Tuer
    if (istTuer) {
      const hh = 2.25; for (const e of [-1, 1]) put(bh, e * (tw / 2 + 0.1), hh / 2, 0.04, 0.2, hh, 0.22); put(bh, 0, hh + 0.1, 0.05, tw + 0.5, 0.24, 0.26); put(st, 0, 0.05, 0.35, tw + 0.7, 0.14, 0.7);
      if (offen && o.stadt) put(wm, 0, (hh + h) / 2 + 0.1, -T, tw, h - hh - 0.2, 0.5); else if (offen) { put(wm, 0, (hh + h) / 2 + 0.1, -T, tw, h - hh - 0.2, 0.5); const X = x + tx * (tw / 2 + 0.05) + nx * (T + 0.64), Z = z + tz * (tw / 2 + 0.05) + nz * (T + 0.64); s.box(dunkel(), 0.07, hh - 0.05, 1.22, X, hh / 2, Z, nx ? Math.PI / 2 + 0.12 : 0.12); }
      else { put(dunkel(), 0, hh / 2, 0, tw, hh, 0.08); for (const y of [0.5, 1.7]) put(EISEN, 0, y, 0.05, tw - 0.1, 0.07, 0.03); }
    }
  }
  const f = hausdach(s, w + 0.5, d + 0.5, h, dach, wm, { giebel: d > w, ...o });
  if (R() < 0.8 || o.innen) { const quer = o.giebel ?? d > w, a = (R() < 0.5 ? -1 : 1) * (quer ? d : w) * ((o.walm ?? 1) < 0.3 ? 0.12 : 0.28), b = (quer ? w : d) * 0.16 * (o.gauben ? -1 : 1); o.schlot = [quer ? b : a, h + f * 1.05 + 1.45, quer ? a : b]; { const u = o.innen ? h + f * 0.6 : h - 0.1 - f * 0.15, q = h + f * 1.05 + 1.3; s.box(st, 0.95, q - u, 0.95, quer ? b : a, (u + q) / 2, quer ? a : b); } /* innen beginnt der Schornstein erst am Dach */ s.box(st, 1.15, 0.2, 1.15, quer ? b : a, h + f * 1.05 + 1.25, quer ? a : b); }
  if (offen && !o.stadt) { // Innenraum: Boden, Deckenbalken, Unterzuege
    s.box(pbr(set === 'mauer' || set === 'bruch' ? 'platten' : 'dielen', 0x6a5a48), w - 0.5, 0.1, d - 0.5, 0, 0.03, 0);
    const n = Math.max(2, Math.round(Math.max(w, d) / 3.2)); for (let i = 1; i < n; i++) { const a = -Math.max(w, d) / 2 + i * Math.max(w, d) / n; if (w >= d) s.box(bh, 0.22, 0.26, d - 0.5, a, Math.min(h, 6) - 0.2, 0); else s.box(bh, w - 0.5, 0.26, 0.22, 0, Math.min(h, 6) - 0.2, a); }
  }
}
/** Zinnenkranz auf einer Mauer (laengs x, wenn horizontal) */
export function zinnen(s, m, len, dick, h, horizontal) {
  const n = Math.max(1, Math.round(len / 1.7)), st = len / n; const b = (l, hh, d, a, y, q) => (horizontal ? s.box(m, l, hh, d, a, y, q) : s.box(m, d, hh, l, q, y, a));
  b(len, 0.28, dick + 0.36, 0, h - 0.05, 0); for (const q of dick >= 2 ? [-1, 1] : [1]) for (let i = 0; i < n; i++) b(st * 0.55, 0.85, 0.42, -len / 2 + (i + 0.5) * st, h + 0.45, q * (dick / 2 - 0.05));
}
/** Gliederung einer Wehrmauer: Sockel, Gesims, Strebepfeiler und Schiessscharten; rein sichtbar, ragt hoechstens 0,4 m vor. frei: Abstand der Pfeiler zu den Enden */
export function wehr(s, m, len, dick, h, horizontal, y0 = 0, frei = 4.5) {
  const b = (l, hh, d, a, y, q, mm = m, neig = 0) => (horizontal ? s.box(mm, l, hh, d, a, y, q, 0, neig) : s.box(mm, d, hh, l, q, y, a, 0, 0, -neig));
  b(len, 0.95, dick + 0.36, 0, y0 + 0.47, 0); b(len, 0.2, dick + 0.24, 0, y0 + h * 0.66, 0);
  const n = Math.floor((len - 2 * frei) / 8) + 1, st = n > 1 ? (len - 2 * frei) / (n - 1) : 0; if (len < 2 * frei) return;
  for (let i = 0; i < n; i++) { const a = n > 1 ? -len / 2 + frei + i * st : 0; for (const q of [-1, 1]) { b(1.25, h * 0.6, 0.55, a, y0 + h * 0.3, q * (dick / 2 + 0.12)); b(1.25, 0.16, 0.85, a, y0 + h * 0.6 + 0.12, q * (dick / 2 + 0.02), m, q * 0.75); if (i < n - 1) b(0.16, 1.15, 0.06, a + st / 2, y0 + h * 0.8, q * (dick / 2 + 0.01), scharte()); } }
}
const scharte = () => (TUCH.has('s') ? TUCH.get('s') : (TUCH.set('s', new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 1 })), TUCH.get('s')));
// ---------------------------------------------------------------- Einzelne Bauformen (Ursprung am Boden, Mitte)
const reihe = (i) => { let r = 101 + i * 7919; return () => (r = (r * 16807) % 2147483647) / 2147483647; }, glatt = (c, k = 0.55) => { const key = 'g' + c + k; if (!TUCH.has(key)) TUCH.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: k, metalness: 0.7 })); return TUCH.get(key); };
/** Mauerrest: abgetreppte, gebrochene Krone, Fensterloch, Schutt am Fuss */
export function ruinenwand(s, m, w, d, h, saat) {
  const R = reihe(saat), n = Math.max(4, Math.round(w / 0.7)), b = w / n, gipfel = R(); for (let i = 0; i < n; i++) { const u = i / (n - 1), k = Math.max(0.22, 1 - Math.abs(u - gipfel) * 1.05 - R() * 0.24), hh = h * k + 1, x = -w / 2 + (i + 0.5) * b; s.box(m, b + 0.03, hh, d * (0.86 + R() * 0.12), x, hh / 2 - 1, 0); s.box(m, b * 0.75, 0.3, d * 0.6, x + (R() - 0.5) * 0.2, h * k + 0.08, (R() - 0.5) * d * 0.3, R() * 0.5, (R() - 0.5) * 0.3); }
  for (let i = 0; i < 12; i++) { const k = 0.18 + R() * 0.42; s.box(m, k * 1.3, k * 0.8, k, (R() - 0.5) * (w + 1.4), k * 0.25, (R() < 0.5 ? -1 : 1) * (d / 2 + R() * 0.7), R() * 6, R() * 0.7, R() * 0.5); }
}
/** Zellenbau: Mauerblock mit Gittertuer, Fensterschlitzen und Steindach */
export function zelle(s, w, d, h, m) {
  const ei = glatt(0x101012), nacht = scharte(); s.box(m, w, h + 1, d, 0, h / 2 - 0.5, 0); s.box(m, w + 0.3, 0.3, d + 0.3, 0, h, 0); s.box(m, w + 0.16, 0.5, d + 0.16, 0, 0.25, 0);
  for (const q of [-1, 1]) { s.box(nacht, 1.1, 2, 0.04, 0, 1.05, q * (d / 2 + 0.005)); for (let i = 0; i < 6; i++) s.box(ei, 0.04, 2, 0.04, -0.48 + i * 0.19, 1.05, q * (d / 2 + 0.05)); for (const y of [0.3, 1.05, 1.8]) s.box(ei, 1.1, 0.06, 0.05, 0, y, q * (d / 2 + 0.06)); s.box(m, 1.5, 0.26, 0.24, 0, 2.2, q * (d / 2 + 0.06)); s.box(nacht, 0.04, 0.45, 0.8, q * (w / 2 + 0.005), h * 0.68, 0); for (let i = 0; i < 4; i++) s.box(ei, 0.04, 0.45, 0.04, q * (w / 2 + 0.04), h * 0.68, -0.3 + i * 0.2); }
}
/** Schmiedeesse: gemauerter Herd mit Glut, Rauchfang und Blasebalg */
export function esse(s) {
  const m = pbr('bruch', 0x4a4038), g = new THREE.CylinderGeometry(0.32, 1.05, 1.3, 4, 1, true); g.rotateY(Math.PI / 4); s.box(m, 2.4, 0.95, 1.7, 0, 0.47, 0); for (const x of [-1.05, 1.05]) s.box(m, 0.3, 1.5, 0.4, x, 1.6, 0.62); s.box(m, 2.5, 1.5, 0.3, 0, 1.6, 0.75); s.add(g, m, 0, 2.95, 0.2); s.box(m, 0.62, 1.6, 0.62, 0, 4.2, 0.2);
  s.box(new THREE.MeshBasicMaterial({ color: 0xff5a14 }), 1.3, 0.05, 0.8, 0, 0.96, 0); const h = holz(); s.box(h, 0.7, 0.1, 1.1, 1.75, 0.95, 0, 0, 0.12); s.box(h, 0.7, 0.1, 1.1, 1.75, 0.6, 0); s.box(tuch(0x4a3020), 0.6, 0.3, 0.95, 1.75, 0.78, 0); for (let i = 0; i < 4; i++) s.box(glatt(0x18181a), 0.03, 0.9, 0.03, -1.35, 0.7, -0.5 + i * 0.25, 0, 0, 0.18);
}
export function amboss(s) {
  const e = glatt(0x1c1c20, 0.42); s.add(new THREE.CylinderGeometry(0.34, 0.38, 0.55, 10), pbr('rinde', 0x5a4a3a), 0, 0.27, 0); s.box(e, 0.3, 0.12, 0.24, 0, 0.6, 0); s.box(e, 0.17, 0.12, 0.15, 0, 0.71, 0); s.box(e, 0.52, 0.13, 0.2, 0, 0.83, 0); const k = new THREE.ConeGeometry(0.075, 0.32, 9); k.rotateZ(Math.PI / 2); s.add(k, e, -0.42, 0.85, 0); s.box(holz(), 0.03, 0.03, 0.42, 0.1, 0.91, 0.02, 0.5); s.box(e, 0.09, 0.08, 0.16, 0.2, 0.94, 0.2, 0.5);
  s.add(new THREE.CylinderGeometry(0.34, 0.3, 0.55, 12), pbr('bretter', 0x4a3424), 1.1, 0.27, 0.3); s.add(new THREE.CylinderGeometry(0.31, 0.31, 0.02, 12), glatt(0x0a1012, 0.1), 1.1, 0.5, 0.3);
}
/** Dampfkessel mit Nieten, Rohr und Zahnraedern auf gemauertem Sockel */
export function kessel(s, i) {
  const m = pbr('mauer', 0x5a5046), e = glatt(0x2a2220, 0.6), k = glatt(0x4a2c16, 0.5), Z = (a, b, h, n = 18) => new THREE.CylinderGeometry(a, b, h, n), lieg = (g) => { g.rotateZ(Math.PI / 2); return g; };
  s.box(m, 4.8, 1.6, 4.4, 0, -0.1, 0); s.add(lieg(Z(1.15, 1.15, 3.6)), e, 0, 1.85, 0.4); for (const x of [-1.8, 1.8]) s.add(new THREE.SphereGeometry(1.15, 16, 9), e, x, 1.85, 0.4, 0, 0, 0, 0.32, 1, 1); for (const x of [-1.4, -0.45, 0.5, 1.4]) s.add(lieg(Z(1.19, 1.19, 0.12)), k, x, 1.85, 0.4);
  s.add(Z(0.24, 0.3, 2.4, 12), e, -1.1, 3.7, 0.4); s.add(Z(0.34, 0.34, 0.14, 12), k, -1.1, 4.85, 0.4); s.add(Z(0.11, 0.11, 2.2, 8), k, 1.2, 1.7, -1.35); s.add(lieg(Z(0.11, 0.11, 1.9, 8)), k, 0.3, 2.75, -1.35); for (const y of [0.9, 2.2]) s.add(Z(0.17, 0.17, 0.12, 8), e, 1.2, y, -1.35);
  for (const [x, y, r, n] of [[-1.35, 1.55, 0.85, 16], [-0.1 + (i % 2) * 0.12, 1.25, 0.5, 10]]) { const g = Z(r, r, 0.16, 20); g.rotateX(Math.PI / 2); s.add(g, k, x, y, -1.75); const nab = Z(0.14, 0.14, 0.4, 8); nab.rotateX(Math.PI / 2); s.add(nab, e, x, y, -1.75); for (let q = 0; q < n; q++) { const a = q / n * 2 * Math.PI; s.box(k, 0.13, 0.16, 0.15, x + Math.cos(a) * (r + 0.06), y + Math.sin(a) * (r + 0.06), -1.75, 0, 0, a - Math.PI / 2); } }
  s.box(scharte(), 0.7, 0.5, 0.05, 0, 0.35, -2.21); s.box(k, 0.85, 0.07, 0.08, 0, 0.64, -2.22);
}
export function grabstein(s, i) {
  const R = reihe(i + 3), m = pbr('fels', 0x8a857a), f = new THREE.Shape(), w = 0.36, h = 0.7 + R() * 0.45; f.moveTo(-w, -0.4); f.lineTo(w, -0.4); f.lineTo(w, h); f.quadraticCurveTo(w, h + 0.34, 0, h + 0.36); f.quadraticCurveTo(-w, h + 0.34, -w, h); const g = new THREE.ExtrudeGeometry(f, { depth: 0.16, bevelEnabled: false }), n = (R() - 0.5) * 0.34; s.add(g, m, 0, 0, 0, n, (R() - 0.5) * 0.4, n * 0.6);
  s.add(new THREE.SphereGeometry(1, 10, 6), pbr('schlamm', 0x4a4038), 0, -0.02, 1.05, 0, 0, 0, 0.5, 0.16, 0.95); if (i % 3 === 0) s.box(m, 1.0, 0.14, 0.5, 0, 0.05, 0.05);
}
/** Unregelmaessiger Felsblock: verbeulte Kugel in den angegebenen Massen */
export function fels(s, w, d, h, i) {
  // Kugel mit schraegen Schnittflaechen: Bruchkanten statt Beulen, darueber feine Unebenheit
  const R = reihe(i * 7 + 5), g = new THREE.IcosahedronGeometry(1, 7), p = g.attributes.position, uv = new Float32Array(p.count * 2), E = Array.from({ length: 15 }, () => { const a = R() * 6.283, y = R() * 1.7 - 0.7, r = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.cos(a) * r, y, Math.sin(a) * r, 0.62 + R() * 0.26]; });
  for (let q = 0; q < p.count; q++) { const x = p.getX(q), y = p.getY(q), z = p.getZ(q); let k = 1; for (const [a, b, c, e] of E) { const c0 = a * x + b * y + c * z; if (c0 > 0.05) k = Math.min(k, e / c0); } k *= 1 + 0.030 * Math.sin(x * 7 + i) * Math.sin(y * 8 + 1) * Math.sin(z * 7.5 + i * 2) + 0.022 * Math.sin(y * 17 + x * 3 + i); p.setXYZ(q, x * k * w * 0.66, (y * k * 0.70 + 0.36) * h, z * k * d * 0.66); uv[q * 2] = (x + z * 0.6) * w * 0.22; uv[q * 2 + 1] = y * h * 0.3 + z * 0.15; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); glaette(g); s.add(g, blockMaterial(), 0, 0, 0);
}
/** Offener Unterstand: vier Pfosten, durchhaengende Plane, darunter Tisch und Vorrat */
export function unterstand(s, w, d, farbe) {
  const bh = holz(), t = tuch(farbe); for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(bh, 0.12, z > 0 ? 2.15 : 2.7, 0.12, x * w / 2, z > 0 ? 1.07 : 1.35, z * d / 2);
  const g = new THREE.PlaneGeometry(w + 0.7, d + 0.9, 8, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w + 0.7) * 2, v = p.getY(i) / (d + 0.9) * 2; p.setZ(i, -0.26 * (1 - u * u) * (1 - v * v) + 0.03 * Math.sin(i * 5.1)); } g.rotateX(-Math.PI / 2); g.computeVertexNormals(); s.add(g, t, 0, 2.52, 0, Math.atan2(0.55, d), 0, 0);
  s.box(pbr('bretter', 0x5a4430), w * 0.6, 0.08, 0.8, 0, 0.86, -d * 0.2); for (const x of [-1, 1]) s.box(bh, 0.08, 0.84, 0.7, x * w * 0.26, 0.42, -d * 0.2);
}
export function marktstand(s, w, d, h, color, seed) {
  const bh = holz(), t = tuch([0x3e1a14, 0x35352a, 0x4c4232, 0x262c32, 0x40301e][seed % 5]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(bh, 0.13, z > 0 ? h : h + 0.5, 0.13, x * (w / 2 - 0.1), (z > 0 ? h : h + 0.5) / 2, z * (d / 2 - 0.1));
  s.box(t, w + 0.5, 0.04, d + 1, 0, h + 0.3, 0.1, 0, Math.atan2(0.5, d)); s.box(t, w + 0.5, 0.3, 0.03, 0, h - 0.13, d / 2 + 0.58);
  s.box(pbr('bretter', 0x6a5038), w - 0.2, 0.08, 1.1, 0, 0.95, d / 2 - 0.55); s.box(pbr('bretter', 0x5a4430), w - 0.3, 0.85, 0.06, 0, 0.48, d / 2 - 0.08); s.box(pbr('bretter', 0x5a4430), w - 0.2, h * 0.8, 0.06, 0, h * 0.42, -d / 2 + 0.1);
  for (let i = 0; i < 9; i++) { const c = [0x7a5a2a, 0x5a2a1a, 0x4a5a2a, 0x8a7a5a][(i + seed) % 4]; s.add(new THREE.SphereGeometry(0.13, 7, 5), tuch(c), -w / 2 + 0.5 + i * (w - 1) / 8, 1.08, d / 2 - 0.5 + ((i * 7) % 3 - 1) * 0.2, 0, 0, 0, 1, 0.8, 1); }
}
/** Rundzelt aus genaehten Bahnen: durchhaengendes Tuch, offener Eingang nach +z, Mast, Naehte, Abspannung mit Heringen */
export function zelt(s, r, color) {
  const t = tuch(color), bh = holz(), n = 10, R = [[1, 0], [0.975, 0.2], [0.95, 0.42], [0.66, 0.66], [0.38, 0.95], [0.16, 1.2], [0.03, 1.38]], P = [], I = [], an = (i) => (i - 0.5) / n * Math.PI * 2, wind = (i, k) => 0.02 * Math.sin(i * 2.7 + k * 1.3);
  const ort = (k, i, q) => { const a = an(i) + q / 2 / n * Math.PI * 2, [w, h] = R[k], d = q === 1 ? 1 - (k > 1 && k < 6 ? 0.075 : 0.035) : 1.0 + wind(i, k); return [Math.sin(a) * w * r * d, h * r - (q === 1 && k === 2 ? 0.035 * r : 0), Math.cos(a) * w * r * d]; };
  const flaeche = (p, q, u, v) => { const b = P.length / 3; P.push(...p, ...q, ...u, ...v); I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); };
  for (let i = 0; i < n; i++) for (let q = 0; q < 2; q++) for (let k = i ? 0 : 3; k < R.length - 1; k++) flaeche(ort(k, i, q), ort(k, i, q + 1), ort(k + 1, i, q), ort(k + 1, i, q + 1));
  for (const e of [-1, 1]) { const i = e < 0 ? 0 : 1, oben = ort(3, i, 0), mi = ort(2, i, 0), un = ort(0, i, 0), weg = (p, a, z) => [p[0] + e * a * r, p[1], p[2] + z * r]; flaeche(mi, weg(mi, 0.05, 0.13), oben, weg(oben, -0.05, 0.05)); flaeche(un, weg(un, 0.10, 0.24), mi, weg(mi, 0.05, 0.13)); } // zurueckgeschlagene Eingangsbahnen
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((_, i) => (i % 3 ? [] : [P[i] / 2, P[i + 1] / 2])), 2)); g.setIndex(I); g.computeVertexNormals(); s.add(g, t, 0, 0, 0);
  const stab = (m, a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).divideScalar(l); s.roh(new THREE.CylinderGeometry(d, d, l, 3, 1, true), m, new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v), new THREE.Vector3(1, 1, 1))); }, seil = tuch(0x57482f), saum = tuch(0x2c2519);
  for (let i = 0; i < n; i++) { for (let k = 0; k < R.length - 1; k++) stab(saum, ort(k, i, 0), ort(k + 1, i, 0), 0.013); stab(saum, ort(2, i, 0), ort(2, i, 1), 0.016); stab(saum, ort(2, i, 1), ort(2, i, 2), 0.016);
    const a = an(i), o = ort(2, i, 0), w = r + 0.42; stab(seil, o, [Math.sin(a) * w, 0.05, Math.cos(a) * w], 0.009); s.box(bh, 0.045, 0.3, 0.045, Math.sin(a) * w, 0.07, Math.cos(a) * w, a, 0.35); }
  s.add(new THREE.CylinderGeometry(0.045, 0.06, r * 1.38 + 0.35, 7), bh, 0, r * 0.69 + 0.17, 0); s.add(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 8), bh, 0, r * 1.38, 0);
  s.add(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.03, n), tuch(0x2e2a20), 0, 0.02, 0); s.box(tuch(0x4a3a28), r * 0.42, 0.12, r * 1.0, -r * 0.42, 0.09, -r * 0.12, 0.25); s.box(tuch(0x3a3024), r * 0.42, 0.1, r * 1.0, r * 0.42, 0.08, -r * 0.18, -0.3); // Bodentuch und zwei Lager
}

// ---------------------------------------------------------------- Einrichtung (GLB, instanziert)
export class Einrichtung {
  constructor(scene) { this.scene = scene; this.list = new Map(); this.meshes = []; }
  /** x,z in Szenenkoordinaten */
  stell(model, x, y, z, ry = 0, s = 1, drin = false) { if (drin) model += '!'; if (!this.list.has(model)) this.list.set(model, []); this.list.get(model).push([x, y, z, ry, s]); }
  async laden() {
    const L = new GLTFLoader();
    await Promise.all([...this.list].map(([name, list]) => new Promise((ok) => L.load(BASE + 'models/' + name.split(/[#!]/)[0] + '.glb', (g) => { this.setze(g.scene, list, name); if (!name.includes('#')) this.merke(g.scene, name.split('!')[0]); ok(); }, undefined, () => ok()))));
  }
  /** Kopie eines Moebels mit geteilter Geometrie (Innenausbau der Buergerhaeuser) */
  kopie(name) { const v = this.vorlage && this.vorlage.get(name); if (!v) return null; const g = new THREE.Group(); for (const [geo, mt, m] of v) { const o = new THREE.Mesh(geo, mt); o.matrixAutoUpdate = false; o.matrix.copy(m); o.receiveShadow = true; g.add(o); } return g; }
  merke(src, name) { const v = []; src.updateMatrixWorld(true); src.traverse((n) => { if (n.isMesh) v.push([n.geometry, n.material, n.matrixWorld.clone()]); }); (this.vorlage = this.vorlage || new Map()).set(name, v); }
  setze(src, list, name) {
    src.traverse((n) => { if (n.isMesh && n.material.transmission > 0) { n.material.transmission = 0; n.material.transparent = true; n.material.opacity = 0.35; n.material.depthWrite = false; } }); // durchscheinendes Glas liesse three.js die ganze Szene ein zweites Mal zeichnen
    src.updateMatrixWorld(true); const drin = name.endsWith('!'), klein = !/felsen|stumpf|stamm|tor|gitter|strauch|farn|gras/.test(name), Z = drin ? 40 : klein || /stumpf|stamm/.test(name) ? 90 : 220, cells = new Map(); if (name.startsWith('bank')) src.traverse((n) => { if (n.isMesh) n.material.color.setRGB(0.42, 0.62, 0.5); }); const TON = { tisch: [0.3, 0.42, 0.45], hocker: [0.45, 0.5, 0.5], bett: [0.5, 0.46, 0.4], regal: [0.42, 0.36, 0.26] }[name.split(/[#!]/)[0]]; if (TON) src.traverse((n) => { if (n.isMesh) n.material.color.setRGB(...TON); }); for (const e of list) { const k = Math.floor(e[0] / Z) + ':' + Math.floor(e[2] / Z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); }
    if (name.startsWith('felsen')) src.traverse((n) => { if (n.isMesh) { gestein(n.material); glaette(n.geometry); } }); /* matte Blaetter: die Vorlage glaenzt wie lackiert */ if (name.startsWith('strauch')) src.traverse((n) => { if (n.isMesh) { n.material.roughnessMap = null; n.material.roughness = 0.95; n.material.color.setRGB(0.62, 0.66, 0.50); n.material.normalScale.set(0.5, 0.5); } });
    // 'name#k' stellt nur das k-te Teilnetz auf, waagerecht zentriert (z. B. einzelner Fels)
    const nr = name.includes('#') ? +name.split('#')[1] : -1; let k = -1;
    const o = new THREE.Object3D(), m = new THREE.Matrix4(); src.traverse((n) => { if (!n.isMesh) return; k++; if (nr >= 0) { if (k !== nr) return; n.matrixWorld.elements[12] = n.matrixWorld.elements[14] = 0; } if (n.material.map) n.material.map.anisotropy = 4;
      for (const c of cells.values()) { const g = n.geometry.clone(), im = new THREE.InstancedMesh(g, n.material, c.length), box = new THREE.Box3(); c.forEach((e, i) => { o.position.set(e[0], e[1], e[2]); o.rotation.set(0, e[3], 0); o.scale.setScalar(e[4]); o.updateMatrix(); im.setMatrixAt(i, m.multiplyMatrices(o.matrix, n.matrixWorld)); box.expandByPoint(o.position); }); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 9; im.receiveShadow = true; im.castShadow = !drin; im.userData.weit = drin ? 34 : /felsen|tor|gitter/.test(name) ? 420 : /stumpf|stamm/.test(name) ? 170 : klein ? 75 : 130; this.scene.add(im); this.meshes.push(im); } });
  }
  sicht(px, pz) { for (const m of this.meshes) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x - px, b.center.z - pz) < m.userData.weit + b.radius; } }
}
