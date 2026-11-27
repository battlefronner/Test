// Reine Spielformeln laut v17 (03_KAMPF, 07_WIRTSCHAFT, 08_KRIEG). Alle Zahlen kommen aus den Daten
// oder sind dort dokumentierte Startwerte. Entspricht 10_SPIELDATEN_V17/reference_rules.py.
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function damage(base, armor, penetration, { skill = 5, durability = 100, heavy = false, heavyMult = 1.55, weakpoint = 1, back = false } = {}) {
  const a = Math.max(0, armor - penetration);
  const spot = Math.max(weakpoint, back ? 1.2 : 1); // nicht stapeln: hoechster Multiplikator
  return Math.max(1, Math.round(base * (0.8 + 0.006 * clamp(skill, 0, 100)) * (0.6 + 0.4 * clamp(durability, 0, 100) / 100) *
    (heavy ? heavyMult : 1) * spot * 100 / (100 + a)));
}

// Block: liefert [Schaden nach Block, Ausdauer danach, GuardBreak]
export function block(incoming, stamina, stability, blockPct, frontal = true) {
  if (!frontal) return [incoming, stamina, false];
  const cost = Math.max(6, incoming * 0.65 * (1 - stability / 100));
  const broken = stamina - cost <= 0;
  return [Math.max(0, Math.round(incoming * (1 - blockPct) + (broken ? 0.4 * incoming * blockPct : 0))), Math.max(0, stamina - cost), broken];
}

export const poiseMax = (armor, eliteBonus = 0) => 30 + armor * 0.7 + eliteBonus;
export const poiseDamage = (base, heavy) => base * 0.75 * (heavy ? 1.5 : 1);

export function marketPrice(base, target, stock, safety, clampRange = [0.65, 2.5]) {
  return Math.max(1, Math.round(base * clamp(1 + 0.6 * (target - stock) / Math.max(target, 1) + 0.25 * (1 - safety / 100), clampRange[0], clampRange[1])));
}

export function unitPower(count, tier, morale, cohesion, fatigue, supply, terrain) {
  return count * Math.pow(tier, 1.5) * (0.5 + morale / 200) * (0.5 + cohesion / 200) * (1 - fatigue / 200) * clamp(supply, 0.4, 1) * clamp(terrain, 0.7, 1.3);
}

export const xpForNext = (level) => 150 + 50 * (level - 1);
export const trainingCost = (skill) => 15 + 2 * skill;

// Spionage-Risiko (08)
export const missionRisk = (security, skill, rel) => clamp(0.5 + security / 200 - skill / 200 - rel / 300, 0.05, 0.95);

// Winkel in Grad zwischen Blickrichtung (yaw, rad) und Richtung zum Angreifer
export function angleTo(yaw, fromX, fromY, toX, toY) {
  const a = Math.atan2(toX - fromX, toY - fromY);
  let d = Math.abs(a - yaw) % (2 * Math.PI);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return d * 180 / Math.PI;
}
