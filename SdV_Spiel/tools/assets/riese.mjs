// Formt den Oberkoerper der Schmiedezyklopen als Muskelplastik (Abstandsfeld -> Netz) samt Schurz und geschmiedeter Panzerung.
// Aufruf aus SdV_Spiel: node tools/assets/riese.mjs  -> assets/chars/riese.json + riese.bin
import fs from 'node:fs';
const J = JSON.parse(fs.readFileSync('assets/chars/figuren.json')), B = fs.readFileSync('assets/chars/figuren.bin'), buf = B.buffer.slice(B.byteOffset, B.byteOffset + B.length), N = J.rigs.m.names, Q = J.teile.m_bauer;
const V0 = { n: Q.n, pos: new Float32Array(buf, ...Q.pos), j: new Uint8Array(buf, ...Q.j), w: new Uint8Array(buf, ...Q.w) };
const st = (x, a, b) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); }, hyp = Math.hypot;
// ---- Abstandsfeld. Muss zu riese() in figuren.js passen: Schulter und Ellbogen liegen weiter aussen als im Grundskelett
const SCHULTER = [0.068, -0.016, -0.042], ELLE = [0.0126, 0, -0.0004];
const kugel = (p, c, r, dreh = 0) => { let x = p[0] - c[0], y = p[1] - c[1]; const z = p[2] - c[2]; if (dreh) { const s = Math.sin(dreh), k = Math.cos(dreh); [x, y] = [x * k + y * s, y * k - x * s]; } const a = hyp(x / r[0], y / r[1], z / r[2]), b = hyp(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return b < 1e-9 ? -Math.min(...r) : a * (a - 1) / b; };
const strang = (p, a, b, r, q) => { const d = [0, 1, 2].map((k) => b[k] - a[k]), e = [0, 1, 2].map((k) => p[k] - a[k]), h = Math.max(0, Math.min(1, (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return hyp(e[0] - d[0] * h, e[1] - d[1] * h, e[2] - d[2] * h) - (r + (q - r) * h); };
const weich = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };
function feld(p0, glatt = false) {
  const p = [Math.abs(p0[0]), p0[1], p0[2]], g = glatt ? 2.6 : 1; let d = kugel(p, [0, 1.31, -0.03], [0.205, 0.22, 0.150]); const m = (e, k) => { d = weich(d, e, k * g); };
  m(kugel(p, [0, 1.09, -0.02], [0.180, 0.20, 0.128]), 0.07); m(kugel(p, [0, 0.96, -0.04], [0.185, 0.11, 0.135]), 0.05); m(strang(p, [0, 1.44, -0.075], [0, 1.60, -0.022], 0.104, 0.068), 0.05);
  m(kugel(p, [0.165, 1.25, -0.085], [0.080, 0.165, 0.090], -0.16), 0.030); // breiter Rueckenmuskel
  m(strang(p, [0.030, 1.565, -0.070], [0.215, 1.478, -0.108], 0.046, 0.044), 0.045); m(kugel(p, [0.075, 1.425, -0.150], [0.095, 0.105, 0.062], -0.3), 0.030); // Trapez
  m(kugel(p, [0.150, 1.345, -0.165], [0.072, 0.055, 0.042], 0.5), 0.022); m(strang(p, [0.043, 0.98, -0.125], [0.046, 1.32, -0.152], 0.044, 0.036), 0.022); // Schulterblatt, Rueckenstrecker
  m(kugel(p, [0.098, 1.352, 0.080], [0.108, 0.078, 0.062], 0.10), 0.016); m(strang(p, [0.105, 1.375, 0.085], [0.255, 1.425, -0.055], 0.064, 0.036), 0.028); // Brust, laeuft in die Schulter
  m(strang(p, [0.020, 1.478, 0.045], [0.215, 1.492, -0.060], 0.017, 0.015), 0.028); // Schluesselbein
  for (const [y, z, h] of [[1.232, 0.106, 0.034], [1.163, 0.107, 0.035], [1.092, 0.103, 0.036]]) m(kugel(p, [0.044, y, z], [0.045, h, 0.026]), 0.011);
  m(kugel(p, [0.043, 1.005, 0.092], [0.045, 0.055, 0.026]), 0.012); m(kugel(p, [0.140, 1.095, 0.020], [0.052, 0.110, 0.085], 0.12), 0.016); // Bauch, Flanke
  for (let i = 0; i < 3; i++) m(kugel(p, [0.156 - i * 0.004, 1.275 - i * 0.046, 0.058], [0.044, 0.020, 0.034], -0.55), 0.036); // Saegemuskel
  // Arm: Achse vom Schulter- zum Handgelenk
  const S = [0.260, 1.440, -0.107], E = [0.524, 1.440, -0.115], H = [0.764, 1.440, -0.107]; let a = strang(p, [0.235, 1.440, -0.100], E, 0.062, 0.050); const n = (e, k) => { a = weich(a, e, k * g); };
  n(strang(p, E, H, 0.050, 0.034), 0.03);
  n(kugel(p, [0.300, 1.462, -0.048], [0.098, 0.066, 0.050], -0.18), 0.014); n(kugel(p, [0.312, 1.488, -0.108], [0.105, 0.064, 0.050], -0.16), 0.014); n(kugel(p, [0.302, 1.458, -0.170], [0.098, 0.064, 0.050], -0.14), 0.014); // Deltamuskel, drei Koepfe
  n(kugel(p, [0.425, 1.452, -0.066], [0.092, 0.052, 0.050]), 0.013); n(kugel(p, [0.395, 1.452, -0.164], [0.112, 0.056, 0.050]), 0.013); n(kugel(p, [0.420, 1.408, -0.140], [0.100, 0.040, 0.050]), 0.013); // Bizeps, Trizeps
  n(kugel(p, [0.575, 1.466, -0.090], [0.098, 0.050, 0.046], -0.10), 0.013); n(kugel(p, [0.590, 1.420, -0.092], [0.100, 0.046, 0.044], 0.08), 0.013); n(kugel(p, [0.590, 1.446, -0.148], [0.098, 0.048, 0.040]), 0.013); // Unterarm
  return weich(d, a, 0.034 * (glatt ? 1.4 : 1));
}
const grad = (f, p, e = 0.002) => { const g = [0, 1, 2].map((k) => { const a = p.slice(), b = p.slice(); a[k] += e; b[k] -= e; return f(a) - f(b); }), l = hyp(...g) || 1; return g.map((x) => x / l); };
/** Netz aus dem Abstandsfeld (Oberflaechennetz): ein Eckpunkt je geschnittener Zelle, danach auf die Flaeche gezogen */
function netz(f, von, bis, s) {
  const n = [0, 1, 2].map((k) => Math.ceil((bis[k] - von[k]) / s) + 1), id = (i, j, k) => (k * n[1] + j) * n[0] + i, F = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[id(i, j, k)] = f([von[0] + i * s, von[1] + j * s, von[2] + k * s]);
  const ecke = new Map(), P = [], I = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) { let q = [0, 0, 0], z = 0; const c = (a) => [i + (a & 1), j + (a >> 1 & 1), k + (a >> 2 & 1)]; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) { if (a & b) continue; const x = c(a), y = c(a | b), u = F[id(...x)], w = F[id(...y)]; if (u < 0 === w < 0) continue; const t = u / (u - w); for (let o = 0; o < 3; o++) q[o] += x[o] + (y[o] - x[o]) * t; z++; }
    if (!z) continue; let p = q.map((x, o) => von[o] + x / z * s); for (let t = 0; t < 3; t++) { const g = grad(f, p), d = Math.max(-s * 0.4, Math.min(s * 0.4, f(p))); p = p.map((x, o) => x - g[o] * d * 0.8); } ecke.set(id(i, j, k), P.length); P.push(p); }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let o = 0; o < 3; o++) { const x = [i, j, k], y = x.slice(); y[o]++; const a = F[id(...x)] < 0, b = F[id(...y)] < 0; if (a === b) continue; const u = (o + 1) % 3, w = (o + 2) % 3, e = (du, dw) => { const q = x.slice(); q[u] -= du; q[w] -= dw; return ecke.get(id(...q)); }, q = [e(0, 0), e(1, 0), e(1, 1), e(0, 1)]; if (q.some((v) => v === undefined)) continue; if (a) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  return { P, I };
}
// ---- Gewichte vom Grundkoerper uebernehmen: naechste Ecken, dann glaetten
const armTeil = N.map((n) => /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(n)), elleTeil = N.map((n) => /^(lowerarm|hand|index|middle|ring|pinky|thumb)/.test(n));
const Z = []; for (let v = 0; v < V0.n; v++) { const p = [0, 1, 2].map((k) => V0.pos[v * 3 + k]); if (p[1] < 0.9) continue; const w = new Map(); let a = 0, e = 0; for (let c = 0; c < 4; c++) { const g = V0.w[v * 4 + c] / 255, j = V0.j[v * 4 + c]; if (!g) continue; w.set(j, (w.get(j) || 0) + g); if (armTeil[j]) a += g; if (elleTeil[j]) e += g; } const s = Math.sign(p[0]); Z.push([[(p[0] + s * (SCHULTER[0] * a + ELLE[0] * e)) * (1 + 0.15 * (1 - a)), p[1] + SCHULTER[1] * a, p[2] * (1 + 0.2 * (1 - a)) + SCHULTER[2] * a], w]); }
function gewichte(P, I) {
  let W = P.map((p) => { const L = []; for (const [q, w] of Z) { if (q[0] * p[0] < -0.0004) continue; const d = hyp(q[0] - p[0], (q[1] - p[1]) * 1.0, (q[2] - p[2]) * 0.6); if (L.length < 10) { L.push([d, w]); L.sort((a, b) => a[0] - b[0]); } else if (d < L[9][0]) { L[9] = [d, w]; L.sort((a, b) => a[0] - b[0]); } } const o = new Map(); let s = 0; for (const [d, w] of L) { const g = 1 / (d + 0.004) ** 2; s += g; for (const [j, x] of w) o.set(j, (o.get(j) || 0) + x * g); } for (const [j, x] of o) o.set(j, x / s); return o; });
  const nb = P.map(() => new Set()); for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { nb[I[i + k]].add(I[i + (k + 1) % 3]); nb[I[i + (k + 1) % 3]].add(I[i + k]); }
  for (let r = 0; r < 6; r++) W = W.map((w, v) => { if (!nb[v].size) return w; const o = new Map(); for (const [j, x] of w) o.set(j, x * 0.4); for (const q of nb[v]) for (const [j, x] of W[q]) o.set(j, (o.get(j) || 0) + x * 0.6 / nb[v].size); return o; });
  return W.map((w) => { const L = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = L.reduce((a, b) => a + b[1], 0); return L.map(([j, x]) => [j, x / s]); });
}
// ---- Teile
const teile = {}, daten = []; let off = 0; const leg = (a) => { while (off % 4) { daten.push(Buffer.alloc(1)); off++; } const o = off; daten.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); off += a.byteLength; return [o, a.length]; };
/** netze: Liste {P, I, nor(p), zone, schatten(p, n)}; grob: dieselbe Liste fuer die Ferne */
function teil(name, fein, grob) {
  const P = [], nor = [], z = [], c = [], idx = [], fern = [], W = [];
  for (const [L, I] of [[fein, idx], [grob, fern]]) for (const t of L) { const v0 = P.length, g = t.W || gewichte(t.P, t.I); t.P.forEach((p, v) => { const n = t.nor(p, v); P.push(p); nor.push(n); z.push(t.zone); c.push(t.schatten ? t.schatten(p, n) : [0, 0, 0, 1]); W.push(g[v]); }); for (const i of t.I) I.push(v0 + i); }
  const n = P.length, o = { pos: new Float32Array(n * 3), nor: new Int8Array(n * 3), j: new Uint8Array(n * 4), w: new Uint8Array(n * 4), z: Uint8Array.from(z), karte: new Uint8Array(n * 4), idx: Uint16Array.from(idx), fern: Uint16Array.from(fern) }; if (n > 65535) throw Error(name + ' zu gross');
  P.forEach((p, v) => { let a = 0, e = 0; W[v].forEach(([j, x]) => { if (armTeil[j]) a += x; if (elleTeil[j]) e += x; }); const s = Math.sign(p[0]); o.pos.set([p[0] - s * (SCHULTER[0] * a + ELLE[0] * e), p[1] - SCHULTER[1] * a - ELLE[1] * e, p[2] - SCHULTER[2] * a - ELLE[2] * e], v * 3); o.nor.set(nor[v].map((x) => Math.round(x * 127)), v * 3); let r = 255; W[v].forEach(([j, x], k) => { const g = k ? Math.round(x * 255) : 0; o.j[v * 4 + k] = j; o.w[v * 4 + k] = g; r -= g; }); o.w[v * 4] = r; o.karte.set(c[v].map((x) => Math.max(0, Math.min(255, Math.round(x * 255)))), v * 4); });
  teile[name] = { n }; for (const k in o) teile[name][k] = leg(o[k]); console.log(name, n, 'Ecken', idx.length / 3, 'Dreiecke, fern', fern.length / 3);
}
const mulde = (f) => (p, n) => { const an = (d) => f(p.map((x, k) => x + n[k] * d)) / d, hohl = Math.max(0, 1 - an(0.018)) * 1.6 + Math.max(0, 1 - an(0.045)) * 0.9; let k = 0; const u = grad(f, p), e = 0.012, t = Math.abs(u[1]) < 0.9 ? [u[2], 0, -u[0]] : [0, u[2], -u[1]], l = hyp(...t), a = t.map((x) => x / l), b = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]]; for (const q of [a, b]) for (const s of [e, -e]) k += f(p.map((x, i) => x + q[i] * s)); return [Math.min(1, hohl), Math.max(0, Math.min(1, 0.5 + (k / 4 - f(p)) / e * 2.2)), 0, 1]; };
const haut = (p) => Math.max(feld(p), Math.abs(p[0]) - 0.770, 0.985 - p[1], p[1] - 1.585), KV = [-0.80, 0.96, -0.27], KB = [0.80, 1.62, 0.20];
const mk = (f, s, o) => { const t = netz(f, KV, KB, s); return { ...t, nor: (p) => grad(f, p, o.fein ?? 0.007), ...o }; };
teil('m_riese', [mk(haut, 0.012, { zone: 13, fein: 0.003, schatten: mulde(feld) })], [mk(haut, 0.030, { zone: 13, fein: 0.003, schatten: mulde(feld) })]);
// Schurz: Latz auf dem Leib, darunter frei haengendes Leder; Traeger ueber die Schultern
const vorn = (x, y) => { let z = 0.3; for (let i = 0; i < 60; i++) { const d = feld([x, y, z], true); if (d < 0.0005) break; z -= d * 0.8; if (z < -0.1) break; } return z; }, bo = (n) => N.indexOf(n);
function schurz(S, R) {
  const P = [], I = [], W = [], oben = 1.300, unten = 0.44; for (let r = 0; r <= R; r++) for (let s = 0; s <= S; s++) { const v = r / R, y = oben + (unten - oben) * v, u = s / S * 2 - 1, b = y > 1.03 ? 0.108 + (0.185 - 0.108) * (1 - st(y, 1.03, 1.27)) : 0.185 + 0.045 * (1 - st(y, 0.5, 1.03)), x = u * b, yy = Math.max(y, 1.00), za = vorn(x, yy), haengt = 1 - st(y, 0.82, 1.03), fal = Math.sin(u * 7.5 + 0.6) * 0.010 * haengt, z = (za + 0.016) * (1 - haengt) + (0.192 - 0.050 * u * u + fal) * haengt; P.push([x, y, z]);
    const g = st(y, 1.0, 1.12), q = st(y, 1.1, 1.24), l = 0.55 * (1 - st(y, 0.55, 0.92)), li = st(u, -0.6, 0.6); W.push(y < 1.0 ? [[bo('pelvis'), 1 - l], [bo('thigh_l'), l * li], [bo('thigh_r'), l * (1 - li)]] : [[bo('pelvis'), (1 - g) * 0.8], [bo('spine_01'), (1 - g) * 0.2 + g * (1 - q)], [bo('spine_02'), g * q]]); }
  for (let r = 0; r < R; r++) for (let s = 0; s < S; s++) { const a = r * (S + 1) + s, b = a + S + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const n = P.map(() => [0, 0, 0]); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [P[I[i]], P[I[i + 1]], P[I[i + 2]]], u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]), f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (let k = 0; k < 3; k++) for (let o = 0; o < 3; o++) n[I[i + k]][o] += f[o]; }
  return { P, I, W, zone: 14, nor: (p, v) => { const l = hyp(...n[v]) || 1; return n[v].map((x) => x / l); } };
}
const riemen = (p) => { const x = Math.abs(p[0]), h = feld(p, true), bahn = p[2] > -0.05 ? x - (0.098 + 0.040 * st(p[1], 1.28, 1.52)) : x - (0.035 + 0.103 * st(p[1], 1.24, 1.52)); return Math.max(h - 0.011, -h - 0.02, Math.abs(bahn) - 0.017, 1.255 - p[1], p[1] - 1.60); };
const gurt = (p) => Math.max(feld(p, true) - 0.018,  Math.abs(p[1] - 1.035) - 0.030, Math.abs(p[0]) - 0.35);
const band = (p) => Math.max(feld(p, true) - 0.011, Math.abs(Math.abs(p[0]) - 0.722) - 0.044);
const leder = (s) => mk((p) => Math.min(riemen(p), gurt(p), band(p)), s, { zone: 14 });
teil('m_riesenschurz', [schurz(22, 34), leder(0.011)], [schurz(8, 10), leder(0.022)]);
// Panzerung: Brust- und Rueckenplatte mit Bauchreifen, geschobene Schulterstuecke; liegt ueber dem geglaetteten Koerper
const saege = (t) => { const f = t - Math.floor(t); return f < 0.70 ? f / 0.70 : (1 - f) / 0.30; };
const platte = (p) => { const x = Math.abs(p[0]), y = p[1], h = feld(p, true), reif = y < 1.240 ? 0.009 * saege((1.240 - y) / 0.062) : 0.009 * st(y, 1.240, 1.252), grat = p[2] > 0 ? 0.011 * Math.exp(-((x / 0.030) ** 2)) * st(y, 1.22, 1.30) : 0, hals = y - (1.492 - 0.060 * Math.exp(-((x / 0.090) ** 2)) * (p[2] > -0.05 ? 1 : 0.2)), arm = 0.118 - hyp(y - 1.420, (p[2] + 0.10) * 0.95) + 1.2 * Math.max(0, 0.215 - x), rand = Math.max(hals, x > 0.12 ? arm : -1), wulst = 0.007 * Math.exp(-(((rand + 0.010) / 0.009) ** 2)); return Math.max((h - 0.020 - reif - grat - wulst) * 0.8, 1.060 - y, hals, x - 0.255, x > 0.12 ? arm * 0.7 : -1); };
const schulter = (p) => { const x = Math.abs(p[0]), h = feld(p, true), t = (0.405 - x) / 0.062, lame = 0.014 + 0.011 * saege(t) + 0.010 * st(x, 0.30, 0.22), unten = 1.390 + 0.30 * Math.max(0, x - 0.27); return Math.max((h - 0.014 - lame) * 0.8, (0.190 - x) + 0.5 * Math.max(0, 1.45 - p[1]), x - 0.405, unten - p[1]); };
teil('m_riesenpanzer', [mk(platte, 0.0115, { zone: 3 }), mk(schulter, 0.0115, { zone: 3 })], [mk(platte, 0.024, { zone: 3 }), mk(schulter, 0.024, { zone: 3 })]);
fs.writeFileSync('assets/chars/riese.json', JSON.stringify(teile)); fs.writeFileSync('assets/chars/riese.bin', Buffer.concat(daten)); console.log('riese.bin', off);
