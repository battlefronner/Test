// Figuren mit Skelett (assets/chars, CC0 Quaternius, gebaut mit tools/assets/chars.mjs).
// Eine Person = ein Netz + ein Material (Atlas); Waffe und Schild haengen an den Handknochen.
import { fluegel, zyklopenauge } from './gebein.js';
import { GLTFLoader } from './lib/GLTFLoader.js';
const THREE = window.THREE;
const BASE = new URL('../../assets/', import.meta.url).href;

export const FIG = { ready: false, rigs: {}, teile: {}, clips: {}, atlas: null, gear: {}, tier: {} };

export async function loadFiguren(onStep = () => {}) {
  const [meta, bin, atlas] = await Promise.all([
    fetch(BASE + 'chars/figuren.json').then((r) => r.json()), fetch(BASE + 'chars/figuren.bin').then((r) => r.arrayBuffer()),
    new Promise((ok, no) => new THREE.TextureLoader().load(BASE + 'chars/atlas.jpg', ok, undefined, no))]);
  atlas.flipY = false; atlas.encoding = THREE.sRGBEncoding; atlas.anisotropy = 4; FIG.atlas = atlas;
  const T = { pos: Float32Array, nor: Int8Array, uv: Uint16Array, j: Uint8Array, w: Uint8Array, z: Uint8Array, idx: Uint16Array, fern: Uint16Array };
  for (const [n, t] of Object.entries(meta.teile)) { const o = { n: t.n }; for (const k in T) o[k] = new T[k](bin, t[k][0], t[k][1]); FIG.teile[n] = o; }
  FIG.rigs = meta.rigs; FIG.names = meta.rigs.m.names;
  for (const [n, c] of Object.entries(meta.clips)) FIG.clips[n] = { ...c, q: new Int16Array(bin, c.q[0], c.q[1]), p: new Float32Array(bin, c.p[0], c.p[1]) };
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
const steel = () => (M.s = M.s || new THREE.MeshStandardMaterial({ color: 0x46484c, roughness: 0.4, metalness: 0.88 }));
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
  if (id === 'tower' || id === 'integrated') { m.color.convertSRGBToLinear().lerp(new THREE.Color(0x1c1c20), 0.55); const s = G.tw = G.tw || new THREE.CylinderGeometry(0.75, 0.75, 1.15, 10, 1, true, -0.38, 0.76); const o = mesh(s, m, g, 0, -0.05, -0.68); m.side = THREE.DoubleSide; m.metalness = 0.6; m.roughness = 0.45; for (const y of [-0.62, 0.52]) mesh(G.tr = G.tr || new THREE.TorusGeometry(0.75, 0.012, 5, 10, 0.76), iron(), g, 0, y, -0.68).rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.38); o.receiveShadow = true; }
  else if (id === 'shield' && FIG.gear.schild) { // Bemalung in der Zweitfarbe der Zugehoerigkeit statt ueberall Weiss
    const o = fit('schild'), f = tief(color || 0x6a5a48, 1.35), l = Math.max(0.02, f.r * 0.3 + f.g * 0.6 + f.b * 0.1); f.multiplyScalar(Math.min(6, 0.2 / l, 0.30 / Math.max(f.r, f.g, f.b, 0.01))).lerp(new THREE.Color(0.24, 0.23, 0.21), 0.3); o.traverse((x) => { if (x.isMesh) { const k = 'sb' + x.material.uuid + color; M[k] = M[k] || Object.assign(x.material.clone(), { color: f.clone().multiply(x.material.color) }); x.material = M[k]; } }); g.add(o);
  }
  else { const r = id === 'buckler' ? 0.2 : 0.36; const o = mesh(cyl('rs' + r, r, r, 0.025, 20), wood(), g); o.rotation.x = Math.PI / 2; mesh(new THREE.TorusGeometry(r, 0.012, 6, 22), iron(), g); mesh(G.bu = G.bu || new THREE.SphereGeometry(0.075, 12, 6, 0, 7, 0, 1.4), steel(), g, 0, 0, 0.01).rotation.x = Math.PI / 2; }
  return g;
}
function lathe(name, pts, n = 16) { return (G[name] = G[name] || new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n)); }
// Helme sitzen auf dem Kopfknochen (Ursprung Halsansatz des Kopfes, +Y nach oben, +Z Gesicht)
function makeHelmet(kind, tint) {
  const g = new THREE.Group(), s = tint ? new THREE.MeshStandardMaterial({ color: tief(tint, 1.9).multiplyScalar(0.35).lerp(new THREE.Color(0x141518), 0.6), roughness: 0.55, metalness: 0.8, side: THREE.DoubleSide }) : (M.h = M.h || new THREE.MeshStandardMaterial({ color: 0x1e1f22, roughness: 0.55, metalness: 0.85, side: THREE.DoubleSide }));
  const Y = 0.12;
  if (kind === 'huthelm') mesh(lathe('hu', [[0.001, 0.145], [0.05, 0.14], [0.09, 0.115], [0.118, 0.07], [0.126, 0.02], [0.128, 0], [0.185, -0.035], [0.19, -0.04]]), s, g, 0, Y + 0.02, 0.005).scale.z = 1.12;
  else if (kind === 'nasal') { mesh(lathe('na', [[0.001, 0.19], [0.03, 0.165], [0.08, 0.12], [0.115, 0.06], [0.126, 0], [0.13, -0.025]]), s, g, 0, Y + 0.01, 0.005).scale.z = 1.12; mesh(G.nb = G.nb || new THREE.BoxGeometry(0.022, 0.1, 0.012), s, g, 0, Y - 0.05, 0.148); }
  else if (kind === 'topf') { mesh(lathe('to', [[0.001, 0.15], [0.09, 0.14], [0.118, 0.12], [0.13, 0.02], [0.133, -0.02], [0.128, -0.13], [0.12, -0.17]]), s, g, 0, Y, 0.01).scale.z = 1.14; mesh(G.sh = G.sh || new THREE.BoxGeometry(0.17, 0.013, 0.01), M.b = M.b || new THREE.MeshBasicMaterial({ color: 0x050505 }), g, 0, Y + 0.005, 0.158); mesh(G.kr = G.kr || new THREE.BoxGeometry(0.02, 0.2, 0.012), iron(), g, 0, Y - 0.04, 0.16); mesh(G.kq = G.kq || new THREE.BoxGeometry(0.2, 0.02, 0.012), iron(), g, 0, Y + 0.022, 0.15); }
  return g;
}

// ---------------------------------------------------------------- Material
const NOISE = `float fh(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float fn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x),mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x),f.y),mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x),mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/** Farbwerte wirken hier linear und damit zu hell: abdunkeln wie gefaerbtes, getragenes Tuch */
const tief = (c, e) => { const f = new THREE.Color(c); return f.setRGB(Math.pow(f.r, e), Math.pow(f.g, e), Math.pow(f.b, e)); };
// Kopf- und Koerperform je Person: glatte Verschiebungen im Ruheraum, damit Haar, Bart und Kragen mitgehen.
// uKopfA: Schaedelbreite, Kiefer, Nase, Wangen; uKopfB: Brauen, Kinn, Bauch, Narbe. Hoehen am Kopfnetz des Mannes, Frauen 4,3 cm tiefer
const GESTALT = `{ vec3 k = transformed; float y = k.y + uTief, ko = smoothstep(1.53,1.58,y);
  if (ko > 0.0) { float vorn = smoothstep(0.0,0.07,k.z), kief = (1.0-smoothstep(1.575,1.645,y))*ko;
    k.x *= 1.0 + ko*0.10*uKopfA.x + kief*0.22*uKopfA.y;
    float na = exp(-pow(k.x/0.016,2.0)-pow((y-1.632)/0.022,2.0))*smoothstep(0.075,0.105,k.z); k.z += na*0.016*uKopfA.z; k.y -= na*0.006*max(uKopfA.z,0.0); k.x *= 1.0 + na*0.35*uKopfA.z;
    float wa = exp(-pow((abs(k.x)-0.05)/0.022,2.0)-pow((y-1.622)/0.026,2.0))*vorn; k.x += sign(k.x)*wa*0.010*uKopfA.w; k.z += wa*0.006*uKopfA.w;
    float br = exp(-pow((y-1.688)/0.011,2.0))*smoothstep(0.05,0.09,k.z); k.z += br*0.006*uKopfB.x;
    float ki = exp(-pow(k.x/0.03,2.0)-pow((y-1.558)/0.02,2.0))*vorn; k.z += ki*0.011*uKopfB.y; k.y -= ki*0.009*uKopfB.y; }
  float ba = exp(-pow((y-1.06)/0.17,2.0))*(1.0-smoothstep(0.17,0.25,abs(k.x))); k.x *= 1.0+ba*0.20*uKopfB.z; k.z *= 1.0+ba*(k.z>0.0?0.42:0.12)*uKopfB.z;
  transformed = k; }`;
// Einaeugige: Augen, Brauen und Nasenwurzel des Menschenkopfs auf eine glatte Stirnflaeche ziehen, darin Augenhoehle mit Lidring und Brauenwulst
const EINAUGE = `float augF(vec2 p){ float d = length(vec2(p.x, (p.y-1.700)*1.08)); return 0.0955 - 7.2*p.x*p.x - 1.2*max(0.0,1.695-p.y)*abs(p.x)*4.0 + 0.0055*exp(-pow((d-0.029)/0.0065,2.0)) - 0.045*(1.0-smoothstep(0.021,0.029,d)) + 0.0075*exp(-pow((p.y-1.735+p.x*p.x*4.5)/0.0085,2.0))*(1.0-smoothstep(0.035,0.064,abs(p.x))); }
float augM(vec3 p){ return (1.0-smoothstep(0.052,0.070,abs(p.x)))*smoothstep(1.664,1.680,p.y)*(1.0-smoothstep(1.742,1.756,p.y))*smoothstep(0.035,0.05,p.z); }\n`;
function figMat(o) {
  const m = new THREE.MeshStandardMaterial({ map: FIG.atlas, roughness: 0.86, metalness: 0 });
  const u = m.userData.u = { uStoff: { value: tief(o.stoff, 1.55) }, uZweit: { value: tief(o.zweit, 1.75).lerp(new THREE.Color(0x1c1916), 0.35) }, uHaut: { value: new THREE.Color(o.haut) }, uHaar: { value: tief(o.haar, 1.35) }, uStahl: { value: tief(o.stahl || 0x6c6e74, 2.1) }, uBlut: { value: 0 }, uDreck: { value: o.dreck ?? 0.5 }, uEisen: { value: o.eisen ? 1 : 0 }, uSaat: { value: o.saat !== undefined ? o.saat * 50 : Math.random() * 50 }, uKopfA: { value: new THREE.Vector4(...(o.kopf || [0, 0, 0, 0])) }, uKopfB: { value: new THREE.Vector4(...(o.kopf || [0, 0, 0, 0, 0, 0, 0, 0]).slice(4), 0, 0, 0, 0) }, uTief: { value: o.form === 'f' ? 0.043 : 0 }, uAuge: { value: o.auge ? 1 : 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float zone; varying float vZone; varying vec3 vRuhe; uniform vec4 uKopfA,uKopfB; uniform float uTief,uAuge;\n' + EINAUGE).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n float aM = uAuge > 0.5 && (zone < 1.5 || (position.y < 1.73 && position.y > 1.682)) ? max(augM(position), zone > 1.5 && position.z > 0.045 && position.y > 1.682 ? 0.05 : 0.0) : 0.0; if (aM > 0.0) { float e = 0.0012, f0 = augF(position.xy); objectNormal = normalize(mix(objectNormal, normalize(vec3((f0-augF(position.xy+vec2(e,0.0)))/e, (f0-augF(position.xy+vec2(0.0,e)))/e, 1.0)), aM)); }').replace('#include <begin_vertex>', '#include <begin_vertex>\n vZone = aM > 0.02 ? 1.0 : zone; vRuhe = position; if (aM > 0.0) transformed.z = mix(transformed.z, augF(position.xy), zone > 1.5 ? 1.0 : aM) - (zone > 1.5 ? 0.003 : 0.0);\n' + GESTALT);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uStoff,uZweit,uHaut,uHaar,uStahl; uniform vec4 uKopfB; uniform float uTief,uAuge; uniform float uBlut,uDreck,uEisen,uSaat; varying float vZone; varying vec3 vRuhe; float fBlut, fStahl, fN;\n' + EINAUGE + NOISE)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
 { float ra = pow(1.0 - clamp(dot(geometry.normal, geometry.viewDir), 0.0, 1.0), 3.5); reflectedLight.directDiffuse += directLight.color*(diffuseColor.rgb*0.5 + 0.02)*ra*(0.10 + 0.55*max(0.0, dot(-geometry.viewDir, directLight.direction))); } // Lichtsaum loest die Figur vom Hintergrund
#endif`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 c = diffuseColor.rgb; float mx = max(c.r,max(c.g,c.b)), mn = min(c.r,min(c.g,c.b)), grau = 1.0 - smoothstep(0.10,0.28,(mx-mn)/max(mx,0.02));
        int z = int(vZone + 0.5); fStahl = 0.0; fN = fn(vRuhe*9.0+uSaat);
        if (uAuge>0.5 && z==1) { float d = length(vec2(vRuhe.x,(vRuhe.y-1.700)*1.08)), q = vRuhe.y-1.735+vRuhe.x*vRuhe.x*4.5; vec3 h = vec3(0.387,0.262,0.162)*(1.0-0.55*(1.0-smoothstep(0.020,0.029,d)))*(1.0-0.22*exp(-pow((d-0.038)/0.004,2.0))); float br = exp(-pow(q/0.006,2.0))*(1.0-smoothstep(0.034,0.052,abs(vRuhe.x)))*(0.55+0.45*fn(vec3(vRuhe.x*260.0+q*500.0,vRuhe.y*90.0,3.0))); h = mix(h, uHaar*0.16, br); c = mix(c, h, max(augM(vRuhe), (1.0-smoothstep(0.066,0.074,abs(vRuhe.x)))*smoothstep(1.676,1.684,vRuhe.y)*(1.0-smoothstep(1.728,1.734,vRuhe.y))*smoothstep(0.03,0.045,vRuhe.z))); }
        float web = 0.9 + 0.2*fn(vRuhe*vec3(260.0,90.0,260.0));
        if (z==0) c = mix(c, c*uStoff*1.9, grau)*web; else if (z==5) c = mix(c, c*uZweit*1.9, grau)*web; else if (z==1) c *= uHaut; else if (z==2) c = c*uHaar*1.3;
        // Augen: die Quelltextur ist durchgehend gelb, darum nach Lage auf dem Auge (Kachel 1/8 des Atlas, Pupille in der Mitte); Irisfarbe je Person
        if (z==4) { float d = length(fract(vUv*8.0)-0.496), t = fract(uSaat*0.731), w = atan(fract(vUv.y*8.0)-0.496, fract(vUv.x*8.0)-0.496); vec3 f = t<0.5 ? vec3(0.13,0.065,0.03) : t<0.78 ? vec3(0.12,0.16,0.19) : vec3(0.11,0.12,0.055); f *= 0.75+0.5*fn(vec3(w*9.0,d*30.0,uSaat)); f *= 1.0-0.6*smoothstep(0.085,0.115,d);
          c = mix(f, vec3(0.42,0.38,0.34)*(1.0-0.5*smoothstep(0.16,0.42,d)), smoothstep(0.105,0.12,d)); c *= smoothstep(0.035,0.048,d); }
        // Haut: ungleichmaessige Durchblutung, Wetter; Haar: Straehnen mit dunklem Grund
        if (z==1) { float a = fn(vRuhe*38.0+uSaat), b = fn(vRuhe*140.0+uSaat); c *= mix(vec3(1.0), vec3(1.05,0.84,0.78), smoothstep(0.45,0.85,a)*0.55); c *= 0.88+0.2*b; float y = vRuhe.y+uTief; if (y>1.53) { if (uTief<0.01) { float st = (1.0-smoothstep(1.592,1.628,y+abs(vRuhe.x)*-0.35))*smoothstep(0.0,0.03,vRuhe.z)*fract(uSaat*3.17); c = mix(c, c*(0.42+uHaar*0.6), st*(0.35+0.4*b)); } float al = fract(uSaat*1.93); c *= 1.0-0.32*al*exp(-pow((y-1.650)/0.007,2.0))*smoothstep(0.05,0.08,vRuhe.z); if (uKopfB.w>0.5) { vec2 p = vec2(vRuhe.x*(uKopfB.w>1.5?-1.0:1.0)-0.038, y-1.625); float n = abs(p.x*0.86+p.y*0.5+sin(p.y*190.0)*0.0012), l = smoothstep(0.034,0.024,abs(p.y)); c = mix(c, c*vec3(1.05,0.60,0.54), (1.0-smoothstep(0.0012,0.0034,n))*l*smoothstep(0.03,0.06,vRuhe.z)*0.85); } } }
        if (z==2) { float st = fn(vRuhe*vec3(520.0,46.0,520.0)+uSaat), gr = fn(vRuhe*vec3(130.0,14.0,130.0)); c *= 0.42+0.75*st*(0.55+0.7*gr); }
        if (z==3) { fStahl = 1.0; c = uStahl*(0.72+0.38*fn(vRuhe*vec3(40.0,8.0,40.0)+uSaat)) * mix(vec3(1.0), vec3(0.55,0.36,0.24), smoothstep(0.62,0.85,fN)*0.8); }
        if (uEisen>0.5) { fStahl = 1.0; c = mix(uStoff*(0.55+0.5*fn(vRuhe*30.0)), vec3(0.30,0.15,0.08), smoothstep(0.55,0.8,fN)*0.7); }
        float dreck = uDreck*(0.35*smoothstep(0.35,0.8,fN) + 0.9*smoothstep(0.75,0.05,vRuhe.y+0.25*fN)); if (z!=4) c = mix(c, c*vec3(0.42,0.34,0.27), clamp(dreck,0.0,0.9));
        fBlut = z==4 ? 0.0 : smoothstep(1.02-uBlut*0.62, 1.12-uBlut*0.62, fn(vRuhe*7.0+uSaat*3.0)*0.7+fn(vRuhe*23.0+uSaat)*0.4); c = mix(c, vec3(0.05,0.003,0.002), fBlut*0.9);
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.44+0.3*fN, fStahl); if (vZone>0.5&&vZone<1.5) roughnessFactor = 0.52+0.25*fN; else if (vZone>3.5&&vZone<4.5) roughnessFactor = 0.22; roughnessFactor = mix(roughnessFactor, 0.28, fBlut);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fStahl*(1.0-fBlut)*0.82;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 rx=dFdx(vRuhe), ry=dFdy(vRuhe); float fern = 1.0-smoothstep(0.0015,0.006,length(rx)+length(ry)); if (fern>0.0) { float hh = relief(vRuhe,vZone); vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float dt=dot(dpx,r1); vec3 gr=sign(dt)*((relief(vRuhe+rx,vZone)-hh)*r1+(relief(vRuhe+ry,vZone)-hh)*r2); normal = normalize(abs(dt)*normal-gr*(z1(vZone))*fern); } }`)
      .replace('void main() {', 'float relief(vec3 p, float z){ return z>1.5&&z<2.5 ? fn(p*vec3(420.0,40.0,420.0))*0.0035 : fn(p*vec3(70.0,55.0,70.0))*0.0022 + fn(p*230.0)*0.0007; }\nfloat z1(float z){ return z>0.5&&z<2.5 ? 0.35 : z>3.5&&z<4.5 ? 0.0 : 1.0; }\nvoid main() {');
  };
  m.customProgramCacheKey = () => 'figur5';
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
export function geometry(teile, fern) {
  const key = teile.join('+') + (fern ? '!' : ''); if (geoCache.has(key)) return geoCache.get(key);
  const L = teile.map((t) => (/schulter/.test(t) ? paar(t) : FIG.teile[t])).filter(Boolean), n = L.reduce((s, t) => s + t.n, 0), ni = L.reduce((s, t) => s + (fern ? t.fern : t.idx).length, 0);
  const A = { pos: new Float32Array(n * 3), nor: new Int8Array(n * 3), uv: new Uint16Array(n * 2), j: new Uint8Array(n * 4), w: new Uint8Array(n * 4), z: new Uint8Array(n) }, idx = new Uint16Array(ni);
  let v = 0, i = 0;
  L.forEach((t, k) => { A.pos.set(t.pos, v * 3); A.nor.set(t.nor, v * 3); A.uv.set(t.uv, v * 2); A.j.set(t.j, v * 4); A.w.set(t.w, v * 4); A.z.set(/kapuze|schulter/.test(teile[k]) ? t.z.map((x) => x || (/schulter/.test(teile[k]) && teile.some((q) => /brust/.test(q)) ? 3 : 5)) : t.z, v); const I = fern ? t.fern : t.idx; for (let q = 0; q < I.length; q++) idx[i++] = I[q] + v; v += t.n; });
  const g = new THREE.BufferGeometry(), at = (name, a, s, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, s, norm));
  at('position', A.pos, 3); at('normal', A.nor, 3, true); at('uv', A.uv, 2, true); at('skinIndex', A.j, 4); at('skinWeight', A.w, 4, true); at('zone', A.z, 1); g.setIndex(new THREE.BufferAttribute(idx, 1));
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
export const GANG = { gehen: 0.05, laufen: 0.03, rennen: 0.03, schleichen: 0, ztgehen: 0.05 };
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
export function setNaehe(h, d) { const f = d > 26; if (h.isFern !== f) { h.isFern = f; h.body.geometry = f ? h.fern : h.nah; if (!h.wurf) { h.wurf = []; h.group.traverse((o) => { if (o.isMesh && o !== h.body && o.castShadow) h.wurf.push(o); }); } for (const o of h.wurf) o.castShadow = !f; } /* Kleinteile werfen nur nah Schatten */ h.takt = d > 90 ? 0.12 : d > 45 ? 0.06 : 0; h.body.castShadow = d < 60; if (h.scheide) h.scheide.visible = !f; }
export function tick(h, dt) {
  h.acc += dt; if (h.acc < (h.takt || 0)) return; const d = h.acc; h.acc = 0;
  // Der Mischer schreibt nur geaenderte Werte: vor ihm die unveraenderte Haltung zuruecklegen
  if (h.roh) for (let i = 0; i < h.kette.length; i++) h.kette[i].quaternion.copy(h.roh[i]);
  h.mixer.update(d); if (!h.isFern) haltung(h, d); else if (h.roh) h.roh = null;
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
export function disposeFigure(h) { h.mixer.stopAllAction(); h.mixer.uncacheRoot(h.body); h.body.skeleton.dispose(); h.mat.dispose(); }
