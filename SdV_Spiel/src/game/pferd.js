// Reitpferd: weich verbundener Koerper aus Querschnitten, gegliederte Beine, Maehne, Schweif, Sattelzeug. Blickrichtung -z.
const THREE = window.THREE;
/** Schlauch durch Ringe [x, y, z, halbeBreite, halbeHoehe, neigung] */
export function schlauch(R, n = 14) {
  const P = [], I = []; const w = R.length; R.forEach(([x, y, z, b, h, a = 0]) => { for (let i = 0; i < n; i++) { const t = i / n * 6.2832, u = Math.sin(t) * h, s = Math.cos(t) * b; P.push(x + s, y + u * Math.cos(a), z + u * Math.sin(a)); } });
  for (let k = 0; k < w - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; I.push(a, a + n, b, b, a + n, b + n); }
  const m0 = P.length / 3; P.push(...R[0].slice(0, 3), ...R[w - 1].slice(0, 3)); for (let i = 0; i < n; i++) { I.push(m0, i, (i + 1) % n); I.push(m0 + 1, (w - 1) * n + (i + 1) % n, (w - 1) * n + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function makePferd() {
  const g = new THREE.Group(), leib = new THREE.Group(), fell = new THREE.MeshStandardMaterial({ color: 0x1d110a, roughness: 0.7, side: THREE.DoubleSide }), dunkel = new THREE.MeshStandardMaterial({ color: 0x0c0907, roughness: 0.85, side: THREE.DoubleSide }), leder = new THREE.MeshStandardMaterial({ color: 0x2f1a0e, roughness: 0.55 }), tuch = new THREE.MeshStandardMaterial({ color: 0x1c1210, roughness: 0.95 }), eisen = new THREE.MeshStandardMaterial({ color: 0x55524e, roughness: 0.4, metalness: 0.8 });
  const add = (geo, m, p, x = 0, y = 0, z = 0, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; p.add(o); return o; }; g.add(leib);
  add(schlauch([[0, 1.36, 0.98, 0.05, 0.08], [0, 1.33, 0.9, 0.2, 0.25], [0, 1.3, 0.68, 0.3, 0.34], [0, 1.25, 0.35, 0.29, 0.3], [0, 1.18, 0, 0.32, 0.34], [0, 1.19, -0.35, 0.3, 0.37], [0, 1.26, -0.65, 0.25, 0.35], [0, 1.3, -0.85, 0.17, 0.26], [0, 1.32, -0.95, 0.06, 0.1]]), fell, leib);
  const hals = new THREE.Group(); hals.position.set(0, 1.38, -0.68); leib.add(hals);
  add(schlauch([[0, -0.12, 0.08, 0.19, 0.34, 0.75], [0, 0.14, -0.16, 0.145, 0.28, 0.85], [0, 0.4, -0.38, 0.11, 0.21, 0.8], [0, 0.62, -0.53, 0.09, 0.16, 0.6], [0, 0.7, -0.58, 0.05, 0.08, 0.5]]), fell, hals);
  const kopf = new THREE.Group(); kopf.position.set(0, 0.68, -0.58); kopf.rotation.x = -0.72; hals.add(kopf);
  add(schlauch([[0, 0.02, 0.12, 0.06, 0.08], [0, 0, 0.02, 0.1, 0.13], [0, -0.01, -0.12, 0.1, 0.13], [0, -0.01, -0.3, 0.075, 0.095], [0, -0.015, -0.46, 0.06, 0.07], [0, -0.02, -0.56, 0.055, 0.06], [0, -0.02, -0.6, 0.03, 0.035]]), fell, kopf);
  for (const e of [-1, 1]) { const o = add(new THREE.ConeGeometry(0.035, 0.15, 6), fell, kopf, e * 0.065, 0.17, 0.06); o.rotation.set(-0.3, 0, -e * 0.2); add(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 0.1 }), kopf, e * 0.09, 0.045, -0.12); add(new THREE.SphereGeometry(0.012, 6, 5), dunkel, kopf, e * 0.045, 0, -0.565); }
  for (const [y, z, r] of [[0, -0.42, 0.07], [0, -0.06, 0.125]]) { const t = add(new THREE.TorusGeometry(r, 0.01, 5, 16), leder, kopf, 0, y, z); t.scale.y = 1.12; }
  // Maehne: ueberlappende Straehnen
  for (let i = 0; i < 16; i++) { const t = i / 15, s = add(new THREE.PlaneGeometry(0.02, 0.3 - Math.abs(t - 0.5) * 0.12, 1, 3), dunkel, hals, 0.05 + 0.03 * Math.sin(i * 2.1), 0.28 + t * 0.42 - 0.08, 0.1 - t * 0.56); s.rotation.set(0.1, Math.PI / 2 + Math.sin(i) * 0.3, 0.32); s.scale.x = 4; }
  const schweif = new THREE.Group(); schweif.position.set(0, 1.45, 0.96); leib.add(schweif); add(schlauch([[0, 0, 0, 0.035, 0.035], [0, -0.1, 0.12, 0.05, 0.05, 1], [0, -0.38, 0.19, 0.075, 0.06, 1.5], [0, -0.7, 0.18, 0.06, 0.05, 1.5], [0, -0.92, 0.14, 0.012, 0.012, 1.5]], 9), dunkel, schweif);
  // Sattel, Decke, Gurt, Buegel
  add(schlauch([[0, 1.33, 0.3, 0.315, 0.24], [0, 1.27, 0, 0.335, 0.275], [0, 1.31, -0.36, 0.32, 0.265]], 20), tuch, leib).scale.set(1, 1, 1); add(schlauch([[0, 1.58, 0.28, 0.16, 0.09], [0, 1.6, 0.2, 0.2, 0.05], [0, 1.57, 0, 0.18, 0.045], [0, 1.6, -0.2, 0.14, 0.06], [0, 1.66, -0.26, 0.07, 0.06]]), leder, leib);
  for (const e of [-1, 1]) { add(new THREE.BoxGeometry(0.02, 0.55, 0.05), leder, leib, e * 0.36, 1.28, -0.08); add(new THREE.TorusGeometry(0.07, 0.012, 5, 12), eisen, leib, e * 0.365, 0.95, -0.08).rotation.y = Math.PI / 2; }
  // Beine: Oberschenkel, Unterschenkel, Fessel mit Huf
  const beine = []; for (const [x, z, h] of [[-0.17, -0.62, 0], [0.17, -0.62, 0], [-0.18, 0.66, 1], [0.18, 0.66, 1]]) {
    const o = new THREE.Group(), u = new THREE.Group(), f = new THREE.Group(); o.position.set(x, 1.16, z); leib.add(o); u.position.set(0, -0.5, h ? 0.06 : 0); o.add(u); f.position.set(0, -0.4, 0); u.add(f);
    add(schlauch([[0, 0.12, 0, 0.09, 0.14, 1.5708], [0, -0.08, 0, 0.1, h ? 0.18 : 0.13, 1.5708], [0, -0.3, h ? 0.03 : 0, 0.07, h ? 0.1 : 0.08, 1.5708], [0, -0.52, h ? 0.06 : 0, 0.05, 0.06, 1.5708]], 10), fell, o); add(schlauch([[0, 0.03, 0, 0.05, 0.06, 1.5708], [0, -0.12, 0, 0.036, 0.045, 1.5708], [0, -0.38, 0, 0.034, 0.04, 1.5708]], 9), fell, u); add(schlauch([[0, 0.02, 0, 0.04, 0.045, 1.5708], [0, -0.14, -0.05, 0.036, 0.04, 1.5708]], 9), fell, f); add(new THREE.CylinderGeometry(0.05, 0.068, 0.09, 10), dunkel, f, 0, -0.19, -0.06); beine.push({ o, u, f, h }); }
  let ph = 0, gang = 0; const smooth = (a, b, k) => a + (b - a) * k;
  g.userData.bewege = (dt, v, t) => {
    gang = smooth(gang, Math.min(1, v / 9), Math.min(1, dt * 5)); const geht = Math.min(1, v / 1.5); ph += dt * (3.5 + v * 0.95) * (v > 0.3 ? 1 : 0); const gal = Math.max(0, (gang - 0.75) * 4);
    beine.forEach((b, i) => { const trab = i === 0 || i === 3 ? 0 : Math.PI, gp = [0, 0.7, 3.4, 4.0][i], p = ph + smooth(trab, gp, Math.min(1, gal)), s = Math.sin(p), c = Math.max(0, Math.cos(p)), A = geht * (0.32 + gang * 0.4); b.o.rotation.x = s * A + (b.h ? -0.05 : 0); b.u.rotation.x = b.h ? 0.1 + c * A * 1.3 : -c * A * 1.7; b.f.rotation.x = c * A * 0.9 * (b.h ? 1 : -1) - 0.1; });
    leib.position.y = Math.abs(Math.sin(ph)) * 0.05 * geht * (1 + gal); leib.rotation.x = Math.sin(ph + 0.6) * 0.05 * gal; hals.rotation.x = Math.sin(ph * (gal ? 1 : 2) + 1) * 0.05 * geht - gang * 0.22 + Math.sin(t * 0.7) * 0.03; kopf.rotation.x = -0.72 + gang * 0.25 + Math.sin(t * 0.9) * 0.03; schweif.rotation.x = -gang * 0.7 + Math.sin(ph) * 0.08; schweif.rotation.z = Math.sin(t * 1.7) * 0.12; return leib.position.y;
  };
  return g;
}
