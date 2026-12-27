// Bewusste Abweichungen von den Quelldaten (data/ bleibt unveraendert, siehe QUELLEN.sha256). Decision Log D-073.
export const TUNING = { weapons: { rapier: { damage: 21 } } };
export function applyTuning(D) {
  for (const [id, o] of Object.entries(TUNING.weapons)) if (D.weaponById.has(id)) Object.assign(D.weaponById.get(id), o);
}
