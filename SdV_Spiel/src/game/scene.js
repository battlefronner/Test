// 3D-Greybox der Insel (01_WELTKARTE). Koordinaten: Welt (x Ost, y Nord, Meter) -> three (x, hoehe, -y).
// Detaillierte Blockouts fuer die Startregion (Westweg bis Unterstadt) nach den Massen der Spezifikation,
// vereinfachte Blockouts fuer alle uebrigen 40 Orte. Alles Platzhaltergeometrie (Greybox), keine finalen Assets.
const THREE = window.THREE;
import { TEX, makeTextures, texFor, worldUV } from './look.js';
export const toV = (x, y, h) => new THREE.Vector3(x, h, -y);

export class Terrain {
  constructor(D) {
    this.D = D;
    this.coast = D.world.coast_polygon;
    this.pts = D.locations.filter((l) => l.type !== 'interior').map((l) => [l.x_m, l.y_m, l.z_m]);
    this.cache = new Map();
  }
  inside(x, y) {
    let c = false;
    const p = this.coast;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    }
    return c;
  }
  // Inverse-Distanz-Gewichtung der Ortshoehen (sanftes Gelaende), ausserhalb der Kueste unter Wasser
  height(x, y) {
    const k = Math.round(x / 4) + ':' + Math.round(y / 4);
    if (this.cache.has(k)) return this.cache.get(k);
    let num = 0, den = 0;
    for (const [px, py, pz] of this.pts) {
      const d2 = (px - x) ** 2 + (py - y) ** 2 + 400 ** 2;
      const w = 1 / (d2 * d2);
      num += w * pz; den += w;
    }
    let h = num / den;
    if (!this.inside(x, y)) h = Math.min(h, -4);
    if (this.cache.size > 200000) this.cache.clear();
    this.cache.set(k, h);
    return h;
  }
}

const mats = {};
export function mat(color, rough = 0.92, role = null) {
  if (!TEX.stone) makeTextures();
  const map = role === 'plain' ? null : texFor(color, role);
  const key = color + ':' + rough + ':' + (role || '');
  if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02, map });
  return mats[key];
}

export class WorldScene {
  constructor(D, terrain, renderer) {
    this.D = D; this.T = terrain;
    this.scene = new THREE.Scene();
    this.colliders = [];      // {minX,maxX,minY,maxY,top,bottom} in Weltkoordinaten
    this.groups = [];          // {group, x, y, r}
    this.interactables = [];   // {id, kind, x, y, h, label, data}
    this.stations = [];        // Q02-Stationen im Miliz-HQ
    this.fixtures = {};
    this.build();
  }

  addBox(group, x, y, w, d, h, color, { base = null, solid = true, yaw = 0, role = null } = {}) {
    const g0 = base ?? this.T.height(x, y);
    const geo = new THREE.BoxGeometry(w, h, d); worldUV(geo, w, h, d);
    const m = new THREE.Mesh(geo, mat(color, 0.92, role));
    m.position.copy(toV(x, y, g0 + h / 2));
    m.rotation.y = yaw;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    if (solid) this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - d / 2, maxY: y + d / 2, bottom: g0, top: g0 + h });
    return m;
  }
  // Wand mit Durchgang: entlang x (horizontal=true) oder y
  wallWithGap(group, x, y, len, thick, h, color, horizontal, gap = 0, gapAt = 0) {
    if (!gap) return this.addBox(group, x, y, horizontal ? len : thick, horizontal ? thick : len, h, color);
    const a = (len - gap) / 2 + gapAt, b = (len - gap) / 2 - gapAt;
    if (horizontal) {
      this.addBox(group, x - len / 2 + a / 2, y, a, thick, h, color);
      this.addBox(group, x + len / 2 - b / 2, y, b, thick, h, color);
    } else {
      this.addBox(group, x, y - len / 2 + a / 2, thick, a, h, color);
      this.addBox(group, x, y + len / 2 - b / 2, thick, b, h, color);
    }
  }
  roof(group, x, y, w, d, base, color) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2, 3, 4), mat(color, 0.92, 'roof'));
    m.position.copy(toV(x, y, base + 1.5));
    m.rotation.y = Math.PI / 4;
    m.scale.set(w / Math.hypot(w, d) * 1.42, 1, d / Math.hypot(w, d) * 1.42);
    m.castShadow = true;
    group.add(m);
  }
  // Gebaeude mit Tuer (Breite 1,3 m) auf einer Seite; innen begehbar
  house(group, x, y, w, d, floors, color, { door = 's', open = true, roofColor = 0x4a2a20 } = {}) {
    const h = floors * 3, t = 0.5, g0 = this.T.height(x, y);
    const dw = open ? 1.3 : 0;
    this.wallWithGap(group, x, y + d / 2, w, t, h, color, true, door === 'n' ? dw : 0);
    this.wallWithGap(group, x, y - d / 2, w, t, h, color, true, door === 's' ? dw : 0);
    this.wallWithGap(group, x + w / 2, y, d, t, h, color, false, door === 'e' ? dw : 0);
    this.wallWithGap(group, x - w / 2, y, d, t, h, color, false, door === 'w' ? dw : 0);
    this.roof(group, x, y, w + 0.6, d + 0.6, g0 + h, roofColor);
  }
  facade(group, x, y, w, d, floors, color) { // verschlossene Fassade (klar erkennbar nicht betretbar)
    const g0 = this.T.height(x, y);
    this.addBox(group, x, y, w, d, floors * 3, color, { base: g0 });
    this.roof(group, x, y, w + 0.6, d + 0.6, g0 + floors * 3, 0x3a2320);
  }
  group(x, y, r) { const g = new THREE.Group(); this.scene.add(g); this.groups.push({ group: g, x, y, r }); return g; }

  build() {
    const D = this.D, S = this.scene;
    if (!TEX.stone) makeTextures();
    S.background = new THREE.Color(0x6f675f);
    S.fog = new THREE.Fog(0x6f675f, 120, 900);
    this.hemi = new THREE.HemisphereLight(0x9a8c7c, 0x2a2018, 0.55); S.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffd7a8, 1.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
    S.add(this.sun); S.add(this.sun.target);
    // Wasser
    const water = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshStandardMaterial({ color: 0x23383e, roughness: 0.6 }));
    water.rotation.x = -Math.PI / 2; water.position.set(4000, 0, -4000); S.add(water);
    // Gelaende 8 x 8 km, 50-m-Raster mit Bezirksfarben
    const N = 160, size = 8000;
    const geo = new THREE.PlaneGeometry(size, size, N, N);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = [];
    const city = this.D.world.city_polygon;
    const inCity = (x, y) => { let c = false; for (let i = 0, j = city.length - 1; i < city.length; j = i++) if ((city[i][1] > y) !== (city[j][1] > y) && x < (city[j][0] - city[i][0]) * (y - city[i][1]) / (city[j][1] - city[i][1]) + city[i][0]) c = !c; return c; };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + size / 2, y = -pos.getZ(i) + size / 2;
      const h = this.T.height(x, y);
      pos.setXYZ(i, x, h, -y);
      const c = (!this.T.inside(x, y) ? [0.2, 0.25, 0.22] : inCity(x, y) ? [0.33, 0.31, 0.29] : y > 5600 ? [0.36, 0.38, 0.33] : y < 2000 ? [0.45, 0.4, 0.3] : [0.3, 0.36, 0.24]).map((v) => v * 0.6);
      col.push(...c);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    // Welt-UVs fuer Bodenmuster (1 Wiederholung je 6 m)
    const uvs = []; for (let i = 0; i < pos.count; i++) uvs.push(pos.getX(i) / 6, pos.getZ(i) / 6);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: TEX.ground }));
    ground.receiveShadow = true; S.add(ground);
    // Wege als Baender
    for (const e of D.edges) {
      const a = D.locationById.get(e.a), b = D.locationById.get(e.b);
      if (e.type === 'tunnel') continue; // Kanal: eigene Hoehenschicht
      const w = e.type === 'street' ? 8 : 4;
      const len = Math.hypot(b.x_m - a.x_m, b.y_m - a.y_m), steps = Math.max(2, Math.ceil(len / 25));
      const verts = [];
      const nx = -(b.y_m - a.y_m) / len, ny = (b.x_m - a.x_m) / len;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, x = a.x_m + (b.x_m - a.x_m) * t, y = a.y_m + (b.y_m - a.y_m) * t;
        for (const s of [-1, 1]) { const px = x + nx * w / 2 * s, py = y + ny * w / 2 * s; verts.push(px, this.T.height(px, py) + 0.06, -py); }
      }
      const idx = [];
      for (let i = 0; i < steps; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(idx); g.computeVertexNormals();
      const uv = []; for (let i = 0; i <= steps; i++) { uv.push(0, i * len / steps / w, 1, i * len / steps / w); }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const rm = e.type === 'street' ? (this._street = this._street || new THREE.MeshStandardMaterial({ color: 0x8a847c, roughness: 1, map: TEX.cobble })) : (this._path = this._path || new THREE.MeshStandardMaterial({ color: 0x7a6a54, roughness: 1, map: TEX.ground }));
      const m = new THREE.Mesh(g, rm); m.receiveShadow = true; S.add(m);
    }
    for (const l of D.locations) this.buildLocation(l);
    this.cityWall(); this.wilderness();
    // Kuppel der Koenigsburg (nur innerer Ring, Radius 95 m)
    const dome = D.world.royal_dome;
    const dm = new THREE.Mesh(new THREE.SphereGeometry(dome.radius_m, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.12, depthWrite: false }));
    dm.position.copy(toV(dome.center[0], dome.center[1], dome.base_z_m)); dm.scale.y = (dome.peak_z_m - dome.base_z_m) / dome.radius_m; S.add(dm);
  }

  // Instanzen in 500-m-Bloecke teilen, damit Kamera und Schattenlicht ganze Bloecke verwerfen; ab 1300 m ausgeblendet (updateChunks)
  chunked(geo, m, list, place, shadow = true) {
    const cells = new Map(), o = new THREE.Object3D(), v = new THREE.Vector3();
    for (const e of list) { const k = Math.floor(e[0] / 500) + ':' + Math.floor(e[1] / 500); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); }
    for (const c of cells.values()) {
      const g = geo.clone(), im = new THREE.InstancedMesh(g, m, c.length), box = new THREE.Box3();
      c.forEach((e, i) => { place(o, e); o.updateMatrix(); im.setMatrixAt(i, o.matrix); box.expandByPoint(v.copy(o.position)); });
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 12; // Objektgroesse zuschlagen
      im.castShadow = shadow; im.receiveShadow = true; this.scene.add(im); (this.chunks = this.chunks || []).push(im);
    }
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
      const geo = new THREE.BoxGeometry(w, h, d); worldUV(geo, w, h, d); this.chunked(geo, mat(color), list, (o, [x, y, yaw = 0, sx = w]) => { o.position.copy(toV(x, y, this.T.height(x, y) + h / 2 - 0.4)); o.rotation.set(0, yaw, 0); o.scale.set(sx / w, 1, 1); });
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
    const wood = D.locationById.get('wood'), trees = [], rocks = [];
    for (let i = 0; i < 9000 && trees.length < 2600; i++) { const near = i % 3 === 0, x = near ? wood.x_m + (R() - 0.5) * 900 : R() * 8000, y = near ? wood.y_m + (R() - 0.5) * 900 : R() * 8000; if (this.wild(x, y, 3) && (y > 2000 || R() < 0.25)) trees.push([x, y, 0.7 + R() * 0.8, R() * 6]); }
    for (let i = 0; i < 1500 && rocks.length < 500; i++) { const x = R() * 8000, y = R() * 8000; if (this.wild(x, y, 0)) rocks.push([x, y, 0.4 + R() * 1.4, R() * 6]); }
    const put = (geo, m, list, hgt) => this.chunked(geo, m, list, (o, [x, y, k, r]) => { o.position.copy(toV(x, y, this.T.height(x, y) + hgt * k)); o.rotation.set(0, r, 0); o.scale.setScalar(k); });
    put(new THREE.CylinderGeometry(0.18, 0.32, 3.2, 6), mat(0x4a3420, 1), trees, 1.5);
    put(new THREE.ConeGeometry(2.0, 3.6, 7), mat(0x2f3d24, 1, 'field'), trees, 3.6); put(new THREE.ConeGeometry(1.4, 3.0, 7), mat(0x394a2b, 1, 'field'), trees, 5.6);
    put(new THREE.DodecahedronGeometry(0.9, 0), mat(0x6a665e, 1, 'field'), rocks, 0.2);
    for (const [x, y, k] of trees) { const h = this.T.height(x, y); this.colliders.push({ minX: x - 0.3 * k, maxX: x + 0.3 * k, minY: y - 0.3 * k, maxY: y + 0.3 * k, bottom: h, top: h + 3 }); }
    // Gras: 1400 Bueschel, die dem Spieler rasterweise folgen
    const g = new THREE.BufferGeometry(), v = []; for (let k = 0; k < 5; k++) { const a = k * 1.25, x = Math.sin(a) * 0.12, z = Math.cos(a) * 0.12; v.push(x - 0.03, 0, z, x + 0.03, 0, z, x * 2.4, 0.42 + (k % 2) * 0.14, z * 2.4); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    this.grass = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x39431f, side: THREE.DoubleSide, roughness: 1 }), 1400); this.grass.frustumCulled = false; this.grass.count = 0; this.scene.add(this.grass);
  }
  updateChunks(px, py) { for (const c of this.chunks) { const b = c.geometry.boundingSphere; c.visible = Math.hypot(b.center.x - px, -b.center.z - py) < 1300 + b.radius; } }
  updateGrass(px, py) {
    if (this._gx !== undefined && Math.hypot(px - this._gx, py - this._gy) < 7) return; this._gx = px; this._gy = py;
    const o = this._go || (this._go = new THREE.Object3D()); let n = 0;
    for (let i = Math.floor((px - 38) / 2); i <= (px + 38) / 2 && n < 1400; i++) for (let j = Math.floor((py - 38) / 2); j <= (py + 38) / 2 && n < 1400; j++) {
      const h = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1; if (h > 0.93) continue; const x = i * 2 + h * 2, y = j * 2 + (h * 7.3 % 1) * 2; if (Math.hypot(x - px, y - py) > 38 || !this.wild(x, y, -4)) continue;
      o.position.copy(toV(x, y, this.T.height(x, y))); o.rotation.set(0, h * 6, 0); o.scale.setScalar(0.45 + h * 0.4); o.updateMatrix(); this.grass.setMatrixAt(n++, o.matrix);
    }
    this.grass.count = n; this.grass.instanceMatrix.needsUpdate = true;
  }

  sign(group, x, y, text) {
    this.addBox(group, x, y, 0.2, 0.2, 2.2, 0x4a3420, { solid: false });
    this.interactables.push({ id: 'sign:' + x + ':' + y, kind: 'sign', x, y, h: this.T.height(x, y) + 1.5, label: 'Wegweiser lesen', data: { text } });
  }

  buildLocation(l) {
    const x = l.x_m, y = l.y_m, stone = 0x6b655c, dark = 0x3f3b38, wood = 0x5a3d24;
    const g = this.group(x, y, 260);
    switch (l.id) {
      case 'start': {
        this.addBox(g, x + 6, y + 5, 3, 3, 0.4, wood, { solid: false });
        const fire = new THREE.PointLight(0xff7a2a, 1.4, 14); fire.position.copy(toV(x + 6, y + 5, this.T.height(x, y) + 1)); g.add(fire);
        this.sign(g, x + 8, y - 4, 'Osten: Westtor der Metropole (ca. 1,2 km) · Südwesten: Dorf · Norden: Sitz des Grafen');
        break;
      }
      case 'west_farm': {
        for (let i = 0; i < 6; i++) this.addBox(g, x - 30 + i * 12, y - 25, 10, 30, 0.25, [0x6b6030, 0x4f5a2a, 0x5a4a30][i % 3], { solid: false, role: 'field' });
        this.house(g, x - 20, y + 18, 12, 9, 1, 0x7a6a55, { door: 's' });
        this.addBox(g, x + 25, y + 15, 14, 10, 4, wood);
        const fx = this.D.fixtureById.get('q01_supply_crate');
        const cx = x + fx.position_offset_m[0], cy = y + fx.position_offset_m[1];
        this.fixtures.q01_supply_crate = { x: cx, y: cy };
        this.addBox(g, cx, cy, 1.4, 1.0, 0.9, 0x7a5530, { solid: false });
        this.addBox(g, cx + 1.6, cy - 0.5, 1.2, 1.6, 0.5, 0x4a3420, { solid: false }); // umgestuerzter Karren
        this.interactables.push({ id: 'q01_supply_crate', kind: 'fixture', x: cx, y: cy, h: this.T.height(cx, cy) + 0.6, label: 'Lieferung untersuchen', data: { object: 'q01_supply_crate', location: 'west_farm' } });
        break;
      }
      case 'west_gate': {
        // Aussenmauer 9 m hoch, 3 m dick, Tor 5 m breit (Nord-Sued verlaufende Mauer)
        this.wallWithGap(g, x, y, 240, 3, 9, stone, false, 5);
        this.addBox(g, x, y + 6, 6, 6, 13, stone); this.addBox(g, x, y - 6, 6, 6, 13, stone);
        this.house(g, x + 12, y + 14, 8, 6, 1, 0x6a5a4a, { door: 's' }); // Zollposten
        this.stations.push({ id: 'gate_post', location: 'west_gate', x: x + 6, y: y - 3, r: 2.5, label: 'Torposten' });
        const t1 = new THREE.PointLight(0xff8a3a, 1.1, 16); t1.position.copy(toV(x - 2.5, y + 3, this.T.height(x, y) + 4)); g.add(t1);
        break;
      }
      case 'miliz_hq': {
        // Milizkomplex 150 x 110 m, Haupttor im Westen, Innenhof 55 x 40 m, sechs Hallen, zwei Wachtuerme
        const W2 = 75, H2 = 55, t = 2;
        this.wallWithGap(g, x - W2, y, 110, t, 7, stone, false, 5);            // Westseite mit Haupttor
        this.wallWithGap(g, x + W2, y, 110, t, 7, stone, false, 4, -20);       // Ostseite ziviler Ausgang zum Markt
        this.wallWithGap(g, x, y + H2, 150, t, 7, stone, true, 4, 30);         // Nordseite ziviler Ausgang
        this.wallWithGap(g, x, y - H2, 150, t, 7, stone, true, 6, -40);        // Suedseite Lieferroute zum Lager
        this.addBox(g, x - W2, y + H2, 7, 7, 12, stone); this.addBox(g, x - W2, y - H2, 7, 7, 12, stone);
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
        const f = new THREE.PointLight(0xff8030, 1.6, 30); f.position.copy(toV(x + 5, y, this.T.height(x, y) + 2)); g.add(f);
        break;
      }
      case 'market': {
        for (let i = 0; i < 8; i++) this.addBox(g, x - 28 + (i % 4) * 14, y - 8 + Math.floor(i / 4) * 16, 5, 3, 2.4, 0x7a5a3a);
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
        for (let i = 0; i < 4; i++) this.addBox(g, x + 12 + i * 5, y + 18, 4.5, 8, 3.2, 0x3a3634); // Zellenfluegel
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
        const ug = this.group(x, y, 120);
        this.addBox(ug, x, y, 16, 12, 0.3, 0x2c2a28, { base: base - 0.3, solid: false });
        for (const [w, d, dx, dy] of [[16, 0.5, 0, 6], [16, 0.5, 0, -6], [0.5, 12, 8, 0], [0.5, 12, -8, 0]]) this.addBox(ug, x + dx, y + dy, w, d, 4, 0x34302c, { base });
        this.addBox(ug, x + 3, y + 2, 3, 1.2, 0.9, 0x5a3a2a, { base, solid: false }); // Werkbank
        const lamp = new THREE.PointLight(0xffa060, 1.2, 14); lamp.position.copy(toV(x, y, base + 3)); ug.add(lamp);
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
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.addBox(g, x + sx * w / 2, y + sy * d / 2, 5, 5, h + 3, color);
  }
  tower(g, x, y, r, h, color, roof = 0x3a2a24) {
    const g0 = this.T.height(x, y);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 12), mat(color)); m.position.copy(toV(x, y, g0 + h / 2)); m.castShadow = m.receiveShadow = true; g.add(m);
    const c = new THREE.Mesh(new THREE.ConeGeometry(r * 1.25, r * 1.6, 12), mat(roof, 0.92, 'roof')); c.position.copy(toV(x, y, g0 + h + r * 0.8)); c.castShadow = true; g.add(c);
    this.colliders.push({ minX: x - r, maxX: x + r, minY: y - r, maxY: y + r, bottom: g0, top: g0 + h });
  }
  disc(g, x, y, r, color, lift = 0.05) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mat(color, 0.6, 'plain')); m.rotation.x = -Math.PI / 2; m.position.copy(toV(x, y, this.T.height(x, y) + lift)); m.receiveShadow = true; g.add(m); return m;
  }
  tent(g, x, y, r, color) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.6, 8), mat(color)); m.position.copy(toV(x, y, this.T.height(x, y) + r * 0.8)); m.castShadow = true; g.add(m);
    this.colliders.push({ minX: x - r * 0.7, maxX: x + r * 0.7, minY: y - r * 0.7, maxY: y + r * 0.7, bottom: this.T.height(x, y), top: this.T.height(x, y) + r * 1.6 });
  }
  trees(g, x, y, n, spread, seed = 1) {
    for (let i = 0; i < n; i++) {
      const a = (i * 2.399 + seed) % 6.283, r = spread * (0.3 + ((i * 7919 + seed * 13) % 100) / 140);
      const tx = x + Math.sin(a) * r, ty = y + Math.cos(a) * r, h0 = this.T.height(tx, ty), hh = 5 + (i % 4) * 1.5;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, hh * 0.45, 6), mat(0x4a3420)); trunk.position.copy(toV(tx, ty, h0 + hh * 0.22)); g.add(trunk);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.6 + (i % 3) * 0.5, hh * 0.75, 7), mat(i % 2 ? 0x2f3d24 : 0x394a2b, 1, 'field')); crown.position.copy(toV(tx, ty, h0 + hh * 0.6)); crown.castShadow = true; g.add(crown);
    }
  }
  layout(g, l) {
    const x = l.x_m, y = l.y_m, stone = 0x6a645c, dark = 0x4a4642;
    switch (l.id) {
      case 'harbor': { // Kaimauer, Gueterlager
        this.addBox(g, x, y + 30, 90, 4, 3, 0x5a5650);
        for (let i = 0; i < 3; i++) this.house(g, x - 30 + i * 30, y - 5, 20, 12, 1, 0x7a6a55, { door: 's' });
        for (let i = 0; i < 8; i++) this.addBox(g, x - 35 + i * 10, y + 20, 1.6, 1.6, 1.4, 0x6a4a30, { solid: false });
        return true;
      }
      case 'conclave': { // Kassenhalle, Tresor, kontrollierter Hof
        this.compound(g, x, y, 80, 60, 8, 0x7a746a);
        this.house(g, x, y + 12, 36, 20, 3, 0x8a8478, { door: 's', roofColor: 0x2a2a3a });
        this.addBox(g, x + 28, y + 18, 10, 10, 6, dark);
        return true;
      }
      case 'castle': { // Turm, innerer Hof, Audienz, Kaserne
        this.compound(g, x, y, 140, 140, 14, 0x7a746c, 8);
        this.tower(g, x, y + 20, 9, 38, 0x7a746c);
        this.house(g, x - 35, y - 25, 30, 14, 2, 0x6a645c, { door: 'e' });
        this.house(g, x + 30, y + 30, 26, 18, 2, 0x8a8478, { door: 's', roofColor: 0x5a1a14 });
        for (const [dx, dy] of [[-70, -70], [70, -70], [-70, 70], [70, 70]]) this.tower(g, x + dx, y + dy, 5, 20, 0x7a746c);
        return true;
      }
      case 'order': { // Halle, Behandlungsraum, Katakombenzugang
        this.house(g, x, y + 10, 22, 44, 4, 0xa09888, { door: 's', roofColor: 0x3a3a44 });
        this.tower(g, x, y + 36, 5, 26, 0xa09888, 0x3a3a44);
        this.house(g, x + 24, y, 14, 12, 1, 0x9a9282, { door: 'w' });
        this.addBox(g, x - 20, y - 12, 5, 5, 1.2, dark, { solid: false });
        return true;
      }
      case 'court': { this.compound(g, x, y, 90, 70, 9, 0x5a5a5a); this.house(g, x, y + 10, 34, 24, 3, 0x6a6a6a, { door: 's', roofColor: 0x2a2a2a }); for (let i = 0; i < 4; i++) this.addBox(g, x + 25 + i * 4.5, y - 20, 4, 6, 3, 0x3a3a3a); return true; }
      case 'guard': { this.compound(g, x, y, 80, 60, 8, 0x5a5a62); this.house(g, x - 20, y + 15, 26, 14, 2, 0x6a6a72, { door: 's' }); this.house(g, x + 22, y + 15, 22, 14, 2, 0x6a6a72, { door: 's' }); for (let i = 0; i < 5; i++) this.addBox(g, x - 15 + i * 7, y - 10, 0.4, 0.4, 1.8, 0x5a4020, { solid: false }); return true; }
      case 'arkaneum': { this.compound(g, x, y, 80, 70, 8, 0x6a6474, 7); this.tower(g, x - 15, y + 15, 8, 30, 0x7a7484, 0x2a2a4a); this.house(g, x + 18, y + 10, 26, 20, 2, 0x7a7484, { door: 's', roofColor: 0x2a2a4a }); return true; }
      case 'aetherdom': { // Oeffentliche Halle, Arena
        this.disc(g, x, y - 5, 22, 0x8a7a5a);
        for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; if (i === 15) continue; this.addBox(g, x + Math.sin(a) * 24, y - 5 + Math.cos(a) * 24, 7.5, 2, 2.2 + (i % 2), 0xb8b0a0, { yaw: -a }); }
        this.house(g, x, y + 34, 34, 16, 3, 0xc0b8a8, { door: 's', roofColor: 0x5a6a8a });
        return true;
      }
      case 'shadow': { // Ruinenhof, versteckte Kammern, Blutbecken
        for (let i = 0; i < 9; i++) this.addBox(g, x - 24 + (i % 3) * 22, y - 20 + Math.floor(i / 3) * 18, 6 + (i % 3), 1.4, 1.5 + (i % 4) * 1.4, 0x3a3634);
        this.disc(g, x, y + 4, 5.5, 0x3a0606, 0.08); this.disc(g, x, y + 4, 6.4, 0x2a2624, 0.04);
        this.house(g, x + 20, y + 18, 12, 10, 1, 0x3a3634, { door: 'w', roofColor: 0x1a1414 });
        return true;
      }
      case 'library': { this.house(g, x, y, 28, 18, 2, 0x5a524a, { door: 's', roofColor: 0x2a2420 }); for (let i = 0; i < 6; i++) this.addBox(g, x - 10 + i * 4, y + 4, 0.6, 3, 2.6, 0x4a3420); for (let i = 0; i < 5; i++) this.addBox(g, x - 30 + i * 12, y - 16, 5, 1.2, 1 + (i % 3), 0x4a4440); return true; }
      case 'machine': { this.compound(g, x, y, 90, 70, 9, 0x5a5650, 10); this.house(g, x, y + 12, 44, 24, 3, 0x6a645c, { door: 's', roofColor: 0x3a3a3a }); for (let i = 0; i < 4; i++) this.addBox(g, x - 30 + i * 8, y - 18, 5, 5, 3, 0x5a4a3a); this.tower(g, x + 34, y + 25, 2, 18, 0x4a4440, 0x2a2a2a); return true; }
      case 'graf': { this.compound(g, x, y, 100, 80, 9, 0x5a4a40, 7); this.house(g, x, y + 18, 40, 20, 3, 0x6a5a4a, { door: 's', roofColor: 0x3a1a14 }); this.house(g, x - 32, y - 18, 18, 12, 1, 0x6a5040, { door: 'e' }); this.tower(g, x + 40, y + 30, 5, 20, 0x5a4a40); return true; }
      case 'barbaren': { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; this.tent(g, x + Math.sin(a) * 28, y + Math.cos(a) * 28, 3.5, 0x6a5038); } this.disc(g, x, y, 4, 0x2a2018); this.trees(g, x, y, 14, 70, 3); return true; }
      case 'durnach': { this.compound(g, x, y, 90, 70, 6, 0xa89070, 10); for (let i = 0; i < 8; i++) this.addBox(g, x - 28 + (i % 4) * 18, y - 8 + Math.floor(i / 4) * 16, 6, 4, 2.6, 0x8a6a40); this.house(g, x, y + 24, 40, 14, 2, 0xb09a78, { door: 's', roofColor: 0x7a5a30 }); return true; }
      case 'forge': { this.compound(g, x, y, 80, 60, 10, 0x4a4440, 12); this.house(g, x, y + 10, 36, 26, 3, 0x5a524a, { door: 's', roofColor: 0x2a2420 }); this.tower(g, x + 12, y + 18, 2.5, 22, 0x3a3430, 0x1a1414); for (let i = 0; i < 6; i++) this.addBox(g, x - 30 + i * 5, y - 20, 4, 4, 1.5 + (i % 2), 0x2a2420, { solid: false }); return true; }
      case 'crypt': { // Abgelegene Anlage; Werkstatt im Innern (Teilzone "workshop" <= 15 m)
        this.compound(g, x, y, 70, 60, 5, 0x4a4842, 6);
        this.house(g, x, y + 2, 26, 20, 2, 0x3e3c38, { door: 's', roofColor: 0x1e1c1a });
        for (let i = 0; i < 10; i++) this.addBox(g, x - 28 + (i % 5) * 12, y - 22 + Math.floor(i / 5) * 6, 1.2, 0.4, 1.4, 0x5a5850, { solid: false });
        this.addBox(g, x - 4, y + 8, 3, 1.4, 1, 0x4a2a1a, { solid: false });
        const lamp = new THREE.PointLight(0x7aff9a, 0.8, 18); lamp.position.copy(toV(x, y + 2, this.T.height(x, y) + 3)); g.add(lamp);
        return true;
      }
      case 'ruin_court': { for (let i = 0; i < 12; i++) this.addBox(g, x - 26 + (i % 4) * 17, y - 18 + Math.floor(i / 4) * 16, 5 + (i % 3) * 2, 1.2, 1 + (i % 4) * 1.6, 0x5a5550); this.facade(g, x + 22, y + 20, 10, 8, 2, 0x4a4642); return true; }
      case 'village_w': case 'village_n': case 'village_s': case 'village_e': {
        for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 18 + (i % 5) * 8, hx = x + Math.sin(a) * r, hy = y + Math.cos(a) * r; if (i % 2 === 0) this.house(g, hx, hy, 8, 7, 1, 0x8a7a62, { door: 's' }); else this.facade(g, hx, hy, 7, 6, 1, 0x7a6a55); }
        this.tower(g, x, y, 1.2, 1.1, 0x5a5650, 0x4a3420); // Brunnen
        this.trees(g, x, y, 10, 90, l.id.length);
        return true;
      }
      case 'wood': case 'marsh': case 'north_pass': case 'south_hills': {
        this.trees(g, x, y, l.id === 'wood' ? 40 : l.id === 'marsh' ? 18 : 10, l.id === 'wood' ? 120 : 80, l.id.length);
        if (l.id === 'marsh') for (let i = 0; i < 6; i++) this.disc(g, x - 30 + i * 12, y + ((i * 17) % 30) - 15, 4 + (i % 3), 0x2a3428, 0.08);
        if (l.id !== 'wood' && l.id !== 'marsh') for (let i = 0; i < 8; i++) this.addBox(g, x - 30 + i * 9, y + ((i * 13) % 20) - 10, 3 + (i % 3), 3, 1.5 + (i % 3), 0x6a6458);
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
      for (let i = 0; i < 12; i++) { const a = i * 0.9, r = 15 + i * 4; const tr = new THREE.Mesh(new THREE.ConeGeometry(2.2, 7, 7), mat(0x2f3d24, 1, 'field')); tr.position.copy(toV(x + Math.sin(a) * r, y + Math.cos(a) * r, this.T.height(x + Math.sin(a) * r, y + Math.cos(a) * r) + 3.5)); g.add(tr); }
    } else if (t === 'entrance' || t === 'interior') {
      this.addBox(g, x, y, 6, 6, 3, 0x3a3634);
    } else if (t === 'market') {
      for (let i = 0; i < 6; i++) this.addBox(g, x - 20 + i * 8, y, 4, 3, 2.4, 0x7a5a3a);
    }
    if (l.id === 'castle') { this.addBox(g, x, y, 30, 30, 40, 0x7a746c); }
  }

  // Sichtbarkeit nach Entfernung (Streaming-Ersatz)
  updateVisibility(px, py) {
    for (const g of this.groups) g.group.visible = Math.hypot(g.x - px, g.y - py) < 900;
  }

  // Strahl-Hindernistest (Sichtlinie, Kamera, Geschosse) gegen Gebaeude-Quader
  // Raster 32 m fuer Kollision und Sicht: nur Quader in der Naehe pruefen
  cells(x0, x1, y0, y1) {
    if (this._gridN !== this.colliders.length) {
      this._grid = new Map(); this._gridN = this.colliders.length;
      this.colliders.forEach((c) => { for (let i = Math.floor(c.minX / 32); i <= Math.floor(c.maxX / 32); i++) for (let j = Math.floor(c.minY / 32); j <= Math.floor(c.maxY / 32); j++) { const k = i * 4096 + j; if (!this._grid.has(k)) this._grid.set(k, []); this._grid.get(k).push(c); } });
    }
    const out = [];
    for (let i = Math.floor(x0 / 32); i <= Math.floor(x1 / 32); i++) for (let j = Math.floor(y0 / 32); j <= Math.floor(y1 / 32); j++) { const g = this._grid.get(i * 4096 + j); if (g) for (const c of g) out.push(c); }
    return out;
  }
  segmentBlocked(ax, ay, ah, bx, by, bh) {
    for (const c of this.cells(Math.min(ax, bx), Math.max(ax, bx), Math.min(ay, by), Math.max(ay, by))) {
      let t0 = 0, t1 = 1;
      const d = [bx - ax, by - ay, bh - ah], o = [ax, ay, ah], mn = [c.minX, c.minY, c.bottom], mx = [c.maxX, c.maxY, c.top];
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
  collide(pos, radius, feet) {
    for (const c of this.cells(pos.x - radius, pos.x + radius, pos.y - radius, pos.y + radius)) {
      if (feet + 0.4 < c.bottom || feet > c.top - 0.2) continue;
      if (pos.x > c.minX - radius && pos.x < c.maxX + radius && pos.y > c.minY - radius && pos.y < c.maxY + radius) {
        const px = Math.min(pos.x - (c.minX - radius), (c.maxX + radius) - pos.x);
        const py = Math.min(pos.y - (c.minY - radius), (c.maxY + radius) - pos.y);
        if (px < py) pos.x = pos.x - (c.minX - radius) < (c.maxX + radius) - pos.x ? c.minX - radius : c.maxX + radius;
        else pos.y = pos.y - (c.minY - radius) < (c.maxY + radius) - pos.y ? c.minY - radius : c.maxY + radius;
      }
    }
  }
}
function D_loc(D, id) { const l = D.locationById.get(id); return { x: l.x_m, y: l.y_m }; }
