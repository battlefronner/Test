// Begehbare Buergerhaeuser: Kollision je Haus fest, Innenausbau (Waende, Decken, Treppen, Moebel, Licht) erst in Spielernaehe.
// Hauskoordinaten wie im Bauteil: lx laengs der Vorderseite, lz nach vorn (+ = Strasse), Hoehe ab Hausboden g0.
import { pbr } from './material.js';
import { Satz } from './bau.js';
import { MASSE } from './moebel.js';
const THREE = window.THREE, PI = Math.PI;
export const TUER = 1.3, GESCHOSS = 3, WAND = 0.5;
const AN = 24, AUS = 40; // Innenausbau anlegen / wieder abbauen (Meter zum Hausmittelpunkt)

export const zuWelt = (h, lx, lz) => { const c = Math.cos(h.yaw), q = Math.sin(h.yaw); return [h.x + lx * c + lz * q, h.y - (-lx * q + lz * c)]; };
export const zuHaus = (h, x, y) => { const c = Math.cos(h.yaw), q = Math.sin(h.yaw), dx = x - h.x, dz = -(y - h.y); return [dx * c - dz * q, dx * q + dz * c]; };
/** Gedrehter Quader im Haus als Kollisionskoerper; unten/oben ueber Hausboden */
export function block(h, lx, lz, w, d, unten, oben, extra, dreh = 0) {
  const yaw = h.yaw + dreh, c = Math.cos(yaw), q = Math.sin(yaw), [x, y] = zuWelt(h, lx, lz), hx = (Math.abs(c) * w + Math.abs(q) * d) / 2, hy = (Math.abs(q) * w + Math.abs(c) * d) / 2;
  return { minX: x - hx, maxX: x + hx, minY: y - hy, maxY: y + hy, bottom: h.g0 + unten, top: h.g0 + oben, haus: h, ob: { x, y, c, q, w: w / 2, d: d / 2 }, ...extra };
}
/** Hausboden ueber dem hoechsten Punkt der Grundflaeche; Treppenstufen vor der Tuer gleichen den Rest aus */
export function gruende(h, T) {
  let hoch = -1e9, tief = 1e9; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const [x, y] = zuWelt(h, (i / 4 - 0.5) * h.w, (j / 4 - 0.5) * h.d), z = T.height(x, y); hoch = Math.max(hoch, z); tief = Math.min(tief, z); }
  h.g0 = hoch + 0.06; h.sockel = h.g0 - tief + 0.8; h.stufe = 0;
  for (let i = 0; i < 4; i++) { const [x, y] = zuWelt(h, 0, h.d / 2 + 0.3 + h.stufe * 1.6), hub = h.g0 - T.height(x, y); h.stufe = Math.max(0, hub); }
  h.id = 'h' + Math.round(h.x) + '_' + Math.round(h.y); return h;
}
const aussen = (h) => h.floors * GESCHOSS + 1.6;
/** Feste Koerper eines Hauses. nurAndere: Personen und Tiere laufen nicht hinein, solange der Spieler nicht drin ist */
export function hausKoerper(h) {
  const o = aussen(h), w = h.w, d = h.d, W = WAND, s = (w - TUER) / 2, f = { wand: true };
  const k = [block(h, 0, 0, w, d, -1, o, { nurAndere: true }), block(h, 0, -d / 2 + W / 2, w, W, -1, o, f), block(h, -w / 2 + W / 2, 0, W, d, -1, o, f), block(h, w / 2 - W / 2, 0, W, d, -1, o, f), block(h, -(TUER + s) / 2, d / 2 - W / 2, s, W, -1, o, f), block(h, (TUER + s) / 2, d / 2 - W / 2, s, W, -1, o, f), block(h, 0, d / 2 - W / 2, TUER, W, 2.25, o, f)];
  k.push(block(h, 0, 0, w, d, -0.4, 0, { tritt: true })); // Fussboden
  if (h.stufe > 0.15) { const l = h.stufe * 1.6; k.push(block(h, 0, d / 2 + l / 2, TUER + 0.7, l, -h.stufe, 0, { rampe: [1, -1] })); }
  return k;
}
/** Hoehe eines begehbaren Koerpers an einem Ort oder null */
export function trittHoehe(c, x, y) {
  const o = c.ob, dx = x - o.x, dz = -(y - o.y), a = dx * o.c - dz * o.q, b = dx * o.q + dz * o.c; if (Math.abs(a) > o.w || Math.abs(b) > o.d) return null;
  if (!c.rampe) return c.top; const [achse, sinn] = c.rampe, t = achse ? b / o.d : a / o.w; return c.bottom + (c.top - c.bottom) * (0.5 + 0.5 * t * sinn);
}

// Treppe von Geschoss g nach g+1: abwechselnd linke und rechte Wand
const treppe = (h, g) => { const iw = h.w - 2 * WAND, id = h.d - 2 * WAND, s = g % 2 ? 1 : -1, lauf = Math.min(3.9, id - 2.1), von = s < 0 ? id / 2 - 1.1 : -id / 2 + 1.1; return { s, x: s * (iw / 2 - 0.5), b: 0.95, von, bis: von + s * lauf, lauf }; };

export class Wohnungen {
  constructor(W, haeuser) {
    this.W = W; this.haeuser = haeuser; this.aktiv = new Map(); this.gitter = new Map(); this.haus = null;
    for (const h of haeuser) { const k = Math.floor(h.x / 64) + ':' + Math.floor(h.y / 64); if (!this.gitter.has(k)) this.gitter.set(k, []); this.gitter.get(k).push(h); }
  }
  *nahe(x, y, r) { for (let i = Math.floor((x - r) / 64); i <= Math.floor((x + r) / 64); i++) for (let j = Math.floor((y - r) / 64); j <= Math.floor((y + r) / 64); j++) for (const h of this.gitter.get(i + ':' + j) || []) if (Math.hypot(h.x - x, h.y - y) < r) yield h; }
  innen(h, x, y, rand = 0) { const [a, b] = zuHaus(h, x, y); return Math.abs(a) < h.w / 2 - rand && Math.abs(b) < h.d / 2 - rand; }
  /** Haus an diesem Ort (nur ausgebaute) */
  bei(x, y) { for (const h of this.aktiv.keys()) if (this.innen(h, x, y, 0.1)) return h; return null; }
  update(px, py) {
    let bau = 2; const v = []; for (const h of this.nahe(px, py, AN)) if (!this.aktiv.has(h)) v.push([Math.hypot(h.x - px, h.y - py), h]); v.sort((a, b) => a[0] - b[0]);
    for (const [d, h] of v) if (bau-- > 0 || d < 12) this.ausbau(h);
    for (const [h, A] of this.aktiv) { const d = Math.hypot(h.x - px, h.y - py); if (d > AUS) this.abbau(h); else A.inhalt.visible = this.innen(h, px, py, -0.6) || (h.offen && d < 22); }
    this.haus = this.bei(px, py); return this.haus;
  }
  tick(dt) { for (const [h, A] of this.aktiv) { const ziel = h.offen ? -1.75 : 0; if (Math.abs(A.tuer.rotation.y - ziel) > 0.002) A.tuer.rotation.y += Math.max(-dt * 4, Math.min(dt * 4, ziel - A.tuer.rotation.y)); } }
  tuer(h, offen = !h.offen) { h.offen = offen; const A = this.aktiv.get(h); if (A) { A.blatt.aus = offen; if (offen) A.inhalt.visible = true; } }
  /** Naechste Tuer oder Truhe in Reichweite */
  ziel(x, y, z) {
    let best = null; for (const [h, A] of this.aktiv) {
      const [tx, ty] = zuWelt(h, 0, h.d / 2 - 0.1), d = Math.hypot(tx - x, ty - y); if (d < 1.9 && Math.abs(z - h.g0) < 1.6 && (!best || d < best.d)) best = { kind: 'tuer', h, d, label: h.offen ? 'Tür schließen' : 'Tür öffnen' };
      if (this.innen(h, x, y)) for (const t of A.truhen) { const q = Math.hypot(t.x - x, t.y - y); if (q < 1.7 && Math.abs(z - t.z) < 1 && (!best || q < best.d)) best = { kind: 'hausTruhe', h, d: q, label: 'Truhe durchsuchen (Diebstahl)' }; }
    } return best;
  }
  /** Naechster Wegpunkt fuer eine Person, die jemanden in oder ausserhalb eines Hauses verfolgt */
  weg(f, fz, tx, ty, tz) {
    const hz = this.bei(tx, ty), hf = this.bei(f.x, f.y); if (!hz && !hf) return null;
    const h = hf || hz, [a, b] = zuHaus(h, f.x, f.y), punkt = (lx, lz) => { const [x, y] = zuWelt(h, lx, lz); return { x, y, h }; }, vorn = h.d / 2;
    if (hf && hf === hz) { // gleiches Haus: erst ganz durch die Tuer, dann gegebenenfalls zur Treppe
      if (b > vorn - 0.95 && fz - h.g0 < 1) return punkt(0, vorn - 1.5); const rest = (((fz - h.g0) % GESCHOSS) + GESCHOSS) % GESCHOSS, aufTreppe = rest > 0.02 && rest < GESCHOSS - 0.02;
      if (Math.abs(fz - tz) < (aufTreppe ? 0.02 : 1.2)) { const k = Math.round((fz - h.g0) / GESCHOSS) - 1; if (k < 0 || k > h.floors - 2) return null; const t = treppe(h, k); /* oben angekommen: erst am Gelaender vorbei */ return Math.abs(a - t.x) < 0.95 && (b - t.bis) * t.s > -0.4 && (b - t.bis) * t.s < 0.9 ? punkt(t.x - t.s * 1.15, t.bis + t.s * 0.6) : null; } const auf = tz > fz, g = Math.max(0, Math.min(h.floors - 2, auf ? Math.floor((fz - h.g0 + 0.1) / GESCHOSS) : Math.ceil((fz - h.g0 - 0.1) / GESCHOSS) - 1)), t = treppe(h, g), start = auf ? t.von - t.s * 0.45 : t.bis + t.s * 0.45, ende = auf ? t.bis + t.s * 0.5 : t.von - t.s * 0.5;
      const spur = Math.abs(a - t.x) < 0.8 && (b - Math.min(t.von, t.bis)) > -0.55 && (b - Math.max(t.von, t.bis)) < 0.55, soll = h.g0 + GESCHOSS * (g + Math.max(0, Math.min(1, (b - t.von) * t.s / t.lauf))), drauf = spur && Math.abs(a - t.x) < 0.45 && Math.abs(fz - soll) < 0.7; if (spur && !drauf && soll - fz >= 0.7) return punkt(t.x - t.s * 1.15, b); /* unter der Treppe: seitlich heraus */ if (!drauf && auf && (b - start) * t.s > 0.35 && Math.abs(a - t.x) < 2) return punkt(t.x - t.s * 1.15, start); return drauf ? punkt(t.x, ende) : punkt(t.x, start);
    }
    if (hf) { // hinaus; erst ins Erdgeschoss
      if (fz - h.g0 > 1) { const g = Math.max(0, Math.ceil((fz - h.g0 - 0.1) / GESCHOSS) - 1), t = treppe(h, g), spur = Math.abs(a - t.x) < 0.8 && (b - Math.min(t.von, t.bis)) > -0.55 && (b - Math.max(t.von, t.bis)) < 0.55, soll = h.g0 + GESCHOSS * (g + Math.max(0, Math.min(1, (b - t.von) * t.s / t.lauf))), drauf = Math.abs(a - t.x) < 0.45 && spur && Math.abs(fz - soll) < 0.7; return punkt(t.x, drauf ? t.von - t.s * 0.5 : t.bis + t.s * 0.45); }
      return Math.abs(a) < 0.4 || b > vorn - 0.6 ? punkt(0, vorn + 1.2) : punkt(0, vorn - 1.1);
    }
    if (b < vorn + 0.2 && Math.abs(a) > 0.45) return punkt((a < 0 ? -1 : 1) * (h.w / 2 + 1), Math.abs(a) > h.w / 2 + 0.4 ? vorn + 1.4 : b); // um die Hausecke
    return Math.abs(a) < 0.4 && b < vorn + 1.6 ? punkt(0, vorn - 1.3) : punkt(0, vorn + 1.1);
  }

  abbau(h) {
    const A = this.aktiv.get(h), W = this.W; this.aktiv.delete(h); W.scene.remove(A.gruppe); A.eigen.forEach((g) => g.dispose());
    for (const [l, q] of [[W.lampen, A.lampen], [W.flammen, A.flammen]]) for (const e of q) { const i = l.indexOf(e); if (i >= 0) l.splice(i, 1); }
  }
  ausbau(h) {
    const W = this.W, G = new THREE.Group(), I = new THREE.Group(), A = { gruppe: G, inhalt: I, koerper: [], lampen: [], flammen: [], truhen: [], eigen: [] }; G.position.set(h.x, h.g0, -h.y); G.rotation.y = h.yaw; G.add(I);
    let r = (h.seed % 2147483000) + 7; for (let i = 0; i < 3; i++) r = (r * 16807) % 2147483647; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const iw = h.w - 2 * WAND, id = h.d - 2 * WAND, s = new Satz(), putz = pbr('putz', [0x8a7f6c, 0x7f7462, 0x948a78][h.seed % 3]), holz = pbr('bretter', 0x4a3424), dunkel = pbr('bretter', 0x33251b), diele = pbr('dielen', 0x6a5844), stein = pbr('platten', 0x6a6258), zu = (b) => A.koerper.push(b);
    // Tuerblatt mit Angel links
    { const t = new Satz(), e = pbr('bretter', 0x16120f); t.box(dunkel, TUER - 0.04, 2.2, 0.08, TUER / 2, 1.1, 0); for (const y of [0.45, 1.75]) for (const v of [-1, 1]) t.box(e, TUER - 0.2, 0.08, 0.02, TUER / 2 - 0.05, y, v * 0.05); for (const v of [-1, 1]) t.box(e, 0.05, 0.18, 0.05, TUER - 0.16, 1.05, v * 0.07); const g = new THREE.Group(); t.in(g); g.position.set(-TUER / 2, 0.02, h.d / 2 - 0.42); G.add(g); A.tuer = g; g.rotation.y = h.offen ? -1.75 : 0; A.blatt = block(h, 0, h.d / 2 - 0.42, TUER, 0.12, -0.5, 2.25, { aus: !!h.offen }); zu(A.blatt); }
    s.box(h.seed % 5 < 2 ? stein : diele, iw, 0.08, id, 0, -0.035, 0); s.box(dunkel, TUER, 0.07, WAND + 0.1, 0, -0.03, h.d / 2 - WAND / 2);
    for (const [w, d, x, z] of [[iw, 0.05, 0, -id / 2 + 0.02], [0.05, id, -iw / 2 + 0.02, 0], [0.05, id, iw / 2 - 0.02, 0], [(iw - TUER) / 2, 0.05, -(iw + TUER) / 4, id / 2 - 0.02], [(iw - TUER) / 2, 0.05, (iw + TUER) / 4, id / 2 - 0.02]]) { const hh = h.floors * GESCHOSS - 0.05; s.box(putz, w, hh, d, x, hh / 2, z); }
    s.box(putz, TUER + 0.1, h.floors * GESCHOSS - 2.3, 0.05, 0, (h.floors * GESCHOSS + 2.3) / 2, id / 2 - 0.02);
    // Fenster von innen: Rahmen mit Lichtflaeche
    for (let g = 0; g < h.floors; g++) for (const [x, z, q] of [[-iw * 0.31, id / 2 - 0.06, 0], [iw * 0.31, id / 2 - 0.06, 0], [iw * 0.2, -id / 2 + 0.06, 0]]) { const y = g * GESCHOSS + 1.7; void q; s.box(W.fensterInnen, 0.8, 1, 0.02, x, y, z); for (const e of [-1, 1]) { s.box(dunkel, 0.1, 1.2, 0.09, x + e * 0.45, y, z); s.box(dunkel, 1, 0.1, 0.09, x, y + e * 0.55, z); } s.box(dunkel, 0.04, 1, 0.05, x, y, z); s.box(dunkel, 0.8, 0.04, 0.05, x, y, z); }
    // Decken mit Treppenloch, Balken, Treppen und Gelaender
    for (let g = 0; g < h.floors - 1; g++) {
      const t = treppe(h, g), y = (g + 1) * GESCHOSS, /* Decke ueberlappt die oberste Stufe um 3 cm, sonst faellt man durch die Fuge */ lo = Math.min(t.von, t.bis) - (t.s > 0 ? -0.75 : -0.03), hi = Math.max(t.von, t.bis) + (t.s > 0 ? -0.03 : -0.75), lb = t.b + 0.12, platte = (x0, x1, z0, z1) => { if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return; const w = x1 - x0, d = z1 - z0; s.box(diele, w, 0.12, d, (x0 + x1) / 2, y - 0.06, (z0 + z1) / 2); zu(block(h, (x0 + x1) / 2, (z0 + z1) / 2, w, d, y - 0.14, y, { tritt: true })); };
      const li = t.s < 0 ? -iw / 2 : iw / 2 - lb, re = li + lb; platte(-iw / 2, li, -id / 2, id / 2); platte(re, iw / 2, -id / 2, id / 2); platte(li, re, -id / 2, lo); platte(li, re, hi, id / 2);
      const n = Math.max(3, Math.round(iw / 1.6)); for (let i = 1; i < n; i++) { const x = -iw / 2 + i * iw / n; if (x > li - 0.1 && x < re + 0.1) continue; s.box(holz, 0.17, 0.2, id, x, y - 0.22, 0); }
      const st = 14, l = t.lauf / st; for (let i = 0; i < st; i++) { const yy = g * GESCHOSS + (i + 1) * GESCHOSS / st, z = t.von + t.s * (i + 0.5) * l; s.box(diele, t.b, 0.05, l + 0.04, t.x, yy - 0.025, z); s.box(holz, t.b - 0.06, GESCHOSS / st, 0.025, t.x, yy - GESCHOSS / st / 2 - 0.02, z - t.s * l / 2); }
      const w = Math.atan2(GESCHOSS, t.lauf), sl = Math.hypot(GESCHOSS, t.lauf), ix = t.x - t.s * (t.b / 2 + 0.02), zm = (t.von + t.bis) / 2; s.box(dunkel, 0.07, 0.26, sl, ix, g * GESCHOSS + 1.42, zm, 0, -t.s * w); s.box(holz, 0.06, 0.07, sl, ix, g * GESCHOSS + 2.4, zm, 0, -t.s * w); for (let i = 0; i <= 4; i++) s.box(holz, 0.06, 0.95, 0.06, ix, g * GESCHOSS + i / 4 * GESCHOSS * 0.94 + 0.55, t.von + t.s * t.lauf * i / 4);
      zu(block(h, t.x, zm, t.b, t.lauf, g * GESCHOSS, y, { rampe: [1, t.s] }));
      // Gelaender oben an der offenen Laengsseite und am Kopfende
      const gx = t.s < 0 ? re + 0.04 : li - 0.04, gl = hi - lo; for (const yy of [0.5, 0.95]) s.box(holz, 0.06, 0.07, gl, gx, y + yy, (lo + hi) / 2); for (let i = 0; i <= 4; i++) s.box(holz, 0.07, 0.95, 0.07, gx, y + 0.47, lo + gl * i / 4); zu(block(h, gx, (lo + hi) / 2, 0.06, gl, y, y + 0.95));
      const kz = t.s < 0 ? hi + 0.02 : lo - 0.02; s.box(holz, lb, 0.07, 0.06, (li + re) / 2, y + 0.95, kz); s.box(holz, lb, 0.07, 0.06, (li + re) / 2, y + 0.5, kz); zu(block(h, (li + re) / 2, kz, lb, 0.06, y, y + 0.95));
    }
    { const n = Math.max(2, Math.round(iw / 2.6)), y = h.floors * GESCHOSS; for (let i = 1; i < n; i++) s.box(holz, 0.2, 0.24, id, -iw / 2 + i * iw / n, y - 0.1, 0); }
    // Moebel
    const E = W.einrichtung, belegt = h.floors > 1 ? [0] : [], frei = (g, x, z, w, d) => { for (const k of [g - 1, g]) if (k >= 0 && k < h.floors - 1) { const t = treppe(h, k); if (Math.abs(x - t.x) < w / 2 + t.b / 2 + 0.15 && z + d / 2 > Math.min(t.von, t.bis) - 0.95 && z - d / 2 < Math.max(t.von, t.bis) + 0.95) return false; } return !(g === 0 && Math.abs(x) < w / 2 + 0.75 && z + d / 2 > id / 2 - 1.5); }; void belegt;
    const stell = (m, g, x, z, dreh = 0, k = 1, auf = 0) => { const q = MASSE[m], s0 = Math.abs(Math.sin(dreh)), c0 = Math.abs(Math.cos(dreh)); if (q) { const w = (q[0] * c0 + q[1] * s0) * k, d = (q[0] * s0 + q[1] * c0) * k; if (!auf && !frei(g, x, z, w, d)) return false; if (!auf && q[2] * k >= 0.45) zu(block(h, x, z, w, d, g * GESCHOSS, g * GESCHOSS + q[2] * k)); } const o = E.kopie(m); if (o) { o.position.set(x, g * GESCHOSS + auf, z); o.rotation.y = dreh; o.scale.setScalar(k); I.add(o); } return true; };
    const licht = (g, x, z, auf, kraft = 1.2, farbe = 0xff9a4a, weit = 9) => { const [wx, wy] = zuWelt(h, x, z), l = { x: wx, y: wy, h: h.g0 + g * GESCHOSS + auf, farbe: new THREE.Color(farbe), kraft, weite: weit, nacht: false, haus: h }; W.lampen.push(l); A.lampen.push(l); };
    const rueck = -id / 2, art = h.seed % 6, L = -iw / 2, Re = iw / 2;
    const kamin = (g, x) => { const z = rueck + 0.55, st = pbr('bruch', 0x5a5248), y = g * GESCHOSS; if (!frei(g, x, z, 1.9, 1.1)) return; for (const e of [-1, 1]) s.box(st, 0.35, 1.3, 0.85, x + e * 0.72, y + 0.65, z - 0.1); s.box(st, 1.9, 0.3, 0.95, x, y + 1.4, z - 0.08); s.box(st, 1.3, 1.5, 0.7, x, y + 2.25, z - 0.2); s.box(st, 1.1, 0.1, 0.8, x, y + 0.05, z); s.box(holz, 0.7, 0.12, 0.12, x, y + 0.16, z, 0.2); s.box(holz, 0.6, 0.11, 0.11, x, y + 0.26, z + 0.05, -0.4); zu(block(h, x, z, 1.8, 0.95, y, y + 2.9)); const [wx, wy] = zuWelt(h, x, z), f = [wx, h.g0 + y + 0.2, wy, 0.75, false]; W.flammen.push(f); A.flammen.push(f); licht(g, x, z + 0.7, 0.9, 1.9, 0xff7a30, 12); };
    const tisch = (g, x, z) => { if (!stell('tisch', g, x, z)) return; stell('stuhl', g, x, z + 0.75, 0); stell('stuhl', g, x, z - 0.75, PI); stell('laterne', g, x + 0.2, z, 0.4, 0.7, 0.8); licht(g, x, z, 1.35); };
    const truhe = (g, x, z, dreh) => { if (!stell('truhe', g, x, z, dreh)) return; const [wx, wy] = zuWelt(h, x, z); A.truhen.push({ x: wx, y: wy, z: h.g0 + g * GESCHOSS }); };
    kamin(0, h.floors > 1 ? iw * 0.05 : -iw * 0.22); tisch(0, h.floors > 1 ? iw * 0.12 : -iw * 0.05, id * 0.02);
    if (art < 3) { stell('regal', 0, Re - 0.34, id * 0.12, -PI / 2); stell('fass', 0, Re - 0.5, rueck + 0.5); stell('kiste', 0, Re - 0.55, rueck + 1.4, 0.2, 1.1); stell('eimer', 0, Re - 0.5, id / 2 - 0.7); } // Kueche und Vorraete
    else if (art < 5) { stell('regal', 0, Re - 0.34, rueck + 1.2, -PI / 2); stell('regal', 0, Re - 0.34, rueck + 2.7, -PI / 2); stell('fass', 0, Re - 0.5, id / 2 - 0.6); stell('fass', 0, Re - 1.3, id / 2 - 0.6); stell('kiste', 0, Re - 0.6, id / 2 - 1.7, 1.4, 1.2); } // Lager
    else { stell('tisch', 0, Re - 0.5, id * 0.1, PI / 2, 1.1); stell('regal', 0, Re - 0.34, rueck + 1, -PI / 2); stell('hocker', 0, Re - 1.3, id * 0.1); stell('fass', 0, Re - 0.5, id / 2 - 0.6); } // Werkstatt
    if (h.floors === 1) { stell('bett', 0, L + 0.8, rueck + 1.1); truhe(0, L + 0.35, id * 0.12, PI / 2); stell('kommode', 0, L + 0.36, id / 2 - 1, PI / 2); }
    for (let g = 1; g < h.floors; g++) { const e = g % 2 ? 1 : -1; for (const z of [rueck + 1.1, rueck + 3.4]) stell('bett', g, e * (iw / 2 - 1.1), z, -e * PI / 2); truhe(g, e * (iw / 2 - 0.4), id / 2 - 0.8, -e * PI / 2); stell(R() < 0.5 ? 'schrank' : 'kommode', g, -e * iw * 0.08, rueck + 0.6); if (iw > 8) tisch(g, 0, id / 2 - 1.6); else { stell('kommode', g, e * iw * 0.05, id / 2 - 0.35, PI); stell('laterne', g, e * iw * 0.05, id / 2 - 0.35, 0, 0.7, 1.21); licht(g, e * iw * 0.05, id / 2 - 0.6, 1.7); } }
    for (const [m, geo] of s.bauen()) { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; I.add(o); A.eigen.push(geo); }
    A.inhalt.visible = false; W.scene.add(G); this.aktiv.set(h, A);
  }
}
