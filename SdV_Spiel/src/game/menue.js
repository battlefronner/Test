import { ichAnsicht } from './gestalt.js';
// Karte und Gegenstandssymbole. Reine Darstellung: liest Welt und Daten, aendert nichts.
const THREE = window.THREE, M = 8000, TAU = Math.PI * 2;
const TINTE = '#33241a', WEITE = { gate: 330, village: 420, farm: 320, wild: 620, road: 380, market: 420, hq: 380, ruin: 380, entrance: 240, interior: 0 };

let grund = null; // Gelaende ohne Orte, einmal je Spielstart
function gelaende(T, sonne = [-0.6, 0.8]) {
  const N = 800, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), H = new Float32Array(N * N); let r = 7; const zufall = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = T.height((i + 0.5) * M / N, M - (j + 0.5) * M / N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, h = H[k], land = T.inside((i + 0.5) * M / N, M - (j + 0.5) * M / N), q = k * 4, korn = zufall() - 0.5;
    if (!land) { let nah = false; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < N && y < N && T.inside((x + 0.5) * M / N, M - (y + 0.5) * M / N)) nah = true; } const v = nah ? 1.12 : 1; im.data.set([112 * v + korn * 6, 122 * v + korn * 6, 112 * v + korn * 6, 255], q); continue; }
    const dx = (H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)]) / 20, dy = (H[Math.max(0, j - 1) * N + i] - H[Math.min(N - 1, j + 1) * N + i]) / 20;
    const s = Math.max(0.62, Math.min(1.22, 1 - (dx * sonne[0] * -1 + dy * sonne[1]) * 1.5)) * (1 - Math.min(0.12, h / 900)) + korn * 0.045; im.data.set([198 * s, 176 * s, 132 * s, 255], q);
  }
  g.putImageData(im, 0, 0); return c;
}
let papier = null;
function pergament() {
  if (papier) return papier; const c = papier = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#a8926a'; g.fillRect(0, 0, 256, 256); let r = 11; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { const x = R() * 256, y = R() * 256, d = 8 + R() * 40, hell = R() < 0.5; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, d); q.addColorStop(0, hell ? 'rgba(206,184,140,.10)' : 'rgba(84,62,36,.09)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x + ox - d, y + oy - d, 2 * d, 2 * d); } }
  for (let i = 0; i < 900; i++) { g.fillStyle = R() < 0.5 ? 'rgba(60,42,24,.10)' : 'rgba(230,210,170,.10)'; g.fillRect(R() * 256, R() * 256, 1 + R() * 5, 1); } return c;
}
/** Ortszeichen: Turm, Haus, Zelt ... in Tusche */
function zeichen(g, art, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k); g.lineWidth = 1.3; g.strokeStyle = TINTE; g.fillStyle = '#e2cd9c'; g.lineJoin = 'round'; const pfad = (...p) => { g.beginPath(); p.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); g.stroke(); };
  if (art === 'hq') { pfad([-8, 6], [-8, -5], [-5, -5], [-5, -8], [-2, -8], [-2, -5], [2, -5], [2, -8], [5, -8], [5, -5], [8, -5], [8, 6]); g.fillStyle = TINTE; g.fillRect(-1.8, 0.5, 3.6, 5.5); }
  else if (art === 'gate') { pfad([-9, 6], [-9, -7], [-4, -7], [-4, -3], [4, -3], [4, -7], [9, -7], [9, 6]); g.fillStyle = TINTE; g.beginPath(); g.arc(0, 2, 2.8, Math.PI, 0); g.lineTo(2.8, 6); g.lineTo(-2.8, 6); g.fill(); }
  else if (art === 'market') { pfad([-8, 6], [-8, -1], [8, -1], [8, 6]); g.fillStyle = '#8a3a24'; pfad([-9.5, -1], [-6, -7], [6, -7], [9.5, -1]); }
  else if (art === 'village' || art === 'farm') { for (const [a, b] of art === 'farm' ? [[0, 0]] : [[-6, 2], [5, 3], [0, -4]]) { g.fillStyle = '#e2cd9c'; pfad([a - 4, b + 4], [a - 4, b], [a + 4, b], [a + 4, b + 4]); g.fillStyle = '#8a5a34'; pfad([a - 5, b], [a, b - 4.5], [a + 5, b]); } }
  else if (art === 'wild') { for (const [a, b] of [[-5, 3], [5, 3], [0, -2]]) { g.fillStyle = '#5c6a3c'; pfad([a - 4, b + 3], [a, b - 7], [a + 4, b + 3]); } }
  else if (art === 'ruin') { pfad([-7, 6], [-7, -6], [-4, -3], [-2, -7], [-1, 6]); pfad([2, 6], [2, 0], [4, -2], [6, 1], [7, 6]); }
  else if (art === 'entrance') { g.fillStyle = TINTE; g.beginPath(); g.arc(0, 0, 6, Math.PI, 0); g.lineTo(6, 6); g.lineTo(-6, 6); g.closePath(); g.fill(); }
  else { g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); g.stroke(); }
  g.restore();
}
export class Karte {
  /** o: {D, W, world, ich:{x,y,yaw}, ziel:{x,y}|null} · sicht: {x,y,s} Mitte in Metern, s Pixel je Meter */
  constructor(canvas, o, sicht) {
    this.c = canvas; this.o = o; this.v = sicht; const b = canvas.getBoundingClientRect(); this.pr = Math.min(2, window.devicePixelRatio || 1); this.w = b.width; this.h = b.height; canvas.width = b.width * this.pr; canvas.height = b.height * this.pr;
    if (!grund || grund.T !== o.world.T) grund = { T: o.world.T, c: gelaende(o.world.T) };
    this.orte = o.D.locations.filter((l) => o.W.knownLocations[l.id] && l.type !== 'interior'); this.nebel(); this.grenzen(); this.male(); this.bedienen();
  }
  /** Unerforschtes liegt unter blankem Pergament; bekannt sind Orte, die Wege zwischen ihnen und die eigene Umgebung */
  nebel() {
    const N = 640, f = N / M, c = this.n = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = g.createPattern(pergament(), 'repeat'); g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'destination-out';
    const loch = (x, y, r) => { const q = g.createRadialGradient(x * f, N - y * f, r * f * 0.55, x * f, N - y * f, r * f); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect((x - r) * f, N - (y + r) * f, 2 * r * f, 2 * r * f); };
    const K = new Map(this.orte.map((l) => [l.id, l])); this.loecher = []; const auf = (x, y, r) => { loch(x, y, r); this.loecher.push([x, y, r * 0.8]); };
    for (const l of this.orte) auf(l.x_m, l.y_m, WEITE[l.type] || 380); auf(this.o.ich.x, this.o.ich.y, 320); this.wege = this.o.D.world.connections.filter((e) => e.type !== 'tunnel' && K.has(e.a) && K.has(e.b)).map((e) => [K.get(e.a), K.get(e.b), e.type]);
    for (const [a, b] of this.wege) { const d = Math.hypot(a.x_m - b.x_m, a.y_m - b.y_m), n = Math.ceil(d / 120); for (let i = 1; i < n; i++) auf(a.x_m + (b.x_m - a.x_m) * i / n, a.y_m + (b.y_m - a.y_m) * i / n, 190); }
  }
  bekannt(x, y) { return this.loecher.some(([a, b, r]) => Math.abs(a - x) < r && Math.abs(b - y) < r && Math.hypot(a - x, b - y) < r); }
  grenzen() { const v = this.v, k = Math.min(this.w, this.h) / M; v.s = Math.max(k * 0.95, Math.min(1.6, v.s)); v.x = Math.max(0, Math.min(M, v.x)); v.y = Math.max(0, Math.min(M, v.y)); }
  px(x) { return (x - this.v.x) * this.v.s + this.w / 2; } py(y) { return (this.v.y - y) * this.v.s + this.h / 2; }
  male() {
    const g = this.c.getContext('2d'), { D, world, ich, ziel } = this.o, s = this.v.s, X = (x) => this.px(x), Y = (y) => this.py(y); g.setTransform(this.pr, 0, 0, this.pr, 0, 0); g.imageSmoothingEnabled = true; g.fillStyle = '#6f6248'; g.fillRect(0, 0, this.w, this.h); g.drawImage(grund.c, X(0), Y(M), M * s, M * s);
    const linie = (P, zu) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); if (zu) g.closePath(); g.stroke(); };
    const sicht = (x, y, r = 20) => X(x) > -r && X(x) < this.w + r && Y(y) > -r && Y(y) < this.h + r;
    g.lineCap = 'round'; for (const [a, b, t] of this.wege) { g.strokeStyle = 'rgba(70,48,28,.75)'; g.lineWidth = Math.max(1.6, (t === 'street' ? 10 : 7) * s); g.setLineDash(t === 'street' ? [] : [Math.max(6, 26 * s), Math.max(5, 16 * s)]); linie([[a.x_m, a.y_m], [b.x_m, b.y_m]]); } g.setLineDash([]);
    if (s > 0.09) { g.lineWidth = 0.6; for (const h of world.stadt.haeuser) { if (!sicht(h.x, h.y, 14)) continue; g.save(); g.translate(X(h.x), Y(h.y)); g.rotate(-h.yaw); g.fillStyle = h.seed % 3 ? '#8c6a48' : '#7a5238'; const w = h.w * s, d = h.d * s; g.fillRect(-w / 2, -d / 2, w, d); if (s > 0.3) { g.strokeStyle = 'rgba(40,26,16,.8)'; g.strokeRect(-w / 2, -d / 2, w, d); g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(w / 2, 0); g.stroke(); } g.restore(); } }
    if (s > 0.07) { g.fillStyle = 'rgba(70,84,44,.8)'; const k = Math.max(1.4, 4 * s); for (const t of world.baeume) if (sicht(t[0], t[1], 6)) { const x = X(t[0]), y = Y(t[1]); g.beginPath(); g.moveTo(x - k, y + k); g.lineTo(x, y - k * 1.5); g.lineTo(x + k, y + k); g.fill(); } }
    g.drawImage(this.n, X(0), Y(M), M * s, M * s);
    g.strokeStyle = 'rgba(51,36,26,.6)'; g.lineWidth = 1.4; linie(D.world.coast_polygon, true); g.strokeStyle = TINTE; g.lineWidth = Math.max(2.4, 9 * s); linie(D.world.city_polygon, true); g.strokeStyle = 'rgba(226,205,156,.55)'; g.lineWidth = Math.max(0.8, 3 * s); linie(D.world.city_polygon, true);
    // Orte: Zeichen, dann Namen ohne Ueberlappung
    const k = Math.max(0.8, Math.min(1.5, 0.75 + s * 1.6)), belegt = [], sorte = { hq: 0, gate: 1, market: 0, village: 0 }; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const l of this.orte) if (sicht(l.x_m, l.y_m)) { zeichen(g, l.type, X(l.x_m), Y(l.y_m), k); belegt.push([X(l.x_m) - 9 * k, Y(l.y_m) - 8 * k, X(l.x_m) + 9 * k, Y(l.y_m) + 7 * k]); }
    for (const l of [...this.orte].sort((a, b) => (sorte[a.type] ?? 2) - (sorte[b.type] ?? 2))) { if (!sicht(l.x_m, l.y_m)) continue; g.font = 'italic ' + Math.round(12 + Math.min(4, s * 8)) + 'px Georgia,serif'; const w = g.measureText(l.name).width / 2 + 3; for (const [dx, dy] of [[0, 17 * k], [0, -17 * k], [w + 12 * k, 0], [-w - 12 * k, 0]]) { const x = X(l.x_m) + dx, y = Y(l.y_m) + dy, r = [x - w, y - 8, x + w, y + 8]; if (belegt.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue; belegt.push(r); g.lineWidth = 3.4; g.strokeStyle = 'rgba(226,205,156,.85)'; g.strokeText(l.name, x, y); g.fillStyle = l.id === this.wahl ? '#8a1e12' : TINTE; g.fillText(l.name, x, y); break; } }
    if (ziel) { const m = 14, x = Math.max(m, Math.min(this.w - m, X(ziel.x))), y = Math.max(m, Math.min(this.h - m, Y(ziel.y))); g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = '#c9a040'; g.strokeStyle = TINTE; g.lineWidth = 2; g.fillRect(-6, -6, 12, 12); g.strokeRect(-6, -6, 12, 12); g.restore(); }
    g.save(); g.translate(X(ich.x), Y(ich.y)); g.rotate(ich.yaw); g.fillStyle = '#9a1e16'; g.strokeStyle = '#f3e6c4'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.fill(); g.stroke(); g.restore();
    // Massstab und Windrose
    let m = 100; for (const q of [200, 500, 1000, 2000]) if (q * s < 150) m = q; g.fillStyle = 'rgba(226,205,156,.8)'; g.fillRect(10, this.h - 34, m * s + 20, 26); g.fillStyle = TINTE; g.fillRect(20, this.h - 15, m * s, 3); g.font = '11px Georgia,serif'; g.fillText(m < 1000 ? m + ' m' : m / 1000 + ' km', 20 + m * s / 2, this.h - 24);
    g.save(); g.translate(this.w - 34, 40); for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); const l = i % 2 ? 12 : 22; g.beginPath(); g.moveTo(0, -l); g.lineTo(3.6, -3.6); g.lineTo(0, 0); g.closePath(); g.fillStyle = TINTE; g.fill(); g.beginPath(); g.moveTo(0, -l); g.lineTo(-3.6, -3.6); g.lineTo(0, 0); g.closePath(); g.fillStyle = '#e2cd9c'; g.fill(); g.strokeStyle = TINTE; g.lineWidth = 0.7; g.stroke(); g.restore(); } g.fillStyle = TINTE; g.font = 'bold 12px Georgia,serif'; g.fillText('N', 0, -30); g.restore();
  }
  zoom(f, x = this.w / 2, y = this.h / 2) { const v = this.v, wx = v.x + (x - this.w / 2) / v.s, wy = v.y - (y - this.h / 2) / v.s; v.s *= f; this.grenzen(); v.x = wx - (x - this.w / 2) / v.s; v.y = wy + (y - this.h / 2) / v.s; this.grenzen(); this.male(); }
  mitte(x = this.o.ich.x, y = this.o.ich.y) { this.v.x = x; this.v.y = y; this.grenzen(); this.male(); }
  bedienen() {
    const c = this.c, ort = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }; let zug = null, weg = 0; const finger = new Map();
    c.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); this.zoom(e.deltaY < 0 ? 1.25 : 0.8, ...ort(e)); }, { passive: false });
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); finger.set(e.pointerId, ort(e)); zug = ort(e); weg = 0; });
    c.addEventListener('pointermove', (e) => { if (!finger.has(e.pointerId)) return; const p = ort(e); if (finger.size === 2) { const vor = [...finger.values()], a = Math.hypot(vor[0][0] - vor[1][0], vor[0][1] - vor[1][1]); finger.set(e.pointerId, p); const n = [...finger.values()], b = Math.hypot(n[0][0] - n[1][0], n[0][1] - n[1][1]); if (a > 0) this.zoom(b / a, (n[0][0] + n[1][0]) / 2, (n[0][1] + n[1][1]) / 2); weg = 99; return; } finger.set(e.pointerId, p); weg += Math.abs(p[0] - zug[0]) + Math.abs(p[1] - zug[1]); this.v.x -= (p[0] - zug[0]) / this.v.s; this.v.y += (p[1] - zug[1]) / this.v.s; zug = p; this.grenzen(); this.male(); });
    const los = (e) => { if (!finger.delete(e.pointerId)) return; if (finger.size) { zug = [...finger.values()][0]; return; } if (weg < 6) { const [x, y] = ort(e); let b = null, d = 22; for (const l of this.orte) { const q = Math.hypot(this.px(l.x_m) - x, this.py(l.y_m) - y); if (q < d) { d = q; b = l; } } this.wahl = b && b.id; this.male(); if (this.gewaehlt) this.gewaehlt(b); } };
    c.addEventListener('pointerup', los); c.addEventListener('pointercancel', (e) => finger.delete(e.pointerId));
  }
}

// ---------------------------------------------------------------- Symbole (SVG, 48er Raster)
const ST = '#b9bcc0', DK = '#4a4d52', HO = '#8a5f38', GO = '#c9a040', LE = '#7a4a2a';
const p = (d, f, s = '#120d08', w = 1.4) => `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round"/>`, kreis = (x, y, r, f, s = '#120d08') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="1.4"/>`, strich = (d, f, w) => `<path d="${d}" fill="none" stroke="#120d08" stroke-width="${w + 2}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round"/>`;
const schwert = (l, b, k = 7) => p(`M24 ${40 - l} L${24 + b} ${45 - l} L${24 + b} 34 L${24 - b} 34 L${24 - b} ${45 - l} Z`, ST) + p(`M24 ${42 - l} V34`, 'none', DK, 1) + p(`M${24 - k} 33 h${2 * k} v3 h${-2 * k} Z`, GO) + p('M22.4 36 h3.2 v7 h-3.2 Z', LE) + kreis(24, 44.5, 2.2, GO), stange = strich('M24 6 V45', HO, 2.4);
const ruest = (f, r) => p('M15 9 L20 7 Q24 11 28 7 L33 9 L41 15 L37 23 L33 20 L33 41 Q24 44 15 41 L15 20 L11 23 L7 15 Z', f) + r;
const buechse = (l) => strich(`M8 40 L16 32`, HO, 6) + strich(`M14 34 L${14 + l} ${34 - l}`, HO, 3.6) + strich(`M17 29.5 L${18 + l} ${28.5 - l}`, DK, 2) + p('M17 30 l4 -1 l1 4 l-4 1 Z', GO);
const BILD = {
  fists: p('M12 22 q0 -8 6 -8 h12 q7 0 7 8 v9 q0 9 -9 9 h-8 q-8 0 -8 -8 Z', '#b88a64') + p('M18 14 v9 M24 14 v9 M30 14 v9', 'none', '#5a3a24'), knife: schwert(22, 2.6, 4), club: strich('M24 44 L24 26', HO, 3) + p('M20 27 Q15 12 24 6 Q33 12 28 27 Z', HO) + kreis(21, 14, 1.4, DK) + kreis(27, 17, 1.4, DK) + kreis(23, 21, 1.4, DK), sword: schwert(36, 2.8), greatsword: schwert(38, 3.8, 10), rapier: schwert(38, 1.4, 5) + p('M17 36 Q24 26 31 36', 'none', GO, 2),
  sabre: p('M31 5 Q35 20 26 35 L22 34 Q29 20 28 6 Z', ST) + p('M17 33 h14 v3 h-14 Z', GO) + p('M22.4 36 h3.2 v7 h-3.2 Z', LE), flamberge: p('M24 3 q4 4 0 8 q5 4 1 8 q5 4 1 8 l0 7 h-4 l0 -7 q-5 -4 -1 -8 q-5 -4 -1 -8 q-2 -4 4 -8 Z', ST) + p('M14 33 h20 v3 h-20 Z', GO) + p('M22.4 36 h3.2 v7 h-3.2 Z', LE),
  axe: strich('M24 45 V7', HO, 3) + p('M25 9 Q38 6 39 18 Q39 25 34 28 Q32 20 25 20 Z', ST), hammer: strich('M24 45 V12', HO, 3) + p('M12 8 h24 v11 h-24 Z', DK) + p('M12 8 h4 v11 h-4 Z', ST), spear: stange + p('M24 2 L28 11 L24 16 L20 11 Z', ST), pike: stange + p('M24 1 L26 11 L24 14 L22 11 Z', ST), halberd: stange + p('M24 2 L26 10 L24 13 L22 10 Z', ST) + p('M25 11 Q36 9 36 21 L25 19 Z', ST) + p('M23 13 L14 16 L23 18 Z', ST), glaive: stange + p('M23 20 Q20 8 30 2 Q32 12 27 20 Z', ST), staff: strich('M24 8 V45', HO, 3) + kreis(24, 8, 4.4, '#5a7a9a'), claws: strich('M14 40 Q12 22 18 8', ST, 2.6) + strich('M24 41 Q23 22 27 7', ST, 2.6) + strich('M34 40 Q34 24 36 10', ST, 2.6),
  bow: p('M15 4 Q40 24 15 44 Q32 24 15 4 Z', HO) + p('M15 4 V44', 'none', '#d8cba8', 1.2) + strich('M10 24 H36', ST, 1.2), crossbow: strich('M24 9 V44', HO, 4) + p('M7 18 Q24 3 41 18 Q24 11 7 18 Z', DK) + p('M7 18 L24 25 L41 18', 'none', '#d8cba8', 1.2), arquebus: buechse(22), musket: buechse(26), bayonet: buechse(22) + p('M37 11 L45 3 L39 13 Z', ST), shieldmusket: p('M12 8 h20 v20 q-4 10 -10 13 q-6 -3 -10 -13 Z', DK) + buechse(24), sling: p('M10 40 Q8 14 24 12 Q40 14 34 36', 'none', LE, 2.4) + p('M17 11 h14 l-3 6 h-8 Z', LE) + kreis(24, 11, 4, '#8a8478'),
  buckler: kreis(24, 24, 15, HO) + kreis(24, 24, 12.5, '#6a4528') + kreis(24, 24, 5, ST), shield: p('M8 8 Q24 3 40 8 V24 Q38 38 24 45 Q10 38 8 24 Z', '#6a3326') + p('M24 5.5 V45 M8.5 20 H39.5', 'none', ST, 2.4), tower: p('M11 5 H37 V43 H11 Z', '#5a4530') + p('M11 12 H37 M11 36 H37', 'none', ST, 2.4) + kreis(24, 24, 4.4, ST), none: '',
  cloth: ruest('#8a7a62', p('M24 12 V42', 'none', '#4a3d2e', 1.2)), gambeson: ruest('#9a8a68', p('M19 12 V42 M24 12 V43 M29 12 V42 M15 24 H33 M15 32 H33', 'none', '#5a4d36', 1)), light: ruest(LE, p('M15 27 H33 M15 34 H33', 'none', '#3a2414', 1.4) + kreis(24, 18, 2, GO)), medium: ruest('#7e8288', p('M16 16 h16 M16 20 h16 M16 24 h16 M16 28 h16 M16 32 h16 M16 36 h16', 'none', '#3a3d42', 1.5)), heavy: ruest(ST, p('M24 12 V42 M15 26 Q24 31 33 26 M16 34 Q24 38 32 34', 'none', DK, 1.5)), elite: ruest('#cfd2d6', p('M24 12 V42 M15 25 Q24 31 33 25 M16 34 Q24 38 32 34', 'none', GO, 1.8)), shieldheavy: ruest(DK, p('M15 25 H33 M24 12 V42', 'none', ST, 2)), construct: ruest('#6a5a3a', kreis(24, 24, 5, GO)),
  food: p('M8 28 Q8 14 24 14 Q40 14 40 28 Q40 36 24 36 Q8 36 8 28 Z', '#b07a3e') + p('M16 18 l5 7 M24 16 l4 8 M31 18 l4 7', 'none', '#e0b878', 2), water: p('M19 6 h10 v6 q9 6 9 18 q0 12 -14 12 q-14 0 -14 -12 q0 -12 9 -18 Z', LE) + p('M18 12 h12', 'none', GO, 2.4) + p('M24 21 q6 8 0 13 q-6 -5 0 -13 Z', '#6a9ac0'), wood: strich('M9 34 L37 34', HO, 8) + strich('M12 24 L40 24', '#9a6e44', 8) + kreis(40, 24, 3, '#d0a874'), stone: p('M7 34 L13 18 L26 11 L39 20 L42 35 L30 41 L13 40 Z', '#8a867e') + p('M13 18 L24 26 L39 20 M24 26 L22 40', 'none', '#55524c', 1.4), iron: p('M6 34 L12 22 H36 L42 34 Z', DK) + p('M12 22 L17 17 H31 L36 22 Z', ST), coal: p('M8 34 L14 20 L24 14 L36 18 L41 32 L30 40 L15 39 Z', '#26262a') + p('M14 20 L25 25 L36 18 M25 25 L24 39', 'none', '#6a6a72', 1.4), leather: p('M10 10 Q18 14 24 9 Q30 14 38 10 Q34 22 40 34 Q30 34 24 41 Q18 34 8 34 Q14 22 10 10 Z', LE), herbs: strich('M24 44 Q24 26 24 10', '#4a6a34', 2) + p('M24 28 Q10 26 9 14 Q22 14 24 28 Z M24 24 Q36 20 38 8 Q26 10 24 24 Z M24 38 Q36 36 39 27 Q28 26 24 38 Z', '#6a8a44'), bandage: p('M9 17 h24 a7 7 0 0 1 0 15 h-24 Z', '#d8cdb8') + kreis(33, 24.5, 7.4, '#e8dfcc') + kreis(33, 24.5, 2.6, '#b0a590') + p('M15 21 v7 M11.5 24.5 h7', 'none', '#9a1e16', 2.4),
  arrow: strich('M10 38 L36 12', HO, 1.8) + p('M34 7 L41 7 L41 14 L35 13 Z', ST) + p('M7 35 l5 -1 l2 2 l-1 5 Z', '#c0b49a'), bolt: strich('M13 35 L33 15', HO, 3) + p('M31 9 L40 8 L39 17 L33 15 Z', ST) + p('M9 33 l6 0 l0 6 l-4 1 Z', LE), shot: kreis(17, 31, 7, DK) + kreis(31, 31, 7, DK) + kreis(24, 19, 7, '#5e6268'), cassette: p('M8 14 h32 v24 h-32 Z', '#7a6a3e') + p('M8 20 h32', 'none', '#120d08', 1.6) + kreis(24, 29, 5, ST) + p('M24 24 v10 M19 29 h10', 'none', DK, 1.6), parts: kreis(24, 24, 11, ST) + kreis(24, 24, 4.4, '#1a1612') + p('M24 7 v6 M24 35 v6 M7 24 h6 M35 24 h6 M12 12 l4 4 M32 32 l4 4 M36 12 l-4 4 M16 32 l-4 4', 'none', ST, 4), fish: p('M6 24 Q20 10 34 23 L43 15 L42 34 L34 26 Q20 38 6 24 Z', '#8aa0a4') + kreis(14, 23, 1.6, '#120d08'), fruit: p('M24 16 Q12 10 9 24 Q9 40 20 41 Q24 39 28 41 Q39 40 39 24 Q36 10 24 16 Z', '#a83a2a') + strich('M24 16 Q24 9 29 6', HO, 1.6), meat: p('M10 22 Q14 8 30 11 Q42 15 37 29 Q32 40 20 37 Q8 34 10 22 Z', '#a84a3a') + p('M17 23 Q20 15 29 18 Q33 24 27 30 Q18 32 17 23 Z', '#d08a74'),
};
const SACK = p('M18 12 L14 7 H34 L30 12 Q41 22 38 36 Q36 43 24 43 Q12 43 10 36 Q7 22 18 12 Z', '#8a7a5a') + p('M17 12.5 H31', 'none', LE, 2.6);
export const symbol = (id) => '<svg class="sym" viewBox="0 0 48 48" aria-hidden="true">' + (BILD[id] ?? SACK) + '</svg>';
export const hatBild = (id) => id in BILD;

/** Die eigene Figur als Standbild: kurz in eine leere Szene gehaengt, gezeichnet, zurueckgehaengt */
export function figurBild(renderer, fig, canvas, { dreh = 0.35, nah = false } = {}) {
  const gruppe = fig.group, ich = fig.ich; if (fig.real) ichAnsicht(fig, false); // in der Ich-Ansicht fehlt sonst der Kopf
  const w = 300, h = 460, eltern = gruppe.parent, pos = gruppe.position.clone(), rot = gruppe.rotation.clone(), sicht = gruppe.visible, S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 20), rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), schatten = renderer.shadowMap.needsUpdate, autoS = renderer.shadowMap.autoUpdate, ton = renderer.toneMapping, ziel = renderer.getRenderTarget(), fa = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
  try {
    S.add(new THREE.HemisphereLight(0xfff0dc, 0x4a3c30, 1.5)); const l = new THREE.DirectionalLight(0xffe2bc, 2.6); l.position.set(2, 3, 3); S.add(l); const r = new THREE.DirectionalLight(0x9ab0d0, 1.6); r.position.set(-3, 2, -2); S.add(r);
    S.add(gruppe); gruppe.position.set(0, 0, 0); gruppe.rotation.set(0, dreh, 0); gruppe.visible = true; gruppe.updateMatrixWorld(true); if (nah) { cam.position.set(0, 1.70, 1.2); cam.lookAt(0, 1.65, 0); } else { cam.position.set(0, 1.05, 4.7); cam.lookAt(0, 0.93, 0); }
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0, 0); renderer.info.reset(); /* zaehlt das Bild weiter: sonst bleibt das Skelett auf dem Stand der Weltansicht und die Figur steht ausserhalb des Bildes */ renderer.setRenderTarget(rt); renderer.clear(); renderer.render(S, cam);
    const b = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, b); canvas.width = w; canvas.height = h; const g = canvas.getContext('2d'), im = g.createImageData(w, h), K = new Uint8Array(256); for (let i = 0; i < 256; i++) K[i] = Math.pow(i / 255, 1 / 2.2) * 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = ((h - 1 - y) * w + x) * 4, z = (y * w + x) * 4; im.data[z] = K[b[a]]; im.data[z + 1] = K[b[a + 1]]; im.data[z + 2] = K[b[a + 2]]; im.data[z + 3] = b[a + 3]; } g.putImageData(im, 0, 0);
  } finally { if (ich) ichAnsicht(fig, true); if (eltern) eltern.add(gruppe); else S.remove(gruppe); gruppe.position.copy(pos); gruppe.rotation.copy(rot); gruppe.visible = sicht; gruppe.updateMatrixWorld(true); renderer.setRenderTarget(ziel); renderer.toneMapping = ton; renderer.setClearColor(fa, al); renderer.shadowMap.autoUpdate = autoS; renderer.shadowMap.needsUpdate = schatten; rt.dispose(); }
}
