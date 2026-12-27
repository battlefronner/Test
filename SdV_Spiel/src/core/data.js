// Datenimport v17: laedt die JSON-Quelldaten, baut Indizes ueber STABILE IDs und prueft Verweise.
// IDs werden nie aus Anzeigenamen abgeleitet (Ausnahme: Rollen-Lookup fuer Questgeber, wie in quests.json vorgesehen).
import { applyTuning } from './tuning.js';
import { addRecipeFamilies } from './services.js';

export const DATA_FILES = ['world', 'combat_rules', 'spells', 'items', 'quests', 'dialogue_facts', 'initial_world', 'factions',
  'simulation_rules', 'economy_initial', 'ecology', 'tests', 'unit_runtime_profiles'];

export async function loadData(readJson) {
  const raw = {};
  for (const f of DATA_FILES) raw[f] = await readJson(f + '.json');
  return indexData(raw);
}

export function indexData(raw) {
  const D = { raw };
  D.world = raw.world;
  D.combat = raw.combat_rules;
  D.sim = raw.simulation_rules;
  D.profiles = raw.unit_runtime_profiles.records;
  D.profileById = new Map(D.profiles.map((p) => [p.id, p]));
  D.profileByRole = new Map();
  for (const p of D.profiles) if (!D.profileByRole.has(p.name)) D.profileByRole.set(p.name, p);
  D.locations = raw.world.locations;
  D.locationById = new Map(D.locations.map((l) => [l.id, l]));
  D.edges = raw.world.connections;
  D.edgeById = new Map(D.edges.map((e) => [e.id, e]));
  D.adj = new Map(D.locations.map((l) => [l.id, []]));
  for (const e of D.edges) { D.adj.get(e.a).push({ to: e.b, edge: e }); D.adj.get(e.b).push({ to: e.a, edge: e }); }
  D.factions = raw.factions.factions;
  D.factionById = new Map(D.factions.map((f) => [f.id, f]));
  D.quests = raw.quests.quests;
  D.questById = new Map(D.quests.map((q) => [q.id, q]));
  D.fixtures = raw.quests.required_fixtures;
  D.fixtureById = new Map(D.fixtures.map((f) => [f.id, f]));
  D.items = raw.items;
  D.weaponById = new Map(raw.items.weapons.map((w) => [w.id, w]));
  D.armorById = new Map(raw.items.armor.map((a) => [a.id, a]));
  D.shieldById = new Map(raw.items.shields.map((s) => [s.id, s]));
  D.resourceById = new Map(raw.items.resources.map((r) => [r.id, r]));
  D.recipeById = new Map(raw.items.recipes.map((r) => [r.id, r]));
  D.spells = raw.spells;
  D.spellById = new Map(raw.spells.map((s) => [s.id, s]));
  D.facts = raw.dialogue_facts.facts;
  D.factById = new Map(D.facts.map((f) => [f.id, f]));
  D.economyByLoc = new Map(raw.economy_initial.locations.map((e) => [e.location_id, e]));
  D.tests = raw.tests.tests;
  D.itemPrice = (id) => (D.resourceById.get(id) || D.weaponById.get(id) || D.armorById.get(id) || D.shieldById.get(id) || {}).base_price_copper ??
    (D.weaponById.get(id) || D.armorById.get(id) || D.shieldById.get(id) || {}).price_copper ?? 1;
  D.itemMass = (id) => (D.resourceById.get(id) || D.weaponById.get(id) || D.armorById.get(id) || D.shieldById.get(id) || {}).mass_kg ?? 0.5;
  D.itemName = (id) => (D.resourceById.get(id) || D.weaponById.get(id) || D.armorById.get(id) || D.shieldById.get(id) || {}).name || id;
  applyTuning(D); addRecipeFamilies(D);
  return D;
}

// Validierung wie T001/T002 (Datenebene). Liefert Liste von Fehlern.
export function validateData(D) {
  const errs = [];
  if (D.profiles.length !== 279) errs.push('Profile: ' + D.profiles.length + ' statt 279');
  if (new Set(D.profiles.map((p) => p.id)).size !== D.profiles.length) errs.push('Profil-IDs nicht eindeutig');
  if (D.factions.length !== 19) errs.push('Fraktionen: ' + D.factions.length + ' statt 19');
  const gold = D.profiles.find((p) => p.name.startsWith('Goldritter'));
  if (!gold || gold.enabled !== false) errs.push('Goldritter/Hofgardist muss deaktiviert sein');
  const pr = D.profiles.find((p) => p.name === 'Präfekt der Eisenwacht');
  if (!pr || pr.faction_id !== 5) errs.push('Praefekt fehlt oder falsche Fraktion');
  const sf = D.profiles.find((p) => p.name === 'Schildflinte');
  if (!sf || (sf.source_tier_midpoint !== null && sf.source_tier_midpoint !== undefined)) errs.push('Schildflinte: Quellstufe muss offen (null) bleiben');
  const bb = D.profiles.find((p) => p.name === 'Blut-Berserker');
  if (!bb || bb.faction_id !== 9) errs.push('Blut-Berserker muss zu Nachtschatten (9) gehoeren');
  for (const p of D.profiles) {
    const nonCombat = p.body_kind === 'fauna' || p.body_kind === 'flora'; // Tiere/Pflanzen tragen keine Ausruestung
    if (p.base_profile_id && !D.profileById.has(p.base_profile_id)) errs.push(p.id + ': Parent fehlt ' + p.base_profile_id);
    if (!nonCombat && !D.weaponById.has(p.weapon_id)) errs.push(p.id + ': Waffe fehlt ' + p.weapon_id);
    if (!nonCombat && !D.armorById.has(p.armor_id)) errs.push(p.id + ': Ruestung fehlt ' + p.armor_id);
    if (!nonCombat && !D.shieldById.has(p.shield_id)) errs.push(p.id + ': Schild fehlt ' + p.shield_id);
    for (const s of p.spells || []) if (!D.spellById.has(s)) errs.push(p.id + ': Zauber fehlt ' + s);
  }
  if (D.locations.length !== 40) errs.push('Orte: ' + D.locations.length + ' statt 40');
  if (D.edges.length !== 51) errs.push('Wege: ' + D.edges.length + ' statt 51');
  for (const e of D.edges) if (!D.locationById.has(e.a) || !D.locationById.has(e.b)) errs.push('Weg ' + e.id + ' verweist ins Leere');
  const reach = reachable(D, D.world.initial_spawn.location);
  if (reach.size !== D.locations.length) errs.push('Nicht alle Orte vom Start erreichbar: ' + reach.size);
  for (const f of D.factions) if (!D.locationById.has(f.hq)) errs.push('Fraktion ' + f.id + ': HQ fehlt ' + f.hq);
  if (D.world.royal_dome.radius_m !== 95) errs.push('Kuppelradius muss 95 m sein');
  for (const q of D.quests) for (const r of q.requires) if (!D.questById.has(r)) errs.push(q.id + ': Voraussetzung fehlt ' + r);
  return errs;
}

export function reachable(D, from) {
  const seen = new Set([from]), todo = [from];
  while (todo.length) { const c = todo.pop(); for (const n of D.adj.get(c)) if (!seen.has(n.to)) { seen.add(n.to); todo.push(n.to); } }
  return seen;
}

// Kuerzester Weg (Dijkstra) nach Laenge, optional nur sichere Kanten.
export function shortestPath(D, from, to, edgeCost = (e) => e.length_m) {
  const dist = new Map([[from, 0]]), prev = new Map(), done = new Set();
  while (true) {
    let cur = null, best = Infinity;
    for (const [k, v] of dist) if (!done.has(k) && v < best) { best = v; cur = k; }
    if (cur === null) return null;
    if (cur === to) break;
    done.add(cur);
    for (const n of D.adj.get(cur)) {
      const c = edgeCost(n.edge);
      if (c === Infinity) continue;
      const nd = best + c;
      if (nd < (dist.get(n.to) ?? Infinity)) { dist.set(n.to, nd); prev.set(n.to, { from: cur, edge: n.edge }); }
    }
  }
  const path = [];
  let c = to;
  while (c !== from) { const p = prev.get(c); path.unshift(p.edge); c = p.from; }
  return { length: dist.get(to), edges: path };
}
