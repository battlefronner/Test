// Handwerk v17 (07_WIRTSCHAFT): Eingaben beim Start reservieren, bei Abbruch zurueck, Ausgabe genau einmal.
export function startRecipe(D, W, recipeId, station) {
  const r = D.recipeById.get(recipeId);
  if (!r) return { ok: false, why: 'unbekanntes Rezept' };
  if (r.station !== station) return { ok: false, why: 'falsche Werkstatt' };
  if ((W.player.skills.craft || 0) < r.skill) return { ok: false, why: 'Handwerk zu gering' };
  if (W.player.crafting) return { ok: false, why: 'bereits in Arbeit' };
  for (const [k, n] of Object.entries(r.inputs)) if ((W.player.inventory[k] || 0) < n) return { ok: false, why: 'Material fehlt: ' + k };
  for (const [k, n] of Object.entries(r.inputs)) { W.player.inventory[k] -= n; if (!W.player.inventory[k]) delete W.player.inventory[k]; }
  W.player.crafting = { recipe: r.id, reserved: { ...r.inputs }, start: W.time, done: W.time + r.seconds * 12, id: 'craft:' + W.time };
  return { ok: true, job: W.player.crafting };
}
export function cancelRecipe(D, W) {
  const j = W.player.crafting;
  if (!j) return false;
  for (const [k, n] of Object.entries(j.reserved)) W.player.inventory[k] = (W.player.inventory[k] || 0) + n;
  W.player.crafting = null;
  return true;
}
export function finishRecipe(D, W) {
  const j = W.player.crafting;
  if (!j || W.time < j.done) return { ok: false };
  const r = D.recipeById.get(j.recipe);
  W.player.inventory[r.output] = (W.player.inventory[r.output] || 0) + r.quantity;
  W.player.crafting = null;
  W.flags.applied[j.id] = true;
  return { ok: true, output: r.output, quantity: r.quantity };
}
// Reparatur: 0,2 x Basispreis x fehlender Anteil (min. 1)
export function repairCost(D, itemId, durability) {
  return Math.max(1, Math.round(0.2 * D.itemPrice(itemId) * (100 - durability) / 100));
}
