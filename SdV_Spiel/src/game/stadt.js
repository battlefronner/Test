// Haeuserzeilen der Metropole entlang der Strassen: namenlose Buergerhaeuser, alle begehbar (Innenausbau siehe wohnung.js).
// Fern: je 500-m-Block ein einfaches Netz. Nah: 120-m-Zellen mit vollem Bauschmuck, beim Naeherkommen gebaut.
import { pbr, wandMat } from './material.js';
import { Satz, zuEnde, hausDeko, hausdach, FENSTER } from './bau.js';
import { TEIL } from './platz.js';
import { Wohnungen, gruende, hausKoerper, TUER, WAND as DICKE } from './wohnung.js';
const THREE = window.THREE;
const WAND = [0x5c5248, 0x766a5c, 0x6e6458, 0x5e4a3a, 0x7e705a, 0x544a42, 0x8a7a66, 0x96846a, 0x8c6a54, 0x8a8a7e], DACH = [0x3a2320, 0x4a2a20, 0x3a2c26, 0x33302e, 0x5a3326];
const Z = 120, GROSS = { castle: 104, miliz_hq: 100, graf: 90 };

const SCHEIBE = new THREE.PlaneGeometry(0.85, 1.1), TUERBLATT = new THREE.PlaneGeometry(1.3, 2.2);
const zufall = (s) => { let r = (s * 7919) % 2147483000 + 5; return () => ((r = (r * 16807) % 2147483647) / 2147483647); };
/** Ueberlappen sich zwei gedrehte Rechtecke mit Abstand m? (Trennachsen) */
function schneidet(a, b, m) { for (const h of [a, b]) for (const q of [0, Math.PI / 2]) { const ux = Math.cos(h.yaw + q), uy = Math.sin(h.yaw + q), dx = Math.abs((a.x - b.x) * ux + (a.y - b.y) * uy), e = (k) => { const c = Math.cos(k.yaw), s = Math.sin(k.yaw); return (Math.abs(c * ux + s * uy) * k.w + Math.abs(-s * ux + c * uy) * k.d) / 2; }; if (dx > e(a) + e(b) + m) return false; } return true; }
/** Freizuhaltende Flaeche vor der Haustuer */
const vorplatz = (h) => { const u = h.d / 2 + 1.3; return { x: h.x + u * Math.sin(h.yaw), y: h.y - u * Math.cos(h.yaw), w: 2.2, d: 2.6, yaw: h.yaw }; };
/** Bauweise eines Hauses, fest aus seiner Saatzahl: Giebel zur Strasse, Walm, Vorkragung, Gauben */
export function bauweise(h) {
  const q = zufall(h.seed % 99991 + 11), a = q(), b = q(), c = q(), e = q(); h.giebel = h.w < h.d + 0.5 || (h.w < 11.5 && a < 0.42); h.walm = b < 0.2 ? 0.62 : b < 0.3 && !h.giebel && h.w > h.d + 1.5 ? 0 : 1; h.vor = h.floors > 1 && c < 0.42 ? 0.5 : 0; h.gauben = !h.giebel && h.walm > 0 && e < 0.45 ? (h.w > 9.5 ? 2 : 1) : 0; return h;
}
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
    const platz = (h) => { const i = Math.floor(h.x / 40), j = Math.floor(h.y / 40); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const k of this.gitter.get((i + a) * 999 + j + b) || []) if (schneidet(h, k, 0.7) || schneidet(vorplatz(h), k, 0) || schneidet(vorplatz(k), h, 0)) return false; return true; };
    this.gitter = new Map(); this.haeuser = P;
    const nimm = (h) => { gruende(h, T); bauweise(h); P.push(h); const k = Math.floor(h.x / 40) * 999 + Math.floor(h.y / 40); if (!this.gitter.has(k)) this.gitter.set(k, []); this.gitter.get(k).push(h); const zk = Math.floor(h.x / Z) + ':' + Math.floor(h.y / Z); if (!this.zellen.has(zk)) this.zellen.set(zk, { x: (Math.floor(h.x / Z) + 0.5) * Z, y: (Math.floor(h.y / Z) + 0.5) * Z, list: [], nah: null, fern: null }); this.zellen.get(zk).list.push(h); };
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
        const vx = x + nx * (ti / 2 + 0.7), vy = y + ny * (ti / 2 + 0.7); if (!reihe && R() < 0.16) W.pfahl.push([vx + ux * br * 0.4, vy + uy * br * 0.4]); const voll = R() < 0.3; h.leer = !voll && !reihe && h.seed % 10 < 7; if (voll) { const m = ['fass', 'kiste', 'eimer', 'fass', 'bank'][Math.floor(R() * 5)]; W.einrichtung.stell(m, vx - ux * br * 0.3, T.height(vx, vy), -(vy - uy * br * 0.3), h.yaw, 1.05); if (m === 'fass' && R() < 0.5) W.einrichtung.stell('kiste', vx - ux * (br * 0.3 - 0.9), T.height(vx, vy), -(vy - uy * (br * 0.3 - 0.9)), h.yaw + 0.3, 1.2); }
      }
    }
    // Viertel hinter den Strassenzeilen: Reihen parallel zur naechsten Strasse, dazwischen Gassen von rund 5 m
    { let q = 97; const Q = () => ((q = (q * 16807) % 2147483647) / 2147483647);
      for (const [a, b, w] of wege) {
        const dx = b.x_m - a.x_m, dy = b.y_m - a.y_m, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
        for (const e of [-1, 1]) for (let reihe = 0; reihe < 7; reihe++) for (let t = 14 + Q() * 8; t < len - 12;) {
          const br = 7.5 + Q() * 5.5, ti = 7 + Q() * 2.5, off = w + 34 + Math.floor(reihe / 2) * 25 + (reihe % 2) * 10.4, s = t + br / 2 + (Q() - 0.5), x = a.x_m + ux * s - uy * e * off, y = a.y_m + uy * s + ux * e * off; t += br + (Q() < 0.16 ? 5.5 : 0.9 + Q() * 1.6);
          if (Q() < 0.14 + reihe * 0.03) continue; const r = Math.hypot(br, ti) / 2 * 0.86; if (!frei(x, y, r)) continue; const vor = reihe % 2 ? -1 : 1; // Rueckseiten zueinander, Tueren zur Gasse
          const h = { x, y, w: br, d: ti, r, yaw: Math.atan2(uy * e * vor, ux * e * vor), floors: Q() < 0.12 ? 3 : Q() < 0.6 ? 2 : 1, wand: WAND[Math.floor(Q() * WAND.length)], dach: DACH[Math.floor(Q() * DACH.length)], seed: Math.floor(Q() * 99999), g0: T.height(x, y) };
          if (!platz(h)) continue; nimm(h); W.colliders.push(...hausKoerper(h)); h.leer = h.seed % 10 < 7;
        }
      }
    }
    for (const h of P) if (h.leer) this.geruempel(h); // erst wenn alle Haeuser stehen, damit keine Tuer verstellt wird
    // Ferne Haeuser: 3x3 Zellen in einem Netz, das spart Zeichenaufrufe. Einzelne Zellen entstehen erst in Spielernaehe
    this.bloecke = new Map(); for (const z of this.zellen.values()) { const i = Math.floor(z.x / (3 * Z)), j = Math.floor(z.y / (3 * Z)), k = i + ':' + j; if (!this.bloecke.has(k)) this.bloecke.set(k, { x: (i + 0.5) * 3 * Z, y: (j + 0.5) * 3 * Z, list: [], zellen: [], netz: null }); const b = this.bloecke.get(k); b.zellen.push(z); for (const h of z.list) b.list.push(h); }
    for (const b of this.bloecke.values()) { b.netz = this.netz(b, false); for (const o of b.netz.children) o.castShadow = false; } /* Schatten reichen 70 m, Bloecke stehen weiter weg */
    this.wohnungen = new Wohnungen(W, P);
  }
  /** Karren, Holz, Faesser, Saecke vor dem Haus, neben der Tuer. Die Bauteile entstehen mit der Nahzelle, Moebel und Kollision sofort */
  geruempel(h) {
    const name = ['faesser', 'kisten', 'saecke', 'holzstapel', 'bank', 'karren', 'heu'][h.seed % 7], [rad, hoch, bau] = TEIL[name], quer = name === 'karren', tief = quer ? 0.85 : name === 'heu' ? 1.1 : 0.7, seite = h.seed % 2 ? 1 : -1, lx = seite * (h.w / 2 - rad - 0.2), lz = h.d / 2 + tief + 0.1; if (Math.abs(lx) - rad < 0.95) return;
    const W = this.W, c = Math.cos(h.yaw), q = Math.sin(h.yaw), x = h.x + lx * c + lz * q, y = h.y + lx * q - lz * c, b = W.T.height(x, y) - 0.02; if (Math.abs(W.T.height(x + 0.8, y) - W.T.height(x - 0.8, y)) + Math.abs(W.T.height(x, y + 0.8) - W.T.height(x, y - 0.8)) > 0.5) return;
    { const i = Math.floor(x / 40), j = Math.floor(y / 40), ich = { x, y, w: 2 * (quer ? 1.4 : rad), d: 2 * tief, yaw: h.yaw }; for (let a = -1; a < 2; a++) for (let z = -1; z < 2; z++) for (const k of this.gitter.get((i + a) * 999 + j + z) || []) { if (k !== h && schneidet(ich, k, 0.9)) return; const u = k.d / 2 + 1.1; if (Math.hypot(k.x + u * Math.sin(k.yaw) - x, k.y - u * Math.cos(k.yaw) - y) < rad + 1.1) return; } }
    const D = h.deko = { bau, lx, lz, h: b - h.g0, dreh: quer ? Math.PI / 2 : 0, seed: h.seed + 3 }, k = Math.cos(h.yaw + D.dreh), s = Math.sin(h.yaw + D.dreh), leer = { box() {}, add() {}, roh() {} };
    bau(leer, (m, a, hh, d, ry = 0) => W.einrichtung.stell(m, x + a * k + d * s, b + hh, -y - a * s + d * k, ry + h.yaw + D.dreh), zufall(D.seed));
    const rx = Math.min(rad, quer ? 1.3 : rad) * 0.8, bx = Math.abs(c) * rx + Math.abs(q) * tief, by = Math.abs(q) * rx + Math.abs(c) * tief; W.colliders.push({ minX: x - bx, maxX: x + bx, minY: y - by, maxY: y + by, bottom: b, top: b + hoch, haus: h, ob: { x, y, c, q, w: rx, d: tief * 0.85 } });
  }
  netz(z, voll) { return zuEnde(this.netzG(z, voll)); }
  *netzG(z, voll) {
    const s = new Satz(), m = new THREE.Matrix4(), g = new THREE.Group();
    for (const h of z.list) { const t = new Satz(), w = h.w - 0.5, d = h.d - 0.5, wm = wandMat(h.wand); t.versatz = (h.seed % 100) / 100; { const H = h.floors * 3 + h.sockel, y = h.floors * 3 - H / 2; if (!voll) t.box(wm, h.w, H, h.d, 0, y, 0); else { const q = (h.w - TUER) / 2; t.box(wm, h.w, H, DICKE, 0, y, -h.d / 2 + DICKE / 2); for (const e of [-1, 1]) { t.box(wm, DICKE, H, h.d - 2 * DICKE, e * (h.w / 2 - DICKE / 2), y, 0); t.box(wm, q, H, DICKE, e * (TUER + q) / 2, y, h.d / 2 - DICKE / 2); } t.box(wm, TUER, h.sockel - 0.05, DICKE, 0, -h.sockel / 2 - 0.025, h.d / 2 - DICKE / 2); }
        if (h.vor) { const o = h.floors * 3; t.box(wm, h.w, o - 2.95, h.vor, 0, (o + 2.95) / 2, h.d / 2 + h.vor / 2); if (voll) { const hz = pbr('bretter', 0x33251b), n = Math.max(2, Math.round(h.w / 2.2)); for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (h.w - 0.3); if (Math.abs(x) < 0.7) continue; t.box(hz, 0.18, 0.2, h.vor + 0.25, x, 2.86, h.d / 2 + h.vor / 2); t.box(hz, 0.14, 0.62, 0.14, x, 2.5, h.d / 2 + 0.24, 0, 0.72); } } } // vorkragendes Obergeschoss auf Knaggen
        if (voll && h.stufe > 0.15) { const l = h.stufe * 1.6, n = Math.max(1, Math.round(h.stufe / 0.2)), st = pbr('mauer', 0x6b655c); for (let i = 0; i < n; i++) t.box(st, TUER + 0.7, h.stufe * (1 - i / n) + 0.3, l / n, 0, -h.stufe * i / n - (h.stufe * (1 - i / n) + 0.3) / 2, h.d / 2 + (i + 0.5) * l / n); } }
      if (voll) { const o = { w, d, floors: h.floors, wand: h.wand, dach: h.dach, tuer: 's', offen: true, stadt: true, seed: h.seed, giebel: h.giebel, walm: h.walm, vor: h.vor, gauben: h.gauben }; hausDeko(t, o); if (o.schlot && h.seed % 5 < 3 && !h.schlot) { const [a, b, e] = o.schlot, c = Math.cos(h.yaw), q = Math.sin(h.yaw); h.schlot = [h.x + a * c + e * q, h.g0 + b, h.y + a * q - e * c]; } } else { for (let f = 0; f < h.floors; f++) for (const x of [-0.31, 0.31]) for (const e of [-1, 1]) t.add(SCHEIBE, FENSTER, x * w, f * 3 + 1.75, e * (h.d / 2 + 0.02) + (e > 0 && f ? h.vor : 0), 0, e < 0 ? Math.PI : 0); t.add(TUERBLATT, pbr('bretter', 0x33251b), 0, 1.1, h.d / 2 + 0.02); hausdach(t, h.w, h.d, h.floors * 3, h.dach, wm, h); }
      if (voll && h.deko) { const D = h.deko, S = new Satz(), v = new THREE.Matrix4().makeRotationY(D.dreh).setPosition(D.lx, D.h, D.lz); D.bau(S, () => {}, zufall(D.seed)); for (const [mt, l] of S.m) for (const [geo, a] of l) t.roh(geo, mt, a.premultiply(v)); }
      if (voll && !h.vor && h.seed % 3 === 0) { const dm = pbr('schiefer', h.dach), hz = pbr('bretter', 0x3a2a1c); t.box(dm, 2.3, 0.07, 1.15, 0, 2.72, h.d / 2 + 0.5, 0, 0.32); for (const e of [-1, 1]) { t.box(hz, 0.09, 0.09, 1.1, e * 0.95, 2.45, h.d / 2 + 0.45, 0, 0.75); t.box(hz, 0.1, 0.7, 0.1, e * 0.95, 2.2, h.d / 2 + 0.05); } } /* Vordach */
      m.makeRotationY(h.yaw).setPosition(h.x - z.x, h.g0, -(h.y - z.y)); for (const [mt, l] of t.m) { if (!s.m.has(mt)) s.m.set(mt, []); const q = s.m.get(mt); for (const [geo, a] of l) q.push([geo, a.premultiply(m)]); } yield; }
    yield* s.inG(g); g.position.set(z.x, 0, -z.y); g.visible = false; this.W.scene.add(g); return g;
  }
  weg(z, art) { const g = z[art]; if (!g) return; this.W.scene.remove(g); g.traverse((o) => o.geometry && o.geometry.dispose()); z[art] = null; }
  /** Neue Zellen entstehen in Haeppchen von wenigen Millisekunden; bis dahin bleibt die grobe Fassung stehen */
  update(px, py, weit, sofort = false) {
    if (this.auftrag) { const A = this.auftrag, bis = performance.now() + 2.5; let r; do r = A.i.next(); while (!r.done && (sofort || performance.now() < bis)); if (r.done) { A.z[A.art] = r.value; this.auftrag = null; } }
    const baue = (z, art) => { if (sofort) z[art] = this.netz(z, art === 'nah'); else if (!this.auftrag) this.auftrag = { z, art, i: this.netzG(z, art === 'nah') }; };
    for (const b of this.bloecke.values()) {
      const db = Math.max(Math.abs(b.x - px), Math.abs(b.y - py)) - 1.5 * Z; // Abstand zum Blockrand
      let offen = db < 120 && b.zellen.some((z) => Math.hypot(z.x - px, z.y - py) < 170);
      if (offen) for (const z of b.zellen) if (!z.fern) { baue(z, 'fern'); if (!z.fern) offen = false; }
      b.netz.visible = !offen && db < weit;
      for (const z of b.zellen) {
        const d = Math.hypot(z.x - px, z.y - py), nah = offen && d < 150; if (nah && !z.nah) baue(z, 'nah');
        if (z.nah && d > 420) this.weg(z, 'nah'); if (z.fern && db > 300) this.weg(z, 'fern');
        const v = !!(nah && z.nah); if (z.nah) z.nah.visible = v; if (z.fern) z.fern.visible = offen && !v;
      }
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
