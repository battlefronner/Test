// Spieler-Niederlage ("Wasted") und Gefangenschaft v17 (08_KRIEG, simulation_rules.wasted).
// Kein Spielstand-Neuladen; Prioritaet: Uebung/Arena > Rettung durch Verbuendete (20 m) > Gefangennahme durch
// feindliche Menschen mit Kontrolle > verwundet am naechsten gueltigen Unterschlupf. Untote nehmen nie gefangen.
import { addEvent, learn, DAY } from './world.js';
import { advanceTime } from './sim.js';
import { rand, randInt } from './rng.js';
import { openCrimes } from './politics.js';

const SHELTER_TYPES = ['hq', 'village', 'market', 'gate', 'farm'];

export function nearestShelter(D, W, x, y, { faction = null, avoidHostile = true } = {}) {
  let best = null, bd = Infinity;
  for (const l of D.locations) {
    const L = W.locations[l.id];
    if (!SHELTER_TYPES.includes(l.type) || L.safety < 40) continue;
    if (faction !== null && L.controller !== faction) continue;
    if (avoidHostile && (W.player.rep[L.controller] || 0) <= -50) continue;
    const d = Math.hypot(l.x_m - x, l.y_m - y);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}

// ctx: { nonlethal, allyFaction (lebender Verbuendeter in <=20 m), attacker: {faction, role, undead, human}, captorAlive }
export function resolveDefeat(D, W, ctx = {}) {
  const R = D.sim.wasted, P = W.player;
  let outcome, hours, dest = null;
  const att = ctx.attacker || {};
  const controlLoc = ctx.location ? W.locations[ctx.location] : null;
  if (ctx.nonlethal) { outcome = 'recovered'; hours = 0.5; dest = null; }
  else if (ctx.allyFaction !== undefined && ctx.allyFaction !== null) { outcome = 'rescued'; hours = R.rescued_hours; dest = nearestShelter(D, W, P.pos.x, P.pos.y, { faction: ctx.allyFaction }) || nearestShelter(D, W, P.pos.x, P.pos.y); }
  else if (att.human && !att.undead && ctx.captorAlive && (controlLoc ? controlLoc.controller === att.faction : true) && captivityLocation(D, W, att.faction)) {
    outcome = 'captured'; hours = R.captured_hours; dest = captivityLocation(D, W, att.faction);
  } else { outcome = 'wounded'; hours = R.wounded_hours; dest = nearestShelter(D, W, P.pos.x, P.pos.y); }

  // Pluenderung nur durch geeignete feindliche Menschen (nicht bei Uebung, Rettung oder Untoten)
  let looted = null;
  if (outcome === 'captured' || (outcome === 'wounded' && att.human && !att.undead)) {
    const pct = R.currency_loss_min_pct + rand(W, 'loot') * (R.currency_loss_max_pct - R.currency_loss_min_pct);
    const cash = Math.floor(P.cash * pct);
    const unbound = Object.keys(P.inventory).filter((k) => P.inventory[k] > 0 && !['food', 'water'].includes(k));
    const item = unbound.length ? unbound[randInt(W, 'loot', 0, unbound.length - 1)] : null;
    P.cash -= cash;
    if (item) { P.inventory[item]--; if (!P.inventory[item]) delete P.inventory[item]; }
    looted = { cash, item, holder: att.faction, location: dest ? dest.id : ctx.location };
    W.recoverable = W.recoverable || [];
    W.recoverable.push(Object.assign({ id: 'cache:' + W.time }, looted));
  }
  // Zeit laeuft weiter
  advanceTime(D, W, Math.round(hours * 3600));
  P.hp = Math.max(1, Math.round(P.hpMax * R.recovery_hp_pct));
  P.stamina = Math.round(P.staminaMax * R.recovery_stamina_pct);
  P.mana = Math.round(P.manaMax * R.recovery_mana_pct);
  if (outcome !== 'recovered') P.injuries.push((att.tier || 0) >= 7 ? { kind: 'heavy', until: W.time + 24 * 3600 } : { kind: 'light', until: W.time + 6 * 3600 });
  if (dest) { P.pos = { x: dest.x_m + 4, y: dest.y_m + 4, z: dest.z_m }; P.location = dest.id; }
  if (outcome === 'captured') P.captive = { by: att.faction, location: dest.id, since: W.time, until: W.time + R.max_capture_hours * 3600, ransom: 20 + randInt(W, 'ransom', 0, 80) };
  P.protectedUntil = W.time + 1800;
  addEvent(W, { type: 'player_defeated', outcome, attacker: att.role || null, key: 'defeat:' + W.time });
  learn(W, 'defeat:' + W.time, { source: 'eigene Erfahrung', text: { recovered: 'Ich habe die Übung verloren und mich erholt.', rescued: 'Verbündete haben mich in Sicherheit gebracht.', captured: 'Ich wurde gefangen genommen.', wounded: 'Schwer verwundet habe ich mich in Sicherheit geschleppt.' }[outcome] });
  return { outcome, hours, destination: dest ? dest.id : null, looted };
}

// Vorhandenes kontrolliertes Gefaengnis/Wachposten der Fraktion (kein erfundener Ort)
export function captivityLocation(D, W, faction) {
  const prefer = { 13: 'prison', 4: 'court' }[faction];
  if (prefer && W.locations[prefer].controller === faction) return D.locationById.get(prefer);
  const hq = W.factions[faction] && W.factions[faction].hq;
  return hq && W.locations[hq].controller === faction ? D.locationById.get(hq) : null;
}

// Wege aus der Gefangenschaft: Flucht (Questinteraktion), Freikauf, Arbeitsauflage; spaetestens nach 48 h frei.
export function captivityOptions(D, W) {
  const c = W.player.captive;
  if (!c) return [];
  const o = [{ id: 'escape', label: 'Flucht versuchen' }];
  o.push({ id: 'ransom', label: 'Freikaufen (' + c.ransom + ' Kupfer)', disabled: W.player.cash < c.ransom });
  o.push({ id: 'work', label: 'Arbeitsauflage annehmen (frei nach Auflage)' });
  if (W.time >= c.until) o.push({ id: 'released', label: 'Entlassung nach Ablauf der Frist' });
  return o;
}

/** Rechtmaessig frei: offene Delikte dort sind abgegolten, und weder die Fraktion noch Umstehende greifen weiter an (bis man selbst wieder zuschlaegt) */
export function frieden(W, faction, ort) {
  for (const k of openCrimes(W, faction)) k.settled = true;
  for (const e of Object.values(W.entities)) if (e.hostile && !e.battle && (e.faction === faction || e.location === ort)) { e.hostile = false; e.hostileAt = undefined; }
  const r = W.player.rep; if ((r[faction] || 0) <= -50) r[faction] = -45;
  W.player.protectedUntil = Math.max(W.player.protectedUntil || 0, W.time + 1800);
}

export function leaveCaptivity(D, W, how) {
  const c = W.player.captive;
  if (!c) return false;
  if (how === 'ransom') { if (W.player.cash < c.ransom) return false; W.player.cash -= c.ransom; W.factions[c.by].treasury += c.ransom; }
  if (how === 'work') { W.player.obligation = { faction: c.by, label: 'Arbeitsauflage: zwei Aufträge für ' + (D.factionById.get(c.by) || {}).name, rest: 2, due: W.time + 3 * DAY }; advanceTime(D, W, 4 * 3600); }
  if (how === 'released' && W.time < c.until) return false;
  if (how === 'escape') { W.player.rep[c.by] = Math.max(-100, (W.player.rep[c.by] || 0) - 5); }
  W.player.captive = null;
  if (how !== 'escape') frieden(W, c.by, c.location);
  addEvent(W, { type: 'captivity_end', how, key: 'free:' + W.time });
  return true;
}
