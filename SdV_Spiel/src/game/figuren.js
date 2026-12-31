// Figuren mit Skelett (assets/chars, CC0 Quaternius, gebaut mit tools/assets/chars.mjs).
// Eine Person = ein Netz + ein Material (Atlas); Waffe und Schild haengen an den Handknochen.
import { schildAn, schildLage } from './schild.js';
import { straehnen, istHaar } from './haar.js';
import { GEWAND, STOFF, ZIVIL, teil, saumVon, ohneBeine, beineSchmal } from './gewand.js';
import { helm, ohneInseln, blech, brustplatte, turmschild } from './ruestung.js';
import { fluegel, zyklopenauge } from './gebein.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
const THREE = window.THREE;
const BASE = new URL('../../assets/', import.meta.url).href;

export const FIG = { fernAb: 26, ready: false, rigs: {}, teile: {}, clips: {}, atlas: null, gear: {}, tier: {} };

/** Seitenverkehrter Ablauf: Drehungen im Koerperrahmen an der Mittelebene spiegeln und zwischen links und rechts tauschen */
function spiegeln(c) {
  const N = FIG.names, n = N.length, R = FIG.rigs.m, Q = THREE.Quaternion, ruhe = R.rest.map(([, q]) => new Q().fromArray(q)), welt = [], W = N.map(() => new Q()), S = N.map(() => new Q()), a = new Q(), v = new THREE.Vector3(), q = new Int16Array(c.q.length), p = new Float32Array(c.p.length);
  const paarB = N.map((x) => { const i = N.indexOf(x.replace(/_([lr])$/, (_, s) => (s === 'l' ? '_r' : '_l'))); return i < 0 ? N.indexOf(x) : i; }); for (let i = 0; i < n; i++) welt.push(R.parent[i] < 0 ? ruhe[i].clone() : welt[R.parent[i]].clone().multiply(ruhe[i]));
  for (let f = 0; f < c.bilder; f++) {
    for (let i = 0; i < n; i++) { if (i) a.fromArray(c.q, (f * n + i) * 4).normalize(); else a.copy(ruhe[0]); if (R.parent[i] < 0) W[i].copy(a); else W[i].copy(W[R.parent[i]]).multiply(a); }
    for (let i = 0; i < n; i++) { const b = paarB[i]; S[i].copy(W[b]).multiply(a.copy(welt[b]).invert()); S[i].y *= -1; S[i].z *= -1; S[i].multiply(welt[i]); }
    for (let i = 0; i < n; i++) { if (R.parent[i] < 0) a.copy(S[i]); else a.copy(S[R.parent[i]]).invert().multiply(S[i]); a.normalize(); const o = (f * n + i) * 4; q[o] = a.x * 32767; q[o + 1] = a.y * 32767; q[o + 2] = a.z * 32767; q[o + 3] = a.w * 32767; if (f) { const u = o - n * 4; if (q[o] * q[u] + q[o + 1] * q[u + 1] + q[o + 2] * q[u + 2] + q[o + 3] * q[u + 3] < 0) for (let k = 0; k < 4; k++) q[o + k] = -q[o + k]; } }
    v.fromArray(c.p, f * 3).applyQuaternion(ruhe[0]); v.x *= -1; v.applyQuaternion(a.copy(ruhe[0]).invert()).toArray(p, f * 3);
  }
  return { ...c, q, p };
}
export async function loadFiguren(onStep = () => {}) {
  const [meta, bin, clips2, bin2, rmeta, rbin, atlas] = await Promise.all([
    fetch(BASE + 'chars/figuren.json').then((r) => r.json()), fetch(BASE + 'chars/figuren.bin').then((r) => r.arrayBuffer()), fetch(BASE + 'chars/clips2.json').then((r) => r.json()), fetch(BASE + 'chars/clips2.bin').then((r) => r.arrayBuffer()), fetch(BASE + 'chars/riese.json').then((r) => r.json()), fetch(BASE + 'chars/riese.bin').then((r) => r.arrayBuffer()),
    new Promise((ok, no) => new THREE.TextureLoader().load(BASE + 'chars/atlas.jpg', ok, undefined, no))]);
  atlas.flipY = false; atlas.encoding = THREE.sRGBEncoding; atlas.anisotropy = 4; FIG.atlas = atlas;
  const T = { pos: Float32Array, nor: Int8Array, uv: Uint16Array, j: Uint8Array, w: Uint8Array, z: Uint8Array, idx: Uint16Array, fern: Uint16Array };
  for (const [n, t] of Object.entries(meta.teile)) { const o = { n: t.n }; for (const k in T) o[k] = new T[k](bin, t[k][0], t[k][1]); if (/_brust/.test(n)) { o.idx = ohneInseln(o.pos, o.idx, 110); o.fern = ohneInseln(o.pos, o.fern, 24); } FIG.teile[n] = /_brust/.test(n) ? brustplatte(o, n[0]) : o; if (/_bauer/.test(n)) hemd(o, n[0]); }
  FIG.rigs = meta.rigs; FIG.names = meta.rigs.m.names;
  { const H = FIG.teile.m_kopf, B = FIG.teile.m_bauer; let uv = 0, d = 9; for (let v = 0; v < H.n; v++) if (H.z[v] === 1) { const e = Math.hypot(H.pos[v * 3] - 0.02, H.pos[v * 3 + 1] - 1.75, H.pos[v * 3 + 2] - 0.09); if (e < d) { d = e; uv = v; } }
    for (const [n, t] of Object.entries(rmeta)) { const o = { n: t.n, uv: new Uint16Array(t.n * 2) }; for (const k of ['pos', 'nor', 'j', 'w', 'z', 'idx', 'fern', 'karte']) o[k] = new (k === 'karte' ? Uint8Array : T[k])(rbin, t[k][0], t[k][1]); for (let v = 0; v < t.n; v++) { o.uv[v * 2] = H.uv[uv * 2]; o.uv[v * 2 + 1] = H.uv[uv * 2 + 1]; } FIG.teile[n] = o; } // geformter Oberkoerper der Zyklopen, tools/assets/riese.mjs
    const bleibt = (I) => { const o = []; for (let i = 0; i < I.length; i += 3) if ([0, 1, 2].every((k) => { const v = I[i + k] * 3, y = B.pos[v + 1]; return y < 1.02 || (Math.abs(B.pos[v]) > 0.655 && y > 1.2); })) o.push(I[i], I[i + 1], I[i + 2]); return Uint16Array.from(o); }; FIG.teile.m_riesenhose = { ...B, idx: bleibt(B.idx), fern: bleibt(B.fern) }; }
  for (const [n, c] of Object.entries(meta.clips)) FIG.clips[n] = { ...c, q: new Int16Array(bin, c.q[0], c.q[1]), p: new Float32Array(bin, c.p[0], c.p[1]) };
  for (const [n, c] of Object.entries(clips2)) { const C = FIG.clips[n] = { ...c, q: new Int16Array(bin2, c.q[0], c.q[1]), p: new Float32Array(bin2, c.p[0], c.p[1]) }; if (/anlehnen|rufen/.test(n)) for (let i = 1; i < C.p.length; i += 3) C.p[i] -= 0.38; } // Vorlage steht einen halben Meter hinter ihrem Ursprung
  for (const n of ['tod', 'treffer', 'treffer2', 'umgeworfen', 'stehen', 'arme', 'reden']) FIG.clips[n + '_s'] = spiegeln(FIG.clips[n]);
  for (const [n, a, b, w] of ZWISCHEN) FIG.clips[n] = mische(a, b, w);
  FIG.clips.kampf = mische('stehen', 'kampf', 0.5, 0.85); // die Vorlage hockt breitbeinig wie beim Ringen: aufrechter, Arme bleiben in Deckung
  FIG.pelvis = meta.animPelvis;
  onStep(); await loadGear();
  for (const k of ['m_bauer', 'm_jaeger', 'f_bauer', 'f_jaeger', 'm_schulter', 'f_schulter', 'm_kapuze', 'f_kapuze', ...ZIVIL, 'f_lang', 'f_knoten', 'f_kurz', 'm_kurz', 'm_scheitel']) { if (GEWAND.test(k)) teil(FIG, k); else if (istHaar(k)) { const L = [k[0] + '_bauer', k[0] + '_kopf', k]; geometry(L); geometry(L, false, true); } else geometry([k]); await new Promise((r) => setTimeout(r)); } // Rundung beim Laden rechnen, sonst ruckelt es, wenn jemand ins Bild kommt
  FIG.ready = true;
}

// ---------------------------------------------------------------- Ausruestung
// Griffachse = +Y nach oben (Klinge), Ursprung im Griff. rot/off/scale bringen das jeweilige Modell dorthin.
const GEARFILES = { estoc: { f: 'w_estoc' }, saebel: { f: 'w_saebel' }, dolch: { f: 'w_dolch' }, kolben: { f: 'w_kolben' }, hammer: { f: 'w_hammer' }, schild: { f: 'w_schild' } };
async function loadGear() {
  const L = new GLTFLoader();
  await Promise.all(Object.entries(GEARFILES).map(([k, c]) => new Promise((ok) => L.load(BASE + 'models/' + c.f + '.glb', (g) => { FIG.gear[k] = g.scene; ok(); }, undefined, () => ok()))));
}
const M = {}; // einfache Metall/Holz-Materialien fuer selbst gebaute Waffen
const steel = () => (M.s = M.s || new THREE.MeshStandardMaterial({ color: 0x74777d, map: blech().farbe, roughnessMap: blech().rau, roughness: 0.62, metalness: 0.9 }));
const iron = () => (M.i = M.i || new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.6, metalness: 0.8 }));
/** Holz der Schaefte: laengs laufende Maserung, Astaugen, dunkler Griffschmutz */
function maser() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const x = c.getContext('2d'), R = (i) => { const s = Math.sin(i * 91.7) * 43758.5; return s - Math.floor(s); }; x.fillStyle = '#a89a88'; x.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 90; i++) { const u = R(i) * 64, d = R(i + 200); x.strokeStyle = d > 0.6 ? 'rgba(225,210,186,0.22)' : 'rgba(44,30,18,' + (0.12 + d * 0.34) + ')'; x.lineWidth = 0.5 + R(i + 400) * 1.6; for (const o of [-64, 0, 64]) { x.beginPath(); for (let y = -8; y <= 520; y += 16) x.lineTo(u + o + Math.sin(y * Math.PI / 128 + i) * 2.2 * R(i + 600), y); x.stroke(); } }
  for (let i = 0; i < 4; i++) { const u = 10 + R(i + 800) * 44, v = 40 + R(i + 900) * 430; for (let k = 5; k > 0; k--) { x.strokeStyle = 'rgba(36,22,12,0.5)'; x.lineWidth = 1; x.beginPath(); x.ellipse(u, v, k * 0.9, k * 2.4, 0, 0, 7); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
const wood = () => (M.w = M.w || new THREE.MeshStandardMaterial({ color: 0x3a281a, map: maser(), roughness: 0.88 }));
const leather = () => (M.l = M.l || new THREE.MeshStandardMaterial({ color: 0x150e09, roughness: 0.9 }));
const dunkelleder = () => (M.d = M.d || new THREE.MeshStandardMaterial({ color: 0x060403, roughness: 0.6 }));
const mesh = (geo, m, p, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
const G = {};
function shape(name, pts, depth, bevel) { if (!G[name]) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); G[name] = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }); G[name].translate(0, 0, -depth / 2); } return G[name]; }
const cyl = (name, a, b, h, n = 8) => (G[name] = G[name] || new THREE.CylinderGeometry(a, b, h, n));
function blade(len, w, two) {
  const g = new THREE.Group(), k = two ? 0.17 : 0.06;
  mesh(shape('kl' + len, [[-w, 0], [-w * 0.72, len * 0.86], [0, len], [w * 0.72, len * 0.86], [w, 0]], 0.002, 0.004), steel(), g, 0, k + 0.03, 0);
  mesh(shape('pa' + len, [[-0.1 - w, 0], [-0.1 - w, 0.025], [0, 0.012], [0.1 + w, 0.025], [0.1 + w, 0], [0, -0.012]], 0.016, 0.004), iron(), g, 0, k, 0);
  mesh(cyl('gr' + two, 0.014, 0.016, two ? 0.3 : 0.15), leather(), g, 0, k - (two ? 0.16 : 0.08), 0); mesh(G.kn = G.kn || new THREE.SphereGeometry(0.026, 10, 8), iron(), g, 0, k - (two ? 0.33 : 0.18), 0);
  return g;
}
const TIP = { spear: [[-0.03, 0], [-0.045, 0.07], [0, 0.3], [0.045, 0.07], [0.03, 0]], pike: [[-0.02, 0], [-0.025, 0.05], [0, 0.26], [0.025, 0.05], [0.02, 0]], halberd: [[-0.03, -0.22], [-0.05, 0], [0, 0.34], [0.04, 0.02], [0.2, 0.08], [0.24, -0.1], [0.18, -0.26], [0.03, -0.16]], glaive: [[-0.02, 0], [-0.03, 0.4], [0.02, 0.52], [0.075, 0.3], [0.05, 0]] };
function makeWeapon(id) {
  const g = new THREE.Group(); g.userData.kind = id;
  if (id === 'sword') g.add(blade(0.82, 0.026, false));
  else if (id === 'greatsword' || id === 'flamberge') g.add(blade(1.2, 0.034, true));
  else if (id === 'rapier' && FIG.gear.estoc) g.add(fit('estoc')); else if (id === 'sabre' && FIG.gear.saebel) g.add(fit('saebel'));
  else if (id === 'rapier' || id === 'sabre') g.add(blade(0.9, 0.018, false));
  else if (id === 'knife') { if (FIG.gear.dolch) g.add(fit('dolch')); else g.add(blade(0.26, 0.018, false)); }
  else if (TIP[id] || id === 'staff') { const L = id === 'pike' ? 3.6 : id === 'staff' ? 1.8 : 2.2; mesh(cyl('st' + L, 0.015, 0.018, L, 7), wood(), g, 0, L * 0.18, 0); const top = L * 0.68; if (id === 'staff') mesh(cyl('sk', 0.024, 0.02, 0.1, 7), iron(), g, 0, top, 0); else { mesh(shape(id, TIP[id], 0.004, 0.006), steel(), g, 0, top + (id === 'halberd' ? 0.1 : 0), 0); mesh(cyl('tl', 0.021, 0.021, 0.16, 7), iron(), g, 0, top - 0.04, 0); } }
  else if (id === 'club') { if (FIG.gear.kolben) g.add(fit('kolben')); else mesh(cyl('kn', 0.045, 0.018, 0.65), wood(), g, 0, 0.25, 0); }
  else if (id === 'hammer') { mesh(cyl('hs', 0.018, 0.02, 0.9), wood(), g, 0, 0.28, 0); // Kopf: Mittelstueck, zwei achtkantige Bahnen mit breiter Schlagflaeche, Federn und Keil
    mesh(G.hk = G.hk || new THREE.BoxGeometry(0.075, 0.092, 0.075), iron(), g, 0, 0.7, 0); for (const q of [-1, 1]) { const b = mesh(cyl('hb', 0.050, 0.036, 0.075, 8), iron(), g, q * 0.072, 0.7, 0), k = mesh(cyl('hr', 0.054, 0.054, 0.016, 8), steel(), g, q * 0.112, 0.7, 0); b.rotation.z = k.rotation.z = -q * Math.PI / 2; mesh(G.hf = G.hf || new THREE.BoxGeometry(0.012, 0.22, 0.026), iron(), g, q * 0.017, 0.58, 0); }
    mesh(cyl('hw', 0.023, 0.022, 0.2, 9), leather(), g, 0, -0.02, 0); mesh(cyl('hn', 0.006, 0.02, 0.05, 6), steel(), g, 0, 0.765, 0); }
  else if (id === 'axe') { mesh(cyl('as', 0.016, 0.019, 0.8), wood(), g, 0, 0.24, 0); mesh(shape('ax', [[0.0, -0.05], [0.0, 0.05], [0.11, 0.13], [0.16, 0.03], [0.14, -0.1], [0.09, -0.09]], 0.008, 0.006), steel(), g, 0.005, 0.55, 0); }
  else if (id === 'bow') { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.72, 0.18), new THREE.Vector3(0, 0, -0.2), new THREE.Vector3(0, 0.72, 0.18)); mesh(G.bo = G.bo || new THREE.TubeGeometry(c, 16, 0.013, 6), wood(), g); mesh(cyl('se', 0.0025, 0.0025, 1.44, 4), leather(), g, 0, 0, 0.18); }
  else if (['crossbow', 'arquebus', 'musket', 'bayonet', 'shieldmusket'].includes(id)) {
    // Lauf zeigt entlang +Y (Griffachse), Schaft nach hinten
    const L = id === 'crossbow' ? 0.65 : 1.15; mesh(shape('sc' + L, [[-0.02, -0.38], [0.075, -0.4], [0.05, -0.12], [0.025, 0], [0.022, L * 0.8], [-0.018, L * 0.8], [-0.02, 0]], 0.03, 0.006), wood(), g);
    if (id === 'crossbow') { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.012, 0.32, -0.36), new THREE.Vector3(-0.012, 0.66, 0), new THREE.Vector3(-0.012, 0.32, 0.36)); mesh(G.ar = G.ar || new THREE.TubeGeometry(c, 14, 0.011, 5), iron(), g); mesh(cyl('as2', 0.0025, 0.0025, 0.72, 4), leather(), g, -0.02, 0.32, 0).rotation.x = Math.PI / 2; }
    else { mesh(cyl('la', 0.012, 0.016, L, 9), iron(), g, -0.028, L * 0.45, 0); mesh(G.sl = G.sl || new THREE.BoxGeometry(0.045, 0.1, 0.02), iron(), g, 0, -0.02, 0.028); if (id !== 'arquebus' && id !== 'musket') mesh(shape('ba', [[-0.012, 0], [0, 0.34], [0.012, 0]], 0.003, 0.002), steel(), g, -0.05, L, 0); }
  } else return null;
  return g;
}
const FIT = {}; export const setFit = (k, v) => { FIT[k] = v; };
function fit(k) { const o = FIG.gear[k].clone(true), c = FIT[k] || {}, g = new THREE.Group(); o.traverse((m) => { if (m.isMesh) m.castShadow = true; }); if (k === 'dolch' && o.children[1]) o.remove(o.children[1]); if (c.rot) o.rotation.set(...c.rot); if (c.off) o.position.set(...c.off); if (c.s) g.scale.setScalar(c.s); g.add(o); return g; }
function makeShield(id, color) {
  const g = new THREE.Group(); // Flaeche zeigt entlang +Z, Mitte im Griff
  const m = new THREE.MeshStandardMaterial({ color: tief(color, 1.8), roughness: 0.75, metalness: 0.1 });
  if (id === 'tower' || id === 'integrated') g.add(turmschild(m.color.clone().multiplyScalar(0.8).lerp(new THREE.Color(0.10, 0.10, 0.11), 0.25)));
  else if (id === 'shield' && FIG.gear.schild) { // Bemalung in der Zweitfarbe der Zugehoerigkeit statt ueberall Weiss
    const o = fit('schild'), f = tief(color || 0x6a5a48, 1.35), l = Math.max(0.02, f.r * 0.3 + f.g * 0.6 + f.b * 0.1); f.multiplyScalar(Math.min(6, 0.2 / l, 0.30 / Math.max(f.r, f.g, f.b, 0.01))).lerp(new THREE.Color(0.24, 0.23, 0.21), 0.3); o.traverse((x) => { if (x.isMesh) { const k = 'sb' + x.material.uuid + color; M[k] = M[k] || Object.assign(x.material.clone(), { color: f.clone().multiply(x.material.color) }); x.material = M[k]; } }); g.add(o);
  }
  else { const r = id === 'buckler' ? 0.2 : 0.36; const o = mesh(cyl('rs' + r, r, r, 0.025, 20), wood(), g); o.rotation.x = Math.PI / 2; mesh(new THREE.TorusGeometry(r, 0.012, 6, 22), iron(), g); mesh(G.bu = G.bu || new THREE.SphereGeometry(0.075, 12, 6, 0, 7, 0, 1.4), steel(), g, 0, 0, 0.01).rotation.x = Math.PI / 2; }
  return g;
}
function lathe(name, pts, n = 16) { return (G[name] = G[name] || new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n)); }
// Helme sitzen auf dem Kopfknochen (Ursprung Halsansatz des Kopfes, +Y nach oben, +Z Gesicht)
const makeHelmet = (kind, tint) => helm(kind, tint ? tief(tint, 1.9).multiplyScalar(0.55).lerp(new THREE.Color(0.10, 0.10, 0.11), 0.5) : null);

// ---------------------------------------------------------------- Material
const NOISE = `float fh(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float fn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x),mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x),f.y),mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x),mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/** Farbwerte wirken hier linear und damit zu hell: abdunkeln wie gefaerbtes, getragenes Tuch */
const tief = (c, e) => { const f = new THREE.Color(c); return f.setRGB(Math.pow(f.r, e), Math.pow(f.g, e), Math.pow(f.b, e)); };
// Kopf- und Koerperform je Person: glatte Verschiebungen im Ruheraum, damit Haar, Bart und Kragen mitgehen.
// uKopfA: Schaedelbreite, Kiefer, Nase, Wangen; uKopfB: Brauen, Kinn, Bauch, Narbe. Hoehen am Kopfnetz des Mannes gemessen (Nasenspitze 1,658, Brauen 1,712, Lippen 1,6235, Kinn 1,594), Frauen 4,3 cm tiefer
const GESTALT = `{ vec3 k = transformed; float y = k.y + uTief, ko = smoothstep(1.555,1.605,y);
  if (ko > 0.0) { float vorn = smoothstep(0.0,0.07,k.z), kief = (1.0-smoothstep(1.600,1.670,y))*ko, ax = abs(k.x);
    k.x *= 1.0 + ko*0.10*uKopfA.x + kief*0.22*uKopfA.y;
    float na = exp(-pow(k.x/0.016,2.0)-pow((y-1.660)/0.016,2.0))*smoothstep(0.080,0.105,k.z); k.z += na*0.012*uKopfA.z; k.y -= na*0.005*max(uKopfA.z,0.0); k.x *= 1.0 + na*0.30*uKopfA.z;
    float wa = exp(-pow((ax-0.05)/0.022,2.0)-pow((y-1.664)/0.020,2.0))*vorn; k.x += sign(k.x)*wa*0.008*uKopfA.w; k.z += wa*0.006*uKopfA.w;
    float br = exp(-pow((y-1.712)/0.011,2.0))*smoothstep(0.05,0.09,k.z); k.z += br*0.005*uKopfB.x;
    float ki = exp(-pow(k.x/0.03,2.0)-pow((y-1.594)/0.016,2.0))*vorn; k.z += ki*0.009*uKopfB.y; k.y -= ki*0.006*uKopfB.y;
    // Mimik: uMimik = Lid, Mund, Braue (minus: zornig), Mundwinkel
    if (zone < 2.5 && k.z > 0.02) { float M = uTief > 0.01 ? 1.6277 : 1.6235;
      float bo = exp(-pow((y-1.712)/0.012,2.0))*smoothstep(0.045,0.07,k.z)*(1.0-smoothstep(0.055,0.07,ax)), in_ = 1.0-smoothstep(0.012,0.042,ax); k.y += bo*uMimik.z*(uMimik.z < 0.0 ? 0.0045*in_-0.0008 : 0.0040); k.x *= 1.0 - bo*max(-uMimik.z,0.0)*in_*0.10; k.z += bo*max(-uMimik.z,0.0)*in_*0.0015;
      float wi = exp(-pow((ax-0.027)/0.011,2.0)-pow((y-M)/0.013,2.0)); k.y += wi*uMimik.w*0.0045; k.x += sign(k.x)*wi*max(uMimik.w,0.0)*0.0025;
      float ba2 = exp(-pow((ax-0.040)/0.016,2.0)-pow((y-1.655)/0.014,2.0)); k.z += ba2*max(uMimik.w,0.0)*0.0025; k.y += ba2*max(uMimik.w,0.0)*0.002;
      k.y -= kiefer*uMimik.y*0.0135; k.z -= kiefer*uMimik.y*0.0045; k.x *= 1.0 - exp(-pow((y-M)/0.014,2.0))*smoothstep(0.05,0.08,k.z)*uMimik.y*0.07; }
  }
  float ba = exp(-pow((y-1.06)/0.17,2.0))*(1.0-smoothstep(0.17,0.25,abs(k.x))); k.x *= 1.0+ba*0.20*uKopfB.z; k.z *= 1.0+ba*(k.z>0.0?0.42:0.12)*uKopfB.z;
  transformed = k; }`;
// Einaeugige: Augen, Brauen und Nasenwurzel des Menschenkopfs auf eine glatte Stirnflaeche ziehen, darin Augenhoehle mit Lidring und Brauenwulst
let _ARM = ''; const armzeile = () => { const N = FIG.names, i = (n) => N.indexOf(n), zu = (n) => { let e = i(n) + 1; while (e < N.length && /^(lowerarm|hand|index|middle|ring|pinky|thumb)/.test(N[e])) e++; return '(j > ' + (i(n) - 0.5).toFixed(1) + ' && j < ' + (e - 0.5).toFixed(1) + ')'; }; return (_ARM = 'float armTeil(float j){ return ' + zu('upperarm_l') + ' || ' + zu('upperarm_r') + ' ? 1.0 : 0.0; }\n'); };
/** Koerper der Zyklopen im Eckenprogramm: Schultern, Brustkorb, Nacken, Arme und Beine wachsen um ihre Knochen herum; Kopf bleibt. arm = Gewicht der Armknochen (die Schultergelenke ruecken in riese() nach aussen) */
const RIESE = `
float gk(float x, float m, float b){ x = (x-m)/b; return exp(-x*x); }
vec3 riesF(vec3 p, float arm){ float ax = abs(p.x), sx = sign(p.x), y = p.y; vec3 q = p; if (y > 1.60 && ax < 0.16) return p;
 float A = smoothstep(0.17,0.235,ax)*step(1.18,y); // Arm um die Achse y 1,456 z -0,068
 vec2 r = vec2(y-1.456, p.z+0.068); float d = 1.30 + 0.62*gk(ax,0.225,0.065) + 0.50*gk(ax,0.335,0.070) + 0.62*gk(ax,0.505,0.075) - 0.15*gk(ax,0.435,0.030); vec2 ra = r*d; ra.y += 0.016*gk(ax,0.335,0.055)*smoothstep(-0.02,0.04,r.y); // Bizeps nach vorn
 float T = smoothstep(0.90,1.02,y), brust = gk(y,1.36,0.14), bauch = gk(y,1.10,0.12), hals = smoothstep(1.47,1.53,y)*(1.0-smoothstep(1.565,1.60,y)); // Rumpf
 float fx = 1.14 + 0.24*brust + 0.12*bauch, fz = 1.16 + 0.26*brust + 0.20*bauch; fx = mix(fx, 1.42, hals); fz = mix(fz, 1.34, hals); float oben = 1.0-smoothstep(1.575,1.60,y); fx = mix(1.0, fx, oben); fz = mix(1.0, fz, oben);
 vec3 t = vec3(p.x*mix(fx, 1.0, arm), y + 0.055*gk(ax,0.085,0.055)*smoothstep(1.43,1.50,y)*(1.0-smoothstep(1.56,1.60,y)), (p.z+0.02)*fz-0.02); t.z += 0.022*gk(ax,0.085,0.055)*gk(y,1.365,0.055)*smoothstep(0.0,0.06,p.z); t.z -= 0.018*gk(ax,0.10,0.06)*gk(y,1.40,0.08)*smoothstep(0.0,0.06,-p.z-0.04); // Trapez, Brustmuskel, Schulterblatt
 vec2 lm = vec2(sx*0.091, -0.045), rb = vec2(p.x,p.z)-lm; float f = 1.16 + 0.14*gk(y,0.74,0.16) + 0.22*gk(y,0.36,0.10) - 0.08*gk(y,0.52,0.05); f = mix(1.12, f, smoothstep(0.10,0.24,y)); vec3 b = vec3(lm.x+rb.x*f, y, lm.y+rb.y*f); // Beine
 vec3 k = mix(b, t, T); q = mix(k, vec3(p.x, 1.456+ra.x, -0.068+ra.y), A); return q; }
`;
const EINAUGE = `float augF(vec2 p){ float d = length(vec2(p.x, (p.y-1.700)*1.08)); return 0.0955 - 7.2*p.x*p.x - 1.2*max(0.0,1.695-p.y)*abs(p.x)*4.0 - 0.045*(1.0-smoothstep(0.62,0.86,length(vec2(p.x/0.044,(p.y-1.700)/(p.y>1.700?0.029:0.022))))); }
float augM(vec3 p){ return (1.0-smoothstep(0.060,0.076,abs(p.x)))*smoothstep(1.664,1.680,p.y)*(1.0-smoothstep(1.752,1.766,p.y))*smoothstep(0.035,0.05,p.z); }\n`;
function figMat(o) {
  const m = new THREE.MeshStandardMaterial({ map: FIG.atlas, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }); /* Alpha des Bildes traegt die Naesse: weiche Haarraender duerfen sie nicht aendern */ m.defines = { STANDARD: '', LUFT: '0.00016' }; /* rund 5 cm mehr Abstand: Arme warfen sonst Stufen auf sich selbst */ m.shadowSide = THREE.BackSide; // Innenseite des Kragens sichtbar statt Loch
  const u = m.userData.u = { uStoff: { value: tief(o.stoff, 1.55) }, uZweit: { value: tief(o.zweit, 1.75).lerp(new THREE.Color(0x1c1916), 0.35) }, uHaut: { value: new THREE.Color(o.haut) }, uHaar: { value: tief(o.haar, 1.35) }, uStahl: { value: tief(o.stahl || 0x6c6e74, 2.1) }, uBlut: { value: 0 }, uDreck: { value: o.dreck ?? 0.5 }, uEisen: { value: o.eisen ? 1 : 0 }, uSaat: { value: o.saat !== undefined ? o.saat * 50 : Math.random() * 50 }, uKopfA: { value: new THREE.Vector4(...(o.kopf || [0, 0, 0, 0])) }, uKopfB: { value: new THREE.Vector4(...(o.kopf || [0, 0, 0, 0, 0, 0, 0, 0]).slice(4), 0, 0, 0, 0) }, uTief: { value: o.form === 'f' ? 0.043 : 0 }, uAuge: { value: o.auge ? 1 : 0 }, uMimik: { value: new THREE.Vector4() }, uBein: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, -9, 0)) }, uHang: { value: new THREE.Vector2() }, uLang: { value: 0 }, uOben: { value: new THREE.Vector3(...(o.oben || [0, 0, 0])) }, uBlick: { value: new THREE.Vector2() }, uAlter: { value: o.alter ?? 0.3 }, uKette: { value: !o.eisen && o.teile.some((t) => /brust/.test(t)) ? (o.teile.some((t) => /platte/.test(t)) ? 2 : 1) : 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float zone; varying float vZone; varying vec3 vRuhe; attribute float kiefer, saum; attribute vec4 karte; varying vec4 vKarte; varying float vSaum; uniform vec4 uKopfA,uKopfB,uMimik; uniform float uTief,uAuge,uLang; uniform vec3 uOben; varying float vWeg;\n' + EINAUGE + STOFF + (_ARM || armzeile()) + RIESE).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n vWeg = uLang > 0.5 && zone < 7.5 && position.y < 0.45 && transformed.z < -0.08 && transformed.y > 0.0 ? smoothstep(0.05, 0.08, transformed.y)*(1.0-smoothstep(-0.12,-0.08,transformed.z)) : 0.0; if (uLang > 0.2 && zone < 7.5 && position.y > 0.44 && position.y < 0.97 && (position.x > 0.0 ? uBein[0].y-uBein[1].y : uBein[3].y-uBein[4].y) < 0.14) vWeg = 1.0; /* Schenkel liegt waagrecht unter dem Stoff */').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n bool stoff = zone > 7.5 && position.y < 0.98; vec3 stP = position; if (stoff) { float dk = zone < 8.5 || zone > 11.5 ? 0.030 : 0.012; stP = stoffF(position, dk); vec3 t1 = normalize(cross(vec3(0.0,1.0,0.0), objectNormal)), t2 = cross(objectNormal, t1), n = cross(stoffF(position+t1*0.02, dk)-stP, stoffF(position+t2*0.02, dk)-stP); if (dot(n,n) > 1e-14) { n = normalize(n); objectNormal = normalize(mix(objectNormal, n, smoothstep(0.0, 0.35, dot(n, objectNormal)))); /* in uebereinandergelegten Falten bleibt die Ausgangsrichtung */ } }\n float aM = uAuge > 0.5 && zone < 5.5 && (zone < 1.5 || (zone > 3.5 && position.y < 1.73 && position.y > 1.682)) ? max(augM(position), zone > 3.5 ? 0.05 : 0.0) : 0.0; if (aM > 0.0) { float e = 0.0012, f0 = augF(position.xy); objectNormal = normalize(mix(objectNormal, normalize(vec3((f0-augF(position.xy+vec2(e,0.0)))/e, (f0-augF(position.xy+vec2(0.0,e)))/e, 1.0)), aM)); }\n float armG = 0.0; if (uAuge > 0.5 && position.y < 1.60 && karte.w < 0.5 && (position.y < 1.1 || abs(position.x) > 0.5) && (zone < 1.5 || zone > 2.5)) { armG = armTeil(skinIndex.x)*skinWeight.x + armTeil(skinIndex.y)*skinWeight.y + armTeil(skinIndex.z)*skinWeight.z + armTeil(skinIndex.w)*skinWeight.w; vec3 h1 = normalize(abs(objectNormal.y) < 0.9 ? cross(vec3(0.0,1.0,0.0), objectNormal) : cross(vec3(1.0,0.0,0.0), objectNormal)), h2 = cross(objectNormal, h1), r0 = riesF(position, armG), rn = cross(riesF(position+h1*0.004, armG)-r0, riesF(position+h2*0.004, armG)-r0); if (dot(rn,rn) > 1e-16) objectNormal = normalize(rn); }').replace('#include <begin_vertex>', '#include <begin_vertex>\n if (stoff) transformed = stP; if (uTief < 0.01 && ((zone > 0.5 && zone < 1.5 && uOben.y > 0.5 && abs(position.x) > 0.40 && abs(position.x) < 0.67) || (zone < 0.5 && uOben.x > 0.5 && position.y > 1.08 && position.y < 1.46 && abs(position.x) < 0.17))) transformed += objectNormal*0.006; vSaum = saum; vKarte = karte; vZone = aM > 0.02 || (zone > 5.5 && zone < 6.5) ? 1.0 : zone; vRuhe = position; if (aM > 0.0) transformed.z = mix(transformed.z, augF(position.xy), zone > 1.5 ? 1.0 : aM) - (zone > 1.5 ? 0.003 : 0.0);\n if (zone > 5.5 && zone < 6.5) { float w = kiefer*uMimik.x, un = 1.7000-0.0120*sqrt(max(0.0,1.0-pow(position.x/0.0205,2.0))); transformed.y = mix(position.y, un+0.0006, w); vec2 q = vec2(position.x, transformed.y-1.7000); if (w > 0.001) transformed.z = max(position.z, 0.0820+sqrt(max(0.0,0.0251*0.0251-dot(q,q)))); }\n' + GESTALT + '\n if (uAuge > 0.5 && position.y < 1.60 && karte.w < 0.5 && (position.y < 1.1 || abs(position.x) > 0.5) && (zone < 1.5 || zone > 2.5)) transformed += riesF(position, armG)-position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uStoff,uZweit,uHaut,uHaar,uStahl; uniform vec4 uKopfB,uMimik; uniform vec2 uBlick; uniform float uAlter; uniform float uTief,uAuge; varying float vWeg; uniform float uBlut,uDreck,uEisen,uSaat; varying float vZone; varying vec3 vRuhe; uniform vec3 uOben; float gauss(float x, float m, float b){ x = (x-m)/b; return exp(-x*x); } float furche(float x, float b){ return exp(-x*x/(b*b)); } float zoneF; void zoneLesen() { zoneF = vZone; }\n#define vZone zoneF\n varying float vSaum; varying vec4 vKarte; uniform float uKette; vec3 fZug = vec3(0.0); float fKette = 0.0, fDeck = 1.0, fHaar = 0.0, fRost = 0.0; float fLeder = 0.0, fTuch = 0.0, fLicht = 0.0; float fBlut, fStahl, fN, fLid = 0.0, fLippe = 0.0;\nconst vec2 IRM = vec2(0.0336,1.6989), IRF = vec2(0.0343,1.6564);\n' + EINAUGE + NOISE + `
// Falten: am Aermel ringfoermig um den Ellbogen, am Rumpf haengend, an Hosenbeinen um Knie und Knoechel
float wurf(vec3 p){ float ax = abs(p.x), y = p.y, arm = smoothstep(0.215,0.26,ax)*step(1.2,y), bein = 1.0-smoothstep(0.90,0.96,y); if (vZone > 7.5) { float n = 1.0-abs(2.0*fn(vec3(p.x*17.0,y*2.6,p.z*17.0)+uSaat)-1.0); return 0.15+0.6*n*n; } vec3 q = arm>0.0 ? vec3(ax*34.0+y*9.0,y*13.0,p.z*13.0) : bein>0.5 ? vec3(p.x*13.0,y*27.0+ax*22.0,p.z*13.0) : vec3(ax*21.0+y*4.0,y*8.0+p.x*7.0,p.z*21.0);
 float n = 1.0-abs(2.0*fn(q+uSaat)-1.0), a = arm>0.0 ? arm*(0.55+0.45*exp(-pow((ax-0.44)/0.07,2.0))) : bein>0.5 ? 0.35+0.65*max(exp(-pow((y-0.50)/0.09,2.0)),exp(-pow((y-0.20)/0.10,2.0))) : (1.0-smoothstep(0.17,0.215,ax))*(1.0-0.45*exp(-pow((y-1.30)/0.12,2.0))); return n*n*a*(1.0-exp(-pow((y-0.93)/0.02,2.0))); }
// Kettengeflecht: versetzte Ringreihen\nfloat ringe(vec2 p){ p *= vec2(150.0,190.0); p.x += 0.5*mod(floor(p.y),2.0); vec2 q = fract(p)-0.5; float d = length(q*vec2(1.0,0.85)); return smoothstep(0.17,0.28,d)*(1.0-smoothstep(0.38,0.50,d))*(0.65+0.7*(q.y+0.5)); }`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
 if (fStahl > 0.5) reflectedLight.directSpecular /= 1.0 + 1.9*max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g); // blanker Stahl glaenzt, ohne auszubrennen
 { float ra = pow(1.0 - clamp(dot(geometry.normal, geometry.viewDir), 0.0, 1.0), 3.5); reflectedLight.directDiffuse += directLight.color*(diffuseColor.rgb*0.5 + 0.02)*ra*(vZone>0.5&&vZone<1.5 ? 0.40*smoothstep(-0.05,0.55,dot(geometry.normal,directLight.direction)) : vZone>1.5&&vZone<2.5 ? 0.35 : 1.0)*(0.10 + 0.55*max(0.0, dot(-geometry.viewDir, directLight.direction)));
   if (vZone>1.5&&vZone<2.5) { vec3 T = normalize((dot(fZug,fZug)>0.0 ? normalize(fZug) : (viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz) + geometry.normal*(fHaar-0.5)*0.5); T = normalize(T - geometry.normal*dot(T,geometry.normal)); vec3 hv = normalize(geometry.viewDir+directLight.direction); float th = dot(T,hv), g1 = pow(sqrt(max(0.0,1.0-th*th)),90.0), g2 = pow(sqrt(max(0.0,1.0-(th+0.16)*(th+0.16))),26.0), nl = smoothstep(-0.1,0.6,dot(geometry.normal,directLight.direction)); reflectedLight.directSpecular += directLight.color*nl*(vec3(0.016)*g1*(0.4+0.6*fHaar)+diffuseColor.rgb*0.26*g2*(0.35+0.5*fHaar)); reflectedLight.directDiffuse += directLight.color*diffuseColor.rgb*0.07*(1.0-0.6*nl); }
   if (vZone>0.5&&vZone<1.5) { float nl = dot(geometry.normal, directLight.direction); reflectedLight.directDiffuse += directLight.color*diffuseColor.rgb*vec3(0.040,0.017,0.010)*smoothstep(-0.30,0.12,nl)*(1.0-smoothstep(0.05,0.55,nl))*smoothstep(0.05,0.35,dot(geometry.normal,geometry.viewDir)); } } // Lichtsaum loest die Figur vom Hintergrund
#endif`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        zoneLesen();
        if (vZone>0.5&&vZone<1.5) diffuseColor.rgb = diffuse*texture2D(map, vUv, -2.5).rgb; // Haut: feinere Stufe, sonst laufen helle Kachelraender in die Naehte
        vec3 c = diffuseColor.rgb; float mx = max(c.r,max(c.g,c.b)), mn = min(c.r,min(c.g,c.b)), grau = 1.0 - smoothstep(0.10,0.28,(mx-mn)/max(mx,0.02));
        if (vZone > 13.5) { vZone = 12.0; } else if (vZone > 12.5) { vZone = 1.0; grau = 0.0; float hohl = vKarte.x, wo = vKarte.y, n1 = fn(vRuhe*11.0+uSaat), n2 = fn(vRuhe*52.0+uSaat); // geformter Koerper der Zyklopen: Mulden dunkler, Woelbungen heller, Russ aus der Esse
          c = vec3(0.265,0.158,0.098)*(0.84+0.20*n1+0.10*n2)*mix(1.0, 0.45, smoothstep(0.10,0.95,hohl))*(0.80+0.42*wo); c = mix(c, vec3(0.048,0.040,0.034), clamp(0.70*smoothstep(0.46,0.78,fn(vRuhe*6.0+uSaat*1.7)*0.62+fn(vRuhe*31.0+uSaat)*0.38)+0.35*hohl*smoothstep(0.30,0.50,abs(vRuhe.x)), 0.0, 0.85)); }
        float gleichTon = 0.0; if (uOben.x+uOben.y+uOben.z > 0.5 && vZone < 1.5) { float ax = abs(vRuhe.x), y = vRuhe.y, lum = dot(c, vec3(0.3,0.5,0.2)), wk = 0.004*sin(vRuhe.x*140.0+uSaat); // Oberteile: Weste, lange Aermel, durchgehendes Kleid
          if (uTief < 0.01) { if (vZone > 0.5 && uOben.y > 0.5 && ax > 0.38 && ax < 0.668) { vZone = uOben.y > 1.5 ? 10.0 : 8.0; gleichTon = (0.50+0.42*fn(vRuhe*vec3(46.0,9.0,9.0)+uSaat))*(1.0-0.45*smoothstep(0.640,0.645,ax)*(1.0-smoothstep(0.650,0.655,ax))); } // Falten quer zum Arm und Buendchen
            else if (vZone < 0.5 && uOben.x > 0.5 && y > 1.078+wk && y < 1.478 && ax < 0.172+0.02*smoothstep(1.30,1.15,y)) { float auf = vRuhe.z > 0.0 ? ax-mix(0.022,0.078,smoothstep(1.10,1.46,y)) : 1.0; if (auf > 0.0) { vZone = uOben.x > 1.5 ? 12.0 : 11.0; gleichTon = 1.0-0.55*(1.0-smoothstep(0.003,0.008,min(auf,min(y-1.078-wk,0.172+0.02*smoothstep(1.30,1.15,y)-ax)))); } } }
          else if (uOben.z > 0.5 && vZone < 0.5) { if (ax > 0.655) { vZone = 1.0; c = vec3(0.365,0.240,0.152)*(0.75+0.9*lum); } else if (grau < 0.6 || ax < 0.20) { c = vec3(0.085+0.24*smoothstep(0.0,0.35,lum)); grau = 1.0; vZone = 5.0; } } }
        if (vWeg > 0.5) discard; int z = int(vZone + 0.5); vec3 fS = uStoff, fZ = uZweit; if (z>7) { grau = 1.0; c = vec3(0.17)*(0.42+0.70*smoothstep(0.0,0.75,vSaum))*(0.80+0.35*fn(vRuhe*vec3(7.0,3.0,7.0)+uSaat)); if (z==8) fZ = mix(vec3(0.80,0.71,0.56), vec3(0.66,0.55,0.40), fract(uSaat*3.31)); else if (z==9) { vec2 st = vUv*vec2(1500.0,900.0); float fl = mod(floor(st.x)+floor(st.y),2.0); fZ = vec3(0.56,0.39,0.18)*(0.72+0.40*fn(vRuhe*vec3(260.0))+0.16*fl); } else if (z==12) fZ = vec3(0.23,0.13,0.07); if (gleichTon > 0.0) c *= gleichTon*1.15; z = z==10 ? 0 : 5; }
        if (z==7) { z = 5; grau = 1.0; float hl = dot(c, vec3(0.3,0.5,0.2)); c = vec3(0.13+0.20*smoothstep(0.05,0.65,hl)); } fStahl = 0.0; fN = fn(vRuhe*9.0+uSaat);
        fLicht = dot(c, vec3(0.3,0.5,0.2)); if (z==1 && uAuge<0.5) c = mix(c, vec3(0.365,0.240,0.152), 0.9*(1.0-smoothstep(1.560,1.588,vRuhe.y+uTief-0.25*vRuhe.z))*step(1.42,vRuhe.y)*(1.0-smoothstep(0.09,0.12,abs(vRuhe.x)))); // Kachelnaht am Hals
        if (z==1) c = mix(c, vec3(0.365,0.240,0.152)*(0.90+0.25*fn(vRuhe*22.0+uSaat)), 0.85*smoothstep(0.23,0.27,abs(vRuhe.x))*(1.0-0.45*smoothstep(0.60,0.66,abs(vRuhe.x)))); // aufgemalte Muskelbaender am Arm
        if (uAuge>0.5 && z==1) { float d = length(vec2(vRuhe.x,(vRuhe.y-1.700)*1.08)), q = vRuhe.y-1.735+vRuhe.x*vRuhe.x*4.5; vec3 h = vec3(0.330,0.215,0.135)*(1.0-0.55*(1.0-smoothstep(0.020,0.029,d)))*(1.0-0.22*exp(-pow((d-0.038)/0.004,2.0))); float br = exp(-pow(q/0.006,2.0))*(1.0-smoothstep(0.034,0.052,abs(vRuhe.x)))*(0.55+0.45*fn(vec3(vRuhe.x*260.0+q*500.0,vRuhe.y*90.0,3.0))); h = mix(h, uHaar*0.16, br); c = mix(c, h, max(augM(vRuhe), (1.0-smoothstep(0.066,0.074,abs(vRuhe.x)))*smoothstep(1.676,1.684,vRuhe.y)*(1.0-smoothstep(1.728,1.734,vRuhe.y))*smoothstep(0.03,0.045,vRuhe.z))); }
        // Gewebe: Kette und Schuss entlang der Kachel, ungleich dicke Faeden; Leder: Narbung und helle Kanten
        float web = 1.0; if (z==0 || z==5) { fLeder = vZone>11.5 || (vZone>6.5 && vZone<7.5) ? 1.0 : vZone>7.5 ? 0.0 : (1.0-grau)*step(0.5,vUv.x); fTuch = 1.0-fLeder; vec2 tp = vUv*2600.0, fw = fwidth(tp); float nahT = 1.0-smoothstep(0.22,0.50,max(fw.x,fw.y)); vec2 fa = abs(sin(3.14159*tp)); float gw = mod(floor(tp.x)+floor(tp.y),2.0)<0.5 ? fa.x*(0.75+0.25*fa.y) : fa.y*(0.75+0.25*fa.x), dick = fn(vec3(floor(tp.x)*0.73,tp.y*0.018,1.0))+fn(vec3(tp.x*0.018,floor(tp.y)*0.73,5.0)); float wf = wurf(vRuhe);
          float tw = mix(1.0, 0.68+0.50*gw, nahT)*mix(1.0, 0.86+0.14*dick, 1.0-smoothstep(0.8,2.5,max(fw.x,fw.y))), lw = 0.82+0.34*fn(vRuhe*vec3(310.0))*fn(vRuhe*120.0+3.0)*2.0; web = mix(tw*(0.80+0.42*wf), lw, fLeder)*(0.90+0.20*fn(vRuhe*vec3(13.0,9.0,13.0)+uSaat)); }
        if (z==0 || z==5) c *= mix(vec3(1.0), mix(vec3(0.46,0.40,0.37), vec3(0.90,0.66,0.50), fract(uSaat*1.7)), (1.0-grau)*step(0.4,fract(uSaat*2.3))); /* Leder faellt je Person anders aus */
        if (z==0) c = mix(c, c*fS*1.9, grau)*web; else if (z==5) c = mix(c, c*fZ*1.9, grau)*web; else if (z==1) { if (vRuhe.y+uTief>1.6) c.b = min(c.b, c.g*0.80); c *= uHaut; } else if (z==2) c = mix(c, vec3(0.27), smoothstep(0.05, 0.2, vKarte.w))*uHaar*1.3; /* Frisur ohne die gemalten Flecken der Koerpertextur */
        // Augen: die Quelltextur ist durchgehend gelb, darum nach Lage auf dem Auge (Kachel 1/8 des Atlas, Pupille in der Mitte); Irisfarbe je Person
        if (z==4) { vec2 e = vec2((abs(vRuhe.x)-(uTief>0.01?IRF.x:IRM.x))*sign(vRuhe.x), vRuhe.y-(uTief>0.01?IRF.y:IRM.y)) - uBlick; float d = length(e), t = fract(uSaat*0.731), w = atan(e.y, e.x), yy = vRuhe.y+uTief; vec3 f = t<0.5 ? vec3(0.13,0.065,0.03) : t<0.78 ? vec3(0.12,0.16,0.19) : vec3(0.11,0.12,0.055); f *= 0.7+0.7*fn(vec3(w*9.0,d*420.0,uSaat))+0.5*smoothstep(0.0036,0.0022,d); f *= 1.0-0.7*smoothstep(0.0050,0.0063,d);
          vec3 weiss = vec3(0.34,0.31,0.285)*(1.0-0.45*smoothstep(0.007,0.0135,d)); weiss = mix(weiss, weiss*vec3(1.05,0.62,0.55), smoothstep(0.55,0.8,fn(vRuhe*vec3(260.0,900.0,260.0)))*0.35*smoothstep(0.008,0.012,d));
          c = mix(f, weiss, smoothstep(0.0058,0.0067,d)); c *= smoothstep(0.0019,0.0026,d);
          float ob = mix(1.7075, 1.6905, uMimik.x)-0.10*e.x*e.x*30.0, un = mix(1.6885, 1.6915, uMimik.x*0.6+max(uMimik.w,0.0)*0.4); c *= 0.42+0.58*smoothstep(0.0,0.0055,ob-yy); // Lidschatten auf dem Auge
          float zu = max(smoothstep(-0.0004,0.0004,yy-ob), 1.0-smoothstep(-0.0004,0.0004,yy-un)); fLid = zu; c = mix(c, vec3(0.200,0.117,0.083)*uHaut*(0.92-0.25*exp(-pow((yy-ob-0.004)/0.0012,2.0))), zu); c *= 1.0-0.85*exp(-pow((yy-ob)/0.0007,2.0)); }
        // Haut: ungleichmaessige Durchblutung, Wetter; Haar: Straehnen mit dunklem Grund
        if (z==1 && uAuge<0.5) { float ax = abs(vRuhe.x), weib = uTief>0.01?1.0:0.0, y = vRuhe.y+uTief-0.0098*weib, t = clamp((ax-0.009)/0.054,0.0,1.0), yb = 1.7078+mix(0.0092,0.0062,weib)*smoothstep(0.010,0.046,ax)-0.0085*smoothstep(0.046,0.066,ax)+0.0012*(fract(uSaat*2.71)-0.5)*2.0, dk = mix(0.0052,0.0016,t*t)*mix(1.0,0.74,weib)*(0.8+0.4*fract(uSaat*5.31));
          float ma = (1.0-smoothstep(0.45,1.15,abs(y-yb)/dk))*smoothstep(0.004,0.013,ax)*(1.0-smoothstep(0.058,0.066,ax))*smoothstep(0.045,0.055,vRuhe.z); if (ma>0.0) { float w = mix(1.25,0.10,smoothstep(0.0,0.55,t))+(y>yb?-0.35:0.35)*smoothstep(0.2,0.6,t); float str = fn(vec3((ax*sin(w)-(y-yb)*cos(w))*1500.0,(ax*cos(w)+(y-yb)*sin(w))*170.0,sign(vRuhe.x)*9.0+uSaat)), wt = smoothstep(0.0005,0.0016,length(fwidth(vRuhe))); c = mix(c, uHaar*0.13+0.004, clamp(mix(smoothstep(1.02-ma,1.30-ma,str+0.42)*0.95, ma*0.78, wt),0.0,1.0)*mix(0.92,0.80,weib)); } }
          if (z==1) { float stirn = smoothstep(1.700,1.722,vRuhe.y+uTief)*smoothstep(0.030,0.060,vRuhe.z); float hs = 1.0-smoothstep(0.10,mix(0.62,0.34,stirn),vSaum+0.34*(fn(vec3(vRuhe.x*900.0,vRuhe.y*150.0,vRuhe.z*900.0))-0.5)); c = mix(c, uHaar*0.12+0.006, hs*0.80*step(1.56,vRuhe.y+uTief)*(1.0-smoothstep(0.075,0.079,abs(vRuhe.x)))); /* Ohren bleiben frei */ }
        if (z==1) { float a = fn(vRuhe*38.0+uSaat), b = fn(vRuhe*140.0+uSaat); c *= mix(vec3(1.0), vec3(1.03,0.88,0.83), smoothstep(0.45,0.85,a)*0.5); c *= 0.88+0.2*b; float y = vRuhe.y+uTief; if (y>1.555) { float M = uTief>0.01 ? 1.6277 : 1.6235, lx = abs(vRuhe.x)/0.0255, lippe = (1.0-smoothstep(0.75,1.0,lx))*smoothstep(M-0.0125+0.007*lx*lx,M-0.0095+0.007*lx*lx,y)*(1.0-smoothstep(M+0.0075-0.005*lx*lx,M+0.0095-0.005*lx*lx,y))*smoothstep(0.066,0.074,vRuhe.z); fLippe = lippe; c = mix(c, c*vec3(1.02,0.66,0.62), lippe*0.65); c *= 1.0-0.9*uMimik.y*(1.0-smoothstep(0.016,0.022,abs(vRuhe.x)))*(1.0-smoothstep(0.076,0.085,vRuhe.z))*(1.0-smoothstep(0.004,0.007,abs(y-M)))*smoothstep(0.06,0.066,vRuhe.z); if (uTief<0.01) { float st = (1.0-smoothstep(1.622,1.656,y+abs(vRuhe.x)*-0.35))*smoothstep(0.0,0.03,vRuhe.z)*(1.0-lippe)*fract(uSaat*3.17); c = mix(c, c*(0.42+uHaar*0.6), st*(0.35+0.4*b)); } float al = fract(uSaat*1.93); c *= 1.0-0.32*al*exp(-pow((y-1.682)/0.007,2.0))*smoothstep(0.05,0.08,vRuhe.z); if (uKopfB.w>0.5) { vec2 p = vec2(vRuhe.x*(uKopfB.w>1.5?-1.0:1.0)-0.038, y-1.652); float n = abs(p.x*0.86+p.y*0.5+sin(p.y*190.0)*0.0012), l = smoothstep(0.034,0.024,abs(p.y)); c = mix(c, c*vec3(1.05,0.60,0.54), (1.0-smoothstep(0.0012,0.0034,n))*l*smoothstep(0.03,0.06,vRuhe.z)*0.85); } } }
        float strFw = fwidth(vKarte.x), strN = strFw < 0.022 ? 18.0 : strFw < 0.045 ? 11.0 : strFw < 0.09 ? 6.0 : 3.0, haarFw = length(fwidth(vRuhe));
        if (z==2) { bool amKopf = vKarte.w<0.1; /* Brauen und Wimpern gehoeren zum Kopfnetz, der Pony nicht */ bool braue = amKopf && vRuhe.y+uTief>1.7015 && vRuhe.y+uTief<1.733 && vRuhe.z>0.045 && abs(vRuhe.x)<0.068; vec3 sp = braue ? vec3(150.0,520.0+vRuhe.x*0.0,150.0) : vec3(620.0,34.0,620.0); vec3 bw = vRuhe + 0.004*vec3(fn(vRuhe*40.0),0.0,fn(vRuhe*40.0+7.0)); if (braue) bw.y -= abs(vRuhe.x)*0.25; float st = mix(fn(bw*sp+uSaat), 0.25+0.6*fn(bw*vec3(420.0,90.0,40.0)+uSaat), braue ? 0.0 : smoothstep(1.768,1.795,vRuhe.y+uTief)), gr = fn(vRuhe*vec3(130.0,14.0,130.0)), fr = 1.0-smoothstep(0.0012,0.004,length(fwidth(vRuhe)));
          // Ansatz franst in Straehnen aus: je flacher das Haar ueber der Haut liegt, desto mehr Luecken
          if (vKarte.w>0.5) { vec3 kn = normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); if (!gl_FrontFacing || abs(dot(kn,normalize(vViewPosition)))<0.16) discard; /* um die Kante geklappte oder fast von der Kante gesehene Karten waeren schwarze Kloetzchen */ float q = vKarte.x*strN+0.8*sin(vKarte.y*3.0+vKarte.z*40.0)*vKarte.y, id = floor(q), zf = fract(sin(id*12.9898+vKarte.z*78.233)*43758.5453), ende = vKarte.z>0.96 && zf<0.72 ? 0.0 : 0.45+0.55*zf, rand = abs(fract(q)-0.5)*2.0, breit = 1.0-smoothstep(ende-0.45,ende,vKarte.y), breitM = 1.0-smoothstep(0.25,0.95,vKarte.y), einzeln = 1.0-smoothstep(0.45,0.90,strFw*strN); /* Straehnen nie schmaler als etwa zwei Bildpunkte, ganz fern mittlere Deckung: sonst zerfaellt der Rand in Punkte */ if (einzeln>0.5 && (vKarte.y>ende || vKarte.y<0.20*fract(zf*7.31) || (fr>0.3 && rand>0.15+0.85*breit))) discard; { float w = 0.15+0.85*breit-rand; fDeck = mix(1.0, mix((0.15+0.85*breitM)*smoothstep(0.0,0.35,min(vKarte.x,1.0-vKarte.x)), clamp(w/max(fwidth(w),0.05)+0.5,0.0,1.0), einzeln), fr)*mix(1.0-smoothstep(0.55,1.0,vKarte.y), clamp((ende-vKarte.y)/0.06,0.0,1.0), einzeln); } if (fDeck < 0.04) discard; zf = mix(0.5,zf,einzeln); st = 0.42+0.40*zf; c *= (0.62+0.30*zf)*(0.86+0.20*fract(vKarte.z*7.7)); c = mix(c, c*vec3(1.10,0.98,0.86), fract(zf*5.3)*0.5); c *= 0.62+0.42*smoothstep(0.0,0.55,vKarte.y); /* Ansatz im Schatten der Nachbarn */ fHaar = st; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); fZug = dy*dFdx(vKarte.x)-dx*dFdy(vKarte.x); fZug *= dot(fZug,dx*dFdx(vKarte.y)+dy*dFdy(vKarte.y))<0.0 ? 1.0 : -1.0; }
          else { float dicht = braue ? 0.80+vSaum*4.0 : 0.12+vSaum*2.6, grz = mix(0.35, 0.46+0.40*fn(vec3(vRuhe.x*900.0,vRuhe.y*60.0,vRuhe.z*900.0)), fr); fDeck = clamp((dicht-grz)/max(fwidth(dicht-grz),0.02)+0.5,0.0,1.0); if (!braue) fDeck = mix(fDeck, clamp((dicht-0.40)/0.45,0.0,1.0), fr*smoothstep(0.0005,0.0012,haarFw)); if (fDeck < 0.04) discard; c *= amKopf ? 0.40+0.80*st*(0.55+0.7*gr) : 0.50+0.20*st; c *= braue ? 0.8 : 0.78+0.22*smoothstep(0.2,1.0,vSaum); fHaar = st; if (amKopf && vRuhe.z>0.045 && abs(vRuhe.x)<0.064 && vRuhe.y+uTief>1.68 && vRuhe.y+uTief<1.722) c = vec3(0.016,0.011,0.008); } }
        if (z==3) { fStahl = 1.0; float delle = fn(vRuhe*vec3(16.0,13.0,16.0)+uSaat), kr = fn(vRuhe*vec3(900.0,60.0,900.0)+uSaat), kr2 = fn(vRuhe*vec3(70.0,1100.0,70.0)+uSaat*2.0), sa = vSaum*0.05; c = uStahl*(0.62+0.30*delle+0.22*smoothstep(0.62,0.9,kr)*fn(vRuhe*30.0)+0.18*smoothstep(0.66,0.9,kr2)*fn(vRuhe*24.0+3.0)); // Schleifspuren
          float ru = fN*0.55+0.24*fn(vRuhe*52.0+uSaat)+0.21*fn(vRuhe*170.0+uSaat)+0.16*fn(vRuhe*430.0), rost = smoothstep(0.735,0.83,ru-smoothstep(0.0,0.02,sa)*0.05+0.10*uDreck); c *= 1.0-0.30*smoothstep(0.60,0.76,ru); c = mix(c, mix(vec3(0.050,0.026,0.015),vec3(0.105,0.050,0.024),fn(vRuhe*260.0)), rost*0.85); fRost = rost;
          c *= 1.0+0.9*(1.0-smoothstep(0.0,0.0035,sa))-0.55*(smoothstep(0.0035,0.0050,sa)*(1.0-smoothstep(0.0065,0.0095,sa))); } // blanke Kante, dunkle Rille
        if (z==0 && uKette>0.5) { float ax = abs(vRuhe.x), y = vRuhe.y; float arm = smoothstep(0.17,0.19,ax)*(1.0-smoothstep(0.455,0.462,ax+0.006*sin(y*300.0)))*step(1.25,y), rock = smoothstep(0.80,0.805,y+0.006*sin(vRuhe.x*260.0))*(1.0-smoothstep(1.02,1.04,y))*(1.0-smoothstep(0.24,0.26,ax)), hals = smoothstep(1.44,1.46,y)*(1.0-smoothstep(0.16,0.18,ax)); float bein = step(1.5,uKette)*smoothstep(0.12,0.13,y)*(1.0-smoothstep(0.80,0.805,y)); fKette = max(max(arm,bein),max(rock,hals));
          if (fKette>0.01) { vec2 kp = arm>0.5 ? vec2(atan(vRuhe.z+0.03,y-1.42)*0.055,vRuhe.x)   : bein>0.5 ? vec2(atan(abs(vRuhe.x)-0.10,vRuhe.z)*0.07,y) : vec2(atan(vRuhe.x,vRuhe.z)*0.17,y); float r = ringe(kp), weit = smoothstep(0.0012,0.0035,length(fwidth(kp))); fStahl = max(fStahl, fKette); c = mix(c, uStahl*mix(0.18+1.25*r, 0.62, weit)*(0.7+0.4*fN), fKette); fRost = 0.4*smoothstep(0.55,0.8,fN); c = mix(c, c*vec3(0.75,0.50,0.36), fRost*fKette); } }
        if (uEisen>0.5) { fStahl = 1.0; c = mix(uStoff*(0.55+0.5*fn(vRuhe*30.0)), vec3(0.30,0.15,0.08), smoothstep(0.55,0.8,fN)*0.7); }
        float dreck = uDreck*(0.35*smoothstep(0.35,0.8,fN) + 0.9*smoothstep(0.75,0.05,vRuhe.y+0.25*fN)); if (z!=4) c = mix(c, c*vec3(0.42,0.34,0.27), clamp(dreck,0.0,0.9));
        fBlut = z==4 ? 0.0 : smoothstep(1.02-uBlut*0.62, 1.12-uBlut*0.62, fn(vRuhe*7.0+uSaat*3.0)*0.7+fn(vRuhe*23.0+uSaat)*0.4); c = mix(c, vec3(0.05,0.003,0.002), fBlut*0.9);
        diffuseColor.rgb = c;`)
      .replace('#include <output_fragment>', '#include <output_fragment>\n gl_FragColor.a = fDeck; // Haarraender ueber die Kantenglaettung')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.93, 0.58, fLeder), 0.44+0.20*fN+0.35*fRost+0.12*fKette, fStahl); if (vZone>1.5&&vZone<2.5) roughnessFactor = 0.78; if (vZone>0.5&&vZone<1.5) { float ty = vRuhe.y+uTief, tz = ty>1.6 ? exp(-pow(vRuhe.x/0.024,2.0))*smoothstep(0.07,0.09,vRuhe.z) : 0.0; roughnessFactor = 0.56+0.22*fN-0.12*tz-0.16*fLippe; } else if (vZone>3.5&&vZone<4.5) roughnessFactor = mix(0.07,0.5,fLid); roughnessFactor = mix(roughnessFactor, 0.28, fBlut);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fStahl*(1.0-fBlut)*(0.88-0.7*fRost);')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '(gl_FrontFacing || (vZone > 0.5 && vZone < 2.5) || vZone > 7.5) ? 1.0 : - 1.0')) // sonst helle Linien an Kinn und Nase
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 rx=dFdx(vRuhe), ry=dFdy(vRuhe); float fern = 1.0-smoothstep(0.0015,0.006,length(rx)+length(ry)); if (fern>0.0) { float hh = relief(vRuhe,vZone); vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float dt=dot(dpx,r1); vec3 gr=sign(dt)*((relief(vRuhe+rx,vZone)-hh)*r1+(relief(vRuhe+ry,vZone)-hh)*r2); if (vZone<0.5||vZone>4.5) gr += sign(dt)*(dFdx(fLicht)*r1+dFdy(fLicht)*r2)*0.012; normal = normalize(abs(dt)*normal-gr*(z1(vZone))*fern); } }`)
      .replace('void main() {', `float falten(vec3 p){ float y = p.y+uTief, ax = abs(p.x), v = smoothstep(0.055,0.075,p.z), s = 0.0; float wx = y+0.0012*sin(p.x*110.0+uSaat)+0.0050*(fn(vec3(p.x*60.0,uSaat,y*40.0))-0.5); s -= exp(-pow((wx-1.735)/0.0013,2.0))+exp(-pow((wx-1.746)/0.0013,2.0))+0.7*exp(-pow((wx-1.757)/0.0013,2.0))*(1.0-smoothstep(0.02,0.045,ax)); s *= (1.0-smoothstep(0.030,0.050,ax))*(0.15+1.25*fn(vec3(p.x*48.0,y*150.0,uSaat))); s -= 1.3*exp(-pow((ax-0.0065)/0.0011,2.0))*exp(-pow((y-1.718)/0.009,2.0))*(0.6+max(-uMimik.z,0.0)); float n = ax-(0.0205+(1.660-y)*0.42); s -= 1.0*uAlter*exp(-pow(n/0.0042,2.0))*smoothstep(1.628,1.638,y)*(1.0-smoothstep(1.655,1.664,y))*(0.7+max(uMimik.w,0.0)); float kr = atan(y-1.699,ax-0.050)*3.4; s -= 0.45*uAlter*exp(-pow((fract(kr)-0.5)/0.16,2.0))*smoothstep(0.050,0.054,ax)*(1.0-smoothstep(0.058,0.066,ax))*(1.0-smoothstep(0.010,0.016,abs(y-1.699))); return s*v*0.0008*(0.10+0.7*uAlter); }\n// Brustplatte: Mittelgrat, uebergreifende Bauchreifen und Nieten
float platte(vec3 p){ float ax = abs(p.x), m = uKette*(1.0-smoothstep(0.165,0.185,ax))*smoothstep(1.02,1.03,p.y); if (m<=0.0) return 0.0; float h = p.z>0.0 ? 0.0042*exp(-ax/0.016)*(1.0-smoothstep(1.36,1.42,p.y)) : 0.0, y = p.y-0.10*p.x*p.x*(p.z>0.0?1.0:0.0); for (int i=0;i<3;i++) { float d = y-(1.075+0.052*float(i)); h += 0.0022*smoothstep(-0.0022,0.0,d)*(1.0-smoothstep(0.0,0.040,d)); vec2 n = vec2((fract(p.x/0.058+0.5)-0.5)*0.058, d-0.010); h += 0.0022*(1.0-smoothstep(0.0028,0.0045,length(n))); } return h*min(m,1.0); }
float relief(vec3 p, float z){ return z>0.5&&z<1.5 ? falten(p)*2.6*smoothstep(1.60,1.64,p.y+uTief) + fn(p*vec3(520.0))*0.00030 + fn(p*1100.0)*0.00016 + fn(p*90.0)*0.0005 : z>1.5&&z<2.5 ? fn(p*vec3(420.0,40.0,420.0))*0.0035 : z>2.5&&z<3.5 ? platte(p)+fn(p*vec3(17.0,14.0,17.0)+uSaat)*0.0030+fn(p*48.0)*0.0006-0.0016*(smoothstep(0.0030,0.0048,vSaum*0.05)*(1.0-smoothstep(0.0062,0.0085,vSaum*0.05))) : mix(wurf(p)*0.0052+fn(p*60.0)*0.0004, fn(p*vec3(34.0,26.0,34.0))*0.0012+fn(p*300.0)*0.0007, fLeder); }\nfloat z1(float z){ return z>0.5&&z<2.5 ? 0.35 : z>3.5&&z<4.5 ? 0.0 : 1.0; }\nvoid main() {`);
  };
  m.customProgramCacheKey = () => 'figur23';
  return m;
}

// ---------------------------------------------------------------- Netze und Skelett
const geoCache = new Map();
/** Fehler der Vorlage: Unteraermel und Arm sind so dick wie der Aermel darueber und stechen beim Beugen durch; die Oberkante des Mieders greift in eine fremde Kachel */
function hemd(t, form) {
  const P = t.pos = t.pos.slice(); if (form === 'm') { const N = t.n, p = Int32Array.from({ length: N }, (_, v) => v), f = (v) => { while (p[v] !== v) v = p[v] = p[p[v]]; return v; }, id = new Map(), weit = new Float32Array(N);
    for (let v = 0; v < N; v++) { const k = [0, 1, 2].map((c) => Math.round(P[v * 3 + c] * 2e4)).join(); if (id.has(k)) p[v] = id.get(k); else id.set(k, v); } for (let i = 0; i < t.idx.length; i += 3) for (const q of [1, 2]) p[f(t.idx[i + q])] = f(t.idx[i]);
    for (let v = 0; v < N; v++) { const w = f(v); weit[w] = Math.max(weit[w], Math.abs(P[v * 3])); }
    for (let v = 0; v < N; v++) { const x = Math.abs(P[v * 3]), ende = P[v * 3 + 1] < 1.3 || x < 0.17 ? 0 : t.z[v] === 1 ? 0.525 : Math.abs(weit[f(v)] - 0.52) < 0.02 ? 0.37 : 0; if (x >= ende) continue; const q = Math.max(0, Math.min(1, (x - ende + 0.045) / 0.045)), g = 0.78 + 0.22 * q * q * (3 - 2 * q); P[v * 3 + 1] = 1.455 + (P[v * 3 + 1] - 1.455) * g; P[v * 3 + 2] = -0.06 + (P[v * 3 + 2] + 0.06) * g; } }
  else { t.uv = t.uv.slice(); for (let v = 0; v < t.n; v++) if (P[v * 3 + 1] > 1.262 && P[v * 3 + 1] < 1.285 && P[v * 3 + 2] < -0.02 && t.nor[v * 3 + 1] > 60) { t.uv[v * 2] = 992 / 2048 * 65535; t.uv[v * 2 + 1] = 475 / 2048 * 65535; } }
}
/** Das Schulterstueck gibt es im Quellmodell nur links: gespiegelt ergaenzen */
function paar(name) {
  const k = name + '*'; if (FIG.teile[k]) return FIG.teile[k]; const t = FIG.teile[name]; if (!t) return null; const N = FIG.names, tausch = N.map((n) => { const m = n.replace(/_([lr])$/, (_, s) => (s === 'l' ? '_r' : '_l')), i = N.indexOf(m); return i < 0 ? N.indexOf(n) : i; });
  const dop = (a, f, C) => { const o = new C(a.length * 2); o.set(a); o.set(a.map(f), a.length); return o; }, um = (I) => { const o = new Uint16Array(I.length * 2); o.set(I); for (let i = 0; i < I.length; i += 3) { o[I.length + i] = I[i] + t.n; o[I.length + i + 1] = I[i + 2] + t.n; o[I.length + i + 2] = I[i + 1] + t.n; } return o; };
  return (FIG.teile[k] = { n: t.n * 2, pos: dop(t.pos, (v, i) => (i % 3 ? v : -v), Float32Array), nor: dop(t.nor, (v, i) => (i % 3 ? v : -v), Int8Array), uv: dop(t.uv, (v) => v, Uint16Array), j: dop(t.j, (v) => tausch[v], Uint8Array), w: dop(t.w, (v) => v, Uint8Array), z: dop(t.z, (v) => v, Uint8Array), idx: um(t.idx), fern: um(t.fern) });
}
/** Abstand zum Rand (Panzer) oder Hoehe ueber der Haut (Haar), je Frisur auf 0..1: Kanten, Nieten und ausgefranste Haaransaetze */
const hautCache = {};
function saum(name, t) {
  const S = t.saum = new Uint8Array(t.n).fill(255), form = name[0], panzer = /brust|platte/.test(name), haar = /bart|kurz|scheitel|knoten|lang/.test(name), kopf = /kopf/.test(name); if (!panzer && !haar && !kopf) return S;
  const rand = () => { // offene Kanten nach dem Verschweissen gleicher Punkte
    const id = new Map(), W = new Int32Array(t.n), E = new Map(); for (let v = 0; v < t.n; v++) { const k = Math.round(t.pos[v * 3] * 1e4) + ',' + Math.round(t.pos[v * 3 + 1] * 1e4) + ',' + Math.round(t.pos[v * 3 + 2] * 1e4); let w = id.get(k); if (w === undefined) id.set(k, w = v); W[v] = w; }
    for (let i = 0; i < t.idx.length; i += 3) for (let q = 0; q < 3; q++) { const a = W[t.idx[i + q]], b = W[t.idx[i + (q + 1) % 3]], k = a < b ? a * 65536 + b : b * 65536 + a; E.set(k, (E.get(k) || 0) + 1); }
    const R = new Set(); for (const [k, n] of E) if (n === 1) { R.add(Math.floor(k / 65536)); R.add(k % 65536); } return [R, W]; };
  if (panzer) { const L = [...rand()[0]];
    for (let v = 0; v < t.n; v++) { let d = 1e9; for (const r of L) { const x = t.pos[v * 3] - t.pos[r * 3], y = t.pos[v * 3 + 1] - t.pos[r * 3 + 1], z = t.pos[v * 3 + 2] - t.pos[r * 3 + 2]; d = Math.min(d, x * x + y * y + z * z); } S[v] = Math.min(255, Math.sqrt(d) / 0.05 * 255); } return S;
  }
  const K = FIG.teile[form + '_kopf']; if (!hautCache[form]) { hautCache[form] = []; for (let v = 0; v < K.n; v++) if (K.z[v] === 1) hautCache[form].push(v); } const H = hautCache[form], P = kopf ? t.pos.slice() : null;
  for (let v = 0; v < t.n; v++) { if (t.z[v] !== 2) continue; const x = t.pos[v * 3], y = t.pos[v * 3 + 1], z = t.pos[v * 3 + 2]; let d = 1e9, w = 0; for (const r of H) { const a = x - K.pos[r * 3], b = y - K.pos[r * 3 + 1], c = z - K.pos[r * 3 + 2], q = a * a + b * b + c * c; if (q < d) { d = q; w = r; } }
    const nx = K.nor[w * 3] / 127, ny = K.nor[w * 3 + 1] / 127, nz = K.nor[w * 3 + 2] / 127, h = (x - K.pos[w * 3]) * nx + (y - K.pos[w * 3 + 1]) * ny + (z - K.pos[w * 3 + 2]) * nz; S[v] = Math.max(0, Math.min(255, h / (/kurz/.test(name) ? 0.0026 : /bart/.test(name) ? 0.005 : 0.011) * 255));
    if (kopf && form === 'm' && y > 1.7015 && h > 0) { const q = Math.max(0, h - 0.0018) * 0.6; P[v * 3] -= nx * q; P[v * 3 + 1] -= ny * q; P[v * 3 + 2] -= nz * q; } } // Brauen flacher anlegen
  if (P) { const [R, W] = rand(); for (let v = 0; v < t.n; v++) if (t.z[v] === 1 && R.has(W[v]) && P[v * 3 + 1] < 1.575) { P[v * 3 + 1] = Math.min(P[v * 3 + 1], form === 'f' ? 1.49 : 1.535) - 0.05; P[v * 3] *= 0.9; } t.pos = P; } /* Halsansatz reicht unter den Kragen */ return S;
}
/** Kiefergewicht je Punkt fuer die Mundbewegung. Ober- und Unterlippe liegen aufeinander: getrennt nach der Seite ihrer Flaechen */
function kiefer(name, t) {
  const K = t.kiefer = new Uint8Array(t.n); if (!/kopf|bart/.test(name)) return K; const tief = name[0] === 'f' ? 0.043 : 0, M = tief ? 1.6277 : 1.6235, bart = /bart/.test(name), S = new Float32Array(t.n), Zl = new Uint8Array(t.n), gl = (v, a, b) => { const q = Math.max(0, Math.min(1, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
  for (let i = 0; i < t.idx.length; i += 3) { const a = t.idx[i], b = t.idx[i + 1], c = t.idx[i + 2], m = (t.pos[a * 3 + 1] + t.pos[b * 3 + 1] + t.pos[c * 3 + 1]) / 3; for (const v of [a, b, c]) { S[v] += m - t.pos[v * 3 + 1]; Zl[v]++; } }
  for (let v = 0; v < t.n; v++) { const x = Math.abs(t.pos[v * 3]), y = t.pos[v * 3 + 1] + tief, z = t.pos[v * 3 + 2]; if (y > M + 0.004 || y < 1.54 || z < -0.01) continue; let u;
    if (bart) u = gl(M + 0.002 - y, 0, 0.007); else u = z > 0.072 && Math.abs(y - M) < 0.0016 ? (S[v] < 0 ? 1 : 0) : y < M ? 1 : 0; if (!u) continue;
    const ecke = 1 - gl(x, 0.012, 0.028), w = ecke + (1 - ecke) * gl(M - y, 0, 0.02); K[v] = 255 * u * w * (1 - gl(x, 0.045, 0.08)) * gl(z, 0, 0.055) * gl(y, 1.548, 1.592); }
  return K;
}
/** Hemd unter dem Brustpanzer schmaler machen, sonst stechen Schnallen und Falten hindurch */
function unterPanzer(P, v0, n) { const gl = (v, a, b) => { const q = Math.max(0, Math.min(1, (v - a) / (b - a))); return q * q * (3 - 2 * q); }; for (let i = v0 * 3; i < (v0 + n) * 3; i += 3) { const w = gl(P[i + 1], 1.05, 1.12) * (1 - gl(P[i + 1], 1.42, 1.5)) * (1 - gl(Math.abs(P[i]), 0.16, 0.21)); if (w > 0) { P[i] *= 1 - 0.12 * w; P[i + 2] = -0.02 + (P[i + 2] + 0.02) * (1 - 0.3 * w); } } }
/** Halsansatz unter den hohen Westenkragen schieben: beide Netze stammen aus verschiedenen Modellen, sonst stechen Hautzacken durch das Leder. A = Gesamtnetz, k/w = [erster Punkt, Anzahl] von Kopf und Weste */
function unterKragen(A, k, w, I, grob) {
  const P = A.pos, N = A.nor, K = Array.from({ length: 24 }, () => []), sektor = (x, z) => Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 1) * 24) % 24, stufen = grob ? 5 : 3; // nach Himmelsrichtung sortiert. Aussenseite des Kragens dicht abtasten: [x, y, z, Eckpunkt]
  for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (a < w[0] || a >= w[0] + w[1] || Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) < 1.42) continue;
    for (let p = 0; p <= stufen; p++) for (let q = 0; q <= stufen - p; q++) { const f = p / stufen, g = q / stufen, e = 1 - f - g, m = (F, o) => F[a * 3 + o] * e + F[b * 3 + o] * f + F[c * 3 + o] * g, x = m(P, 0), y = m(P, 1), z = m(P, 2); if (y > 1.40 && y < 1.62 && Math.abs(x) < 0.125 && m(N, 0) * x + m(N, 2) * (z + 0.02) > 25 * Math.hypot(x, z + 0.02)) K[sektor(x, z + 0.02)].push([x, y, z, e >= f && e >= g ? a : f >= g ? b : c]); } }
  for (let v = k[0]; v < k[0] + k[1]; v++) { if (A.z[v] !== 1 || P[v * 3 + 1] > 1.61) continue; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], r = Math.hypot(x, z + 0.02) || 1e-6, ux = x / r, uz = (z + 0.02) / r; let eng = 9, oben = -9, naechst = -1, d = 9;
    const s0 = sektor(ux, uz); for (let s = -2; s < 3; s++) for (const q of K[(s0 + s + 24) % 24]) { const a = q[0], b = q[2] + 0.02, R = Math.hypot(a, b), e = Math.hypot(ux * R - a, uz * R - b), h = q[1] - y; if (e > 0.022) continue; oben = Math.max(oben, h); if (Math.abs(h) < 0.022) eng = Math.min(eng, R); const g = e * e + h * h; if (g < d) { d = g; naechst = q[3]; } }
    if (naechst < 0 || oben < 0.002) continue; const soll = eng < 9 ? eng - 0.007 : r; if (r > soll) { P[v * 3] = ux * soll; P[v * 3 + 2] = uz * soll - 0.02; }
    if (oben > 0.02) for (let c = 0; c < 4; c++) { A.j[v * 4 + c] = A.j[naechst * 4 + c]; A.w[v * 4 + c] = A.w[naechst * 4 + c]; } } // tief im Kragen mit der Weste mitgehen, sonst sticht der Hals beim Kopfdrehen durch
}
/** Kopfnetz ohne die aufgesetzten Brauenkloetze (Brauen zeichnet die Haut), Wimpern bleiben */
function ohneBrauen(t, wimpern = true) {
  const id = new Map(), W = new Int32Array(t.n), V = new Int32Array(t.n).map((_, i) => i), wurzel = (i) => { while (V[i] !== i) i = V[i] = V[V[i]]; return i; }, hoch = new Float32Array(t.n);
  for (let v = 0; v < t.n; v++) { const k = Math.round(t.pos[v * 3] * 1e4) + ',' + Math.round(t.pos[v * 3 + 1] * 1e4) + ',' + Math.round(t.pos[v * 3 + 2] * 1e4), w = id.get(k); if (w === undefined) id.set(k, v); W[v] = w ?? v; }
  for (const I of [t.idx, t.fern]) for (let i = 0; i < I.length; i += 3) if (t.z[I[i]] === 2) { V[wurzel(W[I[i]])] = wurzel(W[I[i + 1]]); V[wurzel(W[I[i + 1]])] = wurzel(W[I[i + 2]]); }
  for (let v = 0; v < t.n; v++) if (t.z[v] === 2) { const w = wurzel(W[v]); hoch[w] = Math.max(hoch[w], t.pos[v * 3 + 1]); }
  let grenze = 0; for (let v = 0; v < t.n; v++) if (t.z[v] === 2) grenze = Math.max(grenze, t.pos[v * 3 + 1]); grenze -= 0.012;
  const sieb = (I) => { const o = []; for (let i = 0; i < I.length; i += 3) if (t.z[I[i]] !== 2 || (wimpern && hoch[wurzel(W[I[i]])] < grenze)) o.push(I[i], I[i + 1], I[i + 2]); return Uint16Array.from(o); };
  // Saum am Halsansatz nach innen unten verlaengern: Kopf und Rumpf sind getrennt vereinfacht, sonst blitzt Licht durch die Fuge
  const idx = sieb(t.idx), tief = t.pos.reduce((m, y, i) => i % 3 === 1 && t.z[(i - 1) / 3] === 1 ? Math.min(m, y) : m, 9), K = new Map(); for (let i = 0; i < idx.length; i += 3) if (t.z[idx[i]] === 1) for (let q = 0; q < 3; q++) { const a = idx[i + q], b = idx[i + (q + 1) % 3], k = Math.min(W[a], W[b]) + ',' + Math.max(W[a], W[b]); K.has(k) ? K.set(k, null) : K.set(k, [a, b]); }
  const R = [...K.values()].filter((e) => e && t.pos[e[0] * 3 + 1] < tief + 0.05 && t.pos[e[1] * 3 + 1] < tief + 0.05), n = t.n + R.length * 2, o = { ...t, n, fern: sieb(t.fern) }, neu = [...idx]; for (const [k, g] of [['pos', 3], ['nor', 3], ['uv', 2], ['j', 4], ['w', 4], ['z', 1], ['kiefer', 1], ['saum', 1]]) { o[k] = new t[k].constructor(n * g); o[k].set(t[k]); R.flat().forEach((v, i) => { for (let c = 0; c < g; c++) o[k][(t.n + i) * g + c] = t[k][v * g + c]; }); }
  R.forEach(([a, b], i) => { const c = t.n + i * 2, d = c + 1; for (const v of [c, d]) { o.pos[v * 3] *= 0.95; o.pos[v * 3 + 1] -= 0.018; o.pos[v * 3 + 2] = -0.06 + (o.pos[v * 3 + 2] + 0.06) * 0.95; } neu.push(b, a, c, b, c, d); });
  o.idx = Uint16Array.from(neu); return o;
}
/** Abstand jedes Hautpunkts am Kopf zum naechsten Haar (0..255 = 0..3 cm): darunter faerbt die Haut wie nachwachsende Stoppeln ein */
function stoppeln(kopf, haare) {
  const S = kopf.saum.slice(), Q = []; for (const t of haare) for (let i = 0; i < t.idx.length; i += 3) { const c = [0, 1, 2].map((q) => [0, 1, 2].map((k) => t.pos[t.idx[i + q] * 3 + k])); for (const g of [[1, 0, 0], [0.5, 0.5, 0], [0.33, 0.33, 0.34]]) for (let k = 0; k < 3; k++) Q.push(c[0][k] * g[0] + c[1][k] * g[1] + c[2][k] * g[2]); }
  for (let v = 0; v < kopf.n; v++) { if (kopf.z[v] !== 1) continue; const x = kopf.pos[v * 3], y = kopf.pos[v * 3 + 1], z = kopf.pos[v * 3 + 2]; let d = 1e9; for (let q = 0; q < Q.length; q += 3) { const a = Q[q] - x, b = Q[q + 1] - y, c = Q[q + 2] - z, e = a * a + b * b + c * c; if (e < d) d = e; } S[v] = Math.min(255, Math.sqrt(d) / 0.03 * 255); } return S;
}
/** Lider des Einzelauges: Ring vom mandelfoermigen Lidrand ueber die Augenkugel hinaus in die glatte Stirnflaeche. kiefer = Schliessanteil des Oberlids */
function lidring() {
  if (FIG.lidring) return FIG.lidring; const A = 48, B = 14, n = A * (B + 1), K = FIG.teile.m_kopf, t = FIG.lidring = { n, pos: new Float32Array(n * 3), nor: new Int8Array(n * 3), uv: new Uint16Array(n * 2), j: new Uint8Array(n * 4), w: new Uint8Array(n * 4), z: new Uint8Array(n).fill(6), kiefer: new Uint8Array(n), saum: new Uint8Array(n).fill(255), idx: new Uint16Array(A * B * 6) }, kopf = FIG.names.indexOf('Head');
  const gl = (v, a, b) => { const q = Math.max(0, Math.min(1, (v - a) / (b - a))); return q * q * (3 - 2 * q); }, flaeche = (x, y) => 0.0955 - 7.2 * x * x - 4.8 * Math.max(0, 1.695 - y) * Math.abs(x) + 0.0075 * Math.exp(-(((y - 1.735 + x * x * 4.5) / 0.0085) ** 2)) * (1 - gl(Math.abs(x), 0.035, 0.064));
  let uvq = 0, d = 9; for (let v = 0; v < K.n; v++) if (K.z[v] === 1) { const e = Math.hypot(K.pos[v * 3] - 0.02, K.pos[v * 3 + 1] - 1.75, K.pos[v * 3 + 2] - 0.09); if (e < d) { d = e; uvq = v; } }
  const punkt = (a, u) => { const c = Math.cos(a), s = Math.sin(a), ex = c * 0.0205, ey = s * (s > 0 ? 0.0135 : 0.0120), ax = c * 0.056, ay = s * (s > 0 ? 0.050 : 0.022), x = ex + (ax - ex) * u, y = ey + (ay - ey) * u, q = 0.0249 ** 2 - x * x - y * y, kugel = q > 0 ? 0.082 + Math.sqrt(q) : 0, f = flaeche(x, y + 1.7) - 0.0012 * gl(u, 0.85, 1), m = gl(u, 0.08, s > 0 ? 0.42 : 0.80); return [x, y + 1.7, Math.max(f, kugel * (1 - m) + f * m) - 0.0011 * Math.exp(-(((u - 0.20) / 0.040) ** 2)) * Math.max(0, s)]; };
  for (let r = 0; r <= B; r++) for (let i = 0; i < A; i++) { const v = r * A + i, a = i / A * Math.PI * 2, u = r ? ((r - 1) / (B - 1)) ** 1.25 : 0, p = punkt(a, u), e = 1e-3, pa = punkt(a + 0.02, u), pu = punkt(a, u + e), X = pu.map((q, k) => q - p[k]), Y = pa.map((q, k) => q - p[k]), N = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], l = Math.hypot(...N) || 1; if (!r) p[2] -= 0.0030; /* Lidrand mit Dicke */ t.pos.set(p, v * 3); t.nor.set(N.map((q) => Math.round(q / l * 127)), v * 3); t.uv.set([K.uv[uvq * 2], K.uv[uvq * 2 + 1]], v * 2); t.j[v * 4] = kopf; t.w[v * 4] = 255; t.kiefer[v] = 255 * Math.max(0, Math.sin(a)) ** 0.35 * (Math.sin(a) > 0.01 ? 1 : 0) * (1 - gl(u, 0.02, 0.24)); }
  let q = 0; for (let r = 0; r < B; r++) for (let i = 0; i < A; i++) { const a = r * A + i, b = r * A + (i + 1) % A; t.idx.set([a, a + A, b, b, a + A, b + A], q); q += 6; }
  t.fern = t.idx; return t;
}
/** Haende, Kragen und Schultern runden: gemeinsame Normalen ueber die Kachelnaehte, dann jedes Dreieck gewoelbt vierteln. Nur im Nahnetz. ab = Hoehe, ab der auch die Kleidung geteilt wird */
function runde(t, ab) {
  if (t.rund) return t.rund; const HAND = FIG.names.map((n) => /^(hand|index|middle|ring|pinky|thumb)/.test(n)), P = t.pos, id = new Map(), W = new Int32Array(t.n);
  const hand = (v) => { let b = 0; for (let c = 1; c < 4; c++) if (t.w[v * 4 + c] > t.w[v * 4 + b]) b = c; return HAND[t.j[v * 4 + b]]; };
  for (let v = 0; v < t.n; v++) { const k = [0, 1, 2].map((c) => Math.round(P[v * 3 + c] * 2e4)).join(); if (!id.has(k)) id.set(k, v); W[v] = id.get(k); }
  const teil = (v) => (P[v * 3 + 1] > ab && Math.abs(P[v * 3]) < 0.47) || hand(v), H = [], rest = []; for (let i = 0; i < t.idx.length; i += 3) { const d = [t.idx[i], t.idx[i + 1], t.idx[i + 2]]; (d.every(teil) ? H : rest).push(d); } if (!H.length) return (t.rund = t);
  const an = new Map(), kante = new Map(), alle = new Map(), gleich = new Map(), key = (a, b) => Math.min(W[a], W[b]) + ',' + Math.max(W[a], W[b]);
  for (const d of [...H, ...rest]) { const [a, b, c] = d.map((v) => v * 3), u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), w = [0, 1, 2].map((k) => P[c + k] - P[a + k]), f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of d) { if (!hand(v)) continue; if (!an.has(W[v])) an.set(W[v], []); an.get(W[v]).push(f); } }
  for (const L of [H, rest]) for (const d of L) for (let k = 0; k < 3; k++) { const q = key(d[k], d[(k + 1) % 3]); alle.set(q, (alle.get(q) || 0) + 1); if (L === H) { if (!kante.has(q)) kante.set(q, []); kante.get(q).push(W[d[k]] < W[d[(k + 1) % 3]] ? [d[k], d[(k + 1) % 3]] : [d[(k + 1) % 3], d[k]]); } }
  for (let v = 0; v < t.n; v++) if (teil(v) && !hand(v)) { if (!gleich.has(W[v])) gleich.set(W[v], []); gleich.get(W[v]).push(v); }
  const N = new Float32Array(t.n * 3); for (let v = 0; v < t.n; v++) { const o = [0, 1, 2].map((k) => t.nor[v * 3 + k] / 127), s = [0, 0, 0]; if (hand(v)) for (const f of an.get(W[v]) || []) { const l = Math.hypot(...f) || 1; if ((f[0] * o[0] + f[1] * o[1] + f[2] * o[2]) / l > -0.1) for (let k = 0; k < 3; k++) s[k] += f[k]; }
    else for (const e of gleich.get(W[v]) || []) { const f = [0, 1, 2].map((k) => t.nor[e * 3 + k] / 127); if (f[0] * o[0] + f[1] * o[1] + f[2] * o[2] > 0.64) for (let k = 0; k < 3; k++) s[k] += f[k]; } /* Knicke ueber 50 Grad bleiben Kanten */ const l = Math.hypot(...s); for (let k = 0; k < 3; k++) N[v * 3 + k] = l > 1e-9 ? s[k] / l : o[k]; }
  const neu = [], mit = new Map(), m = (a, b) => { const k = Math.min(a, b) + '|' + Math.max(a, b); if (!mit.has(k)) { mit.set(k, t.n + neu.length); neu.push([a, b]); } return mit.get(k); }, idx = []; for (const d of rest) idx.push(...d);
  const splitter = new Set(); for (const d of H) { const e = [0, 1, 2].map((k) => [0, 1, 2].map((c) => P[d[(k + 1) % 3] * 3 + c] - P[d[k] * 3 + c])), l = Math.max(...e.map((x) => Math.hypot(...x))), [u, w] = e, f = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); if (l > 0.012 && f < l * l * 0.06) for (let k = 0; k < 3; k++) splitter.add(key(d[k], d[(k + 1) % 3])); } // hauchduenne Fuelldreiecke wuerden sich sonst zu Schlitzen oeffnen
  const knick = new Map(); for (const [q, L] of kante) { const [[a, b], [c, d]] = [L[0], L[1] || L[0]], n = (x, y) => { const m = [0, 1, 2].map((k) => N[x * 3 + k] + N[y * 3 + k]), l = Math.hypot(...m) || 1; return m.map((g) => g / l); }, x = n(a, b), y = n(c, d); if (L.length === 2 && x[0] * y[0] + x[1] * y[1] + x[2] * y[2] > 0.64) continue; knick.set(q, 1); for (const [e, f] of [[W[a], W[b]], [W[b], W[a]]]) { if (!knick.has(e)) knick.set(e, []); knick.get(e).push(f); } }
  const ganz = (a, b) => { const q = key(a, b); return kante.get(q).length === alle.get(q); }, bogen = new Map(), schub = (a, b) => { // je Raumkante genau ein Versatz, damit beide Seiten einer Kante dicht bleiben
    const s = key(a, b); if (bogen.has(s)) return bogen.get(s); const q = [0, 0, 0], lang = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    if (alle.get(s) < 2 || splitter.has(s)) { /* offener Rand liegt oft auf einem zweiten: gerade lassen, sonst klafft die Naht */ } else if (knick.has(s)) { for (const [w, u] of [[W[a], W[b]], [W[b], W[a]]]) { let best = 0.5, f = -1; for (const c of knick.get(w)) { if (c === u) continue; const x = [0, 1, 2].map((k) => P[w * 3 + k] - P[c * 3 + k]), l = Math.hypot(...x) || 1, g = [0, 1, 2].reduce((z, k) => z + x[k] * (P[u * 3 + k] - P[w * 3 + k]), 0) / l / (lang || 1); if (g > best) { best = g; f = c; } } /* Kante laeuft als Kurve weiter, an Ecken bleibt sie gerade */
        if (f >= 0) { const x = [0, 1, 2].map((k) => P[w * 3 + k] - P[f * 3 + k]), l = Math.hypot(...x) || 1; for (let k = 0; k < 3; k++) q[k] += (x[k] / l * lang - (P[u * 3 + k] - P[w * 3 + k])) / 16; } } }
    else { const L = kante.get(s); for (const [x, y] of L) for (const w of [x, y]) { let d = 0; for (let k = 0; k < 3; k++) d += ((P[x * 3 + k] + P[y * 3 + k]) / 2 - P[w * 3 + k]) * N[w * 3 + k]; for (let k = 0; k < 3; k++) q[k] -= d * N[w * 3 + k] * 0.5 / L.length; } }
    const l = Math.hypot(...q); if (l > lang * 0.16) for (let k = 0; k < 3; k++) q[k] *= lang * 0.16 / l; bogen.set(s, q); return q; };
  for (const d of H) { // Randkanten bleiben ungeteilt, sonst klafft das Netz beim Beugen
    const in_ = [0, 1, 2].map((k) => ganz(d[k], d[(k + 1) % 3])), zahl = in_.filter(Boolean).length; if (!zahl) { idx.push(...d); continue; }
    const r = zahl === 3 ? 0 : zahl === 2 ? (in_.indexOf(false) + 1) % 3 : in_.indexOf(true), a = d[r], b = d[(r + 1) % 3], c = d[(r + 2) % 3], x = m(a, b);
    if (zahl === 1) idx.push(a, x, c, x, b, c); else { const y = m(b, c); if (zahl === 2) idx.push(x, b, y, a, x, y, a, y, c); else { const z = m(c, a); idx.push(a, x, z, x, b, y, z, y, c, x, y, z); } }
  }
  const n = t.n + neu.length, o = { ...t, n, idx: n > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx) }; for (const [k, g] of [['pos', 3], ['nor', 3], ['uv', 2], ['j', 4], ['w', 4], ['z', 1], ['kiefer', 1], ['saum', 1]]) if (t[k]) { o[k] = new t[k].constructor(n * g); o[k].set(t[k]); }
  for (let v = 0; v < t.n; v++) if (teil(v)) for (let k = 0; k < 3; k++) o.nor[v * 3 + k] = Math.round(N[v * 3 + k] * 127);
  neu.forEach(([a, b], i) => { const v = t.n + i, p = [0, 1, 2].map((k) => (P[a * 3 + k] + P[b * 3 + k]) / 2), q = schub(a, b), nn = [0, 1, 2].map((k) => N[a * 3 + k] + N[b * 3 + k]), l = Math.hypot(...nn) || 1;
    for (let k = 0; k < 3; k++) { o.pos[v * 3 + k] = p[k] + q[k] * 0.8; o.nor[v * 3 + k] = Math.round(nn[k] / l * 127); } for (let k = 0; k < 2; k++) o.uv[v * 2 + k] = (t.uv[a * 2 + k] + t.uv[b * 2 + k]) / 2; o.z[v] = t.z[a]; if (t.saum) o.saum[v] = (t.saum[a] + t.saum[b]) / 2;
    const g = new Map(); for (const e of [a, b]) for (let c = 0; c < 4; c++) { const w = t.w[e * 4 + c]; if (w) g.set(t.j[e * 4 + c], (g.get(t.j[e * 4 + c]) || 0) + w); } const L = [...g].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 4), s = L.reduce((x, y) => x + y[1], 0); let r = 255; L.forEach(([j, w], c) => { const e = c ? Math.round(w / s * 255) : 0; o.j[v * 4 + c] = j; o.w[v * 4 + c] = e; r -= e; }); o.w[v * 4] = r; });
  return (t.rund = o);
}
const merkCache = new Map(), merk = (k, f) => { if (!merkCache.has(k)) merkCache.set(k, f()); return merkCache.get(k); };
/** fern: grobes Netz; grob: Nahnetz ohne gerundete Haende (ab 5 m) */
export function geometry(teile, fern, grob = false) {
  const key = teile.join('+') + (fern ? '!' : grob ? '~' : ''); if (geoCache.has(key)) return geoCache.get(key);
  const rs = saumVon(teile), ohne = (k, t) => { if (!t || rs === null || !/bauer|jaeger/.test(k)) return t; return fern ? { ...t, fern: ohneBeine(t, t.fern, rs) } : { ...t, idx: ohneBeine(t, t.idx, rs) }; }, L = teile.map((k) => { if (k === 'lidring') return lidring(); if (GEWAND.test(k)) return teil(FIG, k); let t = /schulter/.test(k) ? paar(k) : FIG.teile[k]; if (t && /kopf/.test(k)) { t.kiefer || kiefer(k, t); t.saum || saum(k, t); const ein = teile.includes('lidring'), f = ein ? 'blankEin' : 'blank'; t = t[f] || (t[f] = ohneBrauen(t, !ein)); } if (t && !fern && /bauer|jaeger|schulter|kapuze/.test(k)) { t.kiefer || kiefer(k, t); t.saum || saum(k, t); return ohne(k, grob ? t : runde(t, 1.28)); } if (!t || fern || !istHaar(k)) return ohne(k, t); t.kiefer || kiefer(k, t); t.saum || saum(k, t); return straehnen(k, t); }).filter(Boolean), n = L.reduce((s, t) => s + t.n, 0), ni = L.reduce((s, t) => s + (fern ? t.fern : t.idx).length, 0);
  const A = { pos: new Float32Array(n * 3), nor: new Int8Array(n * 3), uv: new Uint16Array(n * 2), j: new Uint8Array(n * 4), w: new Uint8Array(n * 4), z: new Uint8Array(n), k: new Uint8Array(n), s: new Uint8Array(n), c: new Uint8Array(n * 4) }, idx = new (n > 65535 ? Uint32Array : Uint16Array)(ni);
  let v = 0, i = 0; const ort = {};
  L.forEach((t, k) => { A.k.set(t.kiefer || kiefer(teile[k], t), v); { const H = fern || !/kopf/.test(teile[k]) ? [] : teile.filter((q) => istHaar(q) && FIG.teile[q]).map((q) => FIG.teile[q]); A.s.set(H.length ? merk('s' + teile[k] + teile.includes('lidring') + teile.filter(istHaar), () => stoppeln(t, H)) : t.saum || saum(teile[k], t), v); } A.pos.set(t.pos, v * 3); if (t.karte) A.c.set(t.karte, v * 4); if (/bauer|jaeger/.test(teile[k]) && teile.some((q) => /brust/.test(q))) unterPanzer(A.pos, v, t.n); if (rs !== null && /bauer|jaeger/.test(teile[k])) beineSchmal(A.pos, v, t.n, rs); A.nor.set(t.nor, v * 3); A.uv.set(t.uv, v * 2); A.j.set(t.j, v * 4); A.w.set(t.w, v * 4); A.z.set(/kapuze|schulter/.test(teile[k]) ? t.z.map((x) => x || (!/schulter/.test(teile[k]) ? 5 : teile.some((q) => /brust/.test(q)) ? 3 : 7)) : t.z, v); const I = fern ? t.fern : t.idx; for (let q = 0; q < I.length; q++) idx[i++] = I[q] + v; ort[teile[k]] = [v, t.n]; v += t.n; });
  { const h = teile.find((q) => /kapuze/.test(q)); const weit = teile.some((q) => /brust/.test(q)) ? 0.34 : 0.13; if (h && ort[h]) for (let q = ort[h][0]; q < ort[h][0] + ort[h][1]; q++) { const y = A.pos[q * 3 + 1], e = Math.max(0, Math.min(1, (1.60 - y) / 0.08)), f = 1 + weit * e * e * (3 - 2 * e); A.pos[q * 3] *= f; A.pos[q * 3 + 2] = -0.02 + (A.pos[q * 3 + 2] + 0.02) * f; } } /* Saum der Kapuze liegt ueber dem Kragen */
  { const k = teile.find((q) => /kopf/.test(q)), w = teile.find((q) => /jaeger|bauer/.test(q)); if (k && w && ort[k] && ort[w]) { const [a, n] = ort[k], fach = [['pos', 3], ['j', 4], ['w', 4]]; let neu = false; // Kopf und Oberteil bestimmen das Ergebnis, Rock und Hut nicht
      const E = merk('k' + k + w + [fern, grob, teile.includes('lidring'), teile.some((q) => /brust/.test(q))], () => { neu = true; unterKragen(A, ort[k], ort[w], idx, grob); return fach.map(([o, g]) => A[o].slice(a * g, (a + n) * g)); }); if (!neu) fach.forEach(([o, g], i) => A[o].set(E[i], a * g)); } }
  const g = new THREE.BufferGeometry(), at = (name, a, s, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, s, norm));
  at('position', A.pos, 3); at('normal', A.nor, 3, true); at('uv', A.uv, 2, true); at('skinIndex', A.j, 4); at('skinWeight', A.w, 4, true); at('zone', A.z, 1); at('kiefer', A.k, 1, true); at('saum', A.s, 1, true); at('karte', A.c, 4, true); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); geoCache.set(key, g); return g;
}
const clipCache = {}, UNTEN = /^(root|pelvis|thigh|calf|foot|ball)/;
function clip(form, name, lage) {
  const key = form + name + lage; if (clipCache[key]) return clipCache[key];
  const c = FIG.clips[name], R = FIG.rigs[form], N = FIG.names.length, times = new Float32Array(c.bilder), tracks = [];
  for (let f = 0; f < c.bilder; f++) times[f] = c.dauer * f / (c.bilder - 1);
  for (let b = 1; b < N; b++) { if (/_leaf/.test(FIG.names[b]) || UNTEN.test(FIG.names[b]) !== (lage === 'u')) continue; const v = new Float32Array(c.bilder * 4); for (let f = 0; f < c.bilder; f++) for (let k = 0; k < 4; k++) v[f * 4 + k] = c.q[(f * N + b) * 4 + k] / 32767; tracks.push(new THREE.QuaternionKeyframeTrack(FIG.names[b] + '.quaternion', times, v)); }
  if (lage === 'u') { const p = new Float32Array(c.bilder * 3), r = R.rest[1][0], k = r[1] / FIG.pelvis[1]; for (let f = 0; f < c.bilder; f++) { p[f * 3] = r[0] + (c.p[f * 3] - FIG.pelvis[0]) * k; p[f * 3 + 1] = c.p[f * 3 + 1] * k; p[f * 3 + 2] = r[2] + (c.p[f * 3 + 2] - FIG.pelvis[2]) * k; } tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, p)); }
  return (clipCache[key] = new THREE.AnimationClip(key, c.dauer, tracks));
}
function skeleton(form) {
  const R = FIG.rigs[form], bones = R.names.map((n, i) => { const b = new THREE.Bone(); b.name = n; const [t, q, s] = R.rest[i]; b.position.fromArray(t); b.quaternion.fromArray(q); b.scale.fromArray(s); return b; });
  R.parent.forEach((p, i) => { if (p >= 0) bones[p].add(bones[i]); });
  return new THREE.Skeleton(bones, (R.inv = R.inv || R.ibm.map((m) => new THREE.Matrix4().fromArray(m))).map((m) => m.clone()));
}
// Griffbasis in Handkoordinaten: Achse von Kleinfinger- zu Zeigefingerknoechel, Mitte der Faust
export function grip(form, side) {
  const R = FIG.rigs[form], k = 'grip' + side; if (R[k]) return R[k];
  const at = (n) => new THREE.Vector3().fromArray(R.rest[R.names.indexOf(n + '_' + side)][0]), i = at('index_01'), p = at('pinky_01'), m = at('middle_01').add(at('ring_01')).multiplyScalar(0.5);
  const y = i.clone().sub(p).normalize(), f = m.clone().normalize(), x = f.clone().addScaledVector(y, -f.dot(y)).normalize(), z = new THREE.Vector3().crossVectors(x, y); // x: Fingerrichtung, z: Handflaeche/-ruecken
  return (R[k] = { q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), pos: m.clone().multiplyScalar(0.98), y, z, x });
}

/** Baut hoechstens ein fehlendes Netz der Figur; true, wenn alle da sind. So verteilt sich eine neue Gestalt auf mehrere Bilder */
export function netzeBereit(o) {
  const teile = o.auge ? [...o.teile, 'lidring'] : o.teile, k = teile.join('+');
  for (const [x, fern, grob] of [['', false, false], ['!', true, false], ['~', false, true]]) if (!geoCache.has(k + x)) { geometry(teile, fern, grob); return false; } return true;
}
/** Skelett der Zyklopen: Schultern und Hueften breiter, Unterarme laenger, Haende groesser, Kopf kleiner. Bewegungen drehen nur, Lagen und Groessen bleiben */
function riese(bone) { for (const s of ['l', 'r']) { bone('upperarm_' + s).position.multiplyScalar(1.42); bone('lowerarm_' + s).position.multiplyScalar(1.05); bone('hand_' + s).scale.multiplyScalar(1.3); const t = bone('thigh_' + s); t.position.x *= 1.3; } bone('Head').scale.multiplyScalar(0.9); }
/** o: {form, teile[], stoff, zweit, haut, haar, weapon, shield, helm, scale, eisen, dreck, hunch} */
export function makeFigure(o) {
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const form = o.form || 'm', sk = skeleton(form), m = figMat(o), teile = o.auge ? [...o.teile, 'lidring'] : o.teile, nah = geometry(teile, false), fern = geometry(teile, true), mittel = geometry(teile, false, true);
  const body = new THREE.SkinnedMesh(nah, m); body.castShadow = body.receiveShadow = true; body.add(sk.bones[0]); body.bind(sk, new THREE.Matrix4()); body.frustumCulled = true; root.add(body);
  const bone = (n) => sk.bones[FIG.names.indexOf(n)], meshes = [body], h = { group: g, root, body, form, bones: { hr: bone('hand_r'), hl: bone('hand_l'), head: bone('Head'), spine: bone('spine_02') }, meshes, mat: m, nah, fern, mittel, mixer: new THREE.AnimationMixer(body), lay: { u: { cur: null, acts: {} }, o: { cur: null, acts: {} } }, hunch: o.hunch, rock: teile.some((k) => /_(rock|robe|kittel|schoss|schuerze|lederschurz)$/.test(k)), kittel: teile.some((k) => /_kittel$/.test(k)), lang: teile.some((k) => /_(rock|robe)$/.test(k)), eisen: !!o.eisen, real: true, weaponId: o.weapon, shieldId: o.shield, skip: 0, acc: 0 };
  const w = o.weapon && makeWeapon(o.weapon), gr = grip(form, 'r'), gl = grip(form, 'l');
  if (w) { const left = o.weapon === 'bow', B = left ? gl : gr, H = left ? h.bones.hl : h.bones.hr; w.quaternion.copy(B.q); if (left) w.rotateY(Math.PI / 2); w.position.copy(B.pos); w.position.addScaledVector(B.z, left ? 0.03 : -0.03); H.add(w); h.weapon = w; w.traverse((x) => x.isMesh && meshes.push(x)); }
  if (o.shield && o.shield !== 'none') { const s = makeShield(o.shield, o.zweit); s.traverse((x) => x.isMesh && meshes.push(x)); schildAn(h, s, FIG.names); }
  if (o.helm) { const k = makeHelmet(o.helm, o.helmFarbe); h.bones.head.add(k); k.traverse((x) => x.isMesh && meshes.push(x)); }
  if (o.auge) { const e = zyklopenauge(), R = FIG.rigs[form]; e.applyMatrix4(sk.boneInverses[R.names.indexOf('Head')]); h.bones.head.add(e); }
  if (o.glut) for (const x of [-0.031, 0.031]) { const e = mesh(G.gl = G.gl || new THREE.SphereGeometry(0.0085, 8, 6), new THREE.MeshBasicMaterial({ color: o.glut }), h.bones.head, x, 0.112, 0.105); e.castShadow = false; }
  if (o.fluegel) { h.fluegel = fluegel(); for (const w of h.fluegel) { w.position.set(w.userData.k * 0.06, 0.12, -0.12); h.bones.spine.add(w); } }
  if (o.auge) riese(bone);
  g.scale.setScalar(o.scale || 1); h.scale = o.scale || 1;
  play(h, o.hunch ? 'ztstehen' : 'stehen', { t: Math.random() * 2, fade: 0 }); h.mixer.update(0.01);
  return h;
}
// Getragene Waffe: [Knochen, Ort, Klingenrichtung, Flachseite] im Koerperrahmen (x links, y hoch, z vorn)
const HUEFTE = ['pelvis', [0.2, 1.0, 0.1], [0.1, -0.86, -0.5], [1, 0, 0.1]], RUECKEN = ['spine_03', [-0.2, 1.5, -0.2], [0.3, -0.95, 0], [0, 0, 1]];
export const TRAGART = { sword: HUEFTE, sabre: HUEFTE, rapier: HUEFTE, knife: HUEFTE, club: HUEFTE, axe: HUEFTE, hammer: RUECKEN, greatsword: RUECKEN, flamberge: RUECKEN }, SCHAFT = { spear: 2.2, pike: 3.6, halberd: 2.2, glaive: 2.2, staff: 1.8 };
const SCHEIDE = { sword: [0.84, 0.056, 0.1], greatsword: [1.2, 0.072, 0.21], flamberge: [1.2, 0.072, 0.21], rapier: [0.86, 0.045, 0.1], knife: [0.24, 0.05, 0.08] };
/** Legt den Trageplatz der Waffe an; true, wenn sie sich wegstecken laesst */
export function tragePlatz(h, alles = false) {
  const w = h.weapon; if (!w || h.platz) return !!h.platz; const T = TRAGART[w.userData.kind] || (alles ? RUECKEN : null); if (!T) return false;
  const R = FIG.rigs[h.form], i = R.names.indexOf(T[0]), Y = new THREE.Vector3(...T[2]).normalize(), N = new THREE.Vector3(...T[3]), X = new THREE.Vector3().crossVectors(Y, N).normalize(); N.crossVectors(X, Y);
  const ort = new THREE.Vector3(...T[1]); if (SCHAFT[w.userData.kind]) ort.addScaledVector(Y, 0.55); const m = new THREE.Matrix4().makeBasis(X, Y, N).setPosition(ort).premultiply(h.body.skeleton.boneInverses[i]);
  const p = h.platz = new THREE.Group(); m.decompose(p.position, p.quaternion, p.scale); h.body.skeleton.bones[i].add(p); h.hand = [w.parent, w.position.clone(), w.quaternion.clone()];
  const S = SCHEIDE[w.userData.kind]; if (S) { const k = 'sd' + S[0]; h.scheide = mesh(shape(k, [[-S[1] / 2, 0], [-S[1] * 0.36, S[0] * 0.9], [-S[1] * 0.12, S[0] + 0.02], [S[1] * 0.12, S[0] + 0.02], [S[1] * 0.36, S[0] * 0.9], [S[1] / 2, 0]], 0.01, 0.006), dunkelleder(), p, 0, S[2], 0); h.scheide.castShadow = false; }
  return true;
}
/** Waffe in die Hand (true) oder an den Trageplatz */
export function ziehe(h, an) { if (!h.platz || h.gezogen === an) return; h.gezogen = an; const w = h.weapon; if (an) { h.hand[0].add(w); w.position.copy(h.hand[1]); w.quaternion.copy(h.hand[2]); } else { h.platz.add(w); w.position.set(0, 0, 0); w.quaternion.identity(); } }

// Zeitpunkt des linken Fersenaufsatzes je Gangart (Anteil am Zyklus), an den Fussbahnen der Ablaeufe gemessen
/** Zwischengaenge: Gehen, Laufen und Rennen im gleichen Schritt gemischt, damit Schrittlaenge und Takt zum Tempo passen */
const ZWISCHEN = [['gang1', 'gehen', 'laufen', 0.2], ['gang2', 'gehen', 'laufen', 0.4], ['gang3', 'gehen', 'laufen', 0.6], ['gang4', 'gehen', 'laufen', 0.8], ['gang6', 'laufen', 'rennen', 0.5]];
function mische(na, nb, w, arme = w) {
  const a = FIG.clips[na], b = FIG.clips[nb], n = 28, B = FIG.names.length, o = { dauer: a.dauer + (b.dauer - a.dauer) * w, bilder: n, q: new Int16Array(n * B * 4), p: new Float32Array(n * 3) }, x = new THREE.Quaternion(), y = new THREE.Quaternion(), z = new THREE.Quaternion();
  const ort = (c, f) => { f -= Math.floor(f); const t = f * (c.bilder - 1), i = Math.min(c.bilder - 2, Math.floor(t)); return [i, t - i]; }, dreh = (c, [i, t], k, q) => { const u = (i * B + k) * 4, v = u + B * 4; q.set(c.q[u], c.q[u + 1], c.q[u + 2], c.q[u + 3]).normalize(); z.set(c.q[v], c.q[v + 1], c.q[v + 2], c.q[v + 3]).normalize(); return q.slerp(z, t); };
  for (let f = 0; f < n; f++) { const ph = f / (n - 1), A = ort(a, ph + (GANG[na] || 0)), C = ort(b, ph + (GANG[nb] || 0)); for (let k = 0; k < B; k++) { dreh(a, A, k, x).slerp(dreh(b, C, k, y), /clavicle|arm|hand|thumb|index|middle|ring|pinky/.test(FIG.names[k]) ? arme : w); o.q.set([x.x, x.y, x.z, x.w].map((v) => Math.round(v * 32767)), (f * B + k) * 4); } for (let k = 0; k < 3; k++) { const g = (c, [i, t]) => c.p[i * 3 + k] + (c.p[i * 3 + 3 + k] - c.p[i * 3 + k]) * t; o.p[f * 3 + k] = g(a, A) * (1 - w) + g(b, C) * w; } }
  return o;
}
export const GANG = { gang1: 0, gang2: 0, gang3: 0, gang4: 0, gang6: 0, gehen: 0.05, schreiten: 0.05, laufen: 0.03, rennen: 0.03, schleichen: 0, ztgehen: 0.05 };
/** Spielt einen Ablauf; lage 'u' Beine, 'o' Oberkoerper, ohne Angabe beides. dauer streckt den Ablauf auf diese Zeit. */
export function play(h, name, { fade = 0.18, once = false, dauer = 0, t = 0, neu = false, rate = 1, lage = null } = {}) {
  if (!lage) { play(h, name, { fade, once, dauer, t, neu, rate, lage: 'u' }); return play(h, name, { fade, once, dauer, t, neu, rate, lage: 'o' }); }
  const L = h.lay[lage];
  if (L.cur === name && !neu) { if (!once) L.acts[name].timeScale = rate; return L.acts[name]; }
  const a = L.acts[name] || (L.acts[name] = h.mixer.clipAction(clip(h.form, name, lage))), old = L.cur && L.acts[L.cur];
  const p0 = GANG[L.cur], p1 = GANG[name], ph = old && p0 !== undefined && p1 !== undefined ? old.time / old.getClip().duration - p0 + p1 : null; // Gangwechsel im selben Schritt fortsetzen
  a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.timeScale = dauer ? (a.getClip().duration - t) / dauer : rate; a.time = ph === null ? t : (ph - Math.floor(ph)) * a.getClip().duration; a.play();
  if (old && old !== a) { if (fade) old.crossFadeTo(a, fade, false); else old.stop(); }
  L.cur = name; return a;
}
export function setBlut(h, v) { if (h.mat) h.mat.userData.u.uBlut.value = v; }
/** Entfernung zur Kamera: Detailstufe, Schatten, Animationstakt */
export function setNaehe(h, d) { h.weit = d; const f = d > FIG.fernAb; if (!f && !h.isFern && !h.ich) { const g = d > (h.body.geometry === h.nah ? 6 : 5) ? h.mittel : h.nah; if (h.body.geometry !== g) h.body.geometry = g; } if (h.isFern !== f) { h.isFern = f; h.body.geometry = f ? h.fern : h.nah; if (!h.wurf) { h.wurf = []; h.group.traverse((o) => { if (o.isMesh && o !== h.body && o.castShadow) h.wurf.push(o); }); } for (const o of h.wurf) o.castShadow = !f; } /* Kleinteile werfen nur nah Schatten */ h.takt = d > 90 ? 0.12 : d > 45 ? 0.06 : 0; h.body.castShadow = d < 60; if (h.scheide) h.scheide.visible = !f; }
export function tick(h, dt) {
  h.acc += dt; if (h.acc < (h.takt || 0)) return; const d = h.acc; h.acc = 0;
  // Der Mischer schreibt nur geaenderte Werte: vor ihm die unveraenderte Haltung zuruecklegen
  if (h.roh) for (let i = 0; i < h.kette.length; i++) h.kette[i].quaternion.copy(h.roh[i]);
  if (h.lockRoh) { for (let i = 0; i < h.lockB.length; i++) h.lockB[i].quaternion.copy(h.lockQ[i]); h.lockRoh = false; }
  if (h.armRoh) h.armeZurueck();
  if (h.beinRoh) { for (let i = 0; i < 6; i++) h.bein[i].quaternion.copy(h.beinQ[i]); h.kette[0].position.copy(h.beckenP); h.beinRoh = false; }
  h.mixer.update(d); if (!h.isFern) { haltung(h, d); locker(h, d); fuesse(h, d); if (!(h.weit > 14)) miene(h, d); } else if (h.roh) { h.roh = null; h.beinRoh = false; }
  if (h.rock) stoffLage(h, d);
  if (h.schild) schildLage(h, d);
  const u = h.lay.u, a = u.cur && u.acts[u.cur], g = u.cur && GANG[u.cur];
  if (g !== undefined && a) { const x = Math.floor((a.time / a.getClip().duration - g) * 2 + 2); if (h.tr !== undefined && x !== h.tr) h.tritte = (h.tritte || 0) + 1; h.tr = x; } else h.tr = undefined;
}
// ---------------------------------------------------------------- Haltung ueber den Ablaeufen
const KETTE = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'], hP = new THREE.Quaternion(), hR = new THREE.Quaternion(), hI = new THREE.Quaternion(), hE = new THREE.Euler(0, 0, 0, 'YXZ');
const feder = (h, k, dt, steif, daempf) => { const v = k + 'v'; h[v] = (h[v] || 0) + (-(h[k] || 0) * steif - (h[v] || 0) * daempf) * dt; h[k] = (h[k] || 0) + h[v] * dt; };
/** Huefte folgt der Laufrichtung, Rumpf holt aus und zieht durch, Treffer federn, Kopf blickt. Winkel im Koerperrahmen: x nicken, y drehen, z neigen */
function haltung(h, dt) {
  if (!h.kette) h.kette = KETTE.map((n) => h.body.skeleton.bones[FIG.names.indexOf(n)]);
  if (!h.roh) h.roh = h.kette.map(() => new THREE.Quaternion());
  const s = Math.min(dt, 0.033), k = (r) => Math.min(1, dt * r), gl = (n, z, r) => (h[n] = (h[n] || 0) + (z - (h[n] || 0)) * k(r));
  const hu = gl('hueft', h.zHueft || 0, 11), dr = gl('dreh', h.zDreh || 0, 16), be = gl('beug', h.zBeug || 0, 14), nx = gl('neigX', (h.zNeigX || 0) + (h.gebeugt || 0), 6), nz = gl('neigZ', h.zNeigZ || 0, 6), bx = gl('blickX', h.zBlickX || 0, 7), by = gl('blickY', h.zBlickY || 0, 7);
  feder(h, 'stX', s, 190, 15); feder(h, 'stZ', s, 190, 15); const at = Math.sin((h.uhrS || 0) * (h.gang ? 0 : 1.7) + h.group.id) * 0.022, sx = (h.stX || 0) + at, sz = h.stZ || 0, kipp = Math.tanh(Math.sin((h.uhrS || 0) * 0.43 + h.group.id * 1.9) * 2.2) * 0.055 * (h.ruhe || 0); /* Standbein hebt die Huefte, die Schultern gleichen aus */
  hP.copy(h.kette[0].parent.quaternion);
  for (let i = 0; i < 6; i++) {
    const b = h.kette[i]; h.roh[i].copy(b.quaternion);
    if (i === 0) hE.set(nx * 0.5, -hu + dr * 0.35, nz * 0.6 + kipp); else if (i < 4) hE.set(nx * 0.17 + (be + sx) / 3, (hu * 0.9 + dr * 0.8) / 3, nz * 0.13 + sz / 3 - kipp * 0.45); else if (i === 4) hE.set(by * 0.4 - (be + nx) * 0.3 + sx * 0.4, bx * 0.4 - dr * 0.4, 0); else hE.set(by * 0.6 - (be + nx) * 0.35 + sx * 0.5, bx * 0.6 - dr * 0.4, -nz * 0.5);
    if (Math.abs(hE.x) + Math.abs(hE.y) + Math.abs(hE.z) > 1e-4) { hR.setFromEuler(hE); hI.copy(hP).invert(); b.quaternion.premultiply(hP).premultiply(hR).premultiply(hI); }
    hP.multiply(b.quaternion);
  }
}
const RUHIG = /^(stehen|gehen|schreiten)/, FINGER = /^(index|middle|ring|pinky|thumb)_0[123]_[lr]$/, lZ = new THREE.Vector3(0, 0, 1);
/** Im Frieden haengen die Arme naeher am Koerper und leere Haende oeffnen sich; die Vorlagen stehen mit geballten Faeusten breit da */
function locker(h, dt) {
  const n = h.lay.o.cur, z = !h.zWut && !h.zTot && !h.hunch && !h.eisen && n && RUHIG.test(n) ? 1 : 0; h.lock = (h.lock || 0) + (z - (h.lock || 0)) * Math.min(1, dt * 4); if (h.lock < 0.02 || h.weit > 22) return;
  if (!h.lockB) { const R = FIG.rigs[h.form], S = h.body.skeleton, L = [FIG.names.indexOf('upperarm_l'), FIG.names.indexOf('upperarm_r')]; FIG.names.forEach((x, i) => { if (FINGER.test(x)) L.push(i); }); h.lockB = L.map((i) => S.bones[i]); h.lockQ = L.map(() => new THREE.Quaternion()); h.lockO = L.map((i) => new THREE.Quaternion().fromArray(R.rest[i][1])); }
  const B = h.lockB, voll = h.weapon && !h.steckt; for (let i = 0; i < B.length; i++) h.lockQ[i].copy(B[i].quaternion); h.lockRoh = true;
  for (let i = 0; i < 2; i++) { if (i ? voll : h.schildArm) continue; hP.identity(); for (let q = B[i].parent; q && q.isBone; q = q.parent) hP.premultiply(q.quaternion); hR.setFromAxisAngle(lZ, (i ? 1 : -1) * (h.rock ? 0.06 : 0.17) * h.lock); hI.copy(hP).invert(); B[i].quaternion.premultiply(hP).premultiply(hR).premultiply(hI); }
  if (h.weit > 14) return; for (let i = 2; i < B.length; i++) { const r = B[i].name.endsWith('_r'); if (r ? voll : h.schildArm) continue; B[i].quaternion.slerp(h.lockO[i], 0.62 * h.lock); }
}
/** Mimik: Lidschlag, Blicksprung, Sprechen, Zorn und Schmerz. Eingaben setzt bewege(): zRede, zWut, zAuf (Mund), zFroh, zTot */
function miene(h, dt) {
  const u = h.mat && h.mat.userData.u; if (!u || !u.uMimik || h.eisen) return; const M = u.uMimik.value, B = u.uBlick.value, k = (r) => Math.min(1, dt * r);
  const m = h.miene || (h.miene = { uhr: h.group.id * 1.37, lid: 1 + (h.group.id % 7) * 0.5, zu: 0, spr: 0, bx: 0, by: 0, weh: 0 }); m.uhr += dt; const t = m.uhr;
  if (h.zTot) { M.x += (0.72 - M.x) * k(3); M.y += (0.45 - M.y) * k(3); M.z += (0.2 - M.z) * k(3); M.w += (-0.2 - M.w) * k(3); return; }
  m.weh = Math.max(0, m.weh - dt * 2.2); if (h.zSchmerz) { m.weh = 1; h.zSchmerz = false; }
  m.lid -= dt; if (m.lid < 0) { m.zu = 1; m.lid = Math.random() < 0.15 ? 0.25 : 1.8 + Math.random() * 4.2; }
  m.zu = Math.max(0, m.zu - dt / 0.17); const schlag = m.zu > 0.55 ? (1 - m.zu) / 0.45 : m.zu / 0.55, wut = h.zWut ? 1 : 0;
  M.x += (Math.max(schlag, m.weh * 0.75, wut * 0.22, h.zSchlaf ? 1 : 0.04) - M.x) * k(schlag > 0 ? 60 : 14);
  // Silben: zwei Schwingungen, dazwischen Atempausen
  if (h.zRede && !m.r0) m.uhr = 0; m.r0 = h.zRede; const satz = h.zRede && Math.sin(t * 1.15) > -0.72 ? 1 : 0; m.spr += (satz - m.spr) * k(9); const silbe = Math.abs(Math.sin(t * 8.3 + Math.sin(t * 3.1) * 1.4)) * (0.62 + 0.33 * Math.sin(t * 5.3 + 1));
  M.y += (Math.max(m.spr * Math.max(0.04, silbe), h.zAuf || 0, m.weh * 0.7) - M.y) * k(22);
  M.z += ((m.weh > 0.1 || wut ? -0.9 : m.spr * (0.35 + 0.5 * Math.sin(t * 1.9)) + (h.form === 'f' ? 0.35 : 0.1)) - M.z) * k(7);
  M.w += ((m.weh > 0.1 ? -0.7 : wut ? -0.35 : (h.zFroh || 0) + m.spr * 0.15) - M.w) * k(5);
  // Augen eilen dem Kopf voraus und springen in kleinen Rucken
  m.sak = (m.sak || 0) - dt; if (m.sak < 0) { m.sak = 0.5 + Math.random() * 2.2; const w = h.zRede || h.zBlickX ? 0.0007 : 0.0022; m.bx = (Math.random() - 0.5) * 2 * w; m.by = (Math.random() - 0.5) * w; }
  const vor = Math.max(-0.0036, Math.min(0.0036, ((h.zBlickX || 0) - (h.blickX || 0)) * 0.006 + (h.zBlickX || 0) * 0.0012)); B.x += (vor + m.bx - B.x) * k(26); B.y += (m.by - (h.zBlickY || 0) * 0.002 - B.y) * k(26);
}
// ---------------------------------------------------------------- Fuesse auf dem Gelaende
const BEIN = ['thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'], bQ = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], bV = Array.from({ length: 8 }, () => new THREE.Vector3()), bT = new THREE.Quaternion(), bN = new THREE.Vector3(), HOCH = new THREE.Vector3(0, 1, 0);
/** Gewichtsverlagerung, Federn beim Aufkommen und Fuesse auf der Bodenhoehe unter ihnen (Zweiknochen-Loesung im Koerperrahmen) */
const STAND = /^(stehen|arme|reden|nein|ja|trinken|greifen|aufheben|fackel)(_s)?$/;
let stufeY = 0; const aufStufe = (x, y) => Math.max(FIG.tritt(x, y, stufeY), stufeY - 0.42); // neben der Kante nicht ins Leere greifen
function fuesse(h, dt) {
  let boden = FIG.boden; if (!boden || h.weit > 22) return; if (!h.bein) { h.bein = BEIN.map((n) => h.body.skeleton.bones[FIG.names.indexOf(n)]); h.beinQ = BEIN.map(() => new THREE.Quaternion()); h.beckenP = new THREE.Vector3(); h.fussH = [0, 0]; }
  const g = h.group, k = (r) => Math.min(1, dt * r); h.fussK = (h.fussK || 0) + ((h.zFuss ? 1 : 0) - (h.fussK || 0)) * k(9); h.feder = Math.max(0, (h.feder || 0) - dt * 3.2);
  if (h.fussK < 0.02) return; const auf = h.fussK, x0 = g.position.x, z0 = g.position.z, y0 = g.position.y, c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), sk = h.scale || 1, aufBoden = Math.abs(y0 - boden(x0, -z0)) < 0.12, innen = !aufBoden && FIG.tritt && !(h.weit >= 12) && Math.abs(y0 - FIG.tritt(x0, -z0, y0)) < 0.12, frei = aufBoden || innen; if (innen) { stufeY = y0; boden = aufStufe; } // Treppen und Dielen
  const root = h.kette[0].parent, P = bV[0].copy(h.kette[0].position), Q = bQ[0].copy(root.quaternion); P.applyQuaternion(Q).add(root.position); const pq = bQ[1].copy(Q).multiply(h.kette[0].quaternion);
  h.beckenP.copy(h.kette[0].position); for (let i = 0; i < 6; i++) h.beinQ[i].copy(h.bein[i].quaternion); h.beinRoh = true;
  // Ruhe: Gewicht wandert langsam von einem Bein aufs andere
  const ruhig = !h.gang && !h.zWut ? 1 : 0; h.ruhe = (h.ruhe || 0) + (ruhig - (h.ruhe || 0)) * k(2.5); const wieg = Math.sin((h.uhrS || 0) * 0.43 + g.id * 1.9), seit = Math.tanh(wieg * 2.2) * 0.022 * h.ruhe;
  h.schmal = (h.schmal || 0) + ((STAND.test(h.lay.u.cur) ? 0.42 : h.form === 'f' && !h.zWut ? 0.2 : 0) - (h.schmal || 0)) * k(5); /* die Vorlage steht breitbeinig */
  h.federG = (h.federG || 0) + (h.feder - (h.federG || 0)) * k(20); let tief = -h.federG * h.federG * 0.24 - Math.abs(seit) * 0.25;
  for (let i = 0; i < 2; i++) { // Bodenhoehe unter jedem Fuss
    const T = h.bein[i * 3], W = h.bein[i * 3 + 1], F = h.bein[i * 3 + 2], f = bV[1 + i]; f.copy(F.position).applyQuaternion(W.quaternion).add(W.position).applyQuaternion(T.quaternion).add(T.position).applyQuaternion(pq).add(P);
    const fx = f.x - (f.x - P.x - seit * auf) * h.schmal * auf; /* dort, wo der Fuss am Ende steht */ const wx = x0 + (fx * c + f.z * s) * sk, wz = z0 + (-fx * s + f.z * c) * sk, d = frei ? Math.max(-0.42, Math.min(0.42, (boden(wx, -wz) - y0) / sk)) : 0; h.fussH[i] += (d - h.fussH[i]) * k(h.gang > 1 ? 24 : 14);
  }
  { const n = Math.min(bV[1].y, bV[2].y), w = h.gang > 1 ? Math.max(0, n - 0.15) * 0.7 : 0; h.flug = (h.flug || 0) + (w - (h.flug || 0)) * k(30); } // Flugphase beim Laufen verkuerzen: sonst schwebt der Schritt
  tief += Math.min(h.fussH[0], h.fussH[1], 0) + Math.max(0, Math.min(h.fussH[0], h.fussH[1])); tief -= h.flug; tief += h.schmal * 0.055; tief *= auf; const quer = seit * auf;
  bV[3].set(quer, tief, 0).applyQuaternion(bT.copy(Q).invert()); h.kette[0].position.add(bV[3]); P.x += quer; P.y += tief;
  if (frei) { const e = 0.3, hx = (boden(x0 + e, -z0) - boden(x0 - e, -z0)) / (2 * e), hz = (boden(x0, -z0 - e) - boden(x0, -z0 + e)) / (2 * e); bN.set(-(hx * c - hz * s), 1, -(hx * s + hz * c)); const q = Math.hypot(bN.x, bN.z); if (q > 0.8) { bN.x *= 0.8 / q; bN.z *= 0.8 / q; } bN.normalize(); } else bN.copy(HOCH);
  bT.setFromUnitVectors(HOCH, bN); h.fussN = (h.fussN || new THREE.Quaternion()).slerp(bT, k(8));
  for (let i = 0; i < 2; i++) {
    const T = h.bein[i * 3], W = h.bein[i * 3 + 1], F = h.bein[i * 3 + 2], ziel = bV[1 + i], H = bV[3].copy(T.position).applyQuaternion(pq).add(P), tq = bQ[2].copy(pq).multiply(T.quaternion), K = bV[4].copy(W.position).applyQuaternion(tq).add(H), wq = bQ[3].copy(tq).multiply(W.quaternion), A = bV[5].copy(F.position).applyQuaternion(wq).add(K);
    const fq = h.fussQ || (h.fussQ = new THREE.Quaternion()); fq.copy(wq).multiply(F.quaternion); /* Ausrichtung des Fusses bleibt */ const hub = Math.max(0, 1 - Math.max(0, ziel.y - 0.13) * 5); ziel.y += (h.fussH[i] - h.flug) * auf; ziel.x -= (ziel.x - P.x) * h.schmal * auf;
    const a = K.distanceTo(H), b = A.distanceTo(K), d = Math.min((a + b) * 0.9985, Math.max(0.3, ziel.distanceTo(H))), d0 = A.distanceTo(H); if (Math.abs(d - d0) < 1e-4 && ziel.distanceToSquared(A) < 1e-7 && hub < 0.01) continue;
    // Knie: Winkel auf den neuen Abstand bringen, Achse aus der vorhandenen Beugung
    const u = bV[6].copy(H).sub(K), v = bV[7].copy(A).sub(K), w0 = Math.acos(Math.max(-1, Math.min(1, u.dot(v) / (a * b)))), w1 = Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - d * d) / (2 * a * b)))); u.cross(v); if (u.lengthSq() < 1e-6) u.set(-1, 0, 0); u.normalize();
    bT.setFromAxisAngle(u, w1 - w0); wq.premultiply(bT); A.sub(K).applyQuaternion(bT).add(K);
    // Oberschenkel: Knoechel auf das Ziel richten
    u.copy(A).sub(H).normalize(); v.copy(ziel).sub(H).normalize(); bT.setFromUnitVectors(u, v); tq.premultiply(bT); wq.premultiply(bT);
    fq.premultiply(bT.identity().slerp(h.fussN, hub * auf)); // Sohle folgt der Neigung, solange der Fuss am Boden ist
    T.quaternion.copy(bT.copy(pq).invert()).multiply(tq); W.quaternion.copy(bT.copy(tq).invert()).multiply(wq); F.quaternion.copy(bT.copy(wq).invert()).multiply(fq);
  }
}
/** Beinlage und Schwung fuer Rock, Robe und Schuerze: Punkte im Ruheraum des Beckens */
const sV = new THREE.Vector3(), sA = new THREE.Vector3(), sQ = new THREE.Quaternion(), sT = new THREE.Quaternion();
function stoffLage(h, dt) {
  const S = h.body.skeleton, u = h.mat.userData.u; if (!h.rockB) { u.uLang.value = h.lang ? 1 : h.kittel ? 0.4 : 0; h.rockB = ['pelvis', ...BEIN, 'ball_l', 'ball_r'].map((n) => S.bones[FIG.names.indexOf(n)]); h.rockM = S.boneInverses[FIG.names.indexOf('pelvis')].clone().invert(); h.rockQ = new THREE.Quaternion().setFromRotationMatrix(h.rockM); h.rockV = new THREE.Vector2(); h.rockP = new THREE.Vector3().copy(h.group.position); }
  const B = h.rockB, P = u.uBein.value; for (let s = 0; s < 2; s++) { const T = B[1 + s * 3], W = B[2 + s * 3], F = B[3 + s * 3], o = s * 3; P[o].copy(T.position); sQ.copy(T.quaternion); P[o + 1].copy(W.position).applyQuaternion(sQ).add(P[o]); sQ.multiply(W.quaternion); P[o + 2].copy(F.position).applyQuaternion(sQ).add(P[o + 1]); sQ.multiply(F.quaternion); P[o + 2].addScaledVector(sV.copy(B[7 + s].position).applyQuaternion(sQ), 1.15); /* bis zum Ballen, sonst tritt der Fuss durch den Saum */ for (let i = 0; i < 3; i++) P[o + i].applyMatrix4(h.rockM); }
  // Lot im Beckenrahmen: Kette Wurzel -> Becken, dann in den Ruheraum
  sQ.copy(B[0].parent.quaternion).multiply(B[0].quaternion).multiply(sT.copy(h.rockQ).invert()).invert(); sV.set(0, -1, 0).applyQuaternion(sQ); const lot = sV.y < -0.35 ? 1 : 0, lx = lot * sV.x / Math.max(0.35, -sV.y), lz = lot * sV.z / Math.max(0.35, -sV.y);
  // Fahrtwind und Drehung schleppen den Saum nach (gedaempfte Feder)
  const t = Math.min(dt, 0.05), g = h.group, c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y); sA.copy(g.position).sub(h.rockP); h.rockP.copy(g.position); const vx = t > 0 && sA.lengthSq() < 1 ? (sA.x * c - sA.z * s) / dt : 0, vz = t > 0 && sA.lengthSq() < 1 ? (sA.x * s + sA.z * c) / dt : 0;
  const zx = Math.max(-0.9, Math.min(0.9, lx * 0.85 - vx * 0.045)), zz = Math.max(-0.9, Math.min(0.9, lz * 0.85 - vz * 0.045)), H = u.uHang.value, V = h.rockV; V.x += ((zx - H.x) * 90 - V.x * 9) * t; V.y += ((zz - H.y) * 90 - V.y * 9) * t; H.x += V.x * t; H.y += V.y * t;
}
export function disposeFigure(h) { h.mixer.stopAllAction(); h.mixer.uncacheRoot(h.body); h.body.skeleton.dispose(); h.mat.dispose(); }
