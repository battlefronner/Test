// Ich-Ansicht: eigener Koerper unter der Kamera und Waffenfuehrung vor der Kamera (D-193). Nur Darstellung:
// Zeiten kommen aus dem laufenden Angriff, Treffer und Reichweite rechnet weiterhin der Kampfkern.
import { FIG, grip } from './figuren.js';
import { schildLage } from './schild.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), glatt = (a, b, v) => { const q = Math.max(0, Math.min(1, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
const ZWEI = new Set(['greatsword', 'flamberge', 'hammer', 'axe']), STANGE = new Set(['spear', 'pike', 'halberd', 'glaive', 'staff']), STICH = new Set(['spear', 'pike', 'rapier']), FERN = new Set(['bow', 'crossbow', 'arquebus', 'musket', 'shieldmusket', 'sling']);
// Haltungen im Kamerarahmen (x rechts, y hoch, z vorn): Griff, Klingenrichtung, Schneide
const H = (p, d, e) => ({ p: V(...p), d: V(...d).normalize(), e: V(...e).normalize() });
const WACHE = H([0.27, -0.27, 0.52], [-0.22, 0.86, 0.42], [0, -0.3, 1]), WACHE_ST = H([0.24, -0.25, 0.36], [-0.12, 0.12, 1], [0, -1, 0.1]), BLOCK = H([0.24, -0.1, 0.5], [-0.95, 0.32, 0.12], [0, 0.4, 1]);
// Ausholen, Durchgang, Ende
const HIEB = [
  [H([0.4, 0.04, 0.36], [0.55, 0.78, -0.25], [-0.6, 0.2, 0.8]), H([0.08, -0.12, 0.62], [0.05, 0.4, 0.92], [-1, -0.2, 0.1]), H([-0.24, -0.27, 0.48], [-0.88, -0.12, 0.46], [-0.4, -0.3, -0.8])],
  [H([-0.16, -0.04, 0.42], [-0.86, 0.5, 0.1], [0.4, 0.5, 0.8]), H([0.1, -0.12, 0.62], [0.05, 0.3, 0.95], [1, 0, 0.1]), H([0.42, -0.24, 0.46], [0.86, 0, 0.5], [0.4, -0.2, -0.8])],
];
const SCHWER = [H([0.18, 0.18, 0.32], [0.14, 0.8, -0.58], [0, 0.6, 0.8]), H([0.12, 0.02, 0.62], [0, 0.45, 0.9], [0, -0.9, 0.45]), H([0.06, -0.36, 0.54], [-0.12, -0.42, 0.9], [0, -0.9, -0.4])];
const STOSS = [H([0.28, -0.2, 0.2], [-0.1, 0.1, 1], [0, -1, 0.1]), H([0.18, -0.17, 0.5], [-0.05, 0.05, 1], [0, -1, 0]), H([0.12, -0.15, 0.74], [0, 0.03, 1], [0, -1, 0])];
const FAUST_R = V(0.2, -0.22, 0.4), FAUST_L = V(-0.2, -0.22, 0.42), SCHLAG = V(0.02, -0.07, 0.72), HAKEN = V(0.02, -0.02, 0.6), LINKS = V(-0.3, -0.5, 0.3), SCHILD = V(-0.46, -0.46, 0.5), SCHILD_AN = V(-0.24, -0.3, 0.58), SCHULTER = V(0.2, -0.26, 0.02);
const j = H([0, 0, 0], [0, 1, 0], [0, 0, 1]), z1 = V(0, 0, 0), S = V(0, 0, 0), E = V(0, 0, 0), T = V(0, 0, 0), u = V(0, 0, 0), v = V(0, 0, 0), w1 = V(0, 0, 0), bx = V(0, 0, 0), by = V(0, 0, 0), bz = V(0, 0, 0), kp = V(0, 0, 0), hL = V(0, 0, 0), hR = V(0, 0, 0), M = new THREE.Matrix4(), qk = Q(), qw = Q(), qp = Q(), qd = Q(), qh = Q(), qa = Q(), qb = Q(), qc = Q(), kopf = V(0, 0, 0);
const mische = (o, a, b, t) => { o.p.lerpVectors(a.p, b.p, t); o.d.lerpVectors(a.d, b.d, t).normalize(); o.e.lerpVectors(a.e, b.e, t).normalize(); return o; };

/** Vor dem naechsten Ablaufbild die Haltung des Mischers zuruecklegen (aus tick) */
function armeZurueck() { const h = this; for (let i = 0; i < 6; i++) { h.arme[i].quaternion.copy(h.armQ[i]); if (i % 3 === 0) h.arme[i].position.copy(h.armP[i / 3]); } h.armRoh = false; }
/** Zweiknochen-Loesung: Schulter, Handgelenkziel T und Handrichtung (null = wie im Ablauf) in Weltkoordinaten, Anteil k */
function arm(h, i, k, frei) {
  const O = h.arme[i * 3], U = h.arme[i * 3 + 1], A = h.arme[i * 3 + 2], sk = h.scale, a = U.position.length() * sk, b = A.position.length() * sk; u.copy(T).sub(S); let d = u.length(); const max = (a + b) * 0.985; u.normalize(); if (d > max) { S.copy(T).addScaledVector(u, -max); d = max; }
  const x = (a * a - b * b + d * d) / (2 * d), y = Math.sqrt(Math.max(0, a * a - x * x)); v.set(i ? 0.45 : -0.45, -1, -0.15).applyQuaternion(qk); v.addScaledVector(u, -v.dot(u)).normalize(); E.copy(S).addScaledVector(u, x).addScaledVector(v, y);
  O.parent.getWorldQuaternion(qp); M.copy(O.parent.matrixWorld).invert(); w1.copy(S).applyMatrix4(M); O.position.lerp(w1, k);
  qa.copy(qp).multiply(O.quaternion); w1.copy(U.position).normalize().applyQuaternion(qa); v.copy(E).sub(S).normalize(); qa.premultiply(qd.setFromUnitVectors(w1, v)); qb.copy(qa).multiply(U.quaternion); w1.copy(A.position).normalize().applyQuaternion(qb); v.copy(T).sub(E).normalize(); qb.premultiply(qd.setFromUnitVectors(w1, v));
  // Drehung um die Unterarmachse zur Haelfte vom Unterarm tragen lassen, sonst knickt das Handgelenk
  if (!frei) { qd.copy(qb).multiply(A.quaternion).invert().premultiply(qh); w1.copy(v); const s = qd.x * w1.x + qd.y * w1.y + qd.z * w1.z, c = qd.w; let win = 2 * Math.atan2(s, c); if (win > Math.PI) win -= 2 * Math.PI; else if (win < -Math.PI) win += 2 * Math.PI; qb.premultiply(qd.setFromAxisAngle(w1, win * 0.55)); }
  O.quaternion.slerp(qd.copy(qp).invert().multiply(qa), k); U.quaternion.slerp(qd.copy(qa).invert().multiply(qb), k); if (!frei) A.quaternion.slerp(qd.copy(qb).invert().multiply(qh), k);
}
/** Linke Hand schliessen: Finger der rechten gespiegelt; der Mischer setzt sie im naechsten Bild neu */
const schliesse = (h) => { for (const [a, b] of h.finger) a.quaternion.set(b.quaternion.x, -b.quaternion.y, -b.quaternion.z, b.quaternion.w); };
const welt = (o, p, cam, sk) => o.copy(p).multiplyScalar(sk).applyQuaternion(qk).add(cam);
const basis = (d, e) => { by.copy(d); bz.crossVectors(e, d).normalize(); bx.crossVectors(by, bz); return qw.setFromRotationMatrix(M.makeBasis(bx, by, bz)).premultiply(qk); };

/** Nach der Kamera aufzurufen. cam: Kamera, vor: waagerechte Blickrichtung, neig: Blickneigung, heb: Waffe erhoben (0 bis 1), f: Kaempfer, schw: Schrittphase, gang: Staerke des Schritts */
export function ichKoerper(h, cam, vor, neig, heb, f, dt, schw, gang) {
  const k = heb * glatt(-1.05, -0.6, neig), sk = h.scale, G = h.group.position, C = cam.position; h.group.updateMatrixWorld(true); h.bones.head.getWorldPosition(kopf);
  const ab = 0.13 + 0.03 * Math.max(0, -neig) - k * 0.05; G.x += C.x - vor.x * ab - kopf.x; G.z += C.z - vor.z * ab - kopf.z; G.y += Math.min(0, C.y - 0.1 - kopf.y); h.group.updateMatrixWorld(true);
  const w = h.weaponId || 'fists'; if (k < 0.01 || f.state === 'cast') return;
  if (!h.arme) { h.arme = ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'].map((n) => h.body.skeleton.bones[FIG.names.indexOf(n)]); h.armQ = h.arme.map(() => Q()); h.armP = [V(0, 0, 0), V(0, 0, 0)]; h.griffL = grip(h.form, 'l'); h.griffR = grip(h.form, 'r'); h.hiebNr = 0; h.armeZurueck = armeZurueck; h.finger = h.body.skeleton.bones.filter((b) => /^(index|middle|ring|pinky|thumb)_0[123]_l$/.test(b.name)).map((b) => [b, h.body.skeleton.bones.find((x) => x.name === b.name.slice(0, -1) + 'r')]); h.halt = H([0.27, -0.6, 0.4], [0, 1, 0.2], [0, 0, 1]); }
  for (let i = 0; i < 6; i++) { h.armQ[i].copy(h.arme[i].quaternion); if (i % 3 === 0) h.armP[i / 3].copy(h.arme[i].position); } h.armRoh = true;
  // Kamerarahmen: x rechts, y hoch, z vorn (Spiegelung vermeiden: Basis aus Drehung um 180 Grad, x wird beim Einsetzen negiert)
  qk.copy(cam.quaternion);
  const A = f.attack, st = f.state, faust = w === 'fists', stange = STANGE.has(w), wache = stange ? WACHE_ST : WACHE; if (A && st === 'windup' && h.hiebId !== A.id) { h.hiebId = A.id; h.hiebNr++; }
  let hart = 12, t = 0; const X = STICH.has(w) || (w === 'knife' && h.hiebNr % 3 === 0) ? STOSS : A && A.heavy ? SCHWER : HIEB[h.hiebNr % 2];
  if (A && st === 'windup') { t = Math.min(1, f.t / Math.max(0.05, A.windup)); mische(j, wache, X[0], glatt(0, 0.7, t)); hart = 26; if (t > 0.86) mische(j, X[0], X[1], (t - 0.86) / 0.14 * 0.35); }
  else if (A && st === 'active') { t = Math.min(1, f.t / Math.max(0.05, A.active)); if (t < 0.45) mische(j, X[0], X[1], 0.35 + t / 0.45 * 0.65); else mische(j, X[1], X[2], (t - 0.45) / 0.55); hart = 60; }
  else if (A && st === 'recovery') { t = Math.min(1, f.t / Math.max(0.1, A.recovery)); mische(j, X[2], wache, glatt(0.25, 1, t)); hart = 22; }
  else { mische(j, wache, wache, 0); if (st === 'block' || st === 'parry') { if (h.schild) { j.p.y -= 0.05; } else mische(j, BLOCK, BLOCK, 0); hart = 18; } else if (st === 'stagger') { j.p.y -= 0.12; j.p.x += 0.08; } }
  { const q = 1 - Math.exp(-dt * hart); mische(h.halt, h.halt, j, q); } j.p.copy(h.halt.p); j.d.copy(h.halt.d); j.e.copy(h.halt.e);
  j.p.x += Math.sin(schw) * 0.012 * gang; j.p.y -= Math.abs(Math.cos(schw)) * 0.014 * gang - Math.sin(h.uhrS * 1.7 || 0) * 0.004; for (const o of [j.p, j.d, j.e]) o.z = -o.z; // Three.js-Kamera blickt nach -z
  // Rechte Hand
  if (FERN.has(w) && w !== 'sling') { // Bogen senkrecht in der Linken, Gewehr und Armbrust waagerecht im Anschlag
    const laedt = st === 'reload', bogen = w === 'bow', zieht = A && st === 'windup' ? glatt(0, 0.85, f.t / Math.max(0.05, A.windup)) : 0, stoss = A && (st === 'active' || st === 'recovery') ? 1 - glatt(0, 0.5, st === 'active' ? 0 : f.t / Math.max(0.1, A.recovery)) : 0; h.zug = (h.zug || 0) + ((zieht || 0) - (h.zug || 0)) * (1 - Math.exp(-dt * 30)); h.senk = (h.senk || 0) + ((laedt ? 1 : 0) - (h.senk || 0)) * (1 - Math.exp(-dt * 8)); const wx = Math.sin(schw) * 0.01 * gang, wy = -Math.abs(Math.cos(schw)) * 0.012 * gang - h.senk * 0.12;
    if (bogen) { hL.set(-0.1 + wx, -0.1 + wy, -0.62); hR.set(-0.06 + 0.14 * h.zug + wx, -0.12 + wy, -0.42 + 0.2 * h.zug); u.set(0.16, 1, 0).normalize(); v.set(0.15, 0, 1).normalize(); basis(u, v); qh.copy(qw).multiply(qc.copy(h.griffL.q).invert()); }
    else { hR.set(0.12 + wx, -0.17 + wy, -0.3 + stoss * 0.05); hL.set(0.06 + wx, -0.19 + wy - h.senk * 0.05, -0.62 + stoss * 0.05); u.set(0, 1, h.senk * -0.35).normalize(); v.set(-0.12, 0, -1).normalize(); basis(u, v); qh.copy(qw).multiply(qc.copy(h.griffR.q).invert()); }
    for (let i = 0; i < 2; i++) { const griff = i ? h.griffR : h.griffL, fuehrt = !bogen || !i; if (!bogen && !i) { u.set(-0.1, 0, -1).normalize(); v.set(0, 1, 0); basis(u, v); qh.copy(qw).multiply(qc.copy(h.griffL.q).invert()); schliesse(h); } else if (!bogen) { u.set(0, 1, h.senk * -0.35).normalize(); v.set(-0.12, 0, -1).normalize(); basis(u, v); qh.copy(qw).multiply(qc.copy(h.griffR.q).invert()); } welt(T, i ? hR : hL, C, sk); if (fuehrt) { z1.copy(griff.pos).multiplyScalar(sk).applyQuaternion(qh); T.sub(z1); } kp.copy(SCHULTER); kp.z = -kp.z; if (!i) kp.x = -kp.x; welt(S, kp, C, sk); arm(h, i, k, !fuehrt); }
    h.group.updateMatrixWorld(true); return;
  }
  if (faust) {
    const links = h.hiebNr % 2 === 0, aus = A && st === 'active' ? 1 : A && st === 'windup' ? -0.35 * glatt(0, 0.7, t) : A && st === 'recovery' ? 1 - glatt(0, 0.6, t) : 0; h.stoss = (h.stoss || 0) + (aus - (h.stoss || 0)) * (1 - Math.exp(-dt * (st === 'active' ? 45 : 16)));
    hR.copy(FAUST_R); hL.copy(FAUST_L); const auf = st === 'block' || st === 'parry' ? 0.12 : 0; hR.y += auf; hL.y += auf; (links ? hL : hR).lerp(A && A.heavy ? HAKEN : SCHLAG, h.stoss); for (const [i, p] of [[0, hL], [1, hR]]) { p.z = -p.z; p.y += Math.sin(schw + i * 3) * 0.01 * gang; welt(T, p, C, sk); kp.copy(SCHULTER); kp.z = -kp.z; if (!i) kp.x = -kp.x; welt(S, kp, C, sk); arm(h, i, k, true); }
    h.group.updateMatrixWorld(true); return;
  }
  const W = h.weapon; if (!W) return; basis(j.d, j.e); qh.copy(qw).multiply(qc.copy(W.userData.q || h.griffR.q).invert()); welt(hR, j.p, C, sk); T.copy(h.griffR.pos).multiplyScalar(sk).applyQuaternion(qh); T.subVectors(hR, T); kp.copy(SCHULTER); kp.z = -kp.z; welt(S, kp, C, sk); arm(h, 1, k, false);
  // Linke Hand: zweiter Griff, Schild oder frei
  const zwei = ZWEI.has(w) || stange || (A && A.heavy && !h.schild && w !== 'knife' && st !== 'idle'); kp.copy(SCHULTER); kp.z = -kp.z; kp.x = -kp.x;
  if (h.schild) { const an = st === 'block' || st === 'parry' ? 1 : 0; h.deck = (h.deck || 0) + (an - (h.deck || 0)) * (1 - Math.exp(-dt * 16)); z1.lerpVectors(SCHILD, SCHILD_AN, h.deck); z1.z = -z1.z; basis(u.set(0.12, 1, 0).normalize(), v.set(0.2, 0, -1).normalize()); qh.copy(qw).multiply(qc.copy(h.griffL.q).invert()); }
  else if (zwei) { z1.copy(j.p).addScaledVector(j.d, stange ? 0.42 : -0.15); basis(j.d, j.e); qh.copy(qw).multiply(qc.copy(h.griffL.q).invert()); }
  if (zwei && !h.schild) schliesse(h);
  if (!h.schild && !zwei) { z1.copy(LINKS); z1.z = -z1.z; }
  const frei = !h.schild && !zwei; welt(T, z1, C, sk); if (!frei) { z1.copy(h.griffL.pos).multiplyScalar(sk).applyQuaternion(qh); T.sub(z1); } welt(S, kp, C, sk); arm(h, 0, k, frei);
  h.group.updateMatrixWorld(true); if (h.schild) schildLage(h, dt, 1);
}
