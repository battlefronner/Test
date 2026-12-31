// Bewusste Abweichungen von den Quelldaten (data/ bleibt unveraendert, siehe QUELLEN.sha256). Decision Log D-073.
// Laufen (D-219, Wunsch des Nutzers nach dem ersten Spielen): Ausdauer reicht fuer 20 s statt 8 s Sprint, kommt schneller zurueck, der Sprint ist schneller.
export const TUNING = { weapons: { rapier: { damage: 21 } }, combat: { sprint_m_s: 7.3, sprint_cost_s: 5, stamina_regen_out_s: 30, regen_delay_s: 0.8, melee_attack_buffer_s: 0.35 } };
export function applyTuning(D) {
  Object.assign(D.combat, TUNING.combat);
  for (const [id, o] of Object.entries(TUNING.weapons)) if (D.weaponById.has(id)) Object.assign(D.weaponById.get(id), o);
}
