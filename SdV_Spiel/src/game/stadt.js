// Haeuserzeilen der Metropole entlang der Strassen: namenlose Buergerhaeuser, alle begehbar (Innenausbau siehe wohnung.js).
// Fern: je 500-m-Block ein einfaches Netz. Nah: 120-m-Zellen mit vollem Bauschmuck, beim Naeherkommen gebaut.
import { pbr, setFor } from './material.js';
import { Satz, hausDeko, satteldach } from './bau.js';
import { Wohnungen, gruende, hausKoerper, TUER, WAND as DICKE } from './wohnung.js';
const THREE = window.THREE;
const WAND = [0x5c5248, 0x766a5c, 0x6e6458, 0x5e4a3a, 0x7e705a, 0x544a42, 0x8a7a66], DACH = [0x3a2320, 0x4a2a20, 0x3a2c26, 0x33302e, 0x5a3326];
const Z = 120, GROSS = { castle: 104, miliz_hq: 100, graf: 90 };

/** Ueberlappen sich zwei gedrehte Rechtecke mit Abstand m? (Trennachsen) */
function schneidet(a, b, m) { for (const h of [a, b]) for (const q of [0, Math.PI / 2]) { const ux = Math.cos(h.yaw + q), uy = Math.sin(h.yaw + q), dx = Math.abs((a.x - b.x) * ux + (a.y - b.y) * uy), e = (k) => { const c = Math.cos(k.yaw), s = Math.sin(k.yaw); return (Math.abs(c * ux + s * uy) * k.w + Math.abs(-s * ux + c * uy) * k.d) / 2; }; if (dx > e(a) + e(b) + m) return false; } return true; }
export class Stadt {
  constructor(W) {
    this.W = W; this.zellen = new Map(); this.block = new Map(); let s = 41; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), D = W.D, T = W.T, C = D.world.city_polygon, P = [];
    const inC = (x, y) => { let c = false; for (let i = 0, j = C.length - 1; i < C.length; j = i++) if ((C[i][1] > y) !== (C[j][1] > y) && x < (C[j][0] - C[i][0]) * (y - C[i][1]) / (C[j][1] - C[i][1]) + C[i][0]) c = !c; return c; };
    const L = (id) => D.locationById.get(id), wege = D.edges.filter((e) => e.type !== 'tunnel').map((e) => [L(e.a), L(e.b), e.type === 'street' ? 5.2 : 3.4]);
    const frei = (x, y, r) => {
      for (const [ox, oy] of [[r + 7, 0], [-r - 7, 0], [0, r + 7], [0, -r - 7], [0, 0]]) if (!inC(x + ox, y + oy)) return false;
      if (T.height(x, y) < 1.5) return false;
      for (const l of D.locations) if (l.type !== 'interior' && Math.hypot(l.x_m - x, l.y_m - y) < (GROSS[l.id] || (/hq/.test(l.type) ? 66 : 52)) + r) return false;
      for (const [a, b, w] of wege) { const dx = b.x_m - a.x_m, dy = b.y_m - a.y_m, t = Math.max(0, Math.min(1, ((x - a.x_m) * dx + (y - a.y_m) * dy) / (dx * dx + dy * dy))); if (Math.hypot(x - a.x_m - t * dx, y - a.y_m - t * dy) < w + r * 0.86) return false; }
      for (const c of W.cells(x - r - 1, x + r + 1, y - r - 1, y + r + 1)) if (!c.haus && x > c.minX - r - 1 && x < c.maxX + r + 1 && y > c.minY - r - 1 && y < c.maxY + r + 1) return false;
      const i = Math.floor(x / 40), j = Math.floor(y / 40); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const h of this.gitter.get((i + a) * 999 + j + b) || []) if (Math.hypot(h.x - x, h.y - y) < h.r * 0.8 + r * 0.8) return false; return true;
    };
    const platz = (h) => { const i = Math.floor(h.x / 40), j = Math.floor(h.y / 40); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const k of this.gitter.get((i + a) * 999 + j + b) || []) if (schneidet(h, k, 0.7)) return false; return true; };
    this.gitter = new Map(); this.haeuser = P;
    const nimm = (h) => { gruende(h, T); P.push(h); const k = Math.floor(h.x / 40) * 999 + Math.floor(h.y / 40); if (!this.gitter.has(k)) this.gitter.set(k, []); this.gitter.get(k).push(h); const zk = Math.floor(h.x / Z) + ':' + Math.floor(h.y / Z); if (!this.zellen.has(zk)) this.zellen.set(zk, { x: (Math.floor(h.x / Z) + 0.5) * Z, y: (Math.floor(h.y / Z) + 0.5) * Z, list: [], nah: null, fern: null }); this.zellen.get(zk).list.push(h); };
    for (const h of W.vorab) nimm(h); // Haeuser der Orte (Markt, Unterstadt, Doerfer)
    for (const [a, b, w] of wege) {
      const dx = b.x_m - a.x_m, dy = b.y_m - a.y_m, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      for (const reihe of [0, 1]) for (const e of [-1, 1]) for (let t = 8 + R() * 6; t < len - 6;) {
        const br = 8 + R() * 6, ti = 7 + R() * 3, off = w + 0.9 + ti / 2 + reihe * (ti + 5 + R() * 5), x = a.x_m + ux * (t + br / 2) - uy * e * off, y = a.y_m + uy * (t + br / 2) + ux * e * off; t += br + (R() < 0.2 ? 5 : 0.9 + R() * 1.4);
        if (reihe && R() < 0.35) continue; const r = Math.hypot(br, ti) / 2 * 0.86; if (!frei(x, y, r)) continue;
        // Vorderseite (+z im Bauteil) zur Strasse
        const nx = uy * e, ny = -ux * e, h = { x, y, w: br, d: ti, r, yaw: Math.atan2(nx, -ny), floors: R() < 0.22 ? 3 : R() < 0.72 ? 2 : 1, wand: WAND[Math.floor(R() * WAND.length)], dach: DACH[Math.floor(R() * DACH.length)], seed: Math.floor(R() * 99999), g0: T.height(x, y) };
        if (!platz(h)) continue; nimm(h); W.colliders.push(...hausKoerper(h));
        // Strassenrand: Laternenpfahl und Gerümpel
        const vx = x + nx * (ti / 2 + 0.7), vy = y + ny * (ti / 2 + 0.7); if (!reihe && R() < 0.16) W.pfahl.push([vx + ux * br * 0.4, vy + uy * br * 0.4]); if (R() < 0.3) { const m = ['fass', 'kiste', 'eimer', 'fass', 'bank'][Math.floor(R() * 5)]; W.einrichtung.stell(m, vx - ux * br * 0.3, T.height(vx, vy), -(vy - uy * br * 0.3), h.yaw, 1.05); if (m === 'fass' && R() < 0.5) W.einrichtung.stell('kiste', vx - ux * (br * 0.3 - 0.9), T.height(vx, vy), -(vy - uy * (br * 0.3 - 0.9)), h.yaw + 0.3, 1.2); }
      }
    }
    for (const z of this.zellen.values()) z.fern = this.netz(z, false); this.wohnungen = new Wohnungen(W, P);
  }
  netz(z, voll) {
    const s = new Satz(), m = new THREE.Matrix4(), g = new THREE.Group();
    for (const h of z.list) { const t = new Satz(), w = h.w - 0.5, d = h.d - 0.5, wm = pbr(setFor(h.wand), h.wand); t.versatz = (h.seed % 100) / 100; { const H = h.floors * 3 + h.sockel, y = h.floors * 3 - H / 2; if (!voll) t.box(wm, h.w, H, h.d, 0, y, 0); else { const q = (h.w - TUER) / 2; t.box(wm, h.w, H, DICKE, 0, y, -h.d / 2 + DICKE / 2); for (const e of [-1, 1]) { t.box(wm, DICKE, H, h.d - 2 * DICKE, e * (h.w / 2 - DICKE / 2), y, 0); t.box(wm, q, H, DICKE, e * (TUER + q) / 2, y, h.d / 2 - DICKE / 2); } t.box(wm, TUER, h.sockel - 0.05, DICKE, 0, -h.sockel / 2 - 0.025, h.d / 2 - DICKE / 2); }
        if (voll && h.stufe > 0.15) { const l = h.stufe * 1.6, n = Math.max(1, Math.round(h.stufe / 0.2)), st = pbr('mauer', 0x6b655c); for (let i = 0; i < n; i++) t.box(st, TUER + 0.7, h.stufe * (1 - i / n) + 0.3, l / n, 0, -h.stufe * i / n - (h.stufe * (1 - i / n) + 0.3) / 2, h.d / 2 + (i + 0.5) * l / n); } }
      if (voll) hausDeko(t, { w, d, floors: h.floors, wand: h.wand, dach: h.dach, tuer: 's', offen: true, stadt: true, seed: h.seed }); else satteldach(t, w + 0.5, d + 0.5, h.floors * 3, h.dach, wm);
      m.makeRotationY(h.yaw).setPosition(h.x - z.x, h.g0, -(h.y - z.y)); for (const [mt, l] of t.m) { if (!s.m.has(mt)) s.m.set(mt, []); const q = s.m.get(mt); for (const [geo, a] of l) q.push([geo, a.premultiply(m)]); } }
    s.in(g); g.position.set(z.x, 0, -z.y); g.visible = false; this.W.scene.add(g); return g;
  }
  /** hoechstens eine neue Nahzelle je Aufruf */
  update(px, py, weit, sofort = false) {
    let bau = sofort ? 99 : 1;
    for (const z of this.zellen.values()) {
      const d = Math.hypot(z.x - px, z.y - py), nah = d < 190; if (nah && !z.nah && bau > 0) { z.nah = this.netz(z, true); bau--; }
      if (z.nah && d > 420) { this.W.scene.remove(z.nah); z.nah.traverse((o) => o.geometry && o.geometry.dispose()); z.nah = null; }
      const v = nah && z.nah; if (z.nah) z.nah.visible = !!v; z.fern.visible = !v && d < weit;
    }
  }
}
/** Lastsegler am Kai: Rumpf, Deck, Mast mit gerefftem Segel */
export function schiff(s) {
  const h = pbr('bretter', 0x3a2a1e), d = pbr('dielen', 0x6a5a48), tuch = pbr('putz', 0x8a8070), g = new THREE.SphereGeometry(1, 20, 10, 0, 6.2832, Math.PI / 2, Math.PI / 2); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) * (0.75 + 0.25 * (1 - x * x)) + x * x * 0.35); } g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 10, uv.getY(i) * 2); }
  s.add(g, h, 0, 1.4, 0, 0, 0, 0, 9, 3, 2.7); s.box(d, 13.5, 0.15, 4.2, 0, 1.25, 0); s.box(h, 3.2, 1.5, 3.4, -5.4, 2.1, 0); s.box(d, 3.4, 0.12, 3.6, -5.4, 2.9, 0); for (const e of [-1, 1]) s.box(h, 12, 0.12, 0.14, 0, 2.15, e * 2.35, 0);
  s.add(new THREE.CylinderGeometry(0.12, 0.2, 13, 8), h, 0.8, 7.6, 0); s.add(new THREE.CylinderGeometry(0.07, 0.09, 8, 6), h, 0.8, 11.4, 0, Math.PI / 2, 0, 0); s.add(new THREE.CylinderGeometry(0.3, 0.34, 7.4, 9), tuch, 0.8, 11.05, 0, Math.PI / 2, 0, 0); s.add(new THREE.CylinderGeometry(0.05, 0.1, 5, 6), h, 9.6, 3, 0, 0, 0, -1.1);
  for (const e of [-1, 1]) for (const q of [-5, -2, 5, 8]) { const a = new THREE.Vector3(q, 1.9, e * 2), b = new THREE.Vector3(0.8, 13.4, 0), v = b.clone().sub(a), m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()), new THREE.Vector3(1, 1, 1)); s.roh(new THREE.CylinderGeometry(0.02, 0.02, v.length(), 4), h, m); }
}
