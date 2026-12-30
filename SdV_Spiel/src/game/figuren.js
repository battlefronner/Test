// Figuren mit Skelett (assets/chars, CC0 Quaternius, gebaut mit tools/assets/chars.mjs).
// Eine Person = ein Netz + ein Material (Atlas); Waffe und Schild haengen an den Handknochen.
import { straehnen, istHaar } from './haar.js';
import { helm, ohneInseln, blech, brustplatte, turmschild } from './ruestung.js';
import { fluegel, zyklopenauge } from './gebein.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
const THREE = window.THREE;
const BASE = new URL('../../assets/', import.meta.url).href;

export const FIG = { ready: false, rigs: {}, teile: {}, clips: {}, atlas: null, gear: {}, tier: {} };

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
  const [meta, bin, clips2, bin2, atlas] = await Promise.all([
    fetch(BASE + 'chars/figuren.json').then((r) => r.json()), fetch(BASE + 'chars/figuren.bin').then((r) => r.arrayBuffer()), fetch(BASE + 'chars/clips2.json').then((r) => r.json()), fetch(BASE + 'chars/clips2.bin').then((r) => r.arrayBuffer()),
    new Promise((ok, no) => new THREE.TextureLoader().load(BASE + 'chars/atlas.jpg', ok, undefined, no))]);
  atlas.flipY = false; atlas.encoding = THREE.sRGBEncoding; atlas.anisotropy = 4; FIG.atlas = atlas;
  const T = { pos: Float32Array, nor: Int8Array, uv: Uint16Array, j: Uint8Array, w: Uint8Array, z: Uint8Array, idx: Uint16Array, fern: Uint16Array };
  for (const [n, t] of Object.entries(meta.teile)) { const o = { n: t.n }; for (const k in T) o[k] = new T[k](bin, t[k][0], t[k][1]); if (/_brust/.test(n)) { o.idx = ohneInseln(o.pos, o.idx, 110); o.fern = ohneInseln(o.pos, o.fern, 24); } FIG.teile[n] = /_brust/.test(n) ? brustplatte(o, n[0]) : o; }
  FIG.rigs = meta.rigs; FIG.names = meta.rigs.m.names;
  for (const [n, c] of Object.entries(meta.clips)) FIG.clips[n] = { ...c, q: new Int16Array(bin, c.q[0], c.q[1]), p: new Float32Array(bin, c.p[0], c.p[1]) };
  for (const [n, c] of Object.entries(clips2)) { const C = FIG.clips[n] = { ...c, q: new Int16Array(bin2, c.q[0], c.q[1]), p: new Float32Array(bin2, c.p[0], c.p[1]) }; if (/anlehnen|rufen/.test(n)) for (let i = 1; i < C.p.length; i += 3) C.p[i] -= 0.38; } // Vorlage steht einen halben Meter hinter ihrem Ursprung
  for (const n of ['tod', 'treffer', 'treffer2', 'umgeworfen', 'stehen', 'arme', 'reden']) FIG.clips[n + '_s'] = spiegeln(FIG.clips[n]);
  FIG.pelvis = meta.animPelvis;
  onStep(); await loadGear(); FIG.ready = true;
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
const wood = () => (M.w = M.w || new THREE.MeshStandardMaterial({ color: 0x22160d, roughness: 0.85 }));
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
  else if (id === 'hammer') { mesh(cyl('hs', 0.018, 0.02, 0.9), wood(), g, 0, 0.28, 0); mesh(G.hk = G.hk || new THREE.BoxGeometry(0.2, 0.1, 0.1), iron(), g, 0, 0.7, 0); }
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
const EINAUGE = `float augF(vec2 p){ float d = length(vec2(p.x, (p.y-1.700)*1.08)); return 0.0955 - 7.2*p.x*p.x - 1.2*max(0.0,1.695-p.y)*abs(p.x)*4.0 + 0.0055*exp(-pow((d-0.029)/0.0065,2.0)) - 0.045*(1.0-smoothstep(0.021,0.029,d)) + 0.0075*exp(-pow((p.y-1.735+p.x*p.x*4.5)/0.0085,2.0))*(1.0-smoothstep(0.035,0.064,abs(p.x))); }
float augM(vec3 p){ return (1.0-smoothstep(0.052,0.070,abs(p.x)))*smoothstep(1.664,1.680,p.y)*(1.0-smoothstep(1.742,1.756,p.y))*smoothstep(0.035,0.05,p.z); }\n`;
function figMat(o) {
  const m = new THREE.MeshStandardMaterial({ map: FIG.atlas, roughness: 0.86, metalness: 0, side: THREE.DoubleSide }); m.shadowSide = THREE.BackSide; // Innenseite des Kragens sichtbar statt Loch
  const u = m.userData.u = { uStoff: { value: tief(o.stoff, 1.55) }, uZweit: { value: tief(o.zweit, 1.75).lerp(new THREE.Color(0x1c1916), 0.35) }, uHaut: { value: new THREE.Color(o.haut) }, uHaar: { value: tief(o.haar, 1.35) }, uStahl: { value: tief(o.stahl || 0x6c6e74, 2.1) }, uBlut: { value: 0 }, uDreck: { value: o.dreck ?? 0.5 }, uEisen: { value: o.eisen ? 1 : 0 }, uSaat: { value: o.saat !== undefined ? o.saat * 50 : Math.random() * 50 }, uKopfA: { value: new THREE.Vector4(...(o.kopf || [0, 0, 0, 0])) }, uKopfB: { value: new THREE.Vector4(...(o.kopf || [0, 0, 0, 0, 0, 0, 0, 0]).slice(4), 0, 0, 0, 0) }, uTief: { value: o.form === 'f' ? 0.043 : 0 }, uAuge: { value: o.auge ? 1 : 0 }, uMimik: { value: new THREE.Vector4() }, uBlick: { value: new THREE.Vector2() }, uAlter: { value: o.alter ?? 0.3 }, uKette: { value: !o.eisen && o.teile.some((t) => /brust/.test(t)) ? 1 : 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float zone; varying float vZone; varying vec3 vRuhe; attribute float kiefer, saum; attribute vec4 karte; varying vec4 vKarte; varying float vSaum; uniform vec4 uKopfA,uKopfB,uMimik; uniform float uTief,uAuge;\n' + EINAUGE).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n float aM = uAuge > 0.5 && (zone < 1.5 || (position.y < 1.73 && position.y > 1.682)) ? max(augM(position), zone > 1.5 && position.z > 0.045 && position.y > 1.682 ? 0.05 : 0.0) : 0.0; if (aM > 0.0) { float e = 0.0012, f0 = augF(position.xy); objectNormal = normalize(mix(objectNormal, normalize(vec3((f0-augF(position.xy+vec2(e,0.0)))/e, (f0-augF(position.xy+vec2(0.0,e)))/e, 1.0)), aM)); }').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSaum = saum; vKarte = karte; vZone = aM > 0.02 ? 1.0 : zone; vRuhe = position; if (aM > 0.0) transformed.z = mix(transformed.z, augF(position.xy), zone > 1.5 ? 1.0 : aM) - (zone > 1.5 ? 0.003 : 0.0);\n' + GESTALT);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uStoff,uZweit,uHaut,uHaar,uStahl; uniform vec4 uKopfB,uMimik; uniform vec2 uBlick; uniform float uAlter; uniform float uTief,uAuge; uniform float uBlut,uDreck,uEisen,uSaat; varying float vZone; varying vec3 vRuhe; varying float vSaum; varying vec4 vKarte; uniform float uKette; float fKette = 0.0, fHaar = 0.0, fRost = 0.0; float fBlut, fStahl, fN, fLid = 0.0, fLippe = 0.0;\nconst vec2 IRM = vec2(0.0336,1.6989), IRF = vec2(0.0343,1.6564);\n' + EINAUGE + NOISE + `\n// Kettengeflecht: versetzte Ringreihen\nfloat ringe(vec2 p){ p *= vec2(150.0,190.0); p.x += 0.5*mod(floor(p.y),2.0); vec2 q = fract(p)-0.5; float d = length(q*vec2(1.0,0.85)); return smoothstep(0.17,0.28,d)*(1.0-smoothstep(0.38,0.50,d))*(0.65+0.7*(q.y+0.5)); }`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
 { float ra = pow(1.0 - clamp(dot(geometry.normal, geometry.viewDir), 0.0, 1.0), 3.5); reflectedLight.directDiffuse += directLight.color*(diffuseColor.rgb*0.5 + 0.02)*ra*(vZone>0.5&&vZone<1.5 ? 0.45 : 1.0)*(0.10 + 0.55*max(0.0, dot(-geometry.viewDir, directLight.direction)));
   if (vZone>1.5&&vZone<2.5) { vec3 T = normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz + geometry.normal*(fHaar-0.5)*0.5); T = normalize(T - geometry.normal*dot(T,geometry.normal)); vec3 hv = normalize(geometry.viewDir+directLight.direction); float th = dot(T,hv), g1 = pow(sqrt(max(0.0,1.0-th*th)),90.0), g2 = pow(sqrt(max(0.0,1.0-(th+0.16)*(th+0.16))),26.0), nl = smoothstep(-0.1,0.6,dot(geometry.normal,directLight.direction)); reflectedLight.directSpecular += directLight.color*nl*(vec3(0.030)*g1*(0.3+fHaar)+diffuseColor.rgb*0.30*g2*fHaar); }
   if (vZone>0.5&&vZone<1.5) { float nl = dot(geometry.normal, directLight.direction); reflectedLight.directDiffuse += directLight.color*diffuseColor.rgb*vec3(0.040,0.017,0.010)*smoothstep(-0.30,0.12,nl)*(1.0-smoothstep(0.05,0.55,nl)); } } // Lichtsaum loest die Figur vom Hintergrund
#endif`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vZone>0.5&&vZone<1.5) diffuseColor.rgb = diffuse*texture2D(map, vUv, -2.5).rgb; // Haut: feinere Stufe, sonst laufen helle Kachelraender in die Naehte
        vec3 c = diffuseColor.rgb; float mx = max(c.r,max(c.g,c.b)), mn = min(c.r,min(c.g,c.b)), grau = 1.0 - smoothstep(0.10,0.28,(mx-mn)/max(mx,0.02));
        int z = int(vZone + 0.5); fStahl = 0.0; fN = fn(vRuhe*9.0+uSaat);
        if (uAuge>0.5 && z==1) { float d = length(vec2(vRuhe.x,(vRuhe.y-1.700)*1.08)), q = vRuhe.y-1.735+vRuhe.x*vRuhe.x*4.5; vec3 h = vec3(0.387,0.262,0.162)*(1.0-0.55*(1.0-smoothstep(0.020,0.029,d)))*(1.0-0.22*exp(-pow((d-0.038)/0.004,2.0))); float br = exp(-pow(q/0.006,2.0))*(1.0-smoothstep(0.034,0.052,abs(vRuhe.x)))*(0.55+0.45*fn(vec3(vRuhe.x*260.0+q*500.0,vRuhe.y*90.0,3.0))); h = mix(h, uHaar*0.16, br); c = mix(c, h, max(augM(vRuhe), (1.0-smoothstep(0.066,0.074,abs(vRuhe.x)))*smoothstep(1.676,1.684,vRuhe.y)*(1.0-smoothstep(1.728,1.734,vRuhe.y))*smoothstep(0.03,0.045,vRuhe.z))); }
        float web = 0.9 + 0.2*fn(vRuhe*vec3(260.0,90.0,260.0));
        if (z==0) c = mix(c, c*uStoff*1.9, grau)*web; else if (z==5) c = mix(c, c*uZweit*1.9, grau)*web; else if (z==1) c *= uHaut; else if (z==2) c = c*uHaar*1.3;
        // Augen: die Quelltextur ist durchgehend gelb, darum nach Lage auf dem Auge (Kachel 1/8 des Atlas, Pupille in der Mitte); Irisfarbe je Person
        if (z==4) { vec2 e = vec2((abs(vRuhe.x)-(uTief>0.01?IRF.x:IRM.x))*sign(vRuhe.x), vRuhe.y-(uTief>0.01?IRF.y:IRM.y)) - uBlick; float d = length(e), t = fract(uSaat*0.731), w = atan(e.y, e.x), yy = vRuhe.y+uTief; vec3 f = t<0.5 ? vec3(0.13,0.065,0.03) : t<0.78 ? vec3(0.12,0.16,0.19) : vec3(0.11,0.12,0.055); f *= 0.7+0.7*fn(vec3(w*9.0,d*420.0,uSaat))+0.5*smoothstep(0.0036,0.0022,d); f *= 1.0-0.7*smoothstep(0.0050,0.0063,d);
          vec3 weiss = vec3(0.34,0.31,0.285)*(1.0-0.45*smoothstep(0.007,0.0135,d)); weiss = mix(weiss, weiss*vec3(1.05,0.62,0.55), smoothstep(0.55,0.8,fn(vRuhe*vec3(260.0,900.0,260.0)))*0.35*smoothstep(0.008,0.012,d));
          c = mix(f, weiss, smoothstep(0.0058,0.0067,d)); c *= smoothstep(0.0019,0.0026,d);
          float ob = mix(1.7075, 1.6905, uMimik.x)-0.10*e.x*e.x*30.0, un = mix(1.6885, 1.6915, uMimik.x*0.6+max(uMimik.w,0.0)*0.4); c *= 0.42+0.58*smoothstep(0.0,0.0055,ob-yy); // Lidschatten auf dem Auge
          float zu = max(smoothstep(-0.0004,0.0004,yy-ob), 1.0-smoothstep(-0.0004,0.0004,yy-un)); fLid = zu; c = mix(c, vec3(0.200,0.117,0.083)*uHaut*(0.92-0.25*exp(-pow((yy-ob-0.004)/0.0012,2.0))), zu); c *= 1.0-0.85*exp(-pow((yy-ob)/0.0007,2.0)); }
        // Haut: ungleichmaessige Durchblutung, Wetter; Haar: Straehnen mit dunklem Grund
        if (z==1) { float a = fn(vRuhe*38.0+uSaat), b = fn(vRuhe*140.0+uSaat); c *= mix(vec3(1.0), vec3(1.03,0.88,0.83), smoothstep(0.45,0.85,a)*0.5); c *= 0.88+0.2*b; float y = vRuhe.y+uTief; if (y>1.555) { float M = uTief>0.01 ? 1.6277 : 1.6235, lx = abs(vRuhe.x)/0.0255, lippe = (1.0-smoothstep(0.75,1.0,lx))*smoothstep(M-0.0125+0.007*lx*lx,M-0.0095+0.007*lx*lx,y)*(1.0-smoothstep(M+0.0075-0.005*lx*lx,M+0.0095-0.005*lx*lx,y))*smoothstep(0.066,0.074,vRuhe.z); fLippe = lippe; c = mix(c, c*vec3(1.02,0.66,0.62), lippe*0.65); c *= 1.0-0.9*uMimik.y*(1.0-smoothstep(0.016,0.022,abs(vRuhe.x)))*(1.0-smoothstep(0.076,0.085,vRuhe.z))*(1.0-smoothstep(0.004,0.007,abs(y-M)))*smoothstep(0.06,0.066,vRuhe.z); if (uTief<0.01) { float st = (1.0-smoothstep(1.622,1.656,y+abs(vRuhe.x)*-0.35))*smoothstep(0.0,0.03,vRuhe.z)*(1.0-lippe)*fract(uSaat*3.17); c = mix(c, c*(0.42+uHaar*0.6), st*(0.35+0.4*b)); } float al = fract(uSaat*1.93); c *= 1.0-0.32*al*exp(-pow((y-1.682)/0.007,2.0))*smoothstep(0.05,0.08,vRuhe.z); if (uKopfB.w>0.5) { vec2 p = vec2(vRuhe.x*(uKopfB.w>1.5?-1.0:1.0)-0.038, y-1.652); float n = abs(p.x*0.86+p.y*0.5+sin(p.y*190.0)*0.0012), l = smoothstep(0.034,0.024,abs(p.y)); c = mix(c, c*vec3(1.05,0.60,0.54), (1.0-smoothstep(0.0012,0.0034,n))*l*smoothstep(0.03,0.06,vRuhe.z)*0.85); } } }
        if (z==2) { bool braue = vRuhe.y+uTief>1.7015 && vRuhe.y+uTief<1.733 && vRuhe.z>0.045 && abs(vRuhe.x)<0.068; vec3 sp = braue ? vec3(150.0,520.0+vRuhe.x*0.0,150.0) : vec3(620.0,34.0,620.0); vec3 bw = vRuhe + 0.004*vec3(fn(vRuhe*40.0),0.0,fn(vRuhe*40.0+7.0)); if (braue) bw.y -= abs(vRuhe.x)*0.25; float st = mix(fn(bw*sp+uSaat), 0.25+0.6*fn(bw*vec3(420.0,90.0,40.0)+uSaat), braue ? 0.0 : smoothstep(1.768,1.795,vRuhe.y+uTief)), gr = fn(vRuhe*vec3(130.0,14.0,130.0)), fr = 1.0-smoothstep(0.0012,0.004,length(fwidth(vRuhe)));
          // Ansatz franst in Straehnen aus: je flacher das Haar ueber der Haut liegt, desto mehr Luecken
          if (vKarte.w>0.5) { float q = vKarte.x*11.0+0.8*sin(vKarte.y*3.0+vKarte.z*40.0)*vKarte.y, id = floor(q), zf = fract(sin(id*12.9898+vKarte.z*78.233)*43758.5453), ende = 0.45+0.55*zf, rand = abs(fract(q)-0.5)*2.0, breit = 1.0-smoothstep(ende-0.45,ende,vKarte.y); if (vKarte.y>ende || vKarte.y<0.20*fract(zf*7.31) || (fr>0.3 && rand>0.15+0.85*breit)) discard; st = 0.42+0.40*zf; c *= (0.50+0.62*st)*(0.80+0.28*gr); c *= 0.74+0.26*vKarte.y; fHaar = st; }
          else { float dicht = braue ? 0.80+vSaum*4.0 : 0.12+vSaum*2.6; if (dicht < mix(0.35, st*0.95+0.10, fr)) discard; c *= 0.40+0.80*st*(0.55+0.7*gr); c *= braue ? 0.8 : 0.62+0.38*smoothstep(0.2,1.0,vSaum); fHaar = st; } }
        if (z==3) { fStahl = 1.0; float delle = fn(vRuhe*vec3(16.0,13.0,16.0)+uSaat), kr = fn(vRuhe*vec3(900.0,60.0,900.0)+uSaat), kr2 = fn(vRuhe*vec3(70.0,1100.0,70.0)+uSaat*2.0), sa = vSaum*0.05; c = uStahl*(0.62+0.30*delle+0.22*smoothstep(0.62,0.9,kr)*fn(vRuhe*30.0)+0.18*smoothstep(0.66,0.9,kr2)*fn(vRuhe*24.0+3.0)); // Schleifspuren
          float rost = smoothstep(0.56,0.80,fN*0.75+0.35*fn(vRuhe*60.0+uSaat)-smoothstep(0.0,0.02,sa)*0.10); c = mix(c, vec3(0.115,0.055,0.028)*(0.6+0.8*fn(vRuhe*120.0)), rost*0.75); fRost = rost;
          c *= 1.0+0.9*(1.0-smoothstep(0.0,0.0035,sa))-0.55*(smoothstep(0.0035,0.0050,sa)*(1.0-smoothstep(0.0065,0.0095,sa))); } // blanke Kante, dunkle Rille
        if (z==0 && uKette>0.5) { float ax = abs(vRuhe.x), y = vRuhe.y; float arm = smoothstep(0.17,0.19,ax)*(1.0-smoothstep(0.455,0.462,ax+0.006*sin(y*300.0)))*step(1.25,y), rock = smoothstep(0.80,0.805,y+0.006*sin(vRuhe.x*260.0))*(1.0-smoothstep(1.02,1.04,y))*(1.0-smoothstep(0.24,0.26,ax)), hals = smoothstep(1.44,1.46,y)*(1.0-smoothstep(0.16,0.18,ax)); fKette = max(arm,max(rock,hals));
          if (fKette>0.01) { vec2 kp = arm>0.5 ? vec2(atan(vRuhe.z+0.03,y-1.42)*0.055,vRuhe.x) : vec2(atan(vRuhe.x,vRuhe.z)*0.17,y); float r = ringe(kp), weit = smoothstep(0.0012,0.0035,length(fwidth(kp))); fStahl = max(fStahl, fKette); c = mix(c, uStahl*mix(0.18+1.25*r, 0.62, weit)*(0.7+0.4*fN), fKette); fRost = 0.4*smoothstep(0.55,0.8,fN); c = mix(c, c*vec3(0.75,0.50,0.36), fRost*fKette); } }
        if (uEisen>0.5) { fStahl = 1.0; c = mix(uStoff*(0.55+0.5*fn(vRuhe*30.0)), vec3(0.30,0.15,0.08), smoothstep(0.55,0.8,fN)*0.7); }
        float dreck = uDreck*(0.35*smoothstep(0.35,0.8,fN) + 0.9*smoothstep(0.75,0.05,vRuhe.y+0.25*fN)); if (z!=4) c = mix(c, c*vec3(0.42,0.34,0.27), clamp(dreck,0.0,0.9));
        fBlut = z==4 ? 0.0 : smoothstep(1.02-uBlut*0.62, 1.12-uBlut*0.62, fn(vRuhe*7.0+uSaat*3.0)*0.7+fn(vRuhe*23.0+uSaat)*0.4); c = mix(c, vec3(0.05,0.003,0.002), fBlut*0.9);
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.36+0.26*fN+0.35*fRost+0.12*fKette, fStahl); if (vZone>1.5&&vZone<2.5) roughnessFactor = 0.78; if (vZone>0.5&&vZone<1.5) { float ty = vRuhe.y+uTief, tz = ty>1.6 ? exp(-pow(vRuhe.x/0.024,2.0))*smoothstep(0.07,0.09,vRuhe.z) : 0.0; roughnessFactor = 0.56+0.22*fN-0.12*tz-0.16*fLippe; } else if (vZone>3.5&&vZone<4.5) roughnessFactor = mix(0.07,0.5,fLid); roughnessFactor = mix(roughnessFactor, 0.28, fBlut);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fStahl*(1.0-fBlut)*(0.88-0.7*fRost);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 rx=dFdx(vRuhe), ry=dFdy(vRuhe); float fern = 1.0-smoothstep(0.0015,0.006,length(rx)+length(ry)); if (fern>0.0) { float hh = relief(vRuhe,vZone); vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float dt=dot(dpx,r1); vec3 gr=sign(dt)*((relief(vRuhe+rx,vZone)-hh)*r1+(relief(vRuhe+ry,vZone)-hh)*r2); normal = normalize(abs(dt)*normal-gr*(z1(vZone))*fern); } }`)
      .replace('void main() {', 'float falten(vec3 p){ float y = p.y+uTief, ax = abs(p.x), v = smoothstep(0.055,0.075,p.z), s = 0.0; float wx = y+0.0012*sin(p.x*110.0+uSaat); s -= exp(-pow((wx-1.735)/0.0013,2.0))+exp(-pow((wx-1.746)/0.0013,2.0))+0.7*exp(-pow((wx-1.757)/0.0013,2.0))*(1.0-smoothstep(0.02,0.045,ax)); s *= 1.0-smoothstep(0.030,0.050,ax); s -= 1.3*exp(-pow((ax-0.0065)/0.0011,2.0))*exp(-pow((y-1.718)/0.009,2.0))*(0.6+max(-uMimik.z,0.0)); float n = ax-(0.0205+(1.660-y)*0.42); s -= 1.6*exp(-pow(n/0.0019,2.0))*smoothstep(1.628,1.638,y)*(1.0-smoothstep(1.655,1.664,y))*(0.7+max(uMimik.w,0.0)); float kr = atan(y-1.699,ax-0.050)*3.4; s -= 0.8*exp(-pow((fract(kr)-0.5)/0.11,2.0))*smoothstep(0.050,0.054,ax)*(1.0-smoothstep(0.058,0.066,ax))*(1.0-smoothstep(0.010,0.016,abs(y-1.699))); return s*v*0.0008*(0.12+0.9*uAlter); }\nfloat relief(vec3 p, float z){ return z>0.5&&z<1.5&&p.y+uTief>1.58 ? falten(p)*2.6 + fn(p*vec3(520.0))*0.00030 + fn(p*1100.0)*0.00016 + fn(p*90.0)*0.0005 : z>1.5&&z<2.5 ? fn(p*vec3(420.0,40.0,420.0))*0.0035 : z>2.5&&z<3.5 ? fn(p*vec3(17.0,14.0,17.0)+uSaat)*0.0042+fn(p*48.0)*0.0006-0.0016*(smoothstep(0.0030,0.0048,vSaum*0.05)*(1.0-smoothstep(0.0062,0.0085,vSaum*0.05))) : fn(p*vec3(70.0,55.0,70.0))*0.0013 + fn(p*230.0)*0.0007; }\nfloat z1(float z){ return z>0.5&&z<2.5 ? 0.35 : z>3.5&&z<4.5 ? 0.0 : 1.0; }\nvoid main() {');
  };
  m.customProgramCacheKey = () => 'figur9';
  return m;
}

// ---------------------------------------------------------------- Netze und Skelett
const geoCache = new Map();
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
export function geometry(teile, fern) {
  const key = teile.join('+') + (fern ? '!' : ''); if (geoCache.has(key)) return geoCache.get(key);
  const L = teile.map((k) => { const t = /schulter/.test(k) ? paar(k) : FIG.teile[k]; if (!t || fern || !istHaar(k)) return t; t.kiefer || kiefer(k, t); t.saum || saum(k, t); return straehnen(k, t); }).filter(Boolean), n = L.reduce((s, t) => s + t.n, 0), ni = L.reduce((s, t) => s + (fern ? t.fern : t.idx).length, 0);
  const A = { pos: new Float32Array(n * 3), nor: new Int8Array(n * 3), uv: new Uint16Array(n * 2), j: new Uint8Array(n * 4), w: new Uint8Array(n * 4), z: new Uint8Array(n), k: new Uint8Array(n), s: new Uint8Array(n), c: new Uint8Array(n * 4) }, idx = new Uint16Array(ni);
  let v = 0, i = 0;
  L.forEach((t, k) => { A.k.set(t.kiefer || kiefer(teile[k], t), v); A.s.set(t.saum || saum(teile[k], t), v); A.pos.set(t.pos, v * 3); if (t.karte) A.c.set(t.karte, v * 4); if (/bauer|jaeger/.test(teile[k]) && teile.some((q) => /brust/.test(q))) unterPanzer(A.pos, v, t.n); A.nor.set(t.nor, v * 3); A.uv.set(t.uv, v * 2); A.j.set(t.j, v * 4); A.w.set(t.w, v * 4); A.z.set(/kapuze|schulter/.test(teile[k]) ? t.z.map((x) => x || (/schulter/.test(teile[k]) && teile.some((q) => /brust/.test(q)) ? 3 : 5)) : t.z, v); const I = fern ? t.fern : t.idx; for (let q = 0; q < I.length; q++) idx[i++] = I[q] + v; v += t.n; });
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
function grip(form, side) {
  const R = FIG.rigs[form], k = 'grip' + side; if (R[k]) return R[k];
  const at = (n) => new THREE.Vector3().fromArray(R.rest[R.names.indexOf(n + '_' + side)][0]), i = at('index_01'), p = at('pinky_01'), m = at('middle_01').add(at('ring_01')).multiplyScalar(0.5);
  const y = i.clone().sub(p).normalize(), f = m.clone().normalize(), x = f.clone().addScaledVector(y, -f.dot(y)).normalize(), z = new THREE.Vector3().crossVectors(x, y); // x: Fingerrichtung, z: Handflaeche/-ruecken
  return (R[k] = { q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), pos: m.clone().multiplyScalar(0.98), y, z, x });
}

/** o: {form, teile[], stoff, zweit, haut, haar, weapon, shield, helm, scale, eisen, dreck, hunch} */
export function makeFigure(o) {
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const form = o.form || 'm', sk = skeleton(form), m = figMat(o), nah = geometry(o.teile, false), fern = geometry(o.teile, true);
  const body = new THREE.SkinnedMesh(nah, m); body.castShadow = body.receiveShadow = true; body.add(sk.bones[0]); body.bind(sk, new THREE.Matrix4()); body.frustumCulled = true; root.add(body);
  const bone = (n) => sk.bones[FIG.names.indexOf(n)], meshes = [body], h = { group: g, root, body, form, bones: { hr: bone('hand_r'), hl: bone('hand_l'), head: bone('Head'), spine: bone('spine_02') }, meshes, mat: m, nah, fern, mixer: new THREE.AnimationMixer(body), lay: { u: { cur: null, acts: {} }, o: { cur: null, acts: {} } }, hunch: o.hunch, eisen: !!o.eisen, real: true, weaponId: o.weapon, shieldId: o.shield, skip: 0, acc: 0 };
  const w = o.weapon && makeWeapon(o.weapon), gr = grip(form, 'r'), gl = grip(form, 'l');
  if (w) { const left = o.weapon === 'bow', B = left ? gl : gr, H = left ? h.bones.hl : h.bones.hr; w.quaternion.copy(B.q); if (left) w.rotateY(Math.PI / 2); w.position.copy(B.pos); w.position.addScaledVector(B.z, left ? 0.03 : -0.03); H.add(w); h.weapon = w; w.traverse((x) => x.isMesh && meshes.push(x)); }
  if (o.shield && o.shield !== 'none') { const s = makeShield(o.shield, o.zweit); s.quaternion.copy(gl.q); s.position.copy(gl.pos); h.bones.hl.add(s); h.schild = s; s.traverse((x) => x.isMesh && meshes.push(x)); if (SHIELD.rot) { s.rotateX(SHIELD.rot[0]); s.rotateY(SHIELD.rot[1]); s.rotateZ(SHIELD.rot[2]); s.translateZ(SHIELD.z); s.translateY(SHIELD.y); } }
  if (o.helm) { const k = makeHelmet(o.helm, o.helmFarbe); h.bones.head.add(k); k.traverse((x) => x.isMesh && meshes.push(x)); }
  if (o.auge) { const e = zyklopenauge(o.haut), R = FIG.rigs[form]; e.applyMatrix4(sk.boneInverses[R.names.indexOf('Head')]); h.bones.head.add(e); }
  if (o.glut) for (const x of [-0.031, 0.031]) { const e = mesh(G.gl = G.gl || new THREE.SphereGeometry(0.0085, 8, 6), new THREE.MeshBasicMaterial({ color: o.glut }), h.bones.head, x, 0.112, 0.105); e.castShadow = false; }
  if (o.fluegel) { h.fluegel = fluegel(); for (const w of h.fluegel) { w.position.set(w.userData.k * 0.06, 0.12, -0.12); h.bones.spine.add(w); } }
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
export const SHIELD = { rot: [0, Math.PI, 0], z: 0.05, y: 0 };

// Zeitpunkt des linken Fersenaufsatzes je Gangart (Anteil am Zyklus), an den Fussbahnen der Ablaeufe gemessen
export const GANG = { gehen: 0.05, schreiten: 0.05, laufen: 0.03, rennen: 0.03, schleichen: 0, ztgehen: 0.05 };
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
export function setNaehe(h, d) { h.weit = d; const f = d > 26; if (h.isFern !== f) { h.isFern = f; h.body.geometry = f ? h.fern : h.nah; if (!h.wurf) { h.wurf = []; h.group.traverse((o) => { if (o.isMesh && o !== h.body && o.castShadow) h.wurf.push(o); }); } for (const o of h.wurf) o.castShadow = !f; } /* Kleinteile werfen nur nah Schatten */ h.takt = d > 90 ? 0.12 : d > 45 ? 0.06 : 0; h.body.castShadow = d < 60; if (h.scheide) h.scheide.visible = !f; }
export function tick(h, dt) {
  h.acc += dt; if (h.acc < (h.takt || 0)) return; const d = h.acc; h.acc = 0;
  // Der Mischer schreibt nur geaenderte Werte: vor ihm die unveraenderte Haltung zuruecklegen
  if (h.roh) for (let i = 0; i < h.kette.length; i++) h.kette[i].quaternion.copy(h.roh[i]);
  if (h.beinRoh) { for (let i = 0; i < 6; i++) h.bein[i].quaternion.copy(h.beinQ[i]); h.kette[0].position.copy(h.beckenP); h.beinRoh = false; }
  h.mixer.update(d); if (!h.isFern) { haltung(h, d); fuesse(h, d); if (!(h.weit > 14)) miene(h, d); } else if (h.roh) { h.roh = null; h.beinRoh = false; }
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
  const hu = gl('hueft', h.zHueft || 0, 11), dr = gl('dreh', h.zDreh || 0, 16), be = gl('beug', h.zBeug || 0, 14), nx = gl('neigX', h.zNeigX || 0, 6), nz = gl('neigZ', h.zNeigZ || 0, 6), bx = gl('blickX', h.zBlickX || 0, 7), by = gl('blickY', h.zBlickY || 0, 7);
  feder(h, 'stX', s, 190, 15); feder(h, 'stZ', s, 190, 15); const at = Math.sin((h.uhrS || 0) * (h.gang ? 0 : 1.7) + h.group.id) * 0.022, sx = (h.stX || 0) + at, sz = h.stZ || 0;
  hP.copy(h.kette[0].parent.quaternion);
  for (let i = 0; i < 6; i++) {
    const b = h.kette[i]; h.roh[i].copy(b.quaternion);
    if (i === 0) hE.set(nx * 0.5, -hu + dr * 0.35, nz * 0.6); else if (i < 4) hE.set(nx * 0.17 + (be + sx) / 3, (hu * 0.9 + dr * 0.8) / 3, nz * 0.13 + sz / 3); else if (i === 4) hE.set(by * 0.4 - (be + nx) * 0.3 + sx * 0.4, bx * 0.4 - dr * 0.4, 0); else hE.set(by * 0.6 - (be + nx) * 0.35 + sx * 0.5, bx * 0.6 - dr * 0.4, -nz * 0.5);
    if (Math.abs(hE.x) + Math.abs(hE.y) + Math.abs(hE.z) > 1e-4) { hR.setFromEuler(hE); hI.copy(hP).invert(); b.quaternion.premultiply(hP).premultiply(hR).premultiply(hI); }
    hP.multiply(b.quaternion);
  }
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
function fuesse(h, dt) {
  const boden = FIG.boden; if (!boden || h.weit > 22) return; if (!h.bein) { h.bein = BEIN.map((n) => h.body.skeleton.bones[FIG.names.indexOf(n)]); h.beinQ = BEIN.map(() => new THREE.Quaternion()); h.beckenP = new THREE.Vector3(); h.fussH = [0, 0]; }
  const g = h.group, k = (r) => Math.min(1, dt * r); h.fussK = (h.fussK || 0) + ((h.zFuss ? 1 : 0) - (h.fussK || 0)) * k(9); h.feder = Math.max(0, (h.feder || 0) - dt * 3.2);
  if (h.fussK < 0.02) return; const auf = h.fussK, x0 = g.position.x, z0 = g.position.z, y0 = g.position.y, c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), sk = h.scale || 1, frei = Math.abs(y0 - boden(x0, -z0)) < 0.12;
  const root = h.kette[0].parent, P = bV[0].copy(h.kette[0].position), Q = bQ[0].copy(root.quaternion); P.applyQuaternion(Q).add(root.position); const pq = bQ[1].copy(Q).multiply(h.kette[0].quaternion);
  h.beckenP.copy(h.kette[0].position); for (let i = 0; i < 6; i++) h.beinQ[i].copy(h.bein[i].quaternion); h.beinRoh = true;
  // Ruhe: Gewicht wandert langsam von einem Bein aufs andere
  const ruhig = !h.gang && !h.zWut ? 1 : 0; h.ruhe = (h.ruhe || 0) + (ruhig - (h.ruhe || 0)) * k(2.5); const wieg = Math.sin((h.uhrS || 0) * 0.43 + g.id * 1.9), seit = Math.tanh(wieg * 2.2) * 0.022 * h.ruhe;
  h.schmal = (h.schmal || 0) + ((STAND.test(h.lay.u.cur) ? 0.42 : 0) - (h.schmal || 0)) * k(5); /* die Vorlage steht breitbeinig */
  h.federG = (h.federG || 0) + (h.feder - (h.federG || 0)) * k(20); let tief = -h.federG * h.federG * 0.24 - Math.abs(seit) * 0.25;
  for (let i = 0; i < 2; i++) { // Bodenhoehe unter jedem Fuss
    const T = h.bein[i * 3], W = h.bein[i * 3 + 1], F = h.bein[i * 3 + 2], f = bV[1 + i]; f.copy(F.position).applyQuaternion(W.quaternion).add(W.position).applyQuaternion(T.quaternion).add(T.position).applyQuaternion(pq).add(P);
    const wx = x0 + (f.x * c + f.z * s) * sk, wz = z0 + (-f.x * s + f.z * c) * sk, d = frei ? Math.max(-0.42, Math.min(0.42, (boden(wx, -wz) - y0) / sk)) : 0; h.fussH[i] += (d - h.fussH[i]) * k(h.gang > 1 ? 24 : 14);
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
export function disposeFigure(h) { h.mixer.stopAllAction(); h.mixer.uncacheRoot(h.body); h.body.skeleton.dispose(); h.mat.dispose(); }
