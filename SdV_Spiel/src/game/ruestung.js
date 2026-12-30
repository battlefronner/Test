// Helme und Metalloberflaechen: aus Blechen, Reifen und Nieten zusammengesetzt, dazu Kettengeflecht im Nacken. Rein optisch.
const THREE = window.THREE, TAU = Math.PI * 2;
const G = {}, T = {}, M = {};

/** Mehrere Geometrien zu einer zusammenfassen (Ort, Normale, Texturkoordinate) */
function vereine(l) {
  const q = l.map((g) => (g.index ? g.toNonIndexed() : g)), n = q.reduce((s, g) => s + g.attributes.position.count, 0), o = new THREE.BufferGeometry();
  for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2]]) { const A = new Float32Array(n * w); let v = 0; for (const g of q) { A.set(g.attributes[k].array, v); v += g.attributes[k].count * w; } o.setAttribute(k, new THREE.BufferAttribute(A, w)); }
  return o;
}
let saat = 7; const zufall = () => { saat = (saat * 16807) % 2147483647; return saat / 2147483647; };
function flaeche(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
/** Getragenes Blech: Flecken, Schleifspuren, Rostnarben. Farbe und Rauheit stammen aus derselben Zeichnung */
export function blech() {
  if (T.farbe) return T; const zeichne = (rau) => (c, w, h) => { saat = 7; c.fillStyle = rau ? '#909090' : '#b8b8ba'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const x = zufall() * w, y = zufall() * h, r = 8 + zufall() * 46, d = zufall() < 0.5; for (const ox of [-w, 0, w]) { const g = c.createRadialGradient(x + ox, y, 0, x + ox, y, r); g.addColorStop(0, d !== rau ? 'rgba(40,40,44,0.20)' : 'rgba(240,240,240,0.16)'); g.addColorStop(1, 'rgba(120,120,120,0)'); c.fillStyle = g; c.fillRect(x + ox - r, y - r, r * 2, r * 2); } }
    for (let i = 0; i < 26; i++) { const x = zufall() * w, y = zufall() * h, r = 2 + zufall() * 9; for (let k = 0; k < 14; k++) { c.fillStyle = rau ? 'rgba(235,235,235,0.35)' : 'rgba(112,66,40,0.22)'; c.beginPath(); c.arc(x + (zufall() - 0.5) * r * 3, y + (zufall() - 0.5) * r * 2, 0.6 + zufall() * r * 0.45, 0, TAU); c.fill(); } }
    for (let i = 0; i < 260; i++) { const x = zufall() * w, y = zufall() * h, l = 6 + zufall() * 42, a = (zufall() - 0.5) * 0.9 + (zufall() < 0.25 ? 1.4 : 0); c.strokeStyle = zufall() < 0.6 ? (rau ? 'rgba(60,60,60,0.35)' : 'rgba(255,255,255,0.30)') : (rau ? 'rgba(220,220,220,0.3)' : 'rgba(30,30,34,0.35)'); c.lineWidth = 0.5 + zufall() * 0.8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } };
  T.farbe = flaeche(512, 512, zeichne(false)); T.farbe.encoding = THREE.sRGBEncoding; T.rau = flaeche(512, 512, zeichne(true)); return T;
}
function kette() { // versetzte Ringreihen, Luecken durchsichtig
  return T.kette || (T.kette = flaeche(64, 64, (c) => { c.clearRect(0, 0, 64, 64); for (let y = -1; y < 5; y++) for (let x = -1; x < 5; x++) { const px = x * 16 + (y & 1 ? 8 : 0) + 8, py = y * 16 + 8; c.strokeStyle = '#2c2d30'; c.lineWidth = 6.4; c.beginPath(); c.ellipse(px, py, 8.6, 9.6, 0, 0, TAU); c.stroke(); c.strokeStyle = '#9c9da2'; c.lineWidth = 3; c.beginPath(); c.ellipse(px, py - 0.8, 8.6, 9.6, 0, 0, TAU); c.stroke(); c.strokeStyle = '#e4e5ea'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(px, py - 1.4, 8.6, 9.6, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } }));
}
const lathe = (p, n = 28, a = 0, l = TAU) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n, a, l);
/** Band auf der Rundung: Hoehe y0..y1, Bogen a0..a1 (0 = vorn), Dicke d */
const band = (R, y0, y1, a0, a1, d, n = 14) => { const gerade = Math.abs(R((y0 + y1) / 2) - (R(y0) + R(y1)) / 2) < 0.0008, m = gerade ? 1 : Math.max(1, Math.round((y1 - y0) / 0.02)), P = [[R(y0), y0]]; for (let i = 0; i <= m; i++) { const y = y0 + d * 0.5 + (y1 - y0 - d) * i / m; P.push([R(y) + d, y]); } P.push([R(y1), y1]); return lathe(P, n, a0, a1 - a0); }; // lange Spangen folgen der Woelbung
function nieten(R, l, r = 0.0045) { return l.map(([a, y]) => { const g = new THREE.SphereGeometry(r, 6, 4), q = R(y) + 0.002; g.translate(Math.sin(a) * q, y, Math.cos(a) * q); return g; }); }
const reihe = (n, y, a0 = 0, a1 = TAU) => Array.from({ length: n }, (_, i) => [a0 + (a1 - a0) * (i + 0.5) / n, y]);
/** Halbmesser an der Hoehe y aus dem Umriss (Punkte von oben nach unten) */
const umriss = (P) => (y) => { for (let i = 1; i < P.length; i++) if (y >= P[i][1]) { const [r0, y0] = P[i - 1], [r1, y1] = P[i], t = (y - y1) / Math.max(1e-6, y0 - y1); return r1 + (r0 - r1) * Math.min(1, t); } return P[P.length - 1][0]; };
/** Mittelgrat vorn: schiebt die Stirnflaeche keilfoermig heraus */
function grat(g, h, breite) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (z > 0) p.setZ(i, z + h * Math.max(0, 1 - Math.abs(Math.atan2(x, z)) / breite)); } g.computeVertexNormals(); return g; }

function bauTopf() {
  const P = [[0.001, 0.152], [0.055, 0.150], [0.096, 0.141], [0.106, 0.134], [0.119, 0.075], [0.127, 0.02], [0.128, -0.03], [0.121, -0.10], [0.112, -0.155], [0.116, -0.168]], R = umriss(P), S = [lathe(P)];
  S.push(band(R, 0.122, 0.138, 0, TAU, 0.0035, 28), band(R, -0.168, -0.152, 0, TAU, 0.004, 28)); // Deckelreif und Unterkante
  S.push(band(R, 0.016, 0.036, -1.25, 1.25, 0.005), band(R, -0.024, -0.006, -1.25, 1.25, 0.005)); // Fassung des Sehschlitzes
  S.push(band(R, -0.150, 0.120, -0.085, 0.085, 0.006, 4), band(R, -0.150, 0.120, 1.27, 1.45, 0.003, 4), band(R, -0.150, 0.120, -1.45, -1.27, 0.003, 4)); // Mittelband, Seitennaehte
  S.push(...nieten(R, [...reihe(20, 0.130), ...reihe(20, -0.160)]), ...nieten((y) => R(y) + 0.003, [0.09, 0.055, -0.05, -0.09, -0.13].flatMap((y) => [[1.36, y], [-1.36, y]])), ...nieten((y) => R(y) + 0.006, [[0, 0.1], [0, 0.066], [0, -0.05], [0, -0.13]], 0.004));
  const D = [band(R, -0.006, 0.016, 0.10, 1.12, 0.0022), band(R, -0.006, 0.016, -1.12, -0.10, 0.0022)]; // Sehschlitz
  for (let z = 0; z < 4; z++) for (let i = 0; i < 4; i++) { const a = 0.24 + i * 0.15 + (z & 1) * 0.075, y = -0.052 - z * 0.022; D.push(band(R, y - 0.0045, y + 0.0045, a, a + 0.055, 0.0018, 2)); if (z < 3) D.push(band(R, y - 0.0045, y + 0.0045, -a - 0.055, -a, 0.0018, 2)); } // Atemloecher
  return { stahl: vereine(S.map((g) => grat(g, 0.013, 0.95))), dunkel: vereine(D.map((g) => grat(g, 0.013, 0.95))), kette: lathe([[0.098, -0.10], [0.112, -0.155], [0.128, -0.185], [0.158, -0.225], [0.192, -0.250]], 26), y: 0.12, z: 0.012, sz: 1.16 };
}
function bauHut() {
  const P = [[0.001, 0.152], [0.045, 0.146], [0.084, 0.124], [0.110, 0.086], [0.122, 0.040], [0.125, 0.004]], R = umriss(P), S = [lathe(P), lathe([[0.123, 0.010], [0.150, -0.010], [0.196, -0.044], [0.205, -0.052], [0.203, -0.057], [0.192, -0.050], [0.146, -0.018], [0.119, 0.0]], 30)];
  S.push(band(R, 0.006, 0.026, 0, TAU, 0.0035, 28)); for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) S.push(band(R, 0.024, 0.146, a - 0.075, a + 0.075, 0.0035, 3)); // Reif und Spangen
  S.push(...nieten(R, reihe(16, 0.016)), ...nieten((y) => R(y) + 0.003, [0, 1, 2, 3].flatMap((i) => [[i * Math.PI / 2, 0.055], [i * Math.PI / 2, 0.095]])), ...nieten(() => 0.196, reihe(18, -0.041), 0.0035));
  return { stahl: vereine(S), kette: haube(), y: 0.14, z: 0.004, sz: 1.12 };
}
function bauNasal() {
  const P = [[0.001, 0.205], [0.018, 0.186], [0.050, 0.156], [0.086, 0.112], [0.112, 0.058], [0.123, 0.006], [0.125, -0.018]], R = umriss(P), S = [lathe(P)];
  S.push(band(R, -0.018, 0.010, 0, TAU, 0.004, 28)); for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) S.push(band(R, 0.008, 0.186, a - 0.09, a + 0.09, 0.0035, 3));
  const n = new THREE.CylinderGeometry(0.013, 0.019, 0.105, 6, 1).toNonIndexed(); n.scale(1, 1, 0.38); n.translate(0, -0.052, 0.129); S.push(n);
  S.push(...nieten((y) => R(y) + 0.003, reihe(18, -0.004)), ...nieten((y) => R(y) + 0.003, [0, 1, 2, 3].flatMap((i) => [[i * Math.PI / 2, 0.045], [i * Math.PI / 2, 0.09], [i * Math.PI / 2, 0.13]])));
  return { stahl: vereine(S), kette: haube(), y: 0.13, z: 0.004, sz: 1.12 };
}
/** Kettenhaube: Gesicht bleibt frei, faellt auf die Schultern */
const haube = () => lathe([[0.118, 0.018], [0.117, -0.05], [0.106, -0.12], [0.104, -0.165], [0.126, -0.200], [0.158, -0.236], [0.190, -0.260]], 26, 0.86, TAU - 1.72);
const BAU = { topf: bauTopf, huthelm: bauHut, nasal: bauNasal };

/** Helm fuer den Kopfknochen (Ursprung Halsansatz, +Y oben, +Z Gesicht). farbe: THREE.Color oder null fuer blanken Stahl */
export function helm(art, farbe) {
  const g = new THREE.Group(); if (!BAU[art]) return g; const B = G[art] || (G[art] = BAU[art]()), t = blech(), k = farbe ? farbe.getHex() : 'blank';
  const stahl = M[k] || (M[k] = new THREE.MeshStandardMaterial({ color: farbe || new THREE.Color(0.50, 0.51, 0.54), map: t.farbe, roughnessMap: t.rau, roughness: 0.78, metalness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.BackSide }));
  stahl.defines = { STANDARD: '', LUFT: '0.0012' }; // gewoelbtes duennes Blech: rund 35 cm Abstand zum eigenen Schatten, sonst Stufen auf der Krempe
  M.dunkel = M.dunkel || new THREE.MeshBasicMaterial({ color: 0x020202 }); if (!M.kette) { const m = kette(); m.repeat.set(26, 7); m.encoding = THREE.sRGBEncoding; M.kette = new THREE.MeshStandardMaterial({ map: m, color: 0x85868c, roughness: 0.5, metalness: 0.75, alphaTest: 0.4, side: THREE.DoubleSide }); }
  for (const [geo, m] of [[B.stahl, stahl], [B.dunkel, M.dunkel], [B.kette, M.kette]]) if (geo) { const o = new THREE.Mesh(geo, m); o.position.set(0, B.y, B.z); o.scale.z = B.sz; o.castShadow = m !== M.dunkel; o.receiveShadow = true; g.add(o); }
  return g;
}

/** Kleine Einzelteile (verschmolzene Schnallen und Zierknoepfe) aus einem Dreiecksnetz entfernen: unter `min` Dreiecken je Insel */
export function ohneInseln(pos, idx, min) {
  const id = new Map(), W = new Int32Array(pos.length / 3), par = []; for (let v = 0; v < W.length; v++) { const k = [0, 1, 2].map((q) => Math.round(pos[v * 3 + q] * 1e4)).join(); let w = id.get(k); if (w === undefined) { w = par.length; id.set(k, w); par.push(w); } W[v] = w; }
  const f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }; for (let i = 0; i < idx.length; i += 3) { const a = f(W[idx[i]]); par[f(W[idx[i + 1]])] = a; par[f(W[idx[i + 2]])] = f(a); }
  const n = new Map(); for (let i = 0; i < idx.length; i += 3) { const a = f(W[idx[i]]); n.set(a, (n.get(a) || 0) + 1); } const o = []; for (let i = 0; i < idx.length; i += 3) if (n.get(f(W[idx[i]])) >= min) o.push(idx[i], idx[i + 1], idx[i + 2]); return new Uint16Array(o);
}

/** Vorgesetzte Brustplatte mit Mittelgrat: folgt geglaettet der Form des Brustteils t und erbt dessen Knochengewichte */
export function brustplatte(t, form) {
  const NA = 17, NY = 11, y0 = form === 'f' ? 1.075 : 1.085, y1 = form === 'f' ? 1.462 : 1.508, w = 1.12, mz = -0.02, R = new Float32Array(NA * NY), an = (i) => (i / (NA - 1) * 2 - 1) * w, hy = (i, j) => { const q = j / (NY - 1), s = Math.abs(i / (NA - 1) * 2 - 1); return y0 + (y1 - y0) * q - q * s * s * 0.055 + (1 - q) * s * s * 0.03; };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = an(i), y = hy(i, j), l = []; for (let r = 1; r < 4 && l.length < 5; r++) { l.length = 0; for (let v = 0; v < t.n; v++) { const x = t.pos[v * 3], z = t.pos[v * 3 + 2] - mz; if (z > -0.02 && Math.abs(t.pos[v * 3 + 1] - y) < 0.03 * r && Math.abs(Math.atan2(x, z) - a) < 0.16 * r) l.push(Math.hypot(x, z)); } } l.sort((p, q) => p - q); R[j * NA + i] = l[l.length - 1] || 0.13; } const roh = R.slice();
  for (let k = 0; k < 3; k++) { const A = R.slice(); for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { let s = 0, n = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const a = i + p, b = j + q; if (a < 0 || b < 0 || a >= NA || b >= NY) continue; s += A[b * NA + a]; n++; } R[j * NA + i] = s / n; } }
  for (let i = 0; i < R.length; i++) R[i] = Math.max(R[i], roh[i] - 0.006); const n = NA * NY, P = new Float32Array(n * 3), idx = [], fern = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = an(i), r = R[j * NA + i] + 0.009 + 0.010 * Math.max(0, 1 - Math.abs(a) / 0.7) * Math.sin(Math.PI * (0.15 + 0.75 * j / (NY - 1))); P.set([Math.sin(a) * r, hy(i, j), Math.cos(a) * r + mz], (j * NA + i) * 3); }
  for (const [L, s] of [[idx, 1], [fern, 2]]) for (let j = 0; j + s < NY; j += s) for (let i = 0; i + s < NA; i += s) { const a = j * NA + i, b = a + s, c = a + s * NA, d = c + s; L.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal.array, o = { n: t.n + n };
  const nah = new Int32Array(n); for (let v = 0; v < n; v++) { let d = 1e9; for (let q = 0; q < t.n; q++) { const x = t.pos[q * 3] - P[v * 3], y = t.pos[q * 3 + 1] - P[v * 3 + 1], z = t.pos[q * 3 + 2] - P[v * 3 + 2], e = x * x + y * y + z * z; if (e < d) { d = e; nah[v] = q; } } }
  for (const k of ['pos', 'nor', 'uv', 'j', 'w', 'z']) { const q = t[k], b = q.length / t.n, A = new q.constructor(q.length + n * b); A.set(q); for (let v = 0; v < n; v++) for (let c = 0; c < b; c++) A[(t.n + v) * b + c] = k === 'pos' ? P[v * 3 + c] : k === 'nor' ? Math.round((N[v * 3 + c] || 0) * 127) : q[nah[v] * b + c]; o[k] = A; }
  for (const [k, L] of [['idx', idx], ['fern', fern]]) { const A = new Uint16Array(t[k].length + L.length); A.set(t[k]); A.set(L.map((v) => v + t.n), t[k].length); o[k] = A; } return o;
}

/** Turmschild: gewoelbtes Blech mit Rahmen, Querbaendern, Mittelgrat und Nieten; Bemalung in der Farbe der Zugehoerigkeit */
export function turmschild(farbe) {
  const g = new THREE.Group(), t = blech(), R = 0.75, w = 0.38, h = 0.575, r = () => R; if (!G.turm) {
    const B = (y0, y1, a0, a1, d, n) => band(r, y0, y1, a0, a1, d, n), S = [B(h - 0.045, h, -w, w, 0.008, 10), B(-h, -h + 0.045, -w, w, 0.008, 10), B(-h, h, -w, -w + 0.055, 0.008, 2), B(-h, h, w - 0.055, w, 0.008, 2), B(0.20, 0.245, -w, w, 0.006, 10), B(-0.245, -0.20, -w, w, 0.006, 10), B(-h, h, -0.022, 0.022, 0.011, 2)];
    const n = (y) => [-0.34, -0.23, -0.115, 0.115, 0.23, 0.34].map((a) => [a, y]); S.push(...nieten(() => R + 0.006, [h - 0.022, -h + 0.022, 0.222, -0.222].flatMap(n), 0.007), ...nieten(() => R + 0.006, [-0.44, -0.33, -0.11, 0, 0.11, 0.33, 0.44].flatMap((y) => [[-w + 0.027, y], [w - 0.027, y]]), 0.007));
    const k = new THREE.SphereGeometry(0.085, 16, 8, 0, TAU, 0, 1.25); k.rotateX(Math.PI / 2); k.scale(1, 1, 0.75); k.translate(0, 0, R - 0.012); S.push(k); G.turm = vereine(S); G.turmFeld = lathe([[R, -h], [R, h]], 14, -w, w * 2); }
  const k = 'sf' + farbe.getHex(); M[k] = M[k] || new THREE.MeshStandardMaterial({ color: farbe, map: t.farbe, roughnessMap: t.rau, roughness: 0.95, metalness: 0.25, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  M.rahmen = M.rahmen || new THREE.MeshStandardMaterial({ color: new THREE.Color(0.34, 0.35, 0.37), map: t.farbe, roughnessMap: t.rau, roughness: 0.75, metalness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  for (const [q, m] of [[G.turmFeld, M[k]], [G.turm, M.rahmen]]) { const o = new THREE.Mesh(q, m); o.position.set(0, -0.05, -0.68); o.castShadow = o.receiveShadow = true; g.add(o); } return g;
}
