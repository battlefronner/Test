// Haeuser, Mauern, Marktstaende und Einrichtung: Bauteile in Ortskoordinaten (x Ost, y Hoehe, z = -Nord), je Material zu einem Netz verschmolzen.
import { pbr, setFor } from './material.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
const THREE = window.THREE;
const BASE = new URL('../../assets/', import.meta.url).href;

export function worldUV(geo, w, h, d, unit = 3) {
  const uv = geo.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / unit, uv.getY(i) * dims[f][1] / unit); }
  uv.needsUpdate = true; return geo;
}
export const FENSTER = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.18, metalness: 0.1, emissive: 0xff9a3c, emissiveIntensity: 0 });
// Innenseite der Scheiben: tags Himmelslicht (Staerke setzt die Lichtsteuerung)
export const FENSTER_INNEN = new THREE.MeshBasicMaterial({ color: 0xffffff });
export const EISEN = new THREE.MeshStandardMaterial({ color: 0x2e2d2e, roughness: 0.6, metalness: 0.7 });
/** Wettergegerbtes Tuch: gedeckte Farbe, Webstreifen, Flecken und dunkle Saeume in Weltkoordinaten */
function plane(c) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear().multiplyScalar(1.15), roughness: 0.97, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTp=(modelMatrix*vec4(position,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp; float th(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float tn(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }')
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 q=vTp.xz+vTp.y*0.7; float bahn=step(0.5,fract(vTp.x*0.62)); float fl=tn(q*1.3)*0.6+tn(q*4.1)*0.4, w=tn(vec2(q.x*60.0,q.y*9.0)); diffuseColor.rgb*=(0.62+0.6*fl)*(0.86+0.26*w)*mix(1.0,0.74,bahn); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.045,0.036,0.026),smoothstep(0.62,0.9,tn(q*0.9+9.0))*0.55); }');
  };
  return m;
}
const TUCH = new Map(); const tuch = (c) => { if (!TUCH.has(c)) TUCH.set(c, plane(c)); return TUCH.get(c); };

/** Sammelt Geometrien je Material */
const SAMMEL = new Map();
function sammel(mat) {
  const k = mat && mat.userData && mat.userData.sammel; if (!k) return mat; if (SAMMEL.has(k)) return SAMMEL.get(k);
  const m = mat.clone(); m.onBeforeCompile = mat.onBeforeCompile; m.color.setRGB(1, 1, 1); m.vertexColors = true; m.userData = { ...mat.userData, sammel: null }; SAMMEL.set(k, m); return m;
}
export class Satz {
  constructor() { this.m = new Map(); this.o = new THREE.Object3D(); this.versatz = 0; }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { const o = this.o; o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); return this.roh(geo, mat, o.matrix); }
  roh(geo, mat, matrix) { if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push([geo, matrix.clone()]); return this; }
  box(mat, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { const g = worldUV(new THREE.BoxGeometry(w, h, d), w, h, d); const uv = g.attributes.uv, s = (this.versatz = (this.versatz + 0.37) % 1); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + s, uv.getY(i) + s * 0.6); return this.add(g, mat, x, y, z, rx, ry, rz); }
  /** Teile eines anderen Satzes versetzt uebernehmen */
  uebernehme(z, x, y, zz) { const v = new THREE.Matrix4().makeTranslation(x, y, zz); for (const [m, l] of z.m) { if (!this.m.has(m)) this.m.set(m, []); const t = this.m.get(m); for (const [g, q] of l) t.push([g, q.premultiply(v)]); } }
  /** -> [[material, geometrie]] */
  bauen() {
    // Bauteile gleicher Oberflaeche in verschiedenen Toenungen: Farbe in die Eckpunkte, ein Material, ein Zeichenaufruf
    const m0 = this.m, ton = new Map(); this.m = new Map(); for (const [mat, l] of m0) { const g = sammel(mat); if (!this.m.has(g)) this.m.set(g, []); const q = this.m.get(g); for (const e of l) { if (g !== mat) ton.set(e, mat.color); q.push(e); } }
    const out = []; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const [mat, list] of this.m) {
      let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = mat.vertexColors ? new Float32Array(nv * 3) : null, I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let a = 0, b = 0;
      for (const e of list) { const [g, m] = e, fc = C && ton.get(e); if (fc) for (let i = 0; i < g.attributes.position.count; i++) C.set([fc.r, fc.g, fc.b], (a + i) * 3); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; nm.getNormalMatrix(m);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.set([v.x, v.y, v.z], (a + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], (a + i) * 3); if (u) { U[(a + i) * 2] = u.getX(i); U[(a + i) * 2 + 1] = u.getY(i); } }
        const spiegel = m.determinant() < 0; if (g.index) { for (let i = 0; i < g.index.count; i += 3) { const t = [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)]; if (spiegel) t.reverse(); I[b++] = t[0] + a; I[b++] = t[1] + a; I[b++] = t[2] + a; } } else for (let i = 0; i < p.count; i++) I[b++] = i + a;
        a += p.count; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); out.push([mat, g]);
    }
    return out;
  }
  in(group, x = 0, y = 0, z = 0) { for (const [m, g] of this.bauen()) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; group.add(o); } }
}

const holz = () => pbr('bretter', 0x4a3424), dunkel = () => pbr('bretter', 0x33251b);
/** Satteldach: First entlang der langen Seite; Dachueberstand 0,55 m */
export function satteldach(s, w, d, h, dach, wand) {
  const quer = d > w, L = Math.max(w, d), B = Math.min(w, d), f = Math.min(7.5, B * 0.52), u = 0.55, dm = pbr(setFor(dach, 'roof'), dach), sl = Math.hypot(B / 2 + u, f * (B / 2 + u) / (B / 2)), win = Math.atan2(f, B / 2), ry = quer ? Math.PI / 2 : 0, bh = holz();
  for (const k of [1, -1]) { const g = worldUV(new THREE.BoxGeometry(L + 2 * u, 0.16, sl), L + 2 * u, 0.16, sl), m = new THREE.Matrix4(), q = new THREE.Matrix4().makeRotationY(ry), y = h + f - (sl / 2) * Math.sin(win) + 0.05, z = k * (sl / 2) * Math.cos(win); m.makeRotationX(k * win); if (k < 0) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI)); m.premultiply(new THREE.Matrix4().makeTranslation(0, y, z)); m.premultiply(q); s.roh(g, dm, m); }
  // Giebeldreiecke (0,3 m stark, von innen sichtbar) und Balken
  const t = new THREE.Shape(); t.moveTo(-B / 2, 0); t.lineTo(B / 2, 0); t.lineTo(0, f); const gg = new THREE.ExtrudeGeometry(t, { depth: 0.3, bevelEnabled: false }); { const uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3); }
  for (const k of [1, -1]) { const m = new THREE.Matrix4().makeRotationY(Math.PI / 2 + ry), p = new THREE.Matrix4().makeTranslation((quer ? 0 : k * (L / 2 - 0.15) - 0.15), h, (quer ? k * (L / 2 - 0.15) + 0.15 : 0)); s.roh(gg, wand, p.multiply(m)); }
  s.box(bh, L + 2 * u + 0.1, 0.16, 0.16, 0, h + f + 0.12, 0, ry);
  for (const k of [1, -1]) for (const e of [1, -1]) { const m = new THREE.Matrix4().makeRotationX(e * win).premultiply(new THREE.Matrix4().makeTranslation(k * (L / 2 + u), h + f - (sl / 2) * Math.sin(win) + 0.02, e * (sl / 2) * Math.cos(win))).premultiply(new THREE.Matrix4().makeRotationY(ry)); s.roh(worldUV(new THREE.BoxGeometry(0.07, 0.26, sl), 0.07, 0.26, sl), bh, m); }
  return f;
}
/** Verziert ein Haus: Sockel, Fachwerk oder Eckquader, Fenster, Tuer, Dach, Schornstein.
 *  o: {w, d, floors, wand, dach, tuer: 'n|s|e|w', offen, seed, innen} */
export function hausDeko(s, o) {
  const { w, d, floors, wand, dach, tuer = 's', offen = true } = o; let r = (o.seed || 1) * 9301 + 49297; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 3; i++) R();
  const h = floors * 3, set = setFor(wand), wm = pbr(set, wand), fach = set === 'putz' || set === 'bretter' || (floors <= 2 && ((wand >> 16) & 255) - (wand & 255) >= 0x14), st = pbr('mauer', 0x6b655c), bh = R() < 0.5 ? holz() : dunkel(), T = 0.25;
  const seiten = { n: [w, 0, -d / 2 - 0, 0], s: [w, 0, d / 2, Math.PI], e: [d, w / 2, 0, -Math.PI / 2], w: [d, -w / 2, 0, Math.PI / 2] };
  for (const [k, [len, x, z, ry]] of Object.entries(seiten)) {
    // Seitensystem: a laengs der Wand, y Hoehe, v nach aussen
    const nx = k === 'e' ? 1 : k === 'w' ? -1 : 0, nz = k === 's' ? 1 : k === 'n' ? -1 : 0, tx = nz ? 1 : 0, tz = nx ? 1 : 0; void ry;
    const put = (m, a, y, v, l, hh, dd, rz = 0) => { const X = x + tx * a + nx * (T + v), Z = z + tz * a + nz * (T + v); s.box(m, l, hh, dd, X, y, Z, nx ? Math.PI / 2 : 0, 0, nx ? -rz : rz); };
    const istTuer = k === tuer, tw = 1.3;
    // Sockel
    if (istTuer) { const l = (len + 0.5 - tw) / 2; for (const e of [-1, 1]) put(st, e * (tw / 2 + l / 2), 0.28, 0.05, l, 0.7, 0.22); } else put(st, 0, 0.28, 0.05, len + 0.7, 0.7, 0.22);
    // Balkenwerk
    if (fach) {
      for (const e of [-1, 1]) put(bh, e * (len / 2 + 0.12), h / 2 + 0.3, 0.02, 0.24, h - 0.6, 0.16);
      for (let f = 1; f <= floors; f++) put(bh, 0, f * 3 - 0.1, 0.03, len + 0.5, 0.22, 0.18);
      const n = Math.max(2, Math.round(len / 2.6)); for (let f = 0; f < floors; f++) for (let i = 1; i < n; i++) { const a = -len / 2 + i * len / n; if (istTuer && f === 0 && Math.abs(a) < 1.1) continue; put(bh, a, f * 3 + 1.75, 0.01, 0.17, 2.3, 0.13); if (i === 1 || i === n - 1) put(bh, a + (i === 1 ? -1 : 1) * len / n / 2, f * 3 + 1.7, 0, Math.hypot(len / n, 2.2) - 0.25, 0.15, 0.11, (i === 1 ? 1 : -1) * Math.atan2(2.2, len / n)); }
    } else for (const e of [-1, 1]) for (let i = 0; i < h / 0.6; i++) put(st, e * (len / 2 + 0.06 - (i % 2) * 0.1), 0.9 + i * 0.6 - 0.3, 0.02, 0.55 + (i % 2) * 0.24, 0.5, 0.14);
    // Fenster
    const n = Math.max(1, Math.floor(len / (fach ? 2.6 : 3.4))), bh2 = fach ? bh : dunkel();
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const nn = fach ? Math.max(2, Math.round(len / 2.6)) : n, a = -len / 2 + (i + 0.5) * len / nn; if (i >= nn || (istTuer && f === 0 && Math.abs(a) < 1.6) || R() < 0.22 || o.blind || (fach && (i === 0 || i === nn - 1))) continue;
      const y = f * 3 + 1.75, fw = 0.8, fh = fach ? 1 : 1.25; put(FENSTER, a, y, -0.05, fw, fh, 0.13); if (offen) { put(FENSTER_INNEN, a, y, -2 * T - 0.02, fw, fh, 0.02); for (const q of [-1, 1]) { put(bh2, a + q * (fw / 2 + 0.05), y, -2 * T - 0.04, 0.12, fh + 0.2, 0.08); put(bh2, a, y + q * (fh / 2 + 0.05), -2 * T - 0.05, fw + 0.2, 0.12, 0.1); } put(bh2, a, y, -2 * T - 0.04, 0.05, fh, 0.05); put(bh2, a, y, -2 * T - 0.04, fw, 0.05, 0.05); }
      put(bh2, a, y + fh / 2 + 0.06, 0.03, fw + 0.26, 0.13, 0.12); put(fach ? bh2 : st, a, y - fh / 2 - 0.06, 0.07, fw + 0.32, 0.12, 0.24); for (const e of [-1, 1]) put(bh2, a + e * (fw / 2 + 0.05), y, 0.03, 0.1, fh, 0.11); put(bh2, a, y, 0.03, 0.05, fh, 0.05); put(bh2, a, y, 0.03, fw, 0.05, 0.05);
      if (R() < 0.6) for (const e of [-1, 1]) put(pbr('bretter', 0x3d3a30), a + e * (fw + 0.12), y, 0.05, fw / 2 + 0.04, fh + 0.06, 0.05);
    }
    // Tuer
    if (istTuer) {
      const hh = 2.25; for (const e of [-1, 1]) put(bh, e * (tw / 2 + 0.1), hh / 2, 0.04, 0.2, hh, 0.22); put(bh, 0, hh + 0.1, 0.05, tw + 0.5, 0.24, 0.26); put(st, 0, 0.05, 0.35, tw + 0.7, 0.14, 0.7);
      if (offen) { put(wm, 0, (hh + h) / 2 + 0.1, -T, tw, h - hh - 0.2, 0.5); const X = x + tx * (tw / 2 + 0.05) + nx * (T + 0.64), Z = z + tz * (tw / 2 + 0.05) + nz * (T + 0.64); s.box(dunkel(), 0.07, hh - 0.05, 1.22, X, hh / 2, Z, nx ? Math.PI / 2 + 0.12 : 0.12); }
      else { put(dunkel(), 0, hh / 2, 0, tw, hh, 0.08); for (const y of [0.5, 1.7]) put(EISEN, 0, y, 0.05, tw - 0.1, 0.07, 0.03); }
    }
  }
  const f = satteldach(s, w + 0.5, d + 0.5, h, dach, wm);
  if (R() < 0.8 || o.innen) { const quer = d > w, a = (R() < 0.5 ? -1 : 1) * Math.max(w, d) * 0.28, b = Math.min(w, d) * 0.16; s.box(st, 0.95, f + 1.4, 0.95, quer ? b : a, h + f * 0.55 + 0.6, quer ? a : b); s.box(st, 1.15, 0.2, 1.15, quer ? b : a, h + f * 1.05 + 1.25, quer ? a : b); }
  if (offen) { // Innenraum: Boden, Deckenbalken, Unterzuege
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
/** Offener Unterstand: vier Pfosten, durchhaengende Plane, darunter Tisch und Vorrat */
export function unterstand(s, w, d, farbe) {
  const bh = holz(), t = tuch(farbe); for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(bh, 0.12, z > 0 ? 2.15 : 2.7, 0.12, x * w / 2, z > 0 ? 1.07 : 1.35, z * d / 2);
  const g = new THREE.PlaneGeometry(w + 0.7, d + 0.9, 8, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w + 0.7) * 2, v = p.getY(i) / (d + 0.9) * 2; p.setZ(i, -0.26 * (1 - u * u) * (1 - v * v) + 0.03 * Math.sin(i * 5.1)); } g.rotateX(-Math.PI / 2); g.computeVertexNormals(); s.add(g, t, 0, 2.52, 0, Math.atan2(0.55, d), 0, 0);
  s.box(pbr('bretter', 0x5a4430), w * 0.6, 0.08, 0.8, 0, 0.86, -d * 0.2); for (const x of [-1, 1]) s.box(bh, 0.08, 0.84, 0.7, x * w * 0.26, 0.42, -d * 0.2);
}
export function marktstand(s, w, d, h, color, seed) {
  const bh = holz(), t = tuch([0x6a2a22, 0x5a5a3a, 0x7a6a4a, 0x3a4450, 0x6a4a2a][seed % 5]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(bh, 0.13, z > 0 ? h : h + 0.5, 0.13, x * (w / 2 - 0.1), (z > 0 ? h : h + 0.5) / 2, z * (d / 2 - 0.1));
  s.box(t, w + 0.5, 0.04, d + 1, 0, h + 0.3, 0.1, 0, Math.atan2(0.5, d)); s.box(t, w + 0.5, 0.3, 0.03, 0, h - 0.13, d / 2 + 0.58);
  s.box(pbr('bretter', 0x6a5038), w - 0.2, 0.08, 1.1, 0, 0.95, d / 2 - 0.55); s.box(pbr('bretter', 0x5a4430), w - 0.3, 0.85, 0.06, 0, 0.48, d / 2 - 0.08); s.box(pbr('bretter', 0x5a4430), w - 0.2, h * 0.8, 0.06, 0, h * 0.42, -d / 2 + 0.1);
  for (let i = 0; i < 9; i++) { const c = [0x7a5a2a, 0x5a2a1a, 0x4a5a2a, 0x8a7a5a][(i + seed) % 4]; s.add(new THREE.SphereGeometry(0.13, 7, 5), tuch(c), -w / 2 + 0.5 + i * (w - 1) / 8, 1.08, d / 2 - 0.5 + ((i * 7) % 3 - 1) * 0.2, 0, 0, 0, 1, 0.8, 1); }
}
export function zelt(s, r, color) { const t = tuch(color), n = 9; const g = new THREE.ConeGeometry(r, r * 1.35, n, 3, true); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - (p.getY(i) / (r * 1.35) + 0.5); p.setX(i, p.getX(i) * (1 - 0.18 * Math.sin(k * Math.PI))); p.setZ(i, p.getZ(i) * (1 - 0.18 * Math.sin(k * Math.PI))); } g.computeVertexNormals(); s.add(g, t, 0, r * 0.67, 0); const bh = holz(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; s.box(bh, 0.07, 1.1, 0.07, Math.cos(a) * 0.22, r * 1.35 + 0.35, Math.sin(a) * 0.22, 0, Math.sin(a) * 0.4, -Math.cos(a) * 0.4); } s.box(pbr('bretter', 0x2a1e14), 1, 1.7, 0.08, 0, 0.85, r * 0.82, 0, -0.5); }

// ---------------------------------------------------------------- Einrichtung (GLB, instanziert)
export class Einrichtung {
  constructor(scene) { this.scene = scene; this.list = new Map(); this.meshes = []; }
  /** x,z in Szenenkoordinaten */
  stell(model, x, y, z, ry = 0, s = 1, drin = false) { if (drin) model += '!'; if (!this.list.has(model)) this.list.set(model, []); this.list.get(model).push([x, y, z, ry, s]); }
  async laden() {
    const L = new GLTFLoader();
    await Promise.all([...this.list].map(([name, list]) => new Promise((ok) => L.load(BASE + 'models/' + name.split(/[#!]/)[0] + '.glb', (g) => { this.setze(g.scene, list, name); ok(); }, undefined, () => ok()))));
  }
  setze(src, list, name) {
    src.updateMatrixWorld(true); const drin = name.endsWith('!'), Z = drin ? 40 : 220, cells = new Map(); if (name.startsWith('bank')) src.traverse((n) => { if (n.isMesh) n.material.color.setRGB(0.42, 0.62, 0.5); }); const TON = { tisch: [0.3, 0.42, 0.45], hocker: [0.45, 0.5, 0.5], bett: [0.5, 0.46, 0.4] }[name.split(/[#!]/)[0]]; if (TON) src.traverse((n) => { if (n.isMesh) n.material.color.setRGB(...TON); }); for (const e of list) { const k = Math.floor(e[0] / Z) + ':' + Math.floor(e[2] / Z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); }
    // 'name#k' stellt nur das k-te Teilnetz auf, waagerecht zentriert (z. B. einzelner Fels)
    const nr = name.includes('#') ? +name.split('#')[1] : -1; let k = -1;
    const o = new THREE.Object3D(), m = new THREE.Matrix4(); src.traverse((n) => { if (!n.isMesh) return; k++; if (nr >= 0) { if (k !== nr) return; n.matrixWorld.elements[12] = n.matrixWorld.elements[14] = 0; } if (n.material.map) n.material.map.anisotropy = 4;
      for (const c of cells.values()) { const g = n.geometry.clone(), im = new THREE.InstancedMesh(g, n.material, c.length), box = new THREE.Box3(); c.forEach((e, i) => { o.position.set(e[0], e[1], e[2]); o.rotation.set(0, e[3], 0); o.scale.setScalar(e[4]); o.updateMatrix(); im.setMatrixAt(i, m.multiplyMatrices(o.matrix, n.matrixWorld)); box.expandByPoint(o.position); }); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 9; im.receiveShadow = true; im.castShadow = !drin; im.userData.weit = drin ? 34 : /felsen|stumpf|stamm|tor|gitter/.test(name) ? 420 : 130; this.scene.add(im); this.meshes.push(im); } });
  }
  sicht(px, pz) { for (const m of this.meshes) { const b = m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x - px, b.center.z - pz) < m.userData.weit + b.radius; } }
}
