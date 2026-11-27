// M4-Kern: Einheiten, Befehle mit Verzoegerung, taktische Pause, aggregierte Schlacht mit Uebergabe an lokale Akteure (08).
// Eine Autoritaet: Verluste werden immer an konkreten Entity-IDs verbucht; lokale und aggregierte Ebene teilen dieselben Records.
import { addEvent, makeEntity } from './world.js';
import { unitPower } from './rules.js';
import { rand } from './rng.js';

export const ORDERS = ['hold', 'move', 'attack', 'defend', 'retreat', 'cease_fire', 'fire_at_will', 'formation'];
export const FORMATIONS = ['line', 'shieldwall', 'column', 'loose'];

// Einheit aus bestehenden Personen (Entity-IDs). Fuehrung: erste Person mit hoechstem Rang.
export function createUnit(D, W, faction, memberIds, { name = null } = {}) {
  W.units = W.units || {};
  const n = Object.keys(W.units).filter((k) => W.units[k].faction === faction).length + 1;
  const id = 'unit:' + faction + ':' + n;
  const members = memberIds.filter((m) => W.entities[m] && W.entities[m].alive);
  const leader = members.slice().sort((a, b) => W.entities[b].rank - W.entities[a].rank || a.localeCompare(b))[0] || null;
  W.units[id] = { id, faction, name: name || ((D.factionById.get(faction) || {}).name || 'Trupp') + ' ' + n, roster: members, initial: members.length, leader,
    morale: D.sim.military.morale_start, cohesion: D.sim.military.cohesion_start, fatigue: 0, formation: 'line', order: { type: 'hold' }, pending: [], history: [], mode: 'aggregate' };
  return W.units[id];
}
export const alive = (W, u) => u.roster.filter((id) => W.entities[id] && W.entities[id].alive);

// Befehl: Ziel muss bekannt/sichtbar sein; Verzoegerung 1-3 s lokal in 150 m, sonst Bote (Reisezeit).
export function issueOrder(D, W, unitId, order, { target = null, commanderPos, unitPos, visibleTargets = [], now }) {
  const u = W.units[unitId];
  if (!u || !ORDERS.includes(order)) return { ok: false, why: 'Unbekannter Befehl' };
  if (order === 'attack' && target && !visibleTargets.includes(target)) return { ok: false, why: 'Ziel nicht beobachtet' };
  if (order === 'formation' && !FORMATIONS.includes(target)) return { ok: false, why: 'Unbekannte Formation' };
  const dist = Math.hypot(commanderPos.x - unitPos.x, commanderPos.y - unitPos.y);
  const delay = dist <= 150 ? 1 + rand(W, 'order:' + unitId) * 2 : dist / 4.2; // Bote laeuft 4,2 m/s
  u.pending.push({ type: order, target, at: now + delay, via: dist <= 150 ? 'signal' : 'messenger' });
  return { ok: true, delay, via: dist <= 150 ? 'signal' : 'messenger' };
}
// Taktische Pause: Zeit steht, Befehle werden erst nach Fortsetzen und Ablauf der Verzoegerung wirksam.
export function tacticalStep(W, now, paused) {
  if (paused) return [];
  const done = [];
  for (const u of Object.values(W.units || {})) {
    const due = u.pending.filter((p) => p.at <= now);
    if (!due.length) continue;
    u.pending = u.pending.filter((p) => p.at > now);
    for (const p of due) { if (p.type === 'formation') u.formation = p.target; else u.order = { type: p.type, target: p.target }; u.history.push({ t: now, order: p.type }); done.push([u.id, p.type]); }
  }
  return done;
}

// Aggregierte Schlacht: Staerke = Summe unitPower(Profil) x Moral/Kohaesion; Verluste je Runde an konkreten IDs.
function power(D, W, u) {
  const fm = { line: 1, shieldwall: 1.1, column: 0.85, loose: 0.95 }[u.formation];
  // Formel reference_rules.unit_power je Person (count 1), Moral/Kohaesion/Ermuedung der Einheit
  return alive(W, u).reduce((s, id) => { const e = W.entities[id], p = D.profileById.get(e.profile); return s + unitPower(1, p.runtime_balance_tier || 1, u.morale, u.cohesion, u.fatigue, 1, 1) * Math.max(0.2, e.hp / p.hp); }, 0) * fm;
}
export function battleRound(D, W, aId, bId, key) {
  const A = W.units[aId], B = W.units[bId];
  const pa = power(D, W, A), pb = power(D, W, B);
  const result = { killed: [] };
  for (const [U, own, other] of [[A, pa, pb], [B, pb, pa]]) {
    if (U.mode === 'local') continue; // lokale Akteure entscheiden selbst (eine Autoritaet je Einheit)
    const live = alive(W, U);
    const losses = Math.min(live.length, Math.round(live.length * 0.12 * other / Math.max(1, own + other)));
    // Opfer deterministisch: niedrigster Rang zuerst, dann ID
    const victims = live.slice().sort((x, y) => W.entities[x].rank - W.entities[y].rank || x.localeCompare(y)).slice(0, losses);
    for (const id of victims) killEntity(W, id, 'aggregate:' + key);
    result.killed.push(...victims);
    U.morale = Math.max(0, U.morale - losses * 3 - (own < other ? 4 : 0));
  }
  for (const U of [A, B]) if (U.morale <= D.sim.military.retreat_morale && U.order.type !== 'retreat') { U.order = { type: 'retreat' }; addEvent(W, { type: 'unit_retreat', unit: U.id, key: 'retreat:' + U.id + ':' + key }); }
  return result;
}
// Einziger Weg, eine Person sterben zu lassen (lokal wie aggregiert): idempotent, Historie bleibt.
export function killEntity(W, id, cause) {
  const e = W.entities[id];
  if (!e || !e.alive) return false;
  e.alive = false; e.status = 'dead'; e.hp = 0;
  e.history.push({ time: W.time, what: 'gefallen', cause });
  W.deathLog = W.deathLog || [];
  W.deathLog.push({ id, time: W.time, cause });
  return true;
}
// Uebergang: Spieler naehert sich -> Einheit wird lokal (dieselben Records), Entfernung -> zurueck aggregiert
export const localize = (W, unitId) => { W.units[unitId].mode = 'local'; return alive(W, W.units[unitId]); };
export const aggregate = (W, unitId) => { W.units[unitId].mode = 'aggregate'; };

// Gefolge: Anwerbung vorhandener Personen (Ruf >= recruit_rep, Lohn 5-30/Tag)
export function recruit(D, W, entityId) {
  const e = W.entities[entityId], P = W.player;
  if (!e || !e.alive) return { ok: false, why: 'Nicht verfügbar' };
  if ((P.rep[e.faction] || 0) < D.sim.career.recruit_rep) return { ok: false, why: 'Ruf bei ' + ((D.factionById.get(e.faction) || {}).name || '?') + ' zu gering (≥ ' + D.sim.career.recruit_rep + ')' };
  if (e.unique || e.mandatory) return { ok: false, why: 'Hat Pflichten an diesem Ort' };
  const p = D.profileById.get(e.profile);
  const wage = Math.max(5, Math.min(30, Math.round(5 + (p.runtime_balance_tier || 1) * 2.5)));
  if (P.cash < wage) return { ok: false, why: 'Kein Geld für den ersten Tageslohn (' + wage + ')' };
  P.cash -= wage;
  P.retinue = P.retinue || [];
  if (P.retinue.length >= 8) return { ok: false, why: 'Gefolge voll (8)' };
  P.retinue.push(entityId);
  e.following = true; e.retainer = { wage, since: W.time, paidUntil: W.time + 86400 }; e.loyalty = Math.max(e.loyalty, 50);
  addEvent(W, { type: 'recruited', entity: entityId, key: 'recruit:' + entityId });
  return { ok: true, wage };
}
export function retinueDay(D, W) {
  const P = W.player;
  for (const id of [...(P.retinue || [])]) {
    const e = W.entities[id];
    if (!e || !e.alive) { P.retinue = P.retinue.filter((x) => x !== id); continue; }
    while (e.retainer.paidUntil <= W.time) {
      e.retainer.paidUntil += 86400;
      if (P.cash >= e.retainer.wage) P.cash -= e.retainer.wage; else e.loyalty -= D.sim.career.retainer_unpaid_loyalty_loss_day;
    }
    if (e.loyalty <= D.sim.career.retainer_departure_loyalty) { e.following = false; e.retainer = null; P.retinue = P.retinue.filter((x) => x !== id); addEvent(W, { type: 'retainer_left', entity: id, key: 'left:' + id + ':' + W.time }); }
  }
}
export { makeEntity };
