// 3D-Welt der Insel (01_WELTKARTE). Koordinaten: Welt (x Ost, y Nord, Meter) -> three (x, hoehe, -y).
// Detaillierte Blockouts fuer die Startregion (Westweg bis Unterstadt) nach den Massen der Spezifikation,
// vereinfachter Aufbau fuer alle uebrigen Orte. Oberflaechen und Einrichtung: CC0-Quellen, siehe assets/QUELLEN.md.
const THREE = window.THREE;
import { tuchOrt, torhaus, turm, STIL, wahrzeichen } from './wahrzeichen.js';
import { plaetze, TEIL } from './platz.js';
import { wegrand } from './wegrand.js';
import { hallen } from './hallen.js';
import { pbr, setFor } from './material.js';
import { EISEN, Satz, Einrichtung, hausDeko, zinnen, marktstand, zelt, FENSTER, FENSTER_INNEN, wehr, ruinenwand, kessel, amboss, esse, zelle, grabstein, fels } from './bau.js';
import { ZEIT, hoehenfeld, gelaende, weg, wegfleck, wegMaterial, wasser, tanne, tannenkarten, kahl, nadelMaterial, rindenMaterial, grasMaterial, grasKarten, laub, laubMaterial, laubbaumMaterial, laubbaumKarten, krautMaterial, krautKarten, acker, ackerboden, tuempelMat, waldDichte, waldAt, holzKarten, holzMaterial } from './natur.js';
import { Stadt, schiff } from './stadt.js';
import { gruende, hausKoerper, trittHoehe } from './wohnung.js';
import { MASSE, moebliere } from './moebel.js';
import { nahschatten } from './schatten.js';
export const toV = (x, y, h) => new THREE.Vector3(x, h, -y);

export class Terrain {
  constructor(D) {
    this.D = D;
    this.coast = D.world.coast_polygon;
    this.damm = null; this.F = hoehenfeld(D, (x, y) => this.inside(x, y)); this.damm = this.F.damm; this.bruecke = this.F.bruecke;
    // Gebaute Flaechen ueber dem Wasser: [x0, x1, y0, y1, Hoehe im Westen, Hoehe im Osten]
    const l = D.locationById.get('harbor'), x = l.x_m, y = l.y_m, z = l.z_m; this.kai = [[x + 52, x + 63, y - 64, y + 64, z + 0.12, z + 0.12]]; for (const d of [-35, 5]) this.kai.push([x + 63, x + 69, y + d - 1.9, y + d + 1.9, z + 0.12, 2.4], [x + 69, x + 97, y + d - 1.9, y + d + 1.9, 2.4, 2.4]);
  }
  /** Hoehe einer gebauten Flaeche (Kai, Steg, Bruecke) an dieser Stelle, sonst null */
  fest(x, y, rand = 0) {
    const K = this.kai, B = this.bruecke; if (!K) return null;
    if (x >= K[0][0] && x < K[0][1] + 34 && y > K[0][2] && y < K[0][3]) for (const k of K) if (x >= k[0] && x < k[1] && y > k[2] + rand && y < k[3] - rand) return k[4] + (k[5] - k[4]) * (x - k[0]) / (k[1] - k[0]);
    if (B) { const a = x - B.x, b = y - B.y; if (Math.abs(a) < B.halb + 4 && Math.abs(b) < B.halb + 4) { const u = a * B.dx + b * B.dy; if (Math.abs(u) < B.halb && Math.abs(a * B.dy - b * B.dx) < B.breit + 0.4 - rand) return this.deck(u); } }
    return null;
  }
  deck(u) { const B = this.bruecke, c = Math.cos(u / B.halb * Math.PI / 2); return B.h0 + B.hoch * c * c; }
  inside(x, y) {
    if (this.kai) { const f = this.fest(x, y, 0.45); if (f !== null) return x > this.kai[0][1] + 40 || this.fest(x + 0.45, y) !== null; if (this.bruecke && Math.abs((x - this.bruecke.x) * this.bruecke.dx + (y - this.bruecke.y) * this.bruecke.dy) < this.bruecke.halb && Math.hypot(x - this.bruecke.x, y - this.bruecke.y) < 70) return false; }
    let c = false;
    const p = this.coast;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    }
    if (!c && this.damm) for (const d of this.damm) if (Math.abs(d[0] - x) < 11 && Math.abs(d[1] - y) < 11) return true; // Strassendamm ueber die Bucht
    return c;
  }
  height(x, y) { const f = this.fest(x, y); return f === null ? this.F.at(x, y) : f; }
  steil(x, y) { return this.F.steil(x, y); }
}

const mats = {};
export function mat(color, rough = 0.92, role = null) {
  if (role !== 'plain') return pbr(setFor(color, role), color);
  const key = color + ':' + rough; if (!mats[key]) { mats[key] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 }); mats[key].userData.sammel = 'glatt:' + rough; } return mats[key];
}

// Einrichtung der begehbaren Haeuser je Ort, in Baureihenfolge; ohne Eintrag: Wohnhaus
const NUTZUNG = { west_gate: ['wache'], miliz_hq: ['lager', 'kaserne', 'schmiede', 'lager', 'lazarett', 'rat'], merc_hq: ['schank'], prison: ['wache'], harbor: ['lager', 'lager', 'lager'], conclave: ['rat'], castle: ['kaserne', 'thron'], order: ['kirche', 'lazarett'], court: ['rat'], guard: ['kaserne', 'kaserne'], arkaneum: ['bibliothek'], aetherdom: ['kirche'], library: ['bibliothek'], machine: ['schmiede'], graf: ['thron', 'wache'], west_farm: ['wohn', 'lager'], durnach: ['schank'], forge: ['schmiede'], crypt: ['gruft'] };

const HOCH = new THREE.Vector3(0, 1, 0), NEIG = new THREE.Vector3(), DREH = new THREE.Quaternion();
/** Schutzkuppel: in der Mitte klar, zum Rand hin leuchtend, mit langsam wandernden Schlieren. Alpha des Bildes bleibt unberuehrt (meldet Pfuetzen) */
const schildMaterial = () => new THREE.ShaderMaterial({ uniforms: { uT: ZEIT }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: 'varying vec3 vP, vN, vV; void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 m = modelViewMatrix*vec4(position,1.0); vV = -m.xyz; gl_Position = projectionMatrix*m; }',
  fragmentShader: `uniform float uT; varying vec3 vP, vN, vV;
    void main(){ float d = length(vV), r = pow(1.0-abs(dot(normalize(vN),vV/d)), 4.0), w = sin(vP.y*0.33+sin(vP.x*0.071+uT*0.21)*2.6+sin(vP.z*0.093-uT*0.17)*2.2); float schl = smoothstep(0.86,1.0,w);
      gl_FragColor = vec4(vec3(0.24,0.42,0.72), (0.015+0.36*r+0.05*schl*(0.3+r))*exp(-d*0.0011)); }` });

export class WorldScene {
  constructor(D, terrain, renderer) {
    this.D = D; this.T = terrain;
    this.scene = new THREE.Scene();
    this.colliders = []; this.felder = [];      // {minX,maxX,minY,maxY,top,bottom} in Weltkoordinaten
    this.groups = [];          // {group, x, y, r}
    this.interactables = [];   // {id, kind, x, y, h, label, data}
    this.stations = [];        // Q02-Stationen im Miliz-HQ
    this.fixtures = {};
    this.lampen = [];          // {x, y, h, farbe, kraft, weite, nacht}: Lichtquellen, die naechsten bekommen ein Punktlicht
    this.flammen = [];         // [x, h, y, groesse, nurNachts]
    this.raeume = [];          // Innenraeume {minX,maxX,minY,maxY,top}
    this.schlote = []; this.dreher = []; // rauchende Schlote [x,h,y,staerke], drehende Teile [objekt, rad/s]
    this.pfahl = []; this.baeume = []; this.vorab = []; this.fensterInnen = FENSTER_INNEN; this.einrichtung = new Einrichtung(this.scene);
    this.build();
  }

  wege() {
    const D = this.D, S = this.scene;
    const wm = { street: wegMaterial(true), path: wegMaterial(false) };
    const teile = { street: [], path: [] }; // alle Wege einer Art in einem Netz
    for (const e of D.edges) { if (e.type === 'tunnel') continue; const st = e.type === 'street'; teile[st ? 'street' : 'path'].push(weg(this.T, D.locationById.get(e.a), D.locationById.get(e.b), st, (x, y) => this.T.fest(x, y) !== null || this.raeume.some((r) => x > r.minX - 0.6 && x < r.maxX + 0.6 && y > r.minY - 0.6 && y < r.maxY + 0.6))); }
    for (const l of D.locations) if (/wild|road|farm/.test(l.type) && D.edges.some((e) => e.type !== 'tunnel' && e.type !== 'street' && (e.a === l.id || e.b === l.id))) teile.path.push(wegfleck(this.T, l.x_m, l.y_m, 5.5));
    for (const k of ['street', 'path']) {
      const g = new THREE.BufferGeometry(), T = teile[k]; if (!T.length) continue;
      for (const n of ['position', 'normal', 'uv', 'color']) { const w = T[0].attributes[n].itemSize, a = new Float32Array(T.reduce((s, t) => s + t.attributes[n].array.length, 0)); let o = 0; for (const t of T) { a.set(t.attributes[n].array, o); o += t.attributes[n].array.length; } g.setAttribute(n, new THREE.BufferAttribute(a, w)); }
      const I = new Uint32Array(T.reduce((s, t) => s + t.index.count, 0)); let o = 0, v = 0; for (const t of T) { for (let i = 0; i < t.index.count; i++) I[o++] = t.index.array[i] + v; v += t.attributes.position.count; t.dispose(); }
      g.setIndex(new THREE.BufferAttribute(I, 1)); const m = new THREE.Mesh(g, wm[k]); m.receiveShadow = true; S.add(m);
    }
  }
  addBox(group, x, y, w, d, h, color, { base = null, solid = true, yaw = 0, role = null } = {}) {
    const g0 = base ?? this.T.height(x, y), tief = base === null && solid ? 1.2 : 0; // Fundament, damit am Hang keine Luecke bleibt
    this.satz(group, x, y, (s, px, pz) => s.box(mat(color, 0.92, role), w, h + tief, d, px, g0 + (h - tief) / 2, pz, yaw));
    if (solid) this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - d / 2, maxY: y + d / 2, bottom: g0, top: g0 + h });
  }
  stoff(color) { return mat(color); }
  satz(group, x, y, f) { const u = group.userData; f(u.satz, x - u.x, u.y - y); }
  lampe(x, y, h, farbe, kraft, weite, nacht = false) { this.lampen.push({ x, y, h, farbe: new THREE.Color(farbe), kraft, weite, nacht }); }
  fackel(group, x, y, h = null) { const g0 = h ?? this.T.height(x, y); if (h === null) this.satz(group, x, y, (s, px, pz) => { s.box(mat(0x3a2a1a), 0.1, 2.1, 0.1, px, g0 + 1.05, pz); s.box(mat(0x0e0e10, 0.6, 'plain'), 0.2, 0.22, 0.2, px, g0 + 2.1, pz); }); const t = g0 + (h === null ? 2.2 : 0); this.flammen.push([x, t, y, 0.55, true]); this.lampe(x, y, t + 0.35, 0xff8a3a, 1.7, 20, true); }
  // Wand mit Durchgang: entlang x (horizontal=true) oder y
  wallWithGap(group, x, y, len, thick, h, color, horizontal, gap = 0, gapAt = 0) {
    const wehrhaft = h >= 5 && thick >= 2, teil = (px, py, l) => { if (l <= 0.1) return; this.addBox(group, px, py, horizontal ? l : thick, horizontal ? thick : l, h, color); if (wehrhaft) this.satz(group, px, py, (s, ax, az) => { const z = new Satz(); zinnen(z, mat(color), l, thick, h, horizontal); wehr(z, mat(color), l, thick, h, horizontal); s.uebernehme(z, ax, this.T.height(px, py), az); }); };
    if (!gap) return teil(x, y, len);
    const a = (len - gap) / 2 + gapAt, b = (len - gap) / 2 - gapAt;
    if (horizontal) { teil(x - len / 2 + a / 2, y, a); teil(x + len / 2 - b / 2, y, b); } else { teil(x, y - len / 2 + a / 2, a); teil(x, y + len / 2 - b / 2, b); }
    if (!wehrhaft) return;
    // Torbogen, offene Fluegel und Fackeln am Durchlass
    const m = -len / 2 + a + gap / 2, gx = horizontal ? x + m : x, gy = horizontal ? y : y + m;
    const l = this.D.locationById.get(this.ort), stadt = ['west_gate', 'north_gate', 'south_gate', 'east_gate'].includes(this.ort);
    (this.tore = this.tore || []).push([gx, gy, horizontal]);
    torhaus(this, group, gx, gy, { gap, dick: thick, h, farbe: color, horizontal, tuerme: gap >= 5 && !stadt, fr: l ? l.initial_controller : 18, stil: STIL[this.ort], vor: stadt ? 3.7 : 0 });
  }
  // Gebaeude mit Tuer (Breite 1,3 m) auf einer Seite; innen begehbar
  house(group, x, y, w, d, floors, color, { door = 's', open = true, roofColor = 0x4a2a20, kirche = false } = {}) {
    const h = floors * 3, t = 0.5, g0 = this.T.height(x, y);
    const dw = open ? 1.3 : 0;
    this.wallWithGap(group, x, y + d / 2, w, t, h, color, true, door === 'n' ? dw : 0);
    this.wallWithGap(group, x, y - d / 2, w, t, h, color, true, door === 's' ? dw : 0);
    this.wallWithGap(group, x + w / 2, y, d, t, h, color, false, door === 'e' ? dw : 0);
    this.wallWithGap(group, x - w / 2, y, d, t, h, color, false, door === 'w' ? dw : 0);
    const u = group.userData, art = (NUTZUNG[u.id] || [])[u.n || 0] || 'wohn', saat = Math.round(x * 3 + y * 7); u.n = (u.n || 0) + 1;
    this.satz(group, x, y, (s, px, pz) => { const z = new Satz(); hausDeko(z, { w, d, floors, wand: color, dach: roofColor, tuer: door, offen: open, seed: saat, innen: true, kirche, walm: !kirche && saat % 3 === 0 ? 0.6 : 1, blind: art === 'gruft' }); s.uebernehme(z, px, g0, pz); });
    this.raeume.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - d / 2, maxY: y + d / 2, bottom: g0 - 1, top: g0 + h + 3, x, y, w, d, h, g0, art, door, saat, ort: u.id });
    moebliere(this, group, { x, y, w, d, h, g0, art, door, saat, ort: u.id });
    // Lampe neben der Tuer
    const [nx, ny] = { n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0] }[door], lx = x + nx * (w / 2 + 0.55) + ny * 1.3, ly = y + ny * (d / 2 + 0.55) + nx * 1.3;
    this.fackel(group, lx, ly, g0 + 2.1);
  }
  /** Buergerhaus eines Ortes: begehbar, wird mit den Stadthaeusern gebaut (stadt.js, wohnung.js) */
  facade(group, x, y, w, d, floors, color) {
    const s = Math.abs(Math.round(x + y * 3)) % 4, quer = s > 1, h = { x, y, w: quer ? d : w, d: quer ? w : d, yaw: [Math.PI, 0, Math.PI / 2, -Math.PI / 2][s], floors, wand: color, dach: 0x3a2320, seed: Math.abs(Math.round(x * 5 + y * 3)) }; h.r = Math.hypot(w, d) / 2 * 0.86;
    gruende(h, this.T); this.vorab.push(h); this.colliders.push(...hausKoerper(h));
  }
  group(x, y, r) { const g = new THREE.Group(); Object.assign(g.userData, { satz: new Satz(), x, y, id: this.ort }); this.scene.add(g); this.groups.push({ group: g, x, y, r }); return g; }

  build() {
    const D = this.D, S = this.scene;
    S.fog = new THREE.FogExp2(0x6f675f, 0.0012);
    this.hemi = new THREE.HemisphereLight(0x9a8c7c, 0x2a2018, 0.55); S.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffd7a8, 1.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.09;
    Object.assign(this.sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
    S.add(this.sun); S.add(this.sun.target); this.sunNah = nahschatten(S);
    wasser(S); this.boden = gelaende(S, this.T.F, (x, y) => (y < 2000 ? 1 : 0));
    for (const l of D.locations) { this.ort = l.id; tuchOrt(l.id); this.buildLocation(l); }
    for (const l of D.locations) { this.ort = l.id; tuchOrt(l.id); wahrzeichen(this, this.group(l.x_m, l.y_m, 260), l); this.groups[this.groups.length - 1].fern = 1.6; } // Landmarken bleiben weiter sichtbar
    tuchOrt('stadt'); this.bogenbruecke(); this.cityWall(); this.stadt = new Stadt(this); this.requisiten = plaetze(this, D); this.hallenteile = hallen(this, D); { const g = this.group(3700, 3900, 9999); for (const [x, y] of this.pfahl) this.fackel(g, x, y); }
    this.wilderness();
    // Wege zuletzt: sie enden an Haeusern
    this.wege();
    for (const g of this.groups) { g.group.position.copy(toV(g.x, g.y, 0)); g.group.userData.satz.in(g.group); g.group.userData.satz = null; }
    this.fertig = this.einrichtung.laden();
    // Kuppel der Koenigsburg (nur innerer Ring, Radius 95 m)
    const dome = D.world.royal_dome;
    const dm = new THREE.Mesh(new THREE.SphereGeometry(dome.radius_m, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      schildMaterial());
    dm.position.copy(toV(dome.center[0], dome.center[1], dome.base_z_m)); dm.scale.y = (dome.peak_z_m - dome.base_z_m) / dome.radius_m; S.add(dm);
  }

  // Instanzen in 500-m-Bloecke teilen, damit Kamera und Schattenlicht ganze Bloecke verwerfen; ab 1300 m ausgeblendet (updateChunks)
  chunked(geo, m, list, place, shadow = true, feld = 500) {
    const cells = new Map(), o = new THREE.Object3D(), v = new THREE.Vector3();
    for (const e of list) { const k = Math.floor(e[0] / feld) + ':' + Math.floor(e[1] / feld); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); }
    for (const c of cells.values()) {
      const g = geo.clone(), im = new THREE.InstancedMesh(g, m, c.length), box = new THREE.Box3();
      c.forEach((e, i) => { place(o, e); o.updateMatrix(); im.setMatrixAt(i, o.matrix); box.expandByPoint(v.copy(o.position)); });
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 12; // Objektgroesse zuschlagen
      im.castShadow = shadow; im.receiveShadow = true; this.scene.add(im); (this.chunks = this.chunks || []).push(im);
    }
  }
  /** Bogenbruecke ueber die Fahrrinne der Hafenbucht (Weg aus der Karte): Steinboegen, Brustwehr, Pflaster, Laternen */
  bogenbruecke() {
    const T = this.T, B = T.bruecke; if (!B) return; const g = this.group(B.x, B.y, 80), st = mat(0x6b655c, 0.92, 'burg'), rand = mat(0x5e584f), n = 32, W = B.breit + 0.35, yaw = Math.atan2(B.dy, B.dx);
    this.satz(g, B.x, B.y, (s, px, pz) => { const z = new Satz(), F = new THREE.Shape(), H = B.halb, boegen = [[-34, 6.2, 2.5], [-18, 7, 4.0], [0, 8.6, 5.0], [18, 7, 4.0], [34, 6.2, 2.5]];
      F.moveTo(-H, -5.5); for (const [m, r, h] of boegen) { F.lineTo(m - r, -5.5); F.lineTo(m - r, h - r * 0.55 - 0.2); for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14); F.lineTo(m + Math.cos(a) * r, h - r * 0.55 - 0.2 + Math.sin(a) * r * 0.55); } F.lineTo(m + r, -5.5); }
      F.lineTo(H, -5.5); for (let i = n; i >= 0; i--) { const u = -H + 2 * H * i / n; F.lineTo(u, T.deck(u) - 0.06); } const k = new THREE.ExtrudeGeometry(F, { depth: W * 2, bevelEnabled: false }); { const uv = k.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3); } z.add(k, st, 0, 0, -W);
      for (let i = 0; i < n; i++) { const u0 = -H + 2 * H * i / n, u1 = u0 + 2 * H / n, h0 = T.deck(u0), h1 = T.deck(u1), l = Math.hypot(u1 - u0, h1 - h0) + 0.03, w = Math.atan2(h1 - h0, u1 - u0), m = (u0 + u1) / 2, h = (h0 + h1) / 2; z.box(mat(0x5a5650, 0.92, 'pflaster'), l, 0.12, W * 2, m, h - 0.06, 0, 0, 0, w); for (const e of [-1, 1]) { z.box(st, l, 0.95, 0.34, m, h + 0.45, e * W, 0, 0, w); z.box(rand, l, 0.12, 0.5, m, h + 0.97, e * W, 0, 0, w); } }
      for (const u of [-26, -9.4, 9.4, 26]) for (const e of [-1, 1]) { z.box(st, 2.2, 9, 1.4, u, -1.3, e * (W + 0.5)); z.add(new THREE.ConeGeometry(1.2, 1.1, 4), rand, u, 3.7, e * (W + 0.5), 0, Math.PI / 4); }
      for (const u of [-H + 1, H - 1]) for (const e of [-1, 1]) { z.box(st, 1, 2.6, 1, u, B.h0 + 0.9, e * W); z.box(rand, 1.2, 0.18, 1.2, u, B.h0 + 2.25, e * W); }
      const M = new THREE.Matrix4().makeRotationY(yaw); for (const [, l] of z.m) for (const e of l) e[1].premultiply(M); s.uebernehme(z, px, 0, pz); });
    for (const u of [-B.halb + 1, B.halb - 1]) for (const e of [-1, 1]) { const x = B.x + B.dx * u - B.dy * e * W, y = B.y + B.dy * u + B.dx * e * W, h = B.h0 + 2.4; this.flammen.push([x, h, y, 0.5, true]); this.lampe(x, y, h + 0.4, 0xff8a3a, 1.7, 22, true); }
  }
  // Aussenmauer der Metropole (01): 9 m hoch, 3 m dick; Durchlass an jeder kreuzenden Strasse; Hafenbucht offen
  cityWall() {
    const D = this.D, P = D.world.city_polygon, L = (id) => D.locationById.get(id), wg = L('west_gate'), pieces = [], towers = [];
    const cross = [];
    for (const e of D.edges) { if (e.type === 'tunnel') continue; const a = L(e.a), b = L(e.b);
      P.forEach((p, i) => { const q = P[(i + 1) % P.length], d = (b.x_m - a.x_m) * (q[1] - p[1]) - (b.y_m - a.y_m) * (q[0] - p[0]); if (Math.abs(d) < 1e-9) return;
        const t = ((p[0] - a.x_m) * (q[1] - p[1]) - (p[1] - a.y_m) * (q[0] - p[0])) / d, u = ((p[0] - a.x_m) * (b.y_m - a.y_m) - (p[1] - a.y_m) * (b.x_m - a.x_m)) / d; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) cross.push([a.x_m + (b.x_m - a.x_m) * t, a.y_m + (b.y_m - a.y_m) * t]); }); }
    P.forEach((p, i) => {
      if (i >= 3 && i <= 5) return; // Hafenbucht
      const q = P[(i + 1) % P.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(len / 5), yaw = Math.atan2(q[1] - p[1], q[0] - p[0]);
      for (let k = 0; k < n; k++) { const x = p[0] + (q[0] - p[0]) * (k + 0.5) / n, y = p[1] + (q[1] - p[1]) * (k + 0.5) / n;
        if (Math.hypot(x - wg.x_m, y - wg.y_m) < 122 || cross.some((c) => Math.hypot(c[0] - x, c[1] - y) < 6)) continue;
        pieces.push([x, y, yaw, len / n + 0.15]); if (k % 24 === 12) towers.push([x, y]); }
    });
    for (const c of cross) if (Math.hypot(c[0] - wg.x_m, c[1] - wg.y_m) > 20) for (const s of [-1, 1]) { const seg = P.findIndex((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return Math.abs((q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0])) / l < 1; }), p = P[seg], q = P[(seg + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); towers.push([c[0] + (q[0] - p[0]) / l * 6.5 * s, c[1] + (q[1] - p[1]) / l * 6.5 * s]); }
    const inst = (list, w, h, d, color) => {
      const m = mat(color, 0.92, 'burg'), z = new Satz(); z.box(m, w, h + 1.5, d, 0, -0.75, 0); if (w > 6) for (const q of [0, 1]) zinnen(z, m, w, d, h / 2, !!q); else { zinnen(z, m, w, d, h / 2, true); wehr(z, m, w, d, h, true, -h / 2 + 0.4, 2.5); }
      this.chunked(z.bauen()[0][1], m, list, (o, [x, y, yaw = 0, sx = w]) => { o.position.copy(toV(x, y, this.T.height(x, y) + h / 2 - 0.4)); o.rotation.set(0, yaw, 0); o.scale.set(sx / w, 1, 1); }, true, 160); /* Mauer mit vielen Zinnen: kleine Bloecke, damit der Teil hinter der Kamera entfaellt */
      list.forEach(([x, y, yaw = 0, sx = w]) => { const g0 = this.T.height(x, y);
        const ex = Math.abs(Math.cos(yaw)) * sx / 2 + Math.abs(Math.sin(yaw)) * d / 2, ey = Math.abs(Math.sin(yaw)) * sx / 2 + Math.abs(Math.cos(yaw)) * d / 2; this.colliders.push({ minX: x - ex, maxX: x + ex, minY: y - ey, maxY: y + ey, bottom: g0 - 1, top: g0 + h - 0.4 }); });
    };
    inst(pieces, 5, 9.4, 3, 0x6b655c); inst(towers, 7, 13.4, 7, 0x625c54);
    this.wallGaps = cross;
  }
  // Anonyme Bodenvegetation (01): Baeume und Felsen ausserhalb der Stadt, abseits von Wegen und Orten; Gras um den Spieler
  wilderness() {
    const D = this.D, C = D.world.city_polygon; let s = 17; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const inC = (x, y) => { let c = false; for (let i = 0, j = C.length - 1; i < C.length; j = i++) if ((C[i][1] > y) !== (C[j][1] > y) && x < (C[j][0] - C[i][0]) * (y - C[i][1]) / (C[j][1] - C[i][1]) + C[i][0]) c = !c; return c; };
    const roads = D.edges.filter((e) => e.type !== 'tunnel').map((e) => [D.locationById.get(e.a), D.locationById.get(e.b)]);
    this.wild = (x, y, pad = 0) => { if (!this.T.inside(x, y) || inC(x, y)) return false; for (const l of D.locations) if (Math.hypot(l.x_m - x, l.y_m - y) < 75 + pad) return false;
      for (const [a, b] of roads) { const dx = b.x_m - a.x_m, dy = b.y_m - a.y_m, t = Math.max(0, Math.min(1, ((x - a.x_m) * dx + (y - a.y_m) * dy) / (dx * dx + dy * dy))); if (Math.hypot(x - a.x_m - t * dx, y - a.y_m - t * dy) < 7 + pad) return false; } return true; };
    this.innenstadt = inC;
    { const frei = this.wild, S = this.wegstellen = wegrand(this, D, frei); this.wild = (x, y, pad = 0) => frei(x, y, pad) && !S.some((s) => Math.abs(s[0] - x) < s[2] && Math.abs(s[1] - y) < s[2]); }
    // Gras auch an Orten ausserhalb der Stadt, aber nicht auf Hoefen, Wegen oder in Haeusern
    // Je Kachel von 16 m nur die Orte, Wege und Felder pruefen, die sie beruehren koennen
    const kachel = new Map(), K = 16, nahe = (x, y) => {
      const i = Math.floor(x / K), j = Math.floor(y / K), k = i * 4096 + j; let q = kachel.get(k); if (q) return q; const mx = (i + 0.5) * K, my = (j + 0.5) * K, r = K * 0.71;
      q = { l: D.locations.filter((l) => /village|hq|farm|camp/.test(l.type) && Math.hypot(l.x_m - mx, l.y_m - my) < 58 + r), f: this.felder.filter((f) => Math.abs(f[0] - mx) < f[2] + K && Math.abs(f[1] - my) < f[3] + K), w: [] };
      for (const [a, b] of roads) { const dx = b.x_m - a.x_m, dy = b.y_m - a.y_m, n = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((mx - a.x_m) * dx + (my - a.y_m) * dy) / n)); if (Math.hypot(mx - a.x_m - t * dx, my - a.y_m - t * dy) < 5 + r) q.w.push([a.x_m, a.y_m, dx, dy, n]); }
      kachel.set(k, q); return q;
    };
    this.grasOrt = (x, y) => { if (this.T.fest(x, y) !== null) return false;
      const q = nahe(x, y); if (!this.T.inside(x, y) || inC(x, y) || this.T.height(x, y) < 3.4 || this.T.steil(x, y) > 0.7) return false;
      for (const f of q.f) if (Math.abs(f[0] - x) < f[2] && Math.abs(f[1] - y) < f[3]) return false;
      for (const l of q.l) if (Math.hypot(l.x_m - x, l.y_m - y) < 50 + 7 * Math.sin(x * 0.13 + y * 0.09)) return false;
      if (q.w.length) { const rand = 3.4 + 0.75 * (Math.sin(x * 0.9 + y * 0.4) + Math.sin(y * 1.3 - x * 0.6)); for (const [ax, ay, dx, dy, n] of q.w) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / n)); if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < rand) return false; } }
      for (const c of this.cells(x, x, y, y)) if (x > c.minX - 0.2 && x < c.maxX + 0.2 && y > c.minY - 0.2 && y < c.maxY + 0.2) return false; return true;
    };
    const wood = D.locationById.get('wood'), trees = [], rocks = [];
    for (let i = 0; i < 9000 && trees.length < 2600; i++) { const near = i % 3 === 0, x = near ? wood.x_m + (R() - 0.5) * 900 : R() * 8000, y = near ? wood.y_m + (R() - 0.5) * 900 : R() * 8000; if (this.wild(x, y, 3) && (y > 2000 || R() < 0.25)) trees.push([x, y, 0.7 + R() * 0.8, R() * 6]); }
    for (let i = 0; i < 1500 && rocks.length < 500; i++) { const x = R() * 8000, y = R() * 8000; if (this.wild(x, y, 0)) rocks.push([x, y, 0.4 + R() * 1.4, R() * 6]); }
    for (const [x, y, k, r] of rocks) { this.einrichtung.stell('felsen#' + (Math.abs(Math.round(x + y)) % 6), x, this.T.height(x, y) - 0.1, -y, r, k * 1.3); if (k > 0.9) { const h = this.T.height(x, y); this.colliders.push({ minX: x - 0.6 * k, maxX: x + 0.6 * k, minY: y - 0.6 * k, maxY: y + 0.6 * k, bottom: h - 1, top: h + 0.7 * k }); } }
    for (let i = 0; i < 260; i++) { const t = trees[(i * 37) % trees.length]; if (!t) break; const x = t[0] + (R() - 0.5) * 12, y = t[1] + (R() - 0.5) * 12; if (this.wild(x, y, 2)) this.einrichtung.stell(i % 3 ? (i % 2 ? 'farn' : 'strauch2') : i % 2 ? 'stamm' : 'stumpf', x, this.T.height(x, y) - 0.03, -y, R() * 6.28, i % 3 ? 1.2 + R() * 0.8 : 0.9 + R() * 0.4); }
    // Waldstuecke und Unterholz entlang der Wege: dort ist der Spieler unterwegs (eigene Zufallsfolge, vorhandene Baeume bleiben stehen)
    { let q = 991; const Z = () => ((q = (q * 16807) % 2147483647) / 2147483647); const am = (nah, weit) => { const [a, b] = roads[Math.floor(Z() * roads.length)], t = Z(), l = Math.hypot(b.x_m - a.x_m, b.y_m - a.y_m) || 1, s = (Z() < 0.5 ? -1 : 1) * (nah + Z() * Z() * (weit - nah)); return [a.x_m + (b.x_m - a.x_m) * t - (b.y_m - a.y_m) / l * s, a.y_m + (b.y_m - a.y_m) * t + (b.x_m - a.x_m) / l * s]; };
      for (let i = 0, n = 0; i < 2600 && n < 480; i++) { const [cx, cy] = am(18, n < 260 ? 130 : 340); if (!this.wild(cx, cy, 10) || (n >= 260 && D.locations.some((l) => l.type === 'hq' && Math.hypot(l.x_m - cx, l.y_m - cy) < (l.id === 'graf' ? 1000 : 420)))) continue; /* um die Hauptsitze bleibt die Zeichenlast im Rahmen */ n++; const m = 4 + Math.floor(Z() * 9), r = 6 + Z() * 16; for (let k = 0; k < m; k++) { const a = Z() * 6.283, d = Math.sqrt(Z()) * r, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (this.wild(x, y, 5)) trees.push([x, y, 0.55 + Z() * 0.95, Z() * 6]); } }
      for (let i = 0; i < 900; i++) { const [x, y] = am(5, 60); if (!this.wild(x, y, 0.5)) continue; const v = Z(); this.einrichtung.stell(v < 0.45 ? 'strauch2' : v < 0.75 ? 'farn' : v < 0.95 ? 'felsen#' + (i % 6) : 'stumpf', x, this.T.height(x, y) - 0.05, -y, Z() * 6.28, v < 0.75 ? 1.1 + Z() * 1.3 : v < 0.95 ? 0.25 + Z() * 0.45 : 1); }
    }
    // Um die Staetten abseits der Wege: verwilderter Baumbestand, Gestruepp und Steine statt eines Fundorts auf kahler Wiese
    { let q = 7331; const Z = () => (q = (q * 16807) % 2147483647) / 2147483647; for (const s of this.wegstellen) { if (!s[4]) continue; const voll = !D.locations.some((l) => l.type === 'hq' && Math.hypot(l.x_m - s[0], l.y_m - s[1]) < (l.id === 'graf' ? 1000 : 420)), w = Z() * 6.283; for (let k = 0; k < 26; k++) { const baum = k < 11, a = w + (Z() - 0.5) * 4.4, d = s[2] + (baum ? 3 + Z() * 24 : 1 + Z() * 12), x = s[0] + Math.cos(a) * d, y = s[1] + Math.sin(a) * d; if ((baum && !voll) || !this.wild(x, y, baum ? 3 : 0.5)) continue; if (baum) trees.push([x, y, 0.55 + Z() * 0.9, Z() * 6]); else this.einrichtung.stell(k % 3 ? (k % 2 ? 'strauch2' : 'farn') : 'felsen#' + (k % 6), x, this.T.height(x, y) - 0.05, -y, Z() * 6.28, k % 3 ? 1.1 + Z() : 0.3 + Z() * 0.6); } } }
    // Westwald: dichter Bestand um die Lichtung, eigener Zufall, damit die uebrige Welt gleich bleibt
    { let z = 90217; const Z = () => (z = (z * 16807) % 2147483647) / 2147483647; for (let i = 0, n = 0; i < 12000 && n < 2700; i++) { const a = Z() * 6.283, d = 75 + Math.pow(Z(), 0.7) * 330, x = wood.x_m + Math.sin(a) * d, y = wood.y_m + Math.cos(a) * d, k = 0.75 + Z() * 0.8, w = Z() * 6.28; if (this.wild(x, y, 4)) { n++; trees.push([x, y, k, w]); } } }
    // Der Bestand rueckt an die Lichtung heran: Einzelbaeume im Saum, Wege und Bauten bleiben frei
    { let z = 4177; const Z = () => (z = (z * 16807) % 2147483647) / 2147483647, da = []; for (let i = 0; i < 900 && da.length < 74; i++) { const a = Z() * 6.283, d = 40 + Math.pow(Z(), 0.6) * 40, x = wood.x_m + Math.sin(a) * d, y = wood.y_m + Math.cos(a) * d, k = 0.6 + Z() * 0.75; if (![[0, 0], [4.5, 0], [-4.5, 0], [0, 4.5], [0, -4.5]].every(([p, q]) => this.grasOrt(x + p, y + q)) || da.some((t) => Math.hypot(t[0] - x, t[1] - y) < 3.6)) continue; da.push([x, y, k, Z() * 6.28]); } trees.push(...da); }
    // Haine und Feldgehoelze im Umland von Doerfern, Hof, Toren und Reiseweg: der Blick endet an Baeumen statt an leerer Wiese (eigene Zufallsfolge)
    { let q = 30011; const Z = () => (q = (q * 16807) % 2147483647) / 2147483647; for (const l of D.locations) { if (!/village|farm|gate|road|hq/.test(l.type)) continue; for (let i = 0, n = 0; i < 90 && n < 13; i++) { const a = Z() * 6.283, d = 95 + Z() * 380, cx = l.x_m + Math.sin(a) * d, cy = l.y_m + Math.cos(a) * d; if (!this.wild(cx, cy, 12)) continue; n++; const lang = Z() < 0.45, m = 6 + Math.floor(Z() * 12), w = Z() * 6.283, r = 8 + Z() * 15; for (let k = 0; k < m; k++) { const s = lang ? (k - m / 2) * (4 + Z() * 2) : Math.sqrt(Z()) * r, b = lang ? w : Z() * 6.283, x = cx + Math.cos(b) * s + (Z() - 0.5) * 2, y = cy + Math.sin(b) * s + (Z() - 0.5) * 2; if (this.wild(x, y, 5)) trees.push([x, y, 0.55 + Z() * 0.85, Z() * 6]); } } } }
    // Bergwald in Gruppen und Geroell unter den Waenden (eigene Zufallsfolge)
    { let q = 5581; const Z = () => (q = (q * 16807) % 2147483647) / 2147483647, T = this.T;
      for (let i = 0, n = 0; i < 9000 && n < 90; i++) { const cx = Z() * 8000, cy = Z() * 8000, h = T.inside(cx, cy) ? T.height(cx, cy) : 0, s = h > 130 ? T.steil(cx, cy) : 0; if (h > 400 || s < 0.12 || s > 0.6 || !this.wild(cx, cy, 25)) continue; n++; const m = 6 + Math.floor(Z() * 10), r = 14 + Z() * 30; for (let k = 0; k < m; k++) { const a = Z() * 6.283, d = Math.sqrt(Z()) * r, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (this.wild(x, y, 5)) trees.push([x, y, 0.6 + Z() * 0.75, Z() * 6]); } }
      for (let i = 0, n = 0; i < 40000 && n < 420; i++) { const x = Z() * 8000, y = Z() * 8000; if (!T.inside(x, y) || T.height(x, y) < 90) continue; const s = T.steil(x, y); if (s < 0.45 || s > 1.1 || !this.wild(x, y, 4)) continue; n++; this.einrichtung.stell('felsen#' + (n % 6), x, T.height(x, y) - 0.25, -y, Z() * 6.28, 0.5 + Z() * Z() * 2.4); } }
    // Waldtannen und kahle Laubbaeume, je drei Formen
    for (const t of trees) { const a = R() < 0.16 ? 1 : 0; if (this.T.steil(t[0], t[1]) < 0.8 && this.T.height(t[0], t[1]) > 3 && this.T.height(t[0], t[1]) < 360) this.baeume.push([...t, a]); } // keine Baeume in Felswaenden, am Strand und im Schnee
    const place = (o, [x, y, k, r]) => { o.position.copy(toV(x, y, this.T.height(x, y) - 0.1)); o.rotation.set(0, r, 0); o.scale.setScalar(k * 0.95); };
    waldDichte(this.baeume); this.baumfeld(place);
    for (const [x, y, k] of this.baeume) { const h = this.T.height(x, y); this.colliders.push({ minX: x - 0.28 * k, maxX: x + 0.28 * k, minY: y - 0.28 * k, maxY: y + 0.28 * k, bottom: h, top: h + 4 }); }
    // Gras folgt dem Spieler rasterweise: nah dichte Bueschel, dahinter ein Ring aus wenigen breiten Halmen
    const M = grasMaterial(), mk = (g, n) => { const o = new THREE.InstancedMesh(g, M, n); o.setColorAt(0, new THREE.Color(1, 1, 1)); o.frustumCulled = false; o.receiveShadow = true; o.count = 0; this.scene.add(o); return o; };
    this.grass = mk(grasKarten(3, 0.78, 0.46), 42000); this.grasFern = mk(grasKarten(2, 1.5, 0.52), 29000); /* reicht fuer den vollen Kreis der Stufe ultra */
    this.unterholz = [[0, 1.25, 0.72], [1, 1.9, 1.5], [2, 1.9, 0.95], [3, 1.4, 0.95]].map(([a, b, h]) => { const o = new THREE.InstancedMesh(holzKarten(a, b, h), holzMaterial(), 5000); o.setColorAt(0, new THREE.Color(1, 1, 1)); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = true; o.count = 0; this.scene.add(o); return o; });
    this.kraeuter = [[0, 0.55, 0.66], [1, 0.5, 0.55], [2, 0.9, 0.95], [3, 0.9, 0.55]].map(([a, b, h]) => { const o = new THREE.InstancedMesh(krautKarten(a, b, h), krautMaterial(), 1500); o.setColorAt(0, new THREE.Color(1, 1, 1)); o.frustumCulled = false; o.receiveShadow = true; o.count = 0; this.scene.add(o); return o; });
  }
  /** Baeume in drei Feinheiten: Zellen von 125 m (nah voll, dann ausgeduennt), jenseits davon Bloecke von 500 m mit Karten statt Zweigen */
  baumfeld(place) {
    const o = new THREE.Object3D(), v3 = new THREE.Vector3(), rinde = rindenMaterial(), nadel = nadelMaterial(), formen = [0, 1, 2].map((v) => ({ T: tanne(v + 2, false, v), M: tanne(v + 2, true, v), K: kahl(v + 5), L: kahl(v + 5, 4), F: kahl(v + 5, 3), A: kahl(v + 5, 2), B: [laub(v + 5, 0), laub(v + 5, 1)] })); for (let v = 0; v < 3; v++) { const g = formen[v].B[0]; g.computeBoundingBox(); formen[v].N = tannenkarten(v, formen[v].T.H); formen[v].W = laubbaumKarten(v, g.boundingBox.max.y - 0.5); }
    const teile = (geo, kugel) => { const g = new THREE.BufferGeometry(); g.setIndex(geo.index); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.boundingSphere = kugel; return g; }; // gleiche Puffer, eigene Huellkugel
    const netz = (geos, m, l) => { const box = new THREE.Box3(), kugel = new THREE.Sphere(), im = new THREE.InstancedMesh(geos[0], m, l.length); l.forEach((e, i) => { place(o, e); o.updateMatrix(); im.setMatrixAt(i, o.matrix); box.expandByPoint(v3.copy(o.position)); }); box.getBoundingSphere(kugel); kugel.radius += 16; const G = geos.map((g) => teile(g, kugel)); im.geometry = G[0]; im.userData.stufen = G; im.castShadow = im.receiveShadow = true; im.visible = false; this.scene.add(im); return im; };
    const fach = (l, w) => { const M = new Map(); for (const e of l) { const k = Math.floor(e[0] / w) * 4096 + Math.floor(e[1] / w); if (!M.has(k)) M.set(k, []); M.get(k).push(e); } return M; };
    const kugelVon = (N) => { const s = new THREE.Sphere().copy(N[0].geometry.boundingSphere); for (const n of N) s.union(n.geometry.boundingSphere); return s; };
    // Laubbaeume in eigenen Bestaenden (gleiche Standorte und Hindernisse wie bisher); 0 Tanne, 1 kahl, 2 Laub
    const HERBST = [[1.05, 1.0, 0.62], [1.25, 0.92, 0.42], [1.2, 0.66, 0.34], [0.82, 0.98, 0.62], [0.95, 0.8, 0.5]]; this.baeume.forEach((t, i) => { t[5] = i % 3; if (!t[4] && Math.sin(t[0] * 0.0071 + 1.3) + Math.sin(t[1] * 0.0083 + t[0] * 0.003) + ((i * 7) % 10) * 0.09 > 0.62 && this.T.height(t[0], t[1]) < 260) t[4] = 2; /* im Hochgebirge nur Tannen */ }); this.forst = [];
    const blatt = laubMaterial(), toen = (im, l) => { l.forEach((t) => { const q = Math.abs(Math.round(t[0] * 13 + t[1] * 7)), f = HERBST[q % 5], k = 0.8 + (q % 11) * 0.035; im.setColorAt(im.userData.n = (im.userData.n === undefined ? 0 : im.userData.n + 1), farbe.setRGB(f[0] * k, f[1] * k, f[2] * k)); }); return im; }, farbe = new THREE.Color();
    const grob = (B) => { const fern = [], nadeln = B.filter((t) => !t[4]); for (let v = 0; v < 3; v++) { const n = nadeln.filter((t) => t[5] === v); if (n.length) fern.push(netz([formen[v].N], nadelFern, n)); const b = B.filter((t) => t[4] && t[5] === v), c = b.filter((t) => t[4] === 2), k = b.filter((t) => t[4] === 1); if (k.length) fern.push(netz([formen[v].F], rinde, k)); if (c.length) fern.push(toen(netz([formen[v].W], laubbaumMaterial(), c), c)); } for (const f of fern) f.castShadow = false; /* Schatten reichen 70 m */ return fern; }, nadelFern = nadelMaterial(true);
    for (const B of fach(this.baeume, 500).values()) {
      const zellen = []; for (const l of fach(B, 125).values()) { const N = []; for (let v = 0; v < 3; v++) { const F = formen[v], n = l.filter((t) => t[5] === v && !t[4]), b = l.filter((t) => t[5] === v && t[4]), c = b.filter((t) => t[4] === 2); if (c.length) N.push(toen(netz([F.B[0], F.B[1]], blatt, c), c)); if (n.length) N.push(netz([F.T.krone, F.M.krone], nadel, n), netz([F.T.stamm, F.M.stamm], rinde, n)); const kahle = b.filter((t) => t[4] === 1); if (kahle.length) N.push(netz([F.K, F.L], rinde, kahle)); if (c.length) N.push(netz([F.L, F.A], rinde, c)); /* feine Zweige verschwinden im Laub */ } zellen.push({ N, F: grob(l), voll: l.length > 40 ? 75 : 170, /* nur dichter Wald wechselt frueh auf Karten */ k: kugelVon(N) }); }
      const fern = grob(B);
      this.forst.push({ zellen, fern, k: kugelVon(fern) });
    }
  }
  /** Feinheit der Baeume nach Abstand zum Rand von Block und Zelle */
  updateForst(px, py) {
    const weit = this.sichtweite || 1200, W = this.waldNah || 1; if (this._fw === weit && Math.hypot(px - this._fx, py - this._fy) < 4) return; this._fw = weit; this._fx = px; this._fy = py;
    for (const b of this.forst) { const d = Math.hypot(b.k.center.x - px, -b.k.center.z - py) - b.k.radius, nah = d < 170 * W; for (const f of b.fern) f.visible = !nah && d < weit; for (const z of b.zellen) { const e = Math.hypot(z.k.center.x - px, -z.k.center.z - py) - z.k.radius, i = e < 35 * W ? 0 : 1, voll = nah && e < z.voll * W; for (const f of z.F) f.visible = nah && !voll; for (const n of z.N) { n.visible = voll; const g = n.userData.stufen[i]; if (voll && n.geometry !== g) n.geometry = g; } } }
  }
  updateChunks(px, py) { this.updateForst(px, py); if (this.chunks) for (const c of this.chunks) { const b = c.geometry.boundingSphere; c.visible = Math.hypot(b.center.x - px, -b.center.z - py) < (this.sichtweite || 1200) + b.radius; } }
  /** Bewuchs folgt dem Spieler; ausser beim ersten Mal je Bild nur eine Schicht, damit nichts ruckelt */
  updateGrass(px, py) {
    if (this._gq && this._gq.length && this._gx !== undefined) { this._gq.shift()(); return; }
    if (this._gx !== undefined && Math.hypot(px - this._gx, py - this._gy) < 7) return; const sofort = this._gx === undefined || Math.hypot(px - this._gx, py - this._gy) > 20; this._gx = px; this._gy = py;
    const o = this._go || (this._go = new THREE.Object3D()), R = this.grasWeite || 34, F = this._gf || (this._gf = new THREE.Color());
    const lage = (M, st, von, bis, gr, ein) => { let n = 0; const max = M.instanceMatrix.count;
      for (let i = Math.floor((px - bis) / st); i <= (px + bis) / st && n < max; i++) for (let j = Math.floor((py - bis) / st); j <= (py + bis) / st && n < max; j++) {
        const h = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1; if (h > 0.9) continue; const h2 = Math.abs(Math.sin(i * 269.5 + j * 183.3) * 24634.6345) % 1, h3 = Math.abs(Math.sin(i * 113.5 + j * 271.9) * 31415.9265) % 1, x = (i + h2) * st, y = (j + h3) * st, d = Math.hypot(x - px, y - py), w = Math.sin(x * 0.11) + Math.sin(y * 0.13 + x * 0.05);
        if (d > bis || d < von || w + h * 1.6 < -1.15) continue; const wd = waldAt(x, y); if ((h * 31.7 % 1) < wd * 0.95 - 0.05 || !this.grasOrt(x, y)) continue; const k = Math.min(1, (bis - d) / ein) * (von ? Math.min(1, (d - von) / 5 + 0.25) : 1), rand = Math.min(1, 0.5 + (w + h * 1.6 + 1.15) * 0.6), hoch = (0.75 + 0.35 * Math.max(-0.6, Math.min(1, w * 0.6))) * rand * (1 - wd * 0.5), br = (0.8 + h2 * 0.5) * gr * Math.min(1, 0.25 + hoch * 0.8); /* zum Rand der Flaeche hin niedriger und schmaler: breite, flache Karten sehen wie Streifen aus */
        const z0 = this.T.height(x, y); o.position.copy(toV(x, y, z0 - 0.03)); NEIG.set((z0 - this.T.height(x + 0.6, y)) / 0.6, 1, (this.T.height(x, y + 0.6) - z0) / 0.6).normalize(); o.quaternion.setFromUnitVectors(HOCH, NEIG).multiply(DREH.setFromAxisAngle(HOCH, h * 40)); /* am Hang mitgeneigt: sonst steckt die halbe Karte im Boden */ o.scale.set(br, (0.6 + h3 * 0.7) * hoch * k * (von ? 1.05 : 1), br); o.updateMatrix(); M.setMatrixAt(n, o.matrix);
        const t = 0.5 + 0.5 * Math.sin(x * 0.045 + 2) * Math.sin(y * 0.052); F.setRGB(0.66 + t * 0.44, 0.74 + t * 0.2, 0.8 + t * 0.16).multiplyScalar(1 - Math.min(0.5, wd * 0.8)); M.setColorAt(n++, F);
      } M.count = n; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; };
    // Kraeuter in Gruppen: jede Art waechst in eigenen Flecken
    const kraut = () => { const kr = this.kraeuter, st = 1.05, bis = R * 1.7; for (const m of kr) m.count = 0;
    for (let i = Math.floor((px - bis) / st); i <= (px + bis) / st; i++) for (let j = Math.floor((py - bis) / st); j <= (py + bis) / st; j++) {
      const h = Math.abs(Math.sin(i * 269.5 + j * 183.3) * 43758.5453) % 1, x = i * st + h * st, y = j * st + (h * 9.7 % 1) * st, art = Math.floor(h * 97) % 4, w = Math.sin(x * (0.07 + art * 0.013) + art * 2.1) + Math.sin(y * (0.083 - art * 0.009) + art * 4.3 + x * 0.02), M = kr[art]; if (w < [1.5, 1.25, 1.0, 1.1][art] - (h * 5.3 % 1) * 0.7 || M.count >= M.instanceMatrix.count) continue; const d = Math.hypot(x - px, y - py); if (d > bis || (h * 41.3 % 1) < waldAt(x, y) * 1.6 || !this.grasOrt(x, y)) continue;
      const k = Math.min(1, (bis - d) / 10) * (0.7 + (h * 3.1 % 1) * 0.6); o.position.copy(toV(x, y, this.T.height(x, y) - 0.03)); o.rotation.set(0, h * 40, 0); o.scale.set(k, k, k); o.updateMatrix(); M.setMatrixAt(M.count, o.matrix); F.setScalar((art ? 0.62 : 0.3) + (h * 13.7 % 1) * 0.3); M.setColorAt(M.count++, F);
    }
    for (const m of kr) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } };
    this._gq = [() => lage(this.grass, 0.42, 0, R, 1.0, 7), () => lage(this.grasFern, 1.5, R - 8, R * 2.6, 1.6, 18), kraut, () => this.holzLage(px, py, R * 3)]; if (sofort) while (this._gq.length) this._gq.shift()(); else this._gq.shift()();
  }

  /** Unterholz: Farn und Ranken im Bestand, Buschwerk am Waldsaum und in einzelnen Gruppen auf der Wiese */
  holzLage(px, py, bis) {
    const U = this.unterholz, o = this._go, F = this._gf, st = 1.7; for (const m of U) m.count = 0;
    for (let i = Math.floor((px - bis) / st); i <= (px + bis) / st; i++) for (let j = Math.floor((py - bis) / st); j <= (py + bis) / st; j++) {
      const h = Math.abs(Math.sin(i * 113.5 + j * 271.9) * 43758.5453) % 1, x = i * st + h * st, y = j * st + (h * 11.3 % 1) * st, d = Math.hypot(x - px, y - py); if (d > bis) continue;
      const wd = waldAt(x, y), v = h * 17.9 % 1, fl = Math.sin(x * 0.083 + 1.7) + Math.sin(y * 0.071 + x * 0.031), saum = wd > 0.05 && wd < 0.42; let art = -1;
      if (wd >= 0.2 && v < 0.24 + 0.24 * Math.max(0, fl)) art = v * 7.7 % 1 < 0.62 ? 0 : v * 7.7 % 1 < 0.86 ? 2 : 3; else if (saum && v < 0.13 + 0.10 * fl) art = v * 13.1 % 1 < 0.55 ? 1 : v * 13.1 % 1 < 0.8 ? 2 : 0; else if (fl > 1.45 && v < 0.11) art = v * 23.3 % 1 < 0.7 ? 1 : 2;
      if (art < 0) continue; const M = U[art]; if (M.count >= M.instanceMatrix.count || !this.grasOrt(x, y) || !this.grasOrt(x + 1.2, y) || !this.grasOrt(x - 1.2, y) || !this.grasOrt(x, y + 1.2) || !this.grasOrt(x, y - 1.2)) continue;
      const k = (0.7 + (h * 5.7 % 1) * 0.65) * Math.min(1, (bis - d) / 14), t = h * 19.3 % 1; o.position.copy(toV(x, y, this.T.height(x, y) - 0.06)); o.rotation.set(0, h * 40, 0); o.scale.set(k, k * (0.85 + t * 0.35), k); o.updateMatrix(); M.setMatrixAt(M.count, o.matrix); F.setRGB(0.78 + t * 0.4, 0.82 + (h * 29.1 % 1) * 0.25, 0.75 + t * 0.15); M.setColorAt(M.count++, F);
    }
    for (const m of U) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  /** Bestelltes Feld b x l: art 0 reifes Korn, 1 Blattgemuese, 2 gepfluegt mit Unkraut. Begehbar */
  feld(g, x, y, b, l, art) {
    this.felder.push([x, y, b / 2, l / 2]);
    const h0 = this.T.height(x, y), m = new THREE.Mesh(acker(b, l, (dx, dz) => this.T.height(x + dx, y - dz) - h0), ackerboden()); m.position.set(x - g.userData.x, h0, g.userData.y - y); m.receiveShadow = true; g.add(m);
    let s = 7 + Math.round(x * 3 + y); const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), o = new THREE.Object3D(), F = new THREE.Color(), L = [];
    const reihen = Math.floor((b - 1) / 0.76), dicht = [0.42, 0.62, 2.6][art]; for (let i = 0; i <= reihen; i++) for (let z = -l / 2 + 0.8; z < l / 2 - 0.8; z += dicht) { if (R() < [0.06, 0.14, 0.45][art]) continue; L.push([(i - reihen / 2) * 0.76 + (R() - 0.5) * 0.16, z + (R() - 0.5) * 0.2]); }
    const im = new THREE.InstancedMesh(krautKarten(art === 1 ? 3 : 2, art === 1 ? 0.62 : 0.95, art === 0 ? 1.05 : 0.5), krautMaterial(), L.length); L.forEach(([dx, dz], i) => { const k = 0.8 + R() * 0.4; o.position.copy(toV(x + dx, y - dz, this.T.height(x + dx, y - dz) + 0.08)); o.rotation.set(0, R() * 6.28, 0); o.scale.set(k, k, k); o.updateMatrix(); im.setMatrixAt(i, o.matrix); const t = 0.85 + R() * 0.3; if (art === 0) F.setRGB(t * 0.86, t * 0.84, t * 0.8); else F.setRGB(t * 0.8, t * 0.78, t * 0.7); im.setColorAt(i, F); });
    im.geometry.boundingSphere = new THREE.Sphere(toV(x, y, h0), Math.hypot(b, l) / 2 + 2); im.receiveShadow = true; im.position.set(-g.userData.x, 0, g.userData.y); g.add(im); // Gruppen werden nach dem Bau an ihren Ort gesetzt
  }

  /** Bis zu fuenf Felder am Dorfrand, wo weder Weg noch Hindernis liegt */
  dorffelder(g, l, x, y) {
    const wege = this.D.edges.filter((e) => e.type !== 'tunnel' && (e.a === l.id || e.b === l.id)).map((e) => { const o = this.D.locationById.get(e.a === l.id ? e.b : e.a); return Math.atan2(o.x_m - x, o.y_m - y); });
    for (let i = 0, n = 0; i < 12 && n < 5; i++) { const a = i * 0.5236 + 0.26, fx = x + Math.sin(a) * 68, fy = y + Math.cos(a) * 68; if (wege.some((w) => Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w))) < 0.42) || !this.T.inside(fx, fy)) continue; if (this.colliders.some((c) => c.minX < fx + 6 && c.maxX > fx - 6 && c.minY < fy + 11 && c.maxY > fy - 11)) continue; if (this.felder.some((f) => Math.abs(f[0] - fx) < 11.5 && Math.abs(f[1] - fy) < 21)) continue; this.feld(g, fx, fy, 10, 20, n++ % 3); }
  }

  feuer(x, y) { const h = this.T.height(x, y); this.einrichtung.stell('feuerstelle', x, h, -y, x, 1); for (const [a, b, k] of [[0, 0, 1.25], [0.2, 0.15, 0.9], [-0.18, 0.12, 0.8]]) this.flammen.push([x + a, h + 0.05, y + b, k, false]); this.lampe(x, y, h + 1, 0xff7a2a, 2.2, 22); }
  sign(group, x, y, text) {
    this.addBox(group, x, y, 0.16, 0.16, 2.4, 0x4a3420, { solid: false }); { const h = this.T.height(x, y); for (const [dx, dh, yaw] of [[0.5, 1.95, 0.15], [-0.45, 1.6, -0.4]]) this.addBox(group, x + dx, y - 0.1, 1.1, 0.05, 0.26, 0x6a5038, { base: h + dh, solid: false, yaw }); }
    this.interactables.push({ id: 'sign:' + x + ':' + y, kind: 'sign', x, y, h: this.T.height(x, y) + 1.5, label: 'Wegweiser lesen', data: { text } });
  }

  buildLocation(l) {
    const x = l.x_m, y = l.y_m, stone = 0x6b655c, dark = 0x3f3b38, wood = 0x5a3d24;
    const g = this.group(x, y, 260);
    switch (l.id) {
      case 'start': {
        this.feuer(x + 6, y + 5); this.einrichtung.stell('stamm', x + 6, this.T.height(x, y) , -(y + 2.4), 0.2, 0.7); this.einrichtung.stell('kiste', x + 9, this.T.height(x, y), -(y + 7), 0.6, 1);
        this.lampe(x + 6, y + 5, this.T.height(x, y) + 1, 0xff7a2a, 1.4, 14);
        this.sign(g, x + 8, y - 4, 'Osten: Westtor der Metropole (ca. 1,2 km) · Südwesten: Dorf · Norden: Sitz des Grafen');
        break;
      }
      case 'west_farm': {
        for (let i = 0; i < 6; i++) this.feld(g, x - 30 + i * 12, y - 25, 10, 30, i % 3);
        this.house(g, x - 20, y + 18, 12, 9, 1, 0x7a6a55, { door: 's' });
        this.house(g, x + 14, y + 27, 14, 10, 1, 0x5a4028, { door: 's' }); // Scheune
        const fx = this.D.fixtureById.get('q01_supply_crate');
        const cx = x + fx.position_offset_m[0], cy = y + fx.position_offset_m[1];
        this.fixtures.q01_supply_crate = { x: cx, y: cy };
        /* Umgestuerzter Karren neben der Lieferung */
        this.form(g, cx + 2.4, cy + 0.6, 0, 0, 0, (z) => { const s = new Satz(); TEIL.karren[2](s, () => {}, () => 0.9); const K = new THREE.Matrix4().makeRotationZ(1.75).setPosition(0.1, 0.62, 0); for (const [m, l] of [...s.m].slice(0, -1)) for (const [q, a] of l) z.roh(q, m, a.premultiply(K)); }); /* ohne Ladung (letztes Material) */
        this.interactables.push({ id: 'q01_supply_crate', kind: 'fixture', x: cx, y: cy, h: this.T.height(cx, cy) + 0.6, label: 'Lieferung untersuchen', data: { object: 'q01_supply_crate', location: 'west_farm' } });
        break;
      }
      case 'west_gate': {
        // Aussenmauer 9 m hoch, 3 m dick, Tor 5 m breit (Nord-Sued verlaufende Mauer)
        this.wallWithGap(g, x, y, 240, 3, 9, stone, false, 5);
        for (const e of [6, -6]) { this.addBox(g, x, y + e, 6, 6, 13, stone); this.satz(g, x, y + e, (s, px, pz) => { const z = new Satz(); for (const q of [true, false]) zinnen(z, mat(stone), 6, 6, 13, q); z.box(FENSTER, 6.04, 1.4, 0.35, 0, 8, 0); s.uebernehme(z, px, this.T.height(x, y + e), pz); }); }
        this.house(g, x + 12, y + 14, 8, 6, 1, 0x6a5a4a, { door: 's' }); // Zollposten
        this.stations.push({ id: 'gate_post', location: 'west_gate', x: x + 6, y: y - 3, r: 2.5, label: 'Torposten' });
        this.lampe(x - 2.5, y + 3, this.T.height(x, y) + 4, 0xff8a3a, 1.1, 16);
        break;
      }
      case 'miliz_hq': {
        // Milizkomplex 150 x 110 m, Haupttor im Westen, Innenhof 55 x 40 m, sechs Hallen, zwei Wachtuerme
        const W2 = 75, H2 = 55, t = 2;
        this.wallWithGap(g, x - W2, y, 110, t, 7, stone, false, 5);            // Westseite mit Haupttor
        this.wallWithGap(g, x + W2, y, 110, t, 7, stone, false, 4, -20);       // Ostseite ziviler Ausgang zum Markt
        this.wallWithGap(g, x, y + H2, 150, t, 7, stone, true, 4, 30);         // Nordseite ziviler Ausgang
        this.wallWithGap(g, x, y - H2, 150, t, 7, stone, true, 6, -40);        // Suedseite Lieferroute zum Lager
        for (const e of [-1, 1]) for (const q of [-1, 1]) this.form(g, x + e * W2, y + q * H2, 7, 7, 12, (z) => turm(z, mat(stone), 7, 12, STIL.miliz_hq));
        // Hallen (Handel, Unterkunft, Werkstatt, Lager, Lazarett, Rat/General)
        const halls = [['Handel', -45, 35, 'n'], ['Unterkunft', -10, 38, 's'], ['Werkstatt', 30, 38, 's'], ['Lager', -45, -36, 's'], ['Lazarett', -5, -34, 'n'], ['Rat', 35, -34, 'n']];
        for (const [name, dx, dy, door] of halls) this.house(g, x + dx, y + dy, 26, 16, 2, 0x766a5c, { door, roofColor: 0x5a3326 });
        this.addBox(g, x - 20, y + 12, 4, 30, 0.4, 0x4a4038, { solid: false }); // Galerie-Andeutung
        this.stations.push({ id: 'courtyard', location: 'miliz_hq', x: x + 5, y: y, r: 10, label: 'Innenhof' });
        this.stations.push({ id: 'storage', location: 'miliz_hq', x: x - 45, y: y - 36, r: 7, label: 'Lager' });
        this.stations.push({ id: 'infirmary', location: 'miliz_hq', x: x - 5, y: y - 34, r: 7, label: 'Lazarett' });
        this.stations.push({ id: 'council', location: 'miliz_hq', x: x + 35, y: y - 34, r: 7, label: 'Ratssaal' });
        this.addBox(g, x + 8, y + 4, 1.2, 1.2, 0.9, 0x7a5530, { solid: false });
        this.interactables.push({ id: 'q02_food_crate', kind: 'q02crate', x: x + 8, y: y + 4, h: this.T.height(x, y) + 0.6, label: 'Zugeteilte Kiste (2 Nahrung tragen)', data: {} });
        this.interactables.push({ id: 'miliz_bed', kind: 'bed', x: x - 10, y: y + 38, h: this.T.height(x, y) + 0.6, label: 'Schlafplatz (Unterkunft)', data: { requiresFlag: 'Q01_done' } });
        this.feuer(x + 5, y - 6);
        break;
      }
      case 'market': {
        for (let i = 0; i < 8; i++) this.stand(g, x - 28 + (i % 4) * 14, y - 8 + Math.floor(i / 4) * 16, 5, 3, i);
        for (const [dx, dy] of [[-50, 30], [-30, 34], [20, 32], [45, 28], [-48, -30], [40, -32]]) this.facade(g, x + dx, y + dy, 14, 10, 2, 0x6e6458);
        break;
      }
      case 'merc_hq': {
        this.house(g, x, y, 34, 20, 2, 0x5e4a3a, { door: 'n', roofColor: 0x3a2a20 }); // Schankraum
        this.wallWithGap(g, x, y + 30, 50, 1, 3, wood, true, 4); // Uebungsplatz-Zaun
        this.addBox(g, x - 14, y + 12, 2, 0.3, 2, wood, { solid: false });
        this.interactables.push({ id: 'merc_board', kind: 'board', x: x - 14, y: y + 12, h: this.T.height(x, y) + 1.4, label: 'Auftragsbrett lesen', data: {} });
        break;
      }
      case 'lower_entry': {
        // dichte, niedrige Unterstadt, oberirdisch; Gassen 2-3 m
        let k = 0;
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
          if (Math.abs(i) <= 0 && Math.abs(j) <= 1) continue;
          if ((i + j + 7) % 3 === 0) continue;
          const hx = x + i * 13, hy = y + j * 12;
          if (k++ % 4 === 0) this.house(g, hx, hy, 9, 8, 1 + (k % 2), 0x5c5248, { door: ['n', 's', 'e', 'w'][k % 4], roofColor: 0x3a2c26 });
          else this.facade(g, hx, hy, 9, 8, 1 + (k % 3 === 0 ? 1 : 0), 0x544a42);
        }
        this.addBox(g, x, y, 2.2, 2.2, 0.9, 0x4a4a4a); // Brunnen
        break;
      }
      case 'prison': {
        // Gefaengnis 75 x 60 m: Vorhof, Haupttor, Handelsraum, Zellenfluegel, innerer Hof
        this.wallWithGap(g, x, y - 30, 75, 2, 8, dark, true, 5);
        this.wallWithGap(g, x, y + 30, 75, 2, 8, dark, true, 0);
        this.wallWithGap(g, x - 37.5, y, 60, 2, 8, dark, false, 0);
        this.wallWithGap(g, x + 37.5, y, 60, 2, 8, dark, false, 0);
        this.house(g, x - 15, y + 12, 22, 14, 2, 0x4a4440, { door: 's', roofColor: 0x2a2624 }); // Handelsraum
        for (let i = 0; i < 4; i++) this.form(g, x + 12 + i * 5, y + 18, 4.5, 8, 3.2, (z) => zelle(z, 4.5, 8, 3.2, mat(0x3a3634))); // Zellenfluegel
        this.interactables.push({ id: 'prison_gate', kind: 'access', x, y: y - 31, h: this.T.height(x, y) + 1.5, label: 'Haupttor (kontrollierter Zugang)', data: { location: 'prison' } });
        break;
      }
      case 'sewer': {
        this.addBox(g, x, y, 4, 4, 0.5, 0x3a3a3a, { solid: false });
        this.interactables.push({ id: 'sewer_stairs', kind: 'stairs', x, y, h: this.T.height(x, y) + 0.5, label: 'Treppe hinab ins Kanalnetz', data: { to: 'schinder' } });
        break;
      }
      case 'schinder': {
        // Schinderraum 16 x 12 m, etwa 8 m unter der Strasse; Kanal 3 m breit; eigener Zugang ueber Treppe
        const sx = D_loc(this.D, 'sewer');
        const base = this.T.height(x, y) - 8;
        this.underground = { x, y, base, room: { minX: x - 8, maxX: x + 8, minY: y - 6, maxY: y + 6 }, canal: { from: sx, to: { x, y } } };
        const ug = this.group(x, y, 120), E = this.einrichtung, st = (m, dx, dy, ry = 0, k = 1, auf = 0) => E.stell(m, x + dx, base + auf, -(y + dy), ry, k), halt = (dx, dy, w, d, h) => this.colliders.push({ minX: x + dx - w / 2, maxX: x + dx + w / 2, minY: y + dy - d / 2, maxY: y + dy + d / 2, bottom: base, top: base + h });
        this.addBox(ug, x, y, 16, 12, 0.3, 0x2c2a28, { base: base - 0.3, solid: false, role: 'platten' });
        for (const [w, d, dx, dy] of [[17, 0.5, 0, 6.25], [17, 0.5, 0, -6.25], [0.5, 12, -8.25, 0], [0.5, 4.5, 8.25, 3.75], [0.5, 4.5, 8.25, -3.75]]) this.addBox(ug, x + dx, y + dy, w, d, 4.2, 0x34302c, { base });
        halt(8.25, 0, 0.5, 3, 2.8); this.addBox(ug, x + 8.25, y, 0.5, 3, 1.4, 0x34302c, { base: base + 2.8 }); this.addBox(ug, x, y, 17, 13, 0.4, 0x2a2624, { base: base + 4.1 });
        // Gurtboegen auf Wandpfeilern
        this.satz(ug, x, y, (s, px, pz) => { const m = mat(0x3c3834), ei = mat(0x2a282a, 0.5, 'plain'), ho = mat(0x4a3222), haut = mat(0x5c4430, 0.85, 'plain');
          for (const dx of [-4.2, 0, 4.2]) { for (const dz of [-5.7, 5.7]) s.box(m, 0.7, 2.5, 0.6, px + dx, base + 1.25, pz + dz); let a = null; for (let i = 0; i <= 12; i++) { const w = Math.PI * i / 12, q = [Math.cos(w) * 5.7, 2.4 + Math.sin(w) * 1.6]; if (a) s.box(m, 0.62, 0.42, Math.hypot(q[0] - a[0], q[1] - a[1]) + 0.1, px + dx, base + (q[1] + a[1]) / 2, pz + (q[0] + a[0]) / 2, 0, -Math.atan2(q[1] - a[1], q[0] - a[0])); a = q; } }
          // Kanalstollen (3 m breit) hinter Eisengitter in der Ostwand
          const w = mat(0x0c100d, 0.12, 'plain'); s.box(w, 9, 0.1, 3, px + 13, base - 0.45, pz); s.box(m, 9, 0.5, 4, px + 13, base - 0.95, pz); for (const e of [-1, 1]) s.box(m, 9, 4, 0.5, px + 13, base + 1.1, pz + e * 1.75); s.box(m, 9, 0.4, 4, px + 13, base + 2.95, pz); s.box(m, 0.4, 4, 4, px + 17.5, base + 1.1, pz); s.box(m, 0.5, 0.35, 3, px + 8.25, base - 0.15, pz);
          for (let i = 0; i < 11; i++) s.box(ei, 0.05, 2.85, 0.05, px + 8.15, base + 1.4, pz - 1.4 + i * 0.28); for (const h of [0.5, 1.5, 2.5]) s.box(ei, 0.07, 0.07, 3, px + 8.15, base + h, pz);
          // Treppe hinauf im Suedwesten
          for (let i = 0; i < 9; i++) s.box(m, 0.36, 0.22 * (i + 1), 1.6, px - 5.0 - i * 0.34, base + 0.11 * (i + 1), pz + 5.1);
          // Spannrahmen mit Haeuten an der Nordwand
          for (const dx of [-6.2, -2.1, 2.1]) { for (const e of [-0.8, 0.8]) s.box(ho, 0.09, 2.1, 0.09, px + dx + e, base + 1.05, pz - 5.55, 0, -0.1); for (const h of [0.35, 1.95]) s.box(ho, 1.7, 0.09, 0.09, px + dx, base + h, pz - 5.5 - (h - 1) * 0.1, 0, -0.1); s.box(haut, 1.25, 1.35, 0.025, px + dx, base + 1.15, pz - 5.55, 0, -0.1); s.box(haut, 0.8, 1.55, 0.024, px + dx, base + 1.15, pz - 5.55, 0, -0.1); }
          // Stange mit Haken und Ketten ueber der Werkbank, Rinne im Boden, Werkzeug
          s.box(ei, 3.4, 0.06, 0.06, px + 3, base + 2.7, pz - 2); for (let i = 0; i < 6; i++) { const q = px + 1.6 + i * 0.56; s.box(ei, 0.02, 0.5 + (i % 3) * 0.15, 0.02, q, base + 2.45 - (i % 3) * 0.07, pz - 2); s.box(ei, 0.09, 0.025, 0.025, q + 0.03, base + 2.2 - (i % 3) * 0.14, pz - 2); s.box(ei, 0.025, 0.09, 0.025, q + 0.07, base + 2.24 - (i % 3) * 0.14, pz - 2); }
          for (const e of [-1.5, 1.5]) s.box(ei, 0.03, 1.4, 0.03, px + 3 + e, base + 3.4, pz - 2); s.box(ei, 12, 0.02, 0.22, px + 2, base + 0.005, pz); for (let i = 0; i < 5; i++) { s.box(ei, 0.05, 0.012, 0.3, px + 2 + i * 0.4, base + 0.915, pz - 2.1, 0.3 - i * 0.2); s.box(ho, 0.045, 0.03, 0.14, px + 2 + i * 0.4, base + 0.92, pz - 1.9, 0.3 - i * 0.2); } });
        this.addBox(ug, x + 3, y + 2, 3, 1.2, 0.1, 0x5a3a2a, { base: base + 0.8, solid: false }); for (const e of [-1.35, 1.35]) this.addBox(ug, x + 3 + e, y + 2, 0.16, 1, 0.8, 0x4a3020, { base, solid: false }); halt(3, 2, 3, 1.2, 0.9); halt(-6.6, -5.1, 2.9, 1.7, 2);
        for (const [dx, dy, k] of [[7.3, 5.3, 1], [6.5, 5.4, 0.9], [7.3, 4.4, 0.95], [-7.4, 3.2, 1]]) { st('fass', dx, dy, dx * 3, k); halt(dx, dy, 0.7, 0.7, 0.9); }
        st('regal', -7.55, 0.6, Math.PI / 2); halt(-7.6, 0.6, 0.6, 1.4, 2); st('regal', 4.6, 5.65, 0); halt(4.6, 5.65, 1.4, 0.6, 2); st('kiste', 6.9, -5.2, 0.2); halt(6.9, -5.2, 0.8, 0.5, 0.4); st('kiste', 5.9, -5.35, -0.15); st('eimer', 1.2, 3.1); st('eimer', 4.9, 1.1, 1); st('hocker', 3.2, 0.8); st('tisch', -7.2, -1.8, Math.PI / 2); halt(-7.2, -1.8, 0.9, 1.4, 0.8); st('laterne', -7.2, -1.8, 0.5, 0.8, 0.8); st('laterne', 4.2, 2.2, 2, 0.8, 0.9);
        st('feuerstelle', -1.2, 4.2, 0, 0.8); halt(-1.2, 4.2, 1.1, 1.1, 0.5); for (const [e, f, q] of [[0, 0, 0.8], [0.14, 0.1, 0.55], [-0.13, 0.05, 0.5]]) this.flammen.push([x - 1.2 + e, base + 0.05, y + 4.2 + f, q, false]);
        this.lampe(x - 1.2, y + 4, base + 1.1, 0xff7a30, 2, 13); this.lampe(x + 4.2, y + 2.2, base + 1.5, 0xffa050, 1.4, 10); this.lampe(x - 7, y - 1.8, base + 1.4, 0xffa050, 1.2, 9); this.lampe(x + 10, y, base + 1.6, 0x7a9a80, 0.7, 9);
        this.interactables.push({ id: 'schinder_stairs', kind: 'stairs', x: x - 6, y: y - 4, h: base + 0.6, label: 'Treppe hinauf (Kanaleingang)', data: { to: 'sewer' } });
        break;
      }
      default: if (!this.layout(g, l)) this.genericLocation(g, l);
    }
  }

  // ---------------------------------------------------------------- Ortsaufbau nach world.json-"layout" (Greybox, generische Bauformen)
  compound(g, x, y, w, d, h, color, gate = 6) {
    this.wallWithGap(g, x, y - d / 2, w, 2, h, color, true, gate);
    this.wallWithGap(g, x, y + d / 2, w, 2, h, color, true, 0);
    this.wallWithGap(g, x - w / 2, y, d, 2, h, color, false, 0);
    this.wallWithGap(g, x + w / 2, y, d, 2, h, color, false, 0);
    if (this.ort !== 'castle') for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.form(g, x + sx * w / 2, y + sy * d / 2, 6, 6, h + 4, (z) => turm(z, mat(color), 6, h + 4, STIL[this.ort] || {}));
  }
  /** Bauform aus bau.js an einem Ort aufstellen, mit Kollisionskoerper w x d x h (h = 0: ohne) */
  form(g, x, y, w, d, h, bau, um = false) { const g0 = this.T.height(x, y); this.satz(g, x, y, (s, px, pz) => { const z = new Satz(); bau(z); if (um) { const k = new THREE.Matrix4().makeRotationY(Math.PI); for (const [, l] of z.m) for (const e of l) e[1].premultiply(k); } s.uebernehme(z, px, g0, pz); }); if (h) this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - d / 2, maxY: y + d / 2, bottom: g0, top: g0 + h }); }
  felsblock(g, x, y, w, d, h, i) { this.form(g, x, y, w, d, h, (z) => fels(z, w, d, h, i)); }
  ruine(g, x, y, w, d, h, color, i) { this.form(g, x, y, w, d, h, (z) => ruinenwand(z, mat(color), w, d, h, i * 37 + 5)); }
  stand(g, x, y, w, d, i) { const g0 = this.T.height(x, y); this.satz(g, x, y, (s, px, pz) => { const z = new Satz(); marktstand(z, w, d, 2.2, 0, i); s.uebernehme(z, px, g0, pz); }); this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - d / 2, maxY: y + d / 2, bottom: g0, top: g0 + 2.4 }); this.einrichtung.stell(i % 2 ? 'fass' : 'kiste', x + w / 2 + 0.6, g0, -(y - d / 2 + 0.5), i, 1); this.einrichtung.stell(i % 3 ? 'kiste' : 'eimer', x - w / 2 - 0.6, g0, -(y + 0.4), i * 2, 1.1); }
  tower(g, x, y, r, h, color, roof = 0x3a2a24) {
    const g0 = this.T.height(x, y);
    this.satz(g, x, y, (s, px, pz) => { const z = new Satz(), n = r > 3 ? 20 : 10, m = mat(color), kegel = (r1, r2, hh, mt, yy) => { const c = new THREE.CylinderGeometry(r1, r2, hh, n, 1, true), uv = c.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r2 * 6.283 / 3, uv.getY(i) * hh / 3); z.add(c, mt, 0, yy, 0); };
      kegel(r, r * 1.08, h + 1.2, m, h / 2 - 0.6); kegel(0.02, r * 1.28, r * 1.7, mat(roof, 0.92, 'roof'), h + r * 0.85); kegel(r * 1.28, r, 0.25, mat(0x3a2a1c), h - 0.1);
      if (r > 1.8) { kegel(r * 1.12, r * 1.12, 0.35, m, h * 0.5); kegel(r * 1.16, r * 1.02, 0.5, m, h - 0.45); for (let i = 0, k = Math.floor(h / 5); i < k * 2; i++) { const a = i * 2.2, yy = 3 + Math.floor(i / 2) * 5, rr = r * (1.08 - 0.08 * yy / h) + 0.02; z.box(FENSTER, 0.4, 1.3, 0.12, Math.sin(a) * rr, yy, Math.cos(a) * rr, a); z.box(mat(0x4a4642), 0.7, 0.18, 0.3, Math.sin(a) * rr, yy - 0.75, Math.cos(a) * rr, a); } }
      s.uebernehme(z, px, g0, pz); });
    this.colliders.push({ minX: x - r, maxX: x + r, minY: y - r, maxY: y + r, bottom: g0, top: g0 + h });
  }
  /** Moortuempel: dunkles, ruhiges Wasser mit ausgefranstem, schlammigem Rand, am Ufer Riedgras */
  tuempel(g, x, y, r, i) {
    this.satz(g, x, y, (s, px, pz) => s.add(new THREE.CircleGeometry(r, 36), tuempelMat(), px, this.T.height(x, y) + 0.06, pz, -Math.PI / 2)); let z = 91 + i * 137; const R = () => ((z = (z * 16807) % 2147483647) / 2147483647), n = 26, o = new THREE.Object3D(), im = new THREE.InstancedMesh(krautKarten(2, 0.9, 1.35), krautMaterial(), n), F = new THREE.Color();
    for (let k = 0; k < n; k++) { const a = Math.floor(k / 4) * 0.97 + R() * 0.5, d = r * (0.72 + R() * 0.3), qx = x + Math.cos(a) * d, qy = y + Math.sin(a) * d, m = this.grasOrt && !this.grasOrt(qx, qy) ? 0 : 0.7 + R() * 0.6; o.position.set(qx - g.userData.x, this.T.height(qx, qy), g.userData.y - qy); o.rotation.set(0, R() * 6.28, 0); o.scale.setScalar(m); o.updateMatrix(); im.setMatrixAt(k, o.matrix); im.setColorAt(k, F.setRGB(0.46 + R() * 0.14, 0.52, 0.42)); }
    im.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x - g.userData.x, this.T.height(x, y), g.userData.y - y), r + 2); im.receiveShadow = true; g.add(im);
  }
  disc(g, x, y, r, color, lift = 0.05) {
    this.satz(g, x, y, (s, px, pz) => s.add(new THREE.CircleGeometry(r, 28), mat(color, 0.28, 'plain'), px, this.T.height(x, y) + lift, pz, -Math.PI / 2));
  }
  /** Festgetretener Sandplatz, folgt dem Gelaende */
  sandplatz(g, x, y, r) {
    this.satz(g, x, y, (s, px, pz) => { const c = new THREE.RingGeometry(0.01, r, 48, 14), p = c.attributes.position, uv = c.attributes.uv; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i); p.setXYZ(i, X, this.T.height(x + X, y + Y) + 0.05, -Y); uv.setXY(i, X / 3, Y / 3); } c.computeVertexNormals(); s.add(c, pbr('schlamm', 0x8a7a60), px, 0, pz); });
  }
  tent(g, x, y, r, color) {
    this.satz(g, x, y, (s, px, pz) => { const z = new Satz(); zelt(z, r, color); s.uebernehme(z, px, this.T.height(x, y), pz); });
    this.colliders.push({ minX: x - r * 0.7, maxX: x + r * 0.7, minY: y - r * 0.7, maxY: y + r * 0.7, bottom: this.T.height(x, y), top: this.T.height(x, y) + r * 1.6 });
  }
  trees(g, x, y, n, spread, seed = 1) {
    for (let i = 0; i < n; i++) {
      const a = (i * 2.399 + seed) % 6.283, r = spread * (0.3 + ((i * 7919 + seed * 13) % 100) / 140);
      const tx = x + Math.sin(a) * r, ty = y + Math.cos(a) * r; if (this.colliders.some((c) => tx > c.minX - 2.5 && tx < c.maxX + 2.5 && ty > c.minY - 2.5 && ty < c.maxY + 2.5)) continue;
      this.baeume.push([tx, ty, 0.6 + (i % 4) * 0.14, i, i % 5 === 1 || this.ort === 'marsh' ? 1 : 0]);
    }
  }
  layout(g, l) {
    const x = l.x_m, y = l.y_m, stone = 0x6a645c, dark = 0x4a4642;
    switch (l.id) {
      case 'harbor': { // Kaimauer, Gueterlager
        this.addBox(g, x, y + 30, 90, 4, 1, 0x5a5650);
        const k = this.T.kai, kz = l.z_m + 0.12, platte = 0x5a5650;
        this.addBox(g, x + 57.2, y, 11.6, 128, kz + 6, platte, { base: -6, solid: false, role: 'pflaster' }); this.addBox(g, x + 62.7, y, 1, 128.4, kz + 6.04, 0x6a655c, { base: -6, solid: false }); // Kaimauer mit Randsteinen
        for (const e of [-1, 1]) this.addBox(g, x + 57.2, y + e * 64, 11.6, 0.9, kz + 6.04, 0x6a655c, { base: -6, solid: false });
        for (let i = 0; i < 12; i++) { const py = y - 58 + i * 10.6; if ([-35, 5].some((d) => Math.abs(py - y - d) < 3)) continue; this.form(g, x + 62.3, py, 0.5, 0.5, 0.8, (z) => { z.add(new THREE.CylinderGeometry(0.17, 0.2, 0.75, 10), EISEN, 0, 0.37, 0); z.add(new THREE.CylinderGeometry(0.25, 0.22, 0.12, 10), EISEN, 0, 0.78, 0); }); }
        for (const d of [-35, 5]) this.satz(g, x, y + d, (s, px, pz) => { const di = mat(0x5a4a38, 0.92, 'dielen'), pf = mat(0x3a2a1e), n = Math.atan2(kz - 2.4, 6);
          s.box(di, Math.hypot(6, kz - 2.4) + 0.1, 0.16, 3.8, px + 66, (kz + 2.4) / 2 - 0.08, pz, 0, 0, -n); s.box(di, 28, 0.16, 3.8, px + 83, 2.32, pz); for (const e of [-1, 1]) { s.box(pf, 28, 0.3, 0.24, px + 83, 2.1, pz + e * 1.6); for (let i = 0; i < 7; i++) s.box(pf, 0.32, i % 2 ? 7.2 : 8.2, 0.32, px + 69.5 + i * 4.5, i % 2 ? -1.3 : -0.9, pz + e * 1.98); } });
        [[78, -28, 0.03], [80, 12, 3.1], [84, -43, 0.05]].forEach(([dx, dy, yaw]) => this.satz(g, x + dx, y + dy, (s, px, pz) => { const z = new Satz(), t = new Satz(); schiff(z); const m = new THREE.Matrix4().makeRotationY(yaw); for (const [mt, l] of z.m) for (const [geo, a] of l) t.roh(geo, mt, a.premultiply(m)); s.uebernehme(t, px, 0.35, pz); }));
        for (let i = 0; i < 3; i++) this.house(g, x - 30 + i * 30, y - 20, 20, 12, 1, 0x7a6a55, { door: 'n' }); // Tore zum Platz, Ortsmitte bleibt frei
        for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) this.einrichtung.stell(['fass', 'kiste', 'fass'][(i + k) % 3], x - 35 + i * 10 + k * 0.85, this.T.height(x, y + 20), -(y + 20 + (k % 2) * 0.7), i + k, 1.1);
        return true;
      }
      case 'conclave': { // Kassenhalle, Tresor, kontrollierter Hof
        this.compound(g, x, y, 80, 60, 8, 0x7a746a);
        this.house(g, x, y + 12, 36, 20, 3, 0x747066, { door: 's', roofColor: 0x2a2a3a });
        this.form(g, x + 28, y + 18, 10, 10, 6, (z) => { zelle(z, 10, 10, 6, mat(dark)); for (const q of [true, false]) zinnen(z, mat(dark), 10, 10, 6, q); });
        return true;
      }
      case 'castle': { // Turm, innerer Hof, Audienz, Kaserne
        this.compound(g, x, y, 140, 140, 14, 0x7a746c, 8);
        this.house(g, x - 35, y - 25, 30, 14, 2, 0x6a645c, { door: 'e' });
        this.house(g, x + 30, y + 30, 26, 18, 2, 0x706c66, { door: 's', roofColor: 0x5a1a14 });
        for (const [dx, dy] of [[-70, -70], [70, -70], [-70, 70], [70, 70]]) this.tower(g, x + dx, y + dy, 6, 22, 0x7a746c, 0x3a2a30);
        return true;
      }
      case 'order': { // Halle, Behandlungsraum, Katakombenzugang
        this.house(g, x, y + 10, 22, 44, 4, 0x746e62, { door: 's', roofColor: 0x3a3a44, kirche: true });
        this.tower(g, x, y + 36, 5, 26, 0x746e62, 0x3a3a44);
        this.house(g, x + 24, y, 14, 12, 1, 0x9a9282, { door: 'w' });
        this.addBox(g, x - 20, y - 12, 5, 5, 1.2, dark, { solid: false });
        return true;
      }
      case 'court': { this.compound(g, x, y, 90, 70, 9, 0x5a5a5a); this.house(g, x, y + 10, 34, 24, 3, 0x6a6a6a, { door: 's', roofColor: 0x2a2a2a }); for (let i = 0; i < 4; i++) this.form(g, x + 25 + i * 4.5, y - 20, 4, 6, 3, (z) => zelle(z, 4, 6, 3, mat(0x3a3a3a))); return true; }
      case 'guard': { this.compound(g, x, y, 80, 60, 8, 0x5a5a62); this.house(g, x - 20, y + 15, 26, 14, 2, 0x6a6a72, { door: 's' }); this.house(g, x + 22, y + 15, 22, 14, 2, 0x6a6a72, { door: 's' }); for (let i = 0; i < 5; i++) this.addBox(g, x - 15 + i * 7, y - 10, 0.4, 0.4, 1.8, 0x5a4020, { solid: false }); return true; }
      case 'arkaneum': { this.compound(g, x, y, 80, 70, 8, 0x6a6474, 7); this.tower(g, x - 15, y + 15, 8, 44, 0x7a7484, 0x2a2a4a); this.house(g, x + 18, y + 10, 26, 20, 2, 0x7a7484, { door: 's', roofColor: 0x2a2a4a }); return true; }
      case 'aetherdom': { // Oeffentliche Halle, Arena
        this.sandplatz(g, x, y - 5, 23.4);
        for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; if (i === 15) continue; this.addBox(g, x + Math.sin(a) * 24, y - 5 + Math.cos(a) * 24, 7.5, 2, 2.2 + (i % 2), 0xb8b0a0, { yaw: -a }); }
        this.house(g, x, y + 34, 34, 16, 3, 0x75736a, { door: 's', roofColor: 0x5a6a8a, kirche: true });
        return true;
      }
      case 'shadow': { // Ruinenhof, versteckte Kammern, Blutbecken
        for (let i = 0; i < 9; i++) this.ruine(g, x - 24 + (i % 3) * 22, y - 20 + Math.floor(i / 3) * 18, 6 + (i % 3), 1.4, 1.5 + (i % 4) * 1.4, 0x3a3634, i);
        this.disc(g, x, y + 4, 5.5, 0x0b0101, 0.08); this.disc(g, x, y + 4, 6.4, 0x0b0a09, 0.04);
        this.house(g, x + 20, y + 18, 12, 10, 1, 0x3a3634, { door: 'w', roofColor: 0x1a1414 });
        return true;
      }
      case 'library': { this.house(g, x, y, 28, 18, 2, 0x5a524a, { door: 's', roofColor: 0x2a2420 }); for (let i = 0; i < 6; i++) this.addBox(g, x - 10 + i * 4, y + 4, 0.6, 3, 2.6, 0x4a3420); for (let i = 0; i < 5; i++) this.ruine(g, x - 30 + i * 12, y - 16, 5, 1.2, 1 + (i % 3), 0x4a4440, i); return true; }
      case 'machine': { this.compound(g, x, y, 90, 70, 9, 0x5a5650, 10); this.house(g, x, y + 12, 44, 24, 3, 0x6a645c, { door: 's', roofColor: 0x3a3a3a }); for (let i = 0; i < 4; i++) this.form(g, x - 30 + i * 8, y - 18, 5, 5, 3, (z) => kessel(z, i), true); return true; }
      case 'graf': { this.compound(g, x, y, 100, 80, 9, 0x5a4a40, 7); this.house(g, x, y + 18, 40, 20, 3, 0x6a5a4a, { door: 's', roofColor: 0x3a1a14 }); this.house(g, x - 32, y - 18, 18, 12, 1, 0x6a5040, { door: 'e' }); return true; }
      case 'barbaren': { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; this.tent(g, x + Math.sin(a) * 28, y + Math.cos(a) * 28, 3.5, 0x6a5038); } this.feuer(x, y); this.trees(g, x, y, 14, 70, 3); return true; }
      case 'durnach': { this.compound(g, x, y, 90, 70, 6, 0xa89070, 10); for (let i = 0; i < 8; i++) this.stand(g, x - 28 + (i % 4) * 18, y - 8 + Math.floor(i / 4) * 16, 6, 4, i + 2); this.house(g, x, y + 24, 40, 14, 2, 0xb09a78, { door: 's', roofColor: 0x7a5a30 }); return true; }
      case 'forge': { this.compound(g, x, y, 80, 60, 10, 0x4a4440, 12); this.house(g, x, y + 10, 36, 26, 3, 0x5a524a, { door: 's', roofColor: 0x2a2420 }); this.tower(g, x + 12, y + 18, 2.5, 22, 0x3a3430, 0x1a1414); for (let i = 0; i < 6; i++) { const fx = x - 30 + i * 5, fy = y - 20; if (i % 2) this.form(g, fx, fy, 1.6, 1.6, 0, (z) => amboss(z)); else { this.form(g, fx, fy, 3, 2.4, 0, (z) => esse(z), true); this.flammen.push([fx, this.T.height(fx, fy) + 1.0, fy - 0.1, 0.6, false]); this.lampe(fx, fy, this.T.height(fx, fy) + 1.8, 0xff6a20, 1.6, 14); } } return true; }
      case 'crypt': { // Abgelegene Anlage; Werkstatt im Innern (Teilzone "workshop" <= 15 m)
        this.compound(g, x, y, 70, 60, 5, 0x4a4842, 6);
        this.house(g, x, y + 2, 26, 20, 2, 0x3e3c38, { door: 's', roofColor: 0x1e1c1a });
        for (let i = 0; i < 10; i++) this.form(g, x - 28 + (i % 5) * 12, y - 22 + Math.floor(i / 5) * 6, 1, 1, 0, (z) => grabstein(z, i));
        this.addBox(g, x - 4, y + 8, 3, 1.4, 1, 0x4a2a1a, { solid: false });
        this.lampe(x, y + 2, this.T.height(x, y) + 3, 0x7aff9a, 0.8, 18);
        return true;
      }
      case 'ruin_court': { for (let i = 0; i < 12; i++) this.ruine(g, x - 26 + (i % 4) * 17, y - 18 + Math.floor(i / 4) * 16, 5 + (i % 3) * 2, 1.2, 1 + (i % 4) * 1.6, 0x5a5550, i); this.facade(g, x + 22, y + 20, 10, 8, 2, 0x4a4642); return true; }
      case 'village_w': case 'village_n': case 'village_s': case 'village_e': {
        for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 18 + (i % 5) * 8, hx = x + Math.sin(a) * r, hy = y + Math.cos(a) * r; if (i % 2 === 0) this.house(g, hx, hy, 8, 7, 1, 0x8a7a62, { door: 's' }); else this.facade(g, hx, hy, 7, 6, 1, 0x7a6a55); }
        this.tower(g, x, y, 1.2, 1.1, 0x5a5650, 0x4a3420); // Brunnen
        this.trees(g, x, y, 10, 90, l.id.length); this.dorffelder(g, l, x, y);
        return true;
      }
      case 'wood': case 'marsh': case 'north_pass': case 'south_hills': {
        this.trees(g, x, y, l.id === 'wood' ? 170 : l.id === 'marsh' ? 18 : 10, l.id === 'wood' ? 210 : 80, l.id.length);
        if (l.id === 'marsh') for (let i = 0; i < 6; i++) this.tuempel(g, x - 30 + i * 12, y + ((i * 17) % 30) - 15, 4.6 + (i % 3), i);
        if (l.id !== 'wood' && l.id !== 'marsh') for (let i = 0; i < 8; i++) this.felsblock(g, x - 30 + i * 9, y + ((i * 13) % 20) - 10, 3 + (i % 3), 3, 1.5 + (i % 3), i);
        return true;
      }
      default: return false;
    }
  }

  genericLocation(g, l) {
    const x = l.x_m, y = l.y_m, t = l.type;
    if (t === 'hq') {
      this.wallWithGap(g, x, y - 40, 90, 2, 8, 0x6a645c, true, 6);
      this.wallWithGap(g, x, y + 40, 90, 2, 8, 0x6a645c, true, 0);
      this.wallWithGap(g, x - 45, y, 80, 2, 8, 0x6a645c, false, 0);
      this.wallWithGap(g, x + 45, y, 80, 2, 8, 0x6a645c, false, 0);
      this.house(g, x, y + 15, 40, 24, 3, 0x726a60, { door: 's' });
    } else if (t === 'village') {
      for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 20 + (i % 5) * 9; if (i % 3 === 0) this.house(g, x + Math.sin(a) * r, y + Math.cos(a) * r, 8, 7, 1, 0x7a6a55, { door: 's' }); else this.facade(g, x + Math.sin(a) * r, y + Math.cos(a) * r, 7, 6, 1, 0x726252); }
    } else if (t === 'gate') {
      this.wallWithGap(g, x, y, 60, 3, 9, 0x6b655c, false, 5);
    } else if (t === 'ruin') {
      for (let i = 0; i < 7; i++) this.addBox(g, x - 20 + i * 7, y + ((i * 13) % 17) - 8, 6, 1.2, 1 + (i % 3) * 1.5, 0x5a5550);
    } else if (t === 'wild' || t === 'farm') {
      this.trees(g, x, y, 12, 60, l.id.length);
    } else if (t === 'entrance' || t === 'interior') {
      this.addBox(g, x, y, 6, 6, 3, 0x3a3634);
    } else if (t === 'market') {
      for (let i = 0; i < 6; i++) this.stand(g, x - 20 + i * 8, y, 4, 3, i);
    }
    if (l.id === 'castle') { this.addBox(g, x, y, 30, 30, 40, 0x7a746c); }
  }

  // Sichtbarkeit nach Entfernung (Streaming-Ersatz)
  updateVisibility(px, py) {
    for (const g of this.groups) g.group.visible = Math.hypot(g.x - px, g.y - py) < (this.sichtweite || 1200) * (g.fern || 1);
    this.boden.update(px, py); this.stadt.update(px, py, this.sichtweite || 1200); this.einrichtung.sicht(px, -py);
    this.raum = null; for (const r of this.raeume) if (px > r.minX && px < r.maxX && py > r.minY && py < r.maxY) { this.raum = r; break; }
    const h = this.stadt.wohnungen.update(px, py); if (h) this.raum = h.raum || (h.raum = { minX: h.x - h.w / 2, maxX: h.x + h.w / 2, minY: h.y - h.d / 2, maxY: h.y + h.d / 2, haus: h });
  }

  // Strahl-Hindernistest (Sichtlinie, Kamera, Geschosse) gegen Gebaeude-Quader
  // Raster 32 m fuer Kollision und Sicht: nur Quader in der Naehe pruefen
  cells(x0, x1, y0, y1) {
    if (this._gridN !== this.colliders.length) {
      // Koerper kommen nur hinzu: nur die neuen einsortieren
      const von = this._grid && this._gridN < this.colliders.length ? this._gridN : 0; if (!von) this._grid = new Map(); this._gridN = this.colliders.length;
      for (let z = von; z < this.colliders.length; z++) { const c = this.colliders[z]; for (let i = Math.floor(c.minX / 32); i <= Math.floor(c.maxX / 32); i++) for (let j = Math.floor(c.minY / 32); j <= Math.floor(c.maxY / 32); j++) { const k = i * 4096 + j; if (!this._grid.has(k)) this._grid.set(k, []); this._grid.get(k).push(c); } }
    }
    const out = [];
    for (let i = Math.floor(x0 / 32); i <= Math.floor(x1 / 32); i++) for (let j = Math.floor(y0 / 32); j <= Math.floor(y1 / 32); j++) { const g = this._grid.get(i * 4096 + j); if (g) for (const c of g) out.push(c); }
    if (this.stadt && this.stadt.wohnungen) for (const A of this.stadt.wohnungen.aktiv.values()) for (const c of A.koerper) if (!c.aus && c.maxX >= x0 && c.minX <= x1 && c.maxY >= y0 && c.minY <= y1) out.push(c);
    return out;
  }
  segmentBlocked(ax, ay, ah, bx, by, bh) {
    for (const c of this.cells(Math.min(ax, bx), Math.max(ax, bx), Math.min(ay, by), Math.max(ay, by))) {
      if (c.nurAndere || c.rampe) continue; let t0 = 0, t1 = 1;
      const d = [bx - ax, by - ay, bh - ah], o = [ax, ay, ah], mn = [c.minX, c.minY, c.bottom], mx = [c.maxX, c.maxY, c.top];
      if (c.ob) { const b = c.ob, ex = ax - b.x, ez = -(ay - b.y), vx = d[0], vz = -d[1]; o[0] = ex * b.c - ez * b.q; o[1] = ex * b.q + ez * b.c; d[0] = vx * b.c - vz * b.q; d[1] = vx * b.q + vz * b.c; mn[0] = -b.w; mx[0] = b.w; mn[1] = -b.d; mx[1] = b.d; }
      let hit = true;
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) < 1e-9) { if (o[k] < mn[k] || o[k] > mx[k]) { hit = false; break; } continue; }
        let ta = (mn[k] - o[k]) / d[k], tb = (mx[k] - o[k]) / d[k];
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) { hit = false; break; }
      }
      if (hit && t1 > 0.001 && t0 < 0.999) return true;
    }
    return false;
  }

  // Kreis gegen Quader schieben (Bewegung)
  /** andere: Personen und Tiere; sie betreten ein Buergerhaus nur, wenn der Spieler darin ist und die Tuer offen steht */
  collide(pos, radius, feet, andere = false) {
    const drin = this.raum && this.raum.haus;
    for (const c of this.cells(pos.x - radius, pos.x + radius, pos.y - radius, pos.y + radius)) {
      if (pos.x <= c.minX - radius || pos.x >= c.maxX + radius || pos.y <= c.minY - radius || pos.y >= c.maxY + radius) continue;
      if (feet + 0.4 < c.bottom || feet > c.top - 0.2 || c.rampe || (c.tritt && c.top - feet < 0.6)) continue;
      if (c.nurAndere && (!andere || c.haus === drin || c.haus === andere)) continue;
      if (c.ob) {
        const b = c.ob, dx = pos.x - b.x, dz = -(pos.y - b.y), W = b.w + radius, D = b.d + radius; let u = dx * b.c - dz * b.q, v = dx * b.q + dz * b.c; if (Math.abs(u) >= W || Math.abs(v) >= D) continue;
        if (W - Math.abs(u) < D - Math.abs(v)) u = u < 0 ? -W : W; else v = v < 0 ? -D : D; pos.x = b.x + u * b.c + v * b.q; pos.y = b.y - (-u * b.q + v * b.c); continue;
      }
      if (pos.x > c.minX - radius && pos.x < c.maxX + radius && pos.y > c.minY - radius && pos.y < c.maxY + radius) {
        const px = Math.min(pos.x - (c.minX - radius), (c.maxX + radius) - pos.x);
        const py = Math.min(pos.y - (c.minY - radius), (c.maxY + radius) - pos.y);
        if (px < py) pos.x = pos.x - (c.minX - radius) < (c.maxX + radius) - pos.x ? c.minX - radius : c.maxX + radius;
        else pos.y = pos.y - (c.minY - radius) < (c.maxY + radius) - pos.y ? c.minY - radius : c.maxY + radius;
      }
    }
  }
  /** Standhoehe an einem Ort: Gelaende, Hausboden, Treppe oder Obergeschoss, soweit von der Fusshoehe z erreichbar */
  stand(x, y, z) {
    let h = this.T.height(x, y); for (const c of this.cells(x, x, y, y)) { if ((!c.tritt && !c.rampe) || x < c.minX || x > c.maxX || y < c.minY || y > c.maxY) continue; const t = trittHoehe(c, x, y); if (t !== null && t > h && t <= z + 0.6) h = t; } return h;
  }
  /** Fusshoehe eines Kaempfers */
  fuss(f) { return this.spieler && f === this.spieler.f ? this.spieler.z : f.hz !== undefined ? f.hz : this.T.height(f.x, f.y); }
}
function D_loc(D, id) { const l = D.locationById.get(id); return { x: l.x_m, y: l.y_m }; }
