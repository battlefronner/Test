// Straehnenkarten: schmale, zur Spitze ausduennende Streifen, die auf der modellierten Frisur wachsen und ihrer Form folgen.
// Je Frisur einmal berechnet, nur im Nahnetz. karte: quer, laengs, Zufall der Karte, Kennung (1 = Karte).
const STIL = { kurz: { n: 800, l: 0.028, b: 0.0075, hub: 0.0018, wirr: 0.26 }, scheitel: { n: 760, l: 0.050, b: 0.0085, hub: 0.0026, wirr: 0.16 }, lang: { n: 720, l: 0.085, b: 0.0090, hub: 0.0028, wirr: 0.12 }, knoten: { n: 600, l: 0.060, b: 0.0095, hub: 0.0016, wirr: 0.12 }, bart: { n: 460, l: 0.021, b: 0.0055, hub: 0.0020, wirr: 0.26 } };
const GLIEDER = 4;
export const istHaar = (name) => STIL[name.slice(2)];
export function straehnen(name, t) {
  if (t.voll) return t.voll; const S = STIL[name.slice(2)], V = (GLIEDER + 1) * 2, N = t.n + S.n * V, P = t.pos, Q = t.nor;
  const o = { n: N, pos: new Float32Array(N * 3), nor: new Int8Array(N * 3), uv: new Uint16Array(N * 2), j: new Uint8Array(N * 4), w: new Uint8Array(N * 4), z: new Uint8Array(N).fill(2), kiefer: new Uint8Array(N), saum: new Uint8Array(N).fill(255), karte: new Uint8Array(N * 4), idx: new Uint16Array(t.idx.length + S.n * GLIEDER * 6) };
  for (const k of ['pos', 'nor', 'uv', 'j', 'w', 'z', 'kiefer', 'saum', 'idx']) o[k].set(t[k]);
  let r = 7331; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const sum = new Float32Array(t.idx.length / 3); let F = 0; for (let i = 0; i < t.idx.length; i += 3) { const a = t.idx[i] * 3, b = t.idx[i + 1] * 3, c = t.idx[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; F += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); sum[i / 3] = F; }
  let zMin = 9; for (let v = 0; v < t.n; v++) zMin = Math.min(zMin, P[v * 3 + 2]); const knoten = [0, 0, 0]; { let m = 0; for (let v = 0; v < t.n; v++) if (P[v * 3 + 2] < zMin + 0.05) { m++; for (let k = 0; k < 3; k++) knoten[k] += P[v * 3 + k]; } for (let k = 0; k < 3; k++) knoten[k] /= m; }
  const nah = (x, y, z) => { let d = 1e9, w = 0; for (let v = 0, q = 0; v < t.n; v++, q += 3) { const a = P[q] - x, b = P[q + 1] - y, c = P[q + 2] - z, e = a * a + b * b + c * c; if (e < d) { d = e; w = v; } } return w; };
  const art = name.slice(2), zug = (x, y, z) => art === 'bart' ? [x * 0.5, -1, 0.3] : art === 'lang' ? [Math.sign(x) * 0.35, -1, -0.12] : art === 'knoten' ? [knoten[0] - x, knoten[1] - y, knoten[2] - z] : art === 'scheitel' ? [x * 2, -0.35, -0.9] : [x * 1.5, -0.6, -0.75];
  let v = t.n, i = t.idx.length;
  for (let k = 0; k < S.n; k++) {
    const f = R() * F; let lo = 0, hi = sum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < f) lo = m + 1; else hi = m; }
    let a = R(), b = R(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const e = [t.idx[lo * 3], t.idx[lo * 3 + 1], t.idx[lo * 3 + 2]], g = [1 - a - b, a, b], p = [0, 0, 0]; for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) p[c] += P[e[q] * 3 + c] * g[q];
    const wurzel = nah(p[0], p[1], p[2]), laenge = S.l * (0.65 + 0.7 * R()), breite = S.b * (0.7 + 0.6 * R()), dreh = (R() - 0.5) * 2 * S.wirr, hub = S.hub * (0.5 + R()), saat = Math.floor(R() * 255), alt = [0, 0, 0]; let w = wurzel;
    for (let s = 0; s <= GLIEDER; s++) {
      const u = s / GLIEDER, n = [Q[w * 3] / 127, Q[w * 3 + 1] / 127, Q[w * 3 + 2] / 127], T = zug(p[0], p[1], p[2]); const Tl = Math.hypot(T[0], T[1], T[2]) || 1; for (let c = 0; c < 3; c++) T[c] /= Tl;
      let d = T[0] * n[0] + T[1] * n[1] + T[2] * n[2]; for (let c = 0; c < 3; c++) T[c] -= n[c] * d; let l = Math.hypot(T[0], T[1], T[2]); if (l < 0.05) { T[0] = alt[0]; T[1] = alt[1]; T[2] = alt[2]; l = Math.hypot(T[0], T[1], T[2]) || 1; } for (let c = 0; c < 3; c++) T[c] /= l;
      const B = [T[1] * n[2] - T[2] * n[1], T[2] * n[0] - T[0] * n[2], T[0] * n[1] - T[1] * n[0]]; if (s === 0) for (let c = 0; c < 3; c++) T[c] += B[c] * dreh; else for (let c = 0; c < 3; c++) T[c] = T[c] * 0.6 + alt[c] * 0.4; for (let c = 0; c < 3; c++) alt[c] = T[c];
      const h = 0.0006 + hub * Math.sin(Math.min(1, u * 1.15) * 2.4); d = (p[0] - P[w * 3]) * n[0] + (p[1] - P[w * 3 + 1]) * n[1] + (p[2] - P[w * 3 + 2]) * n[2]; const zu = d < h ? h - d : (h - d) * 0.6; for (let c = 0; c < 3; c++) p[c] += n[c] * zu;
      const hb = breite * 0.5 * (1 - 0.45 * u * u);
      for (const q of [-1, 1]) { const x = v * 3, y = v * 4; for (let c = 0; c < 3; c++) { o.pos[x + c] = p[c] + B[c] * q * hb; o.nor[x + c] = Math.max(-127, Math.min(127, (n[c] * 0.95 + B[c] * q * 0.30) * 127)); } o.uv[v * 2] = t.uv[wurzel * 2]; o.uv[v * 2 + 1] = t.uv[wurzel * 2 + 1]; for (let c = 0; c < 4; c++) { o.j[y + c] = t.j[w * 4 + c]; o.w[y + c] = t.w[w * 4 + c]; } o.kiefer[v] = t.kiefer[w]; o.karte[y] = q < 0 ? 0 : 255; o.karte[y + 1] = u * 255; o.karte[y + 2] = saat; o.karte[y + 3] = 255; v++; }
      if (s) { const m = v - 4; o.idx[i++] = m; o.idx[i++] = m + 2; o.idx[i++] = m + 1; o.idx[i++] = m + 1; o.idx[i++] = m + 2; o.idx[i++] = m + 3; }
      if (s < GLIEDER) { for (let c = 0; c < 3; c++) p[c] += alt[c] * laenge / GLIEDER; w = nah(p[0], p[1], p[2]); }
    }
  }
  // Umlaufsinn nach der Normalen richten
  for (let q = t.idx.length; q < o.idx.length; q += 3) { const a = o.idx[q] * 3, b = o.idx[q + 1] * 3, c = o.idx[q + 2] * 3, A = o.pos, ux = A[b] - A[a], uy = A[b + 1] - A[a + 1], uz = A[b + 2] - A[a + 2], vx = A[c] - A[a], vy = A[c + 1] - A[a + 1], vz = A[c + 2] - A[a + 2]; if ((uy * vz - uz * vy) * o.nor[a] + (uz * vx - ux * vz) * o.nor[a + 1] + (ux * vy - uy * vx) * o.nor[a + 2] < 0) { const m = o.idx[q + 1]; o.idx[q + 1] = o.idx[q + 2]; o.idx[q + 2] = m; } }
  return (t.voll = o);
}
