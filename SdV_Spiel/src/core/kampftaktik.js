// Kampftaktik v17: reine Entscheidungen und Geometrie ohne Darstellung (Technikwerte, Decision Log D-126 bis D-129).
const P2 = Math.PI * 2;
export const winkel = (a) => a - Math.round(a / P2) * P2;
const STICH = new Set(['spear', 'pike', 'rapier', 'bayonet']);

/** Zulaessige Drehrate (rad/s) eines NPC: frueh im Ausholen (Veteranen ab Stufe 6 spaeter) liegt der Hieb fest, dann hilft Danebentreten */
export function drehrate(f, fern, traege, stufe = 1) {
  const k = traege ? 0.5 : 1;
  if (f.state === 'stagger' || f.state === 'downed') return 0;
  if (f.state === 'windup' && f.attack) return fern ? 6 : (f.t < f.attack.windup * (stufe >= 6 ? 0.6 : 0.35) ? (stufe >= 6 ? 5 : 2.4) : 0.4) * k;
  if (f.state === 'active') return fern ? 2 : 0.2 * k;
  if (f.state === 'recovery') return 2 * k;
  return 9 * k;
}
export function drehe(von, nach, max) { const d = winkel(nach - von); return von + Math.max(-max, Math.min(max, d)); }

/** Liegt das Ziel im Hieb? Stiche sind schmal, schwere Hiebe etwas schmaler als leichte */
export function hiebbogen(weaponId, schwer) { return STICH.has(weaponId) ? 0.3 : schwer ? 0.42 : 0.5; }
export function imHieb(att, weaponId, x, y) {
  const dx = x - att.x, dy = y - att.y;
  if (dx * dx + dy * dy < 0.36) return true; // Koerper an Koerper
  return Math.abs(winkel(Math.atan2(dx, dy) - att.yaw)) <= hiebbogen(weaponId, !!(att.attack && att.attack.heavy));
}

/** Antwort auf einen erkannten Hieb, einmal je Angriff gewuerfelt: 'block' | 'zurueck' | null */
export function abwehr(stufe, wurf) {
  if (stufe < 2) return null;
  const block = Math.min(0.5, 0.1 + stufe * 0.045), schritt = stufe >= 5 ? 0.18 : 0;
  return wurf < block ? 'block' : wurf < block + schritt ? 'zurueck' : null;
}

/** Hoechstens zwei Nahkaempfer schlagen gleichzeitig auf den Spieler, nie zwei im selben Augenblick */
export const darfSchlagen = (schlagende, seitLetztem) => schlagende < 2 && seitLetztem >= 0.35;

/** Rueckstoss in m/s (klingt mit 8/s ab); Konstrukte stehen fest */
export function rueckstoss(r, schwer, konstrukt) {
  if (konstrukt || !r || !['hit', 'stagger', 'blocked', 'guardbreak'].includes(r.result)) return 0;
  if (r.downed) return schwer ? 5 : 3.6;
  if (r.result === 'blocked') return schwer ? 2.4 : 1.4;
  return r.result === 'guardbreak' ? 3.4 : r.result === 'stagger' ? 3.6 : schwer ? 3 : 1.8;
}
