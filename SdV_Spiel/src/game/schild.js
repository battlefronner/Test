// Sitz des Schilds (D-222): im Frieden auf dem Ruecken, im Kampf fest am Unterarm. Die Flaeche dreht um den Unterarm so weit,
// dass weder Rumpf noch Beine noch Kopf durch sie hindurchragen. Rechnet im Raum der Figur (unter h.root, Meter).
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const iv = new THREE.Matrix4(), M = new THREE.Matrix4(), E = V(), H = V(), a = V(), d = V(), n = V(), u = V(), x = V(), P = V(), pA = V(), qA = Q(), pR = V(), qR = Q(), qB = Q(), eins = V(), BOX = new THREE.Box3();
const KOERPER = ['pelvis', 'spine_02', 'neck_01', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r', 'Head', 'upperarm_l'];
// Strecken zwischen den Knochen: von, bis, Halbmesser, Proben
const KAPSEL = [[0, 1, 0.17, 3], [1, 2, 0.17, 3], [3, 4, 0.1, 3], [4, 5, 0.08, 3], [6, 7, 0.1, 3], [7, 8, 0.08, 3], [9, 9, 0.13, 1]], N = KAPSEL.reduce((s, k) => s + k[3], 0), proben = Array.from({ length: N }, V), radius = KAPSEL.flatMap((k) => Array(k[3]).fill(k[2]));
const WINKEL = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8, 1.05, -1.05, 1.3, -1.3, 1.6, -1.6];

/** Einmal je Figur: Masse des Schilds, Knochen und Lage auf dem Ruecken */
export function schildAn(h, S, namen) {
  S.updateMatrixWorld(true); BOX.setFromObject(S); const b = (k) => h.body.skeleton.bones[namen.indexOf(k)], i = namen.indexOf('spine_03');
  h.sch = { hx: (BOX.max.x - BOX.min.x) / 2, y0: BOX.min.y, y1: BOX.max.y, hinten: BOX.min.z, ell: b('lowerarm_l'), hand: b('hand_l'), brust: h.body.skeleton.bones[i], inv: h.body.skeleton.boneInverses[i], koerper: KOERPER.map(b), th: 0, an: undefined };
  h.root.add(S); h.schild = S;
}
const ort = (b, o) => o.setFromMatrixPosition(b.matrixWorld).applyMatrix4(iv);
/** Wie tief ragt der Koerper durch die Flaeche? Mitte P, Achsen x, u, n */
function tief(s) {
  let t = 0; for (let i = 0; i < N; i++) { const p = proben[i], r = radius[i], dx = p.x - P.x, dy = p.y - P.y, dz = p.z - P.z; const lx = Math.abs(dx * x.x + dy * x.y + dz * x.z); if (lx > s.hx + r * 0.6) continue; const ly = dx * u.x + dy * u.y + dz * u.z; if (ly > s.y1 + r * 0.6 || ly < s.y0 - r * 0.6) continue; t = Math.max(t, dx * n.x + dy * n.y + dz * n.z + r - s.hinten); }
  return t;
}
function achsen(s, th, hoch) { // Normale um den Unterarm gedreht, Laengsachse moeglichst aufrecht
  n.copy(d).applyAxisAngle(a, th); u.copy(hoch).addScaledVector(n, -hoch.dot(n)); if (u.lengthSq() < 1e-3) u.copy(a); u.normalize(); x.crossVectors(u, n); P.copy(E).lerp(H, 0.62).addScaledVector(n, 0.055 - s.hinten);
}
const hoch = V();
/** Nach jeder Aenderung der Haltung: Schild setzen. an: 1 am Arm, 0 auf dem Ruecken */
export function schildLage(h, dt, an = h.schildArm ? 1 : 0) {
  const S = h.schild, s = h.sch; if (!S || !s) return; h.root.updateWorldMatrix(true, false); s.brust.updateWorldMatrix(true, false); s.hand.updateWorldMatrix(true, false); for (const k of [2, 5, 8, 9]) s.koerper[k].updateWorldMatrix(true, false);
  iv.copy(h.root.matrixWorld).invert(); s.an = s.an === undefined || dt > 0.5 ? an : s.an + Math.max(-dt * 4, Math.min(dt * 4, an - s.an)); const w = s.an * s.an * (3 - 2 * s.an);
  M.copy(iv).multiply(s.brust.matrixWorld).multiply(s.inv); // Brust gegen Ruhehaltung
  if (w < 1) { pR.set(0.02, s.y1 - s.y0 > 0.9 ? 0.98 : 1.2, -(h.ruecken || 0.2) + s.hinten).applyMatrix4(M); qR.setFromRotationMatrix(M).multiply(qB.setFromAxisAngle(x.set(0, 1, 0), Math.PI)).multiply(qB.setFromAxisAngle(x.set(0, 0, 1), 0.16)); }
  if (w > 0) {
    qB.setFromRotationMatrix(M); ort(s.ell, E); ort(s.hand, H); a.subVectors(H, E).normalize(); d.set(0.62, 0, 0.78).applyQuaternion(qB); hoch.set(0, 1, 0).applyQuaternion(qB); if (hoch.y > 0.5) hoch.set(0, 1, 0);
    d.addScaledVector(a, -d.dot(a)); if (d.lengthSq() < 0.02) d.set(1, 0, 0).applyQuaternion(qB).addScaledVector(a, -a.x); d.normalize();
    let i = 0; for (const [v, b, , m] of KAPSEL) { ort(s.koerper[v], pA); ort(s.koerper[b], eins); for (let k = 0; k < m; k++) proben[i++].copy(pA).lerp(eins, m > 1 ? k / (m - 1) : 0); }
    let best = 0, bt = 9; for (const th of WINKEL) { achsen(s, th, hoch); const t = tief(s); if (t < bt - 0.01) { bt = t; best = th; if (t <= 0) break; } }
    s.th += (best - s.th) * (dt > 0.5 ? 1 : 1 - Math.exp(-dt * 14)); achsen(s, s.th, hoch); const t = Math.min(0.3, tief(s)); P.addScaledVector(n, t); s.rest = bt;
    pA.copy(P); qA.setFromRotationMatrix(M.makeBasis(x, u, n));
  }
  if (w >= 1) { S.position.copy(pA); S.quaternion.copy(qA); } else if (w <= 0) { S.position.copy(pR); S.quaternion.copy(qR); } else { S.position.lerpVectors(pR, pA, w); S.position.x += Math.sin(w * Math.PI) * 0.28; S.quaternion.slerpQuaternions(qR, qA, w); }
}
