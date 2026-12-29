// Ausbau der grossen Hallen: Pfeiler mit Unterzuegen, Fackeln, Behang, Taefelung, Teppiche und Einrichtung nach Nutzung.
// Laeuft nach allen anderen Bauten und stellt nur auf freie Stellen. Raumkoordinaten wie in moebel.js: a quer, t von der Tuerwand in die Tiefe.
import { pbr } from './material.js';
import { mat } from './scene.js';
import { amboss, esse, kessel } from './bau.js';
import { TEIL } from './platz.js';
import { MEHR, TAETIG } from './szenen.js';
import { behang } from './wahrzeichen.js';
const THREE = window.THREE, PI = Math.PI, G = {};
const holz = () => pbr('bretter', 0x5a4028), dunkel = () => pbr('bretter', 0x34261a), stein = () => pbr('mauer', 0x7a756c), quader = () => pbr('quader', 0x7a7468), eisen = () => mat(0x1c1c20, 0.5, 'plain'), pergament = () => mat(0x5a4c34, 0.95, 'plain'), russ = () => mat(0x060504, 1, 'plain');
const rolle = (a, b, h, n = 10) => (G[[a, b, h, n]] = G[[a, b, h, n]] || new THREE.CylinderGeometry(a, b, h, n));
const kerze = (s, w, x, y, z) => { s.add(rolle(0.03, 0.03, 0.16, 6), pergament(), x, y + 0.08, z); w.flamme(x, y + 0.15, z, 0.1); };
const becher = (s, x, y, z) => s.add(rolle(0.045, 0.04, 0.12, 8), mat(0x2a1c10, 0.8, 'plain'), x, y + 0.06, z);
const aus = (n, hw, hd, hoch) => [hw, hd, hoch, (s, e, R) => (TEIL[n] || MEHR[n])[2](s, e, R), TAETIG[n]];

/** Einrichtungsteile: [halbe Breite, halbe Tiefe, Kollisionshoehe, Bau(s, stell, R, welt), Taetigkeiten]; +z ist vorn */
export const INNEN = {
  waffen: aus('waffen', 1.1, 0.45, 1.4), tafel: aus('tafel', 1.35, 1.05, 0.8), faesser: aus('faesser', 1.25, 1.05, 0.9), kisten: aus('kisten', 1.45, 0.55, 0.9), saecke: aus('saecke', 1.3, 0.85, 0.7), holzstapel: aus('holzstapel', 1.8, 0.6, 1), puppe: aus('puppe', 0.75, 0.5, 1.7), kohle: aus('kohle', 1.6, 1.5, 1.1), truemmer: aus('truemmer', 1.25, 1.25, 0.6),
  kaminwand: [1.5, 0.6, 3, (s, e, R, w) => { const m = stein(), q = quader(); for (const x of [-1.18, 1.18]) { s.box(q, 0.6, 1.45, 1.05, x, 0.72, 0.02); s.box(q, 0.72, 0.16, 1.2, x, 1.5, 0.05); } s.box(m, 2.9, 1.5, 0.16, 0, 0.75, -0.5); s.box(russ(), 1.76, 1.4, 0.03, 0, 0.72, -0.41); s.box(q, 3.1, 0.34, 1.2, 0, 1.75, 0.02); s.box(m, 3.0, 0.1, 1.15, 0, 0.05, 0.02); const H = Math.min(w.h, 7) - 1.9; for (let i = 0; i < 5; i++) { const k = 1 - i * 0.13; s.box(m, 2.5 * k, H / 5 + 0.03, 0.95 * k, 0, 1.92 + H / 5 * (i + 0.5), -0.52 + 0.475 * k); } for (let i = 0; i < 4; i++) s.add(rolle(0.08, 0.09, 1, 7), pbr('rinde', 0x4a3a2c), 0, 0.2 + (i > 2 ? 0.14 : 0), -0.2 + (i % 3) * 0.16, 0, 0.2 * i - 0.2, PI / 2); for (const [x, z, k] of [[0, -0.05, 0.95], [0.3, 0, 0.7], [-0.3, 0.02, 0.65]]) w.flamme(x, 0.2, z, k); w.lampe(0, 1.1, 0.9, 0xff7a30, 2.3, 17); }, [[1.1, 1.5, 'stehen', 'a']]],
  theke: [2.7, 1.15, 1.1, (s, e, R) => { s.box(holz(), 5.2, 0.1, 0.75, 0, 1.08, 0.7); s.box(dunkel(), 5, 1.04, 0.1, 0, 0.52, 0.95); for (let i = 0; i < 6; i++) s.box(holz(), 0.12, 1.02, 0.06, -2.4 + i * 0.96, 0.51, 1.03); for (const x of [-2.4, 2.4]) s.box(dunkel(), 0.1, 1.04, 0.6, x, 0.52, 0.7); for (const x of [-1.9, -0.95, 0, 0.95, 1.9]) e('fass', x, 0, -0.6, R() * 6); for (let i = 0; i < 9; i++) becher(s, -2.2 + i * 0.52 + R() * 0.2, 1.13, 0.6 + R() * 0.25); }, [[-1.3, 1.7, 'trinken', 'm'], [0.4, 1.7, 'trinken', 'a'], [1.7, 1.7, 'reden', 'a']]],
  stammtisch: [1.35, 1.35, 0.8, (s, e, R) => { s.add(rolle(0.8, 0.8, 0.08, 18), holz(), 0, 0.78, 0); s.add(rolle(0.1, 0.16, 0.76, 8), dunkel(), 0, 0.38, 0); s.box(dunkel(), 0.9, 0.08, 0.14, 0, 0.05, 0); s.box(dunkel(), 0.14, 0.08, 0.9, 0, 0.05, 0); for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, x = Math.sin(a), z = Math.cos(a); s.add(rolle(0.2, 0.2, 0.06, 12), holz(), x * 1.12, 0.46, z * 1.12); for (let q = 0; q < 3; q++) s.box(dunkel(), 0.05, 0.45, 0.05, x * 1.12 + Math.sin(q * 2.1) * 0.12, 0.22, z * 1.12 + Math.cos(q * 2.1) * 0.12); if (R() < 0.8) becher(s, x * 0.55, 0.82, z * 0.55); } }, [[1.5, 0, 'trinken', 'm'], [-1.4, 0.6, 'trinken', 'a']]],
  regalwand: [2.1, 0.32, 2, (s, e) => { for (const x of [-1.4, 0, 1.4]) e('regal', x, 0, 0); }, [[0, 1, 'stehen', 'a']]],
  regalinsel: [2.15, 0.64, 2, (s, e) => { for (const x of [-1.4, 0, 1.4]) { e('regal', x, 0, 0.31); e('regal', x, 0, -0.31, PI); } }, [[0.6, 1.3, 'stehen', 'a']]],
  pult: [0.45, 0.45, 1.1, (s, e, R, w) => { s.box(dunkel(), 0.5, 0.08, 0.5, 0, 0.04, 0); s.box(dunkel(), 0.14, 1, 0.14, 0, 0.5, 0); s.box(holz(), 0.72, 0.05, 0.55, 0, 1.08, 0, 0, 0.35); for (const x of [-0.14, 0.14]) s.box(pergament(), 0.27, 0.05, 0.36, x, 1.13, 0.01, 0, 0.35, x * 0.6); kerze(s, w, 0.32, 1.2, -0.2); }, [[0, 0.9, 'arme', 'a']]],
  schreibtisch: [0.75, 0.95, 0.8, (s, e, R, w) => { e('tisch', 0, 0, 0.2); e('stuhl', 0, 0, -0.6); for (let i = 0; i < 4; i++) s.box(pergament(), 0.2, 0.012, 0.28, -0.32 + i * 0.17, 0.81 + i * 0.004, 0.18 + R() * 0.14, R() * 2); s.box(mat(0x2a120c, 0.8, 'plain'), 0.22, 0.09, 0.3, 0.38, 0.85, 0.1, 0.3); kerze(s, w, -0.45, 0.8, 0.4); }, [[0, 1.2, 'reden', 'a']]],
  kartentisch: [1.45, 0.85, 0.9, (s, e, R, w) => { s.box(holz(), 2.6, 0.1, 1.4, 0, 0.86, 0); for (const x of [-1.1, 1.1]) for (const z of [-0.5, 0.5]) s.box(dunkel(), 0.16, 0.82, 0.16, x, 0.41, z); s.box(pergament(), 1.7, 0.012, 1, 0, 0.92, 0, 0.05); for (let i = 0; i < 9; i++) s.add(rolle(0.02, 0.035, 0.1, 6), i % 2 ? mat(0x3a0f0c, 0.8, 'plain') : mat(0x101418, 0.8, 'plain'), (R() - 0.5) * 1.4, 0.97, (R() - 0.5) * 0.8); kerze(s, w, 1.05, 0.91, -0.45); kerze(s, w, -1.05, 0.91, 0.45); }, [[0.4, 1.3, 'arme', 'a'], [-0.7, 1.3, 'stehen', 'a']]],
  lagerregal: [1.75, 0.55, 2.4, (s, e, R) => { const h = holz(), d = dunkel(); for (const x of [-1.65, 0, 1.65]) for (const z of [-0.45, 0.45]) s.box(d, 0.11, 2.5, 0.11, x, 1.25, z); for (const y of [0.2, 1.05, 1.9]) { s.box(h, 3.4, 0.07, 1, 0, y, 0); for (let i = 0; i < 4; i++) { const x = -1.25 + i * 0.83, v = R(), k = 0.45 + R() * 0.17; if (v < 0.5) { s.box(h, k, k, k, x, y + 0.04 + k / 2, 0, R() * 0.4); s.box(d, k + 0.03, 0.06, k + 0.03, x, y + 0.04 + k * 0.8, 0, 0); } else if (v < 0.8) { const g = rolle(0.2, 0.2, 0.62, 12); for (const q of [-0.21, 0.21]) s.add(g, d, x + q, y + 0.24, 0, PI / 2); } } } }],
  bankreihe: [2, 0.3, 0.8, (s, e) => { for (const x of [-1.25, 0, 1.25]) e('bank', x, 0, 0); }],
  truhen: [1.1, 0.35, 0.6, (s, e) => { e('truhe', -0.52, 0, 0); e('truhe', 0.52, 0, 0); }],
  schirm: [1.95, 1.15, 1.8, (s, e, R) => { for (const x of [-0.95, 0.95]) e('bett', x, 0, 0); for (const x of [-1.85, 0, 1.85]) { for (const z of [-1, 0.9]) s.box(dunkel(), 0.07, 1.9, 0.07, x, 0.95, z); s.box(mat(0x4a4436, 1, 'plain'), 0.025, 1.45, 1.8, x, 1.1, -0.05); } }],
  werkbank: [1.35, 0.5, 0.95, (s, e, R) => { const ei = eisen(); s.box(holz(), 2.6, 0.12, 0.85, 0, 0.9, 0); for (const x of [-1.15, 1.15]) s.box(dunkel(), 0.14, 0.86, 0.7, x, 0.43, 0); s.box(holz(), 2.3, 0.06, 0.6, 0, 0.3, 0); s.box(ei, 0.22, 0.24, 0.3, 0.9, 1.08, 0.2); for (let i = 0; i < 6; i++) { const x = -1 + i * 0.3, r = R() * 2; s.box(holz(), 0.035, 0.035, 0.36, x, 0.98, 0, r); s.box(ei, 0.14, 0.07, 0.06, x + Math.sin(r) * 0.17, 0.99, Math.cos(r) * 0.17, r); } for (let i = 0; i < 4; i++) s.box(ei, 0.3, 0.09, 0.2, -0.8 + i * 0.4, 0.38, 0, R()); }, [[0, 1, 'hacken', 'z'], [-0.8, 1, 'arme', 'a']]],
  esse: [2.35, 1, 1.6, (s, e, R, w) => { const z = new s.constructor(); esse(z); w.dreh(s, z, PI); w.flamme(0, 0.98, 0, 0.7); w.lampe(0, 1.8, 0.9, 0xff6a20, 2.2, 16); }, [[0, 1.5, 'hacken', 'z']]],
  amboss: [1.5, 0.55, 0.9, (s) => { amboss(s); }, [[0, 0.95, 'hacken', 'z']]],
  kessel: [2.55, 2.45, 3, (s, e, R, w) => { const z = new s.constructor(); kessel(z, Math.floor(R() * 2)); w.dreh(s, z, PI); w.lampe(0, 0.8, 3, 0xff6a20, 1.6, 13); }, [[1.2, 3.1, 'arme', 'z']]],
  sarkophag: [1.3, 0.72, 1, (s, e, R) => { const q = quader(), m = stein(); s.box(m, 2.5, 0.16, 1.3, 0, 0.08, 0); s.box(q, 2.2, 0.62, 1, 0, 0.46, 0); s.box(q, 2.36, 0.16, 1.14, 0, 0.85, 0, (R() - 0.5) * 0.16); s.box(m, 1.9, 0.14, 0.62, 0, 0.98, 0); }],
  leuchter: [0.3, 0.3, 1.5, (s, e, R, w) => { const ei = eisen(); s.add(rolle(0.22, 0.26, 0.06, 10), ei, 0, 0.03, 0); s.add(rolle(0.025, 0.03, 1.4, 6), ei, 0, 0.72, 0); s.box(ei, 0.62, 0.03, 0.03, 0, 1.4, 0); for (const x of [-0.29, 0, 0.29]) kerze(s, w, x, 1.42, 0); w.lampe(0, 1.9, 0, 0xffa050, 1.3, 12); }],
};
// Bauweise je Ort: Holzpfosten oder Steinpfeiler. Nutzung -> [Teil, Stueck je 100 m2, hoechstens, Stellung (w Wand, m Raum, r Blick zur Tiefe)]
const HOLZBAU = new Set(['miliz_hq', 'merc_hq', 'harbor', 'durnach']);
const PLAN = {
  schank: [['theke', 0.2, 2, 'w'], ['kaminwand', 0.2, 2, 'w'], ['tafel', 0.7, 6, 'm'], ['stammtisch', 0.8, 6, 'm'], ['faesser', 0.5, 4, 'w'], ['regalwand', 0.2, 2, 'w'], ['holzstapel', 0.2, 1, 'w']],
  kaserne: [['kaminwand', 0.25, 1, 'w'], ['kartentisch', 0.25, 1, 'm'], ['waffen', 1, 5, 'w'], ['tafel', 0.8, 4, 'm'], ['puppe', 0.5, 3, 'm'], ['truhen', 0.6, 3, 'w'], ['faesser', 0.3, 1, 'w'], ['leuchter', 0.5, 3, 'm']],
  lazarett: [['kaminwand', 0.4, 1, 'w'], ['schirm', 1, 5, 'm'], ['regalwand', 0.4, 2, 'w'], ['schreibtisch', 0.3, 1, 'm'], ['truhen', 0.4, 2, 'w'], ['leuchter', 0.5, 2, 'm']],
  lager: [['lagerregal', 1.8, 9, 'm'], ['kisten', 1.3, 6, 'w'], ['saecke', 1.2, 5, 'w'], ['faesser', 1, 4, 'm'], ['schreibtisch', 0.3, 1, 'm'], ['truhen', 0.4, 2, 'w']],
  schmiede: [['esse', 0.45, 4, 'w'], ['amboss', 0.6, 5, 'm'], ['werkbank', 0.8, 6, 'w'], ['lagerregal', 0.3, 3, 'm'], ['kohle', 0.25, 2, 'w'], ['waffen', 0.5, 4, 'w'], ['werkbank', 0.6, 6, 'm'], ['holzstapel', 0.3, 2, 'w'], ['faesser', 0.3, 2, 'w'], ['kisten', 0.4, 3, 'w'], ['leuchter', 0.2, 2, 'm']],
  rat: [['kaminwand', 0.25, 2, 'w'], ['kartentisch', 0.2, 2, 'm'], ['schreibtisch', 0.5, 4, 'm'], ['bankreihe', 0.6, 5, 'r'], ['regalwand', 0.6, 5, 'w'], ['truhen', 0.4, 3, 'w'], ['pult', 0.2, 1, 'm'], ['leuchter', 0.6, 5, 'm']],
  thron: [['kaminwand', 0.2, 2, 'w'], ['tafel', 0.7, 6, 'm'], ['waffen', 0.5, 4, 'w'], ['kartentisch', 0.15, 1, 'm'], ['truhen', 0.3, 2, 'w'], ['leuchter', 0.8, 6, 'm']],
  kirche: [['leuchter', 0.8, 8, 'm'], ['pult', 0.2, 2, 'm'], ['bankreihe', 0.6, 5, 'w'], ['sarkophag', 0.2, 2, 'w'], ['regalwand', 0.2, 2, 'w'], ['truhen', 0.2, 2, 'w']],
  bibliothek: [['kaminwand', 0.2, 1, 'w'], ['regalinsel', 1.5, 7, 'm'], ['schreibtisch', 0.8, 4, 'm'], ['pult', 0.6, 3, 'm'], ['truhen', 0.3, 2, 'w'], ['leuchter', 0.7, 4, 'm']],
  gruft: [['sarkophag', 1.6, 9, 'm'], ['truemmer', 0.6, 3, 'w'], ['leuchter', 0.5, 3, 'm']],
  wache: [['kaminwand', 0.4, 1, 'w'], ['waffen', 1.6, 4, 'w'], ['tafel', 0.7, 2, 'm'], ['schreibtisch', 0.4, 1, 'm'], ['truhen', 0.6, 2, 'w'], ['faesser', 0.5, 1, 'w'], ['holzstapel', 0.4, 1, 'w'], ['leuchter', 0.4, 1, 'm']],
};
const MASCHINEN = [['kessel', 0.4, 4, 'm']]; // Maschinenhalle zusaetzlich

const BOEDEN = [[0.11, 0.24], [0.39, 0.24], [0.67, 0.25], [0.96, 0.28], [1.28, 0.33], [1.66, 0.33]]; // Hoehe und Lichte der Regalboeden (am Modell gemessen)
/** Fuellung eines Regals als ein Netz mit Punktfarben: Buecher oder Vorraete */
function gut(buecher, saat) {
  let r = saat * 7919 + 13; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647), P = [], N = [], C = [], I = []; for (let i = 0; i < 3; i++) R();
  const dazu = (g, farbe, x, y, z, rz = 0) => { g.rotateZ(rz); g.translate(x, y, z); const k = P.length / 3, c = new THREE.Color(farbe).multiplyScalar(0.55 + R() * 0.5); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b); for (const i of g.index.array) I.push(i + k); g.dispose(); };
  for (const [y, licht] of BOEDEN) for (let x = -0.6; x < 0.56;) {
    if (R() < 0.07) { x += 0.08 + R() * 0.2; continue; }
    if (buecher) { if (R() < 0.08) { for (let i = 0; i < 3; i++) dazu(new THREE.BoxGeometry(0.2, 0.045, 0.24), [0x24100a, 0x0c1410, 0x2a1e10][i], x + 0.1, y + 0.025 + i * 0.047, 0.03); x += 0.23; continue; } const b = 0.028 + R() * 0.04, h = licht * (0.68 + R() * 0.26), t = 0.17 + R() * 0.06; dazu(new THREE.BoxGeometry(b, h, t), [0x24100a, 0x0c1410, 0x2a1e10, 0x10141e, 0x1c140c, 0x30200e][Math.floor(R() * 6)], x + b / 2, y + h / 2, 0.12 - t / 2, R() < 0.06 ? -0.12 : 0); x += b + 0.004; }
    else { const v = R(); if (v < 0.6) { const q = 0.055 + R() * 0.035, h = licht * (0.5 + R() * 0.35); dazu(new THREE.CylinderGeometry(q * 0.7, q, h, 9), [0x2e1a0e, 0x1e1c18, 0x3a2a18][Math.floor(R() * 3)], x + q, y + h / 2, 0.05); x += q * 2 + 0.02; } else { const b = 0.14 + R() * 0.12, h = licht * (0.4 + R() * 0.4); dazu(new THREE.BoxGeometry(b, h, 0.3), [0x2a1c10, 0x35281a][Math.floor(R() * 2)], x + b / 2, y + h / 2, 0.02); x += b + 0.03; } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
/** Alle Regale der Hallen fuellen, je Raum und Sorte ein Netz */
function regalgut(W) {
  const alle = W.einrichtung.list.get('regal!') || [], m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), o = new THREE.Object3D(), formen = {};
  for (const raum of W.raeume) { const L = alle.filter((e) => e[0] > raum.minX && e[0] < raum.maxX && -e[2] > raum.minY && -e[2] < raum.maxY); if (!L.length) continue; const b = /bibliothek|rat|thron|kirche|gruft/.test(raum.art), gruppe = W.group(raum.x, raum.y, 20); W.groups[W.groups.length - 1].fern = 0.05;
    for (const v of [0, 1]) { const T = L.filter((e, i) => i % 2 === v); if (!T.length) continue; const k = b + ':' + v, im = new THREE.InstancedMesh(formen[k] || (formen[k] = gut(b, v + 1)), m, T.length); T.forEach((e, i) => { o.position.set(e[0] - raum.x, e[1], e[2] + raum.y); o.rotation.set(0, e[3], 0); o.scale.setScalar(e[4]); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.frustumCulled = false; im.receiveShadow = true; gruppe.add(im); } }
}

export function hallen(W, D) {
  const punkte = [...W.interactables, ...D.raw.quests.required_fixtures.map((f) => { const l = D.locationById.get(f.location), o = f.position_offset_m || [0, 0]; return { x: l.x_m + o[0], y: l.y_m + o[1] }; })]; let zahl = 0;
  for (const raum of W.raeume) {
    const { x, y, w, d, h, g0, art, door, ort: id, saat } = raum, ry = { s: 0, n: PI, e: PI / 2, w: -PI / 2 }[door], quer = door === 'e' || door === 'w', B = (quer ? d : w) - 0.6, T = (quer ? w : d) - 0.6, F = g0 + 0.08, c = Math.cos(ry), q = Math.sin(ry), flaeche = B * T;
    let r = Math.abs(saat) % 2147483000 + 71; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 3; i++) R();
    const welt = (a, t) => { const z = T / 2 - t; return [x + a * c + z * q, y + a * q - z * c]; }, raumlich = (X, Y) => { const u = X - x, v = Y - y; return [u * c + v * q, T / 2 - (u * q - v * c)]; };
    const voll = []; // belegte Rechtecke [a0, a1, t0, t1, Name]
    for (const k of W.colliders) { if (k.maxX < raum.minX + 0.5 || k.minX > raum.maxX - 0.5 || k.maxY < raum.minY + 0.5 || k.minY > raum.maxY - 0.5 || k.top < F + 0.3 || k.bottom > F + 2) continue; const [a, t] = raumlich(k.minX, k.minY), [e, f] = raumlich(k.maxX, k.maxY); voll.push([Math.min(a, e), Math.max(a, e), Math.min(t, f), Math.max(t, f), 'alt']); }
    for (const p of punkte) if (p.x > raum.minX && p.x < raum.maxX && p.y > raum.minY && p.y < raum.maxY) { const [a, t] = raumlich(p.x, p.y); voll.push([a - 1.6, a + 1.6, t - 1.6, t + 1.6, 'punkt']); }
    voll.push([-1.3, 1.3, -1, 3.4, 'tuer']); if (/thron|kirche/.test(art)) voll.push([-1.5, 1.5, 0, T - 1, 'gang']);
    const passt = (a0, a1, t0, t1, m) => !voll.some((v) => a1 + m > v[0] && a0 - m < v[1] && t1 + m > v[2] && t0 - m < v[3]);
    const group = W.group(x, y, Math.hypot(w, d) / 2); W.groups[W.groups.length - 1].fern = 0.09; const holzbau = HOLZBAU.has(id), gross = B > 11 && T > 9;
    const sperre = (a0, a1, t0, t1, hoch, name) => { voll.push([a0, a1, t0, t1, name]); if (!hoch) return; const [X, Y] = welt(a0, t0), [U, V] = welt(a1, t1); W.colliders.push({ minX: Math.min(X, U), maxX: Math.max(X, U), minY: Math.min(Y, V), maxY: Math.max(Y, V), bottom: F - 0.3, top: F + hoch }); };
    /** Teil bauen; dreh 0 = Vorderseite zur Tuer */
    const baue = (a, t, dreh, bau) => { const [X, Y] = welt(a, t), yaw = ry + dreh, C = Math.cos(yaw), Q = Math.sin(yaw), um = (u, v) => [X + u * C + v * Q, Y + u * Q - v * C];
      const hilfe = { h, flamme: (u, k, v, g) => { const [X2, Y2] = um(u, v); W.flammen.push([X2, F + k, Y2, g, false]); }, lampe: (u, k, v, f, kraft, weite) => { const [X2, Y2] = um(u, v); W.lampe(X2, Y2, F + k, f, kraft, weite); }, dreh: (s, z, wi) => { const M = new THREE.Matrix4().makeRotationY(wi); for (const [mt, L] of z.m) for (const [g, m] of L) s.roh(g, mt, m.premultiply(M)); } };
      W.satz(group, X, Y, (s, px, pz) => { const S = new s.constructor(); bau(S, (m, u, k, v, wi = 0) => { const [X2, Y2] = um(u, v); W.einrichtung.stell(m, X2, F + k, -Y2, yaw + wi, 1, true); }, R, hilfe); const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(px, F, pz); for (const [mt, L] of S.m) for (const [g, m] of L) s.roh(g, mt, m.premultiply(M)); }); return um; };
    // Taefelung an allen vier Waenden, an der Tuer unterbrochen
    if (art !== 'gruft') { const teile = [[0, 0, 0], [0, T, PI], [-B / 2, T / 2, -PI / 2], [B / 2, T / 2, PI / 2]]; teile.forEach(([a, t, dreh], i) => { const len = i < 2 ? B : T, st = i === 0 ? [[-(len / 4 + 0.55), len / 2 - 1.1], [len / 4 + 0.55, len / 2 - 1.1]] : [[0, len]]; baue(a, t, dreh, (s) => { for (const [m, l] of st) { s.box(dunkel(), l, 0.82, 0.05, m, 0.41, -0.03); s.box(holz(), l, 0.09, 0.1, m, 0.85, -0.05); s.box(holz(), l, 0.14, 0.08, m, 0.07, -0.04); const n = Math.round(l / 1.1); for (let k = 0; k <= n; k++) s.box(holz(), 0.09, 0.8, 0.075, m - l / 2 + k * l / n, 0.42, -0.04); } }); }); }
    // Pfeiler in ungerader Feldzahl, damit die Mittelachse frei bleibt
    const pfeiler = []; if (gross) {
      let na = Math.max(3, Math.round(B / 7)); if (na % 2 === 0) na += B / 7 > na ? 1 : -1; const nt = Math.max(2, Math.round(T / 6)), linien = art === 'kirche' ? [-B * 0.36, B * 0.36] : Array.from({ length: na - 1 }, (_, i) => -B / 2 + (i + 1) * B / na), oben = h - 0.35;
      for (const a0 of linien) { for (let i = 1; i < nt; i++) for (const v of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) { const t = i * T / nt + v; if (!passt(a0 - 0.32, a0 + 0.32, t - 0.32, t + 0.32, 0.75) && !(v === 0 && passt(a0 - 0.32, a0 + 0.32, t - 0.32, t + 0.32, 0.12) && voll.every((k) => k[4] !== 'alt' || k[1] - k[0] < 1.4 || !(a0 > k[0] - 0.75 && a0 < k[1] + 0.75 && t > k[2] - 0.75 && t < k[3] + 0.75)))) continue; pfeiler.push([a0, t]); break; }
        baue(a0, T / 2, 0, (s) => { s.box(dunkel(), 0.3, 0.34, T, 0, oben + 0.17, 0); }); }
      pfeiler.forEach(([a, t], i) => { sperre(a - 0.3, a + 0.3, t - 0.3, t + 0.3, h, 'pfeiler'); const zu = Math.abs(a) < 0.1 ? 1 : -Math.sign(a);
        baue(a, t, 0, (s, e, R2, f) => {
          if (holzbau) { s.box(stein(), 0.6, 0.35, 0.6, 0, 0.17, 0); s.box(holz(), 0.36, oben, 0.36, 0, oben / 2, 0); s.box(dunkel(), 0.46, 0.16, 0.46, 0, oben - 0.5, 0); for (const z of [-1, 1]) s.box(dunkel(), 0.16, 1.7, 0.16, 0, oben - 0.62, z * 0.62, 0, z * 0.8); }
          else { const m = quader(); s.box(m, 0.78, 0.4, 0.78, 0, 0.2, 0); s.box(m, 0.68, 0.14, 0.68, 0, 0.47, 0); const k = art === 'kirche' || art === 'thron' ? 12 : 8, g = rolle(0.25, 0.28, oben - 0.9, k); if (!g.userData.m) { const u = g.attributes.uv; for (let j = 0; j < u.count; j++) u.setXY(j, u.getX(j) * 0.6, u.getY(j) * oben / 3); g.userData.m = true; } s.add(g, m, 0, 0.5 + (oben - 0.9) / 2, 0); s.box(m, 0.62, 0.14, 0.62, 0, oben - 0.36, 0); s.box(m, 0.8, 0.3, 0.8, 0, oben - 0.15, 0); }
          const v = zu * (holzbau ? 0.2 : 0.29); if (i % 2 === 0 || pfeiler.length < 5) { const ei = eisen(); s.box(ei, 0.16, 0.05, 0.05, v + zu * 0.06, 1.95, 0); s.add(rolle(0.035, 0.028, 0.5, 6), dunkel(), v + zu * 0.16, 2.12, 0, 0, 0, -zu * 0.2); s.add(rolle(0.07, 0.04, 0.12, 8), ei, v + zu * 0.2, 2.34, 0); f.flamme(v + zu * 0.21, 2.34, 0, 0.42); f.lampe(v + zu * 0.5, 2.6, 0, 0xff8a3a, 1.7, 15); }
          if (art !== 'lager' && art !== 'schmiede' && art !== 'gruft' && oben > 4.4) behang(s, id, l0(id, D), 0.7, Math.min(2.6, oben - 2.6), 0, oben - 0.75, holzbau ? 0.25 : 0.36);
        }); });
    }
    // Teppiche
    if (/rat|bibliothek|schank|lazarett|wohn|wache/.test(art)) { const tb = gross ? 3.2 : 2, tt = gross ? T * 0.72 : T * 0.42; baue(0, T * 0.52, 0, (s) => { s.box(mat(0x0e0805, 1, 'plain'), tb, 0.016, tt, 0, 0.008, 0); s.box(mat({ schank: 0x1a0b06, rat: 0x1a0605, bibliothek: 0x080d18 }[art] || 0x150d08, 1, 'plain'), tb - 0.3, 0.02, tt - 0.3, 0, 0.011, 0); for (const z of [-1, 1]) s.box(mat(0x2a1d0c, 1, 'plain'), tb - 0.5, 0.022, 0.07, 0, 0.012, z * (tt / 2 - 0.32)); }); }
    if (!PLAN[art]) continue;
    // Einrichtung: jedes Teil kommt an die freie Stelle, die am weitesten von seinesgleichen liegt
    for (const [name, dichte, hoechst, wie] of [...(id === 'machine' ? MASCHINEN : []), ...PLAN[art]]) {
      const [hw, hd, hoch, bau, tun] = INNEN[name], n = Math.min(hoechst, Math.max(1, Math.round(dichte * flaeche / 100))), S = B * T > 350 ? 0.8 : 0.5;
      for (let i = 0; i < n; i++) { let best = null, wert = -1; const probe = (a, t, dreh, m) => { const um = Math.abs(Math.sin(dreh)) > 0.5, p = um ? hd : hw, s = um ? hw : hd; if (a - p < -B / 2 || a + p > B / 2 || t - s < 0 || t + s > T || !passt(a - p, a + p, t - s, t + s, m)) return; let v = 9; for (const k of voll) if (k[4] === name) v = Math.min(v, Math.hypot(a - (k[0] + k[1]) / 2, t - (k[2] + k[3]) / 2)); v += R() * 2.5; if (v > wert) { wert = v; best = [a, t, dreh, p, s]; } };
        if (wie === 'w') { for (let a = -B / 2 + hw + 0.1; a <= B / 2 - hw; a += S) { probe(a, T - hd - 0.12, 0, 0.45); probe(a, hd + 0.12, PI, 0.45); } for (let t = hw + 0.1; t <= T - hw; t += S) { probe(-B / 2 + hd + 0.12, t, PI / 2, 0.45); probe(B / 2 - hd - 0.12, t, -PI / 2, 0.45); } }
        else for (let a = -B / 2 + 1.2; a <= B / 2 - 1.2; a += S) for (let t = 1.2; t <= T - 1.2; t += S) probe(a, t, wie === 'r' ? PI : name === 'tafel' && R() < 0.5 ? PI / 2 : 0, 0.95);
        if (!best) break; const [a, t, dreh, p, s] = best, um = baue(a, t, dreh, bau); sperre(a - p, a + p, t - s, t + s, hoch, name); zahl++;
        for (const [u, v, haltung, wer] of tun || []) { const [X, Y] = um(u, v), [M, N] = um(0, 0); ((W.arbeit = W.arbeit || {})[id] = W.arbeit[id] || []).push({ x: X, y: Y, yaw: Math.atan2(M - X, N - Y), haltung, wer, raum }); } }
    // Plaetze, die ein spaeter gesetztes Teil verstellt, entfallen
    const eng = W.colliders.filter((k) => k.maxX > raum.minX && k.minX < raum.maxX && k.maxY > raum.minY && k.minY < raum.maxY && k.top > F + 0.3 && k.bottom < F + 1.5);
    if (W.arbeit && W.arbeit[id]) W.arbeit[id] = W.arbeit[id].filter((s) => s.raum !== raum || !eng.some((k) => s.x > k.minX - 0.36 && s.x < k.maxX + 0.36 && s.y > k.minY - 0.36 && s.y < k.maxY + 0.36));
    }
  }
  regalgut(W); return zahl;
}
const l0 = (id, D) => D.locationById.get(id).initial_controller;
