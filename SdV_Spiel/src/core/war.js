// Kriege, Feldzuege, Schlachten, Horden, Wiederaufbau (02, 07, 08). Truppen sind echte Koepfe aus W.population:
// sie werden beim Ausmarsch entnommen und Ueberlebende zurueckgebucht (eine Autoritaet, kein Doppelzaehlen).
import { addEvent, makeEntity, relKey, DAY, dayOf } from './world.js';
import { rand, randInt } from './rng.js';
import { unitPower, clamp } from './rules.js';
import { shortestPath } from './data.js';
import { setController } from './politics.js';

const CIV = ['civilian', 'merchant', 'worker', 'animal', 'plant'];
const soldier = (p) => p && !CIV.includes(p.ai_role) && p.unique_cap !== 1 && p.enabled !== false;
const count = (r) => Object.values(r).reduce((a, b) => a + b, 0);
const tier = (D, r) => { const n = count(r); return n ? Object.entries(r).reduce((s, [p, c]) => s + (D.profileById.get(p).runtime_balance_tier || 1) * c, 0) / n : 1; };
export const garrison = (D, W, loc, f) => Object.entries(W.population[loc] || {}).filter(([p]) => { const x = D.profileById.get(p); return soldier(x) && x.faction_id === f; }).reduce((s, [, c]) => s + c, 0);

function take(D, W, f, n, share = 0.5, only = null) {
  const out = {};
  for (const loc of only ? [only] : [W.factions[f].hq, ...W.factions[f].territory].filter((x, i, a) => x && a.indexOf(x) === i)) {
    for (const pid of Object.keys(W.population[loc] || {}).sort()) {
      const p = D.profileById.get(pid); if (!soldier(p) || p.faction_id !== f || n <= 0) continue;
      const k = Math.min(n, Math.floor(W.population[loc][pid] * share)); if (k <= 0) continue;
      W.population[loc][pid] -= k; W.locations[loc].population -= k; out[pid] = (out[pid] || 0) + k; n -= k;
    }
  }
  return out;
}
function give(W, r, loc) { W.population[loc] = W.population[loc] || {}; for (const [p, c] of Object.entries(r)) if (c > 0) { W.population[loc][p] = (W.population[loc][p] || 0) + c; W.locations[loc].population += c; } }
const side = (D, faction, roster) => ({ faction, roster, initial: count(roster), morale: D.sim.military.morale_start, cohesion: D.sim.military.cohesion_start, fatigue: 0, supply: 1, acc: 0, dead: 0, wounded: 0, captured: 0 });
const total = (W, b, s) => count(b[s].roster) + (b.local ? b.local[s].filter((id) => W.entities[id] && W.entities[id].alive && W.entities[id].status !== 'downed').length : 0);

// ------------------------------------------------------------ Diplomatie (6 h)
export const activeWars = (W) => Object.entries(W.relations).filter(([k, r]) => r.war && !k.split(':').includes('19')).map(([k]) => k);
export function politicsTick(D, W) {
  W.war = W.war || { campaigns: [], seq: 0, since: {}, lastHorde: W.time };
  for (const k of Object.keys(W.relations).sort()) {
    const r = W.relations[k], [a, b] = k.split(':').map(Number);
    if (a === 19 || b === 19) continue;
    if (r.war) {
      if (!W.war.since[k]) W.war.since[k] = { t: W.time, a: W.factions[a].military, b: W.factions[b].military };
      const s = W.war.since[k], weary = W.factions[a].military < s.a * 0.75 || W.factions[b].military < s.b * 0.75;
      if ((W.time - s.t > 5 * DAY && rand(W, 'peace') < 0.12) || (weary && rand(W, 'peace') < 0.35)) {
        r.war = false; r.treaty = 'ceasefire'; r.treatyUntil = W.time + 7 * DAY; r.score = Math.max(r.score, -55); delete W.war.since[k];
        addEvent(W, { type: 'ceasefire', a, b, key: 'cease:' + k + ':' + W.time, report: { to: ['market', W.factions[a].hq, W.factions[b].hq].filter(Boolean), hours: [6, 24], confidence: 0.85, source: 'Offizieller Bericht' } });
      }
      continue;
    }
    if (r.score <= -30 && r.treaty === 'none' && activeWars(W).length < 2 && rand(W, 'border') < 0.05) {
      r.score = Math.max(-100, r.score - 12);
      addEvent(W, { type: 'border_incident', a, b, key: 'border:' + k + ':' + W.time, report: { to: ['market'], hours: [6, 24], confidence: 0.4, source: 'Reisegerücht' } });
    } else if (r.score >= 20 && r.treaty === 'none' && rand(W, 'pact') < 0.05) {
      const ally = r.score >= 60; r.treaty = ally ? 'alliance' : 'trade'; r.treatyUntil = W.time + (ally ? 14 : 7) * DAY; r.score = Math.min(100, r.score + 8);
      addEvent(W, { type: 'treaty', a, b, treaty: r.treaty, key: 'pact:' + k + ':' + W.time, report: { to: ['market'], hours: [6, 24], confidence: 0.85, source: 'Bekanntmachung' } });
    }
  }
  for (const k of activeWars(W)) if (!W.war.campaigns.some((c) => c.pair === k && (!c.done || W.time - c.done < 3 * DAY))) startCampaign(D, W, k);
}
const PROLOGUE = new Set(['west_gate', 'miliz_hq', 'west_farm', 'market', 'start']); // bis Q03 kein Angriff auf die Startregion
export function startCampaign(D, W, pair) {
  const [a, b] = pair.split(':').map(Number), prologue = W.quests.Q03 && W.quests.Q03.status !== 'Completed';
  let best = null;
  for (const [att, def] of [[a, b], [b, a]]) for (const loc of [...W.factions[def].territory].sort()) {
    if (prologue && PROLOGUE.has(loc)) continue;
    const from = W.factions[att].hq; if (!from) continue;
    if (W.factions[def].hq === loc && W.factions[def].military > W.factions[att].military * 0.6) continue;
    const p = shortestPath(D, from, loc); if (!p) continue;
    const g = garrison(D, W, loc, def), u = 0.25 + 0.2 * clamp(W.factions[att].military / Math.max(1, W.factions[att].military + W.factions[def].military), 0, 1) + 0.35 * (1 - clamp(g / 80, 0, 1)) - 0.2 * clamp(p.length / 8000, 0, 1);
    if (u > D.sim.politics.action_utility_threshold && (!best || u > best.u)) best = { att, def, loc, from, p, u, g };
  }
  if (!best) return null;
  const r = take(D, W, best.att, Math.max(40, Math.min(80, Math.round(best.g * 0.9)))); if (count(r) < 12) { give(W, r, best.from); return null; }
  return march(D, W, { pair, att: side(D, best.att, r), def: best.def, loc: best.loc, from: best.from, hours: best.p.length / 3000 });
}
function march(D, W, o) {
  const c = { id: 'war:' + (++W.war.seq), phase: 'march', arrive: W.time + Math.max(1, o.hours) * 3600, hold: 0, ...o };
  W.war.campaigns.push(c); W.war.campaigns = W.war.campaigns.filter((x) => !x.done || W.time - x.done < 7 * DAY);
  addEvent(W, { type: 'march', campaign: c.id, faction: c.att.faction, location: c.loc, key: c.id, report: { to: [c.loc, 'market'], hours: [2, 12], confidence: 0.85, source: 'Späherbericht' } });
  return c;
}
// Seltene Horde: hoechstens 1 je 7 Tage, 30 Untote aus dem Plage-Budget, nur bei Sicherheit < 45
export function hordeTick(D, W) {
  const E = D.sim.world_events;
  if (!W.flags.active_plague || !W.war || W.time - W.war.lastHorde < E.rare_horde_min_days_between * DAY || W.flags.plague_budget < E.rare_horde_size) return null;
  const t = D.locations.filter((l) => W.locations[l.id].safety < 45 && W.locations[l.id].controller && W.locations[l.id].controller !== 19 && ['village', 'gate', 'farm', 'hq'].includes(l.type));
  if (!t.length || rand(W, 'horde') > 0.4) return null;
  const l = t[randInt(W, 'horde', 0, t.length - 1)];
  W.war.lastHorde = W.time; W.flags.plague_budget -= E.rare_horde_size;
  addEvent(W, { type: 'horde', location: l.id, key: 'horde:' + W.time, report: { to: [l.id, 'market', 'miliz_hq'], hours: [1, 6], confidence: 0.85, source: 'Späherbericht' } });
  return march(D, W, { pair: null, att: side(D, 19, { [D.profileByRole.get('Zombie').id]: E.rare_horde_size }), def: W.locations[l.id].controller, loc: l.id, from: 'crypt', hours: 6 });
}

// ------------------------------------------------------------ Feldzuege (10 Minuten)
export function campaignTick(D, W) {
  if (!W.war) return;
  for (const c of W.war.campaigns) {
    if (c.done) continue;
    if (c.att.faction === 19 && !W.flags.active_plague) { cancel(W, c, 'plague_end'); continue; }
    if (c.pair && !W.relations[c.pair].war && !c.local) { cancel(W, c, 'treaty'); continue; }
    if (c.phase === 'march') {
      if (W.time < c.arrive) continue;
      const L = W.locations[c.loc]; if (L.controller === c.att.faction) { cancel(W, c, 'owned'); continue; }
      c.def = L.controller; const own = c.def && W.factions[c.def] ? take(D, W, c.def, 200, 1, c.loc) : {};
      if (c.def && W.factions[c.def] && count(own) < c.att.initial * 0.8) for (const [p, n] of Object.entries(take(D, W, c.def, Math.round(c.att.initial * 0.8) - count(own), 0.3))) own[p] = (own[p] || 0) + n;
      c.b = side(D, c.def, own); c.phase = 'battle'; c.started = W.time;
      addEvent(W, { type: 'battle', campaign: c.id, a: c.att.faction, b: c.def, location: c.loc, key: c.id + ':battle', report: { to: [c.loc, 'market'], hours: [1, 6], confidence: 0.85, source: 'Offizieller Bericht' } });
      continue;
    }
    if (c.phase === 'battle') { if (!c.local) step(D, W, c); verdict(D, W, c); continue; }
    if (c.phase === 'hold') { c.hold++; if (c.hold >= 6) finish(D, W, c, true); }
  }
}
function lose(D, W, c, s, n) {
  const S = c[s], undead = S.faction === 19;
  for (let i = 0; i < n; i++) {
    const pid = Object.keys(S.roster).filter((p) => S.roster[p] > 0).sort((x, y) => (D.profileById.get(x).runtime_balance_tier || 1) - (D.profileById.get(y).runtime_balance_tier || 1) || x.localeCompare(y))[0];
    if (!pid) return;
    S.roster[pid]--; const k = (S.dead + S.wounded + S.captured) % 10;
    if (undead || k < 3) { S.dead++; if (!undead) W.war.fallen = (W.war.fallen || 0) + 1; if (W.factions[S.faction]) W.factions[S.faction].military = Math.max(0, W.factions[S.faction].military - 1); }
    else { S.back = S.back || {}; S.back[pid] = (S.back[pid] || 0) + 1; if (k === 3) S.captured++; else S.wounded++; } // Gefangene kommen nach dem Feldzug per Austausch zurueck
  }
}
function step(D, W, c) {
  const pw = (s) => { const n = count(c[s].roster); return n ? unitPower(n, tier(D, c[s].roster), c[s].morale, c[s].cohesion, c[s].fatigue, c[s].supply, s === 'b' ? 1.15 : 1) : 0; };
  const pa = pw('att'), pb = pw('b');
  for (const [s, own, other] of [['att', pa, pb], ['b', pb, pa]]) {
    const S = c[s], n = count(S.roster); if (!n) continue;
    const x = 0.08 * n * other / Math.max(1e-9, own + other) + S.acc, k = Math.min(n, Math.floor(x)); S.acc = x - k;
    lose(D, W, c, s, k);
    if (S.faction !== 19) { S.lossMark = (S.lossMark || 0) + k; while (S.lossMark >= S.initial * 0.1) { S.lossMark -= S.initial * 0.1; S.morale = Math.max(0, S.morale - 12); } }
    S.fatigue = Math.min(100, S.fatigue + 2); S.supply = Math.max(0, S.supply - 0.01);
  }
}
const beaten = (D, W, c, s) => total(W, c, s) === 0 || (c[s].faction !== 19 && (c[s].morale < D.sim.military.retreat_morale || c[s].supply < 0.2)) || (c.local && c[s].faction !== 19 && total(W, c, s) <= c[s].initial * 0.4);
function verdict(D, W, c) {
  if (beaten(D, W, c, 'att')) return finish(D, W, c, false);
  if (beaten(D, W, c, 'b')) { foldLocal(D, W, c); if (c.att.faction === 19) return finish(D, W, c, true); c.phase = 'hold'; c.hold = 0; }
}
const home = (W, f, alt) => (W.factions[f] && W.factions[f].hq) || alt;
function cancel(W, c, why) { c.done = W.time; c.result = why; if (c.att.faction !== 19) give(W, merge(c.att), home(W, c.att.faction, c.from)); if (c.b) give(W, merge(c.b), c.loc); }
const merge = (S) => { const r = { ...S.roster }; for (const [p, n] of Object.entries(S.back || {})) r[p] = (r[p] || 0) + n; S.roster = {}; S.back = {}; return r; };
function finish(D, W, c, won) {
  foldLocal(D, W, c);
  const L = W.locations[c.loc]; c.done = W.time; c.result = won ? 'attacker' : 'defender';
  L.condition = Math.max(0, L.condition - randInt(W, 'war', 5, won ? 30 : 12)); L.safety = Math.max(0, L.safety - randInt(W, 'war', 5, won ? 20 : 8));
  const undead = c.att.faction === 19;
  if (won && !undead) { setController(D, W, c.loc, c.att.faction, { reason: 'siege' }); give(W, merge(c.att), c.loc); if (c.b.faction && W.factions[c.b.faction]) give(W, merge(c.b), home(W, c.b.faction, c.loc)); }
  else if (won) { W.population[c.loc] = W.population[c.loc] || {}; give(W, merge(c.att), c.loc); give(W, merge(c.b), home(W, c.b.faction, c.loc)); }
  else { if (!undead) give(W, merge(c.att), home(W, c.att.faction, c.from)); give(W, merge(c.b), c.loc); }
  if (c.pair) W.relations[c.pair].score = Math.max(-100, W.relations[c.pair].score - 3);
  W.war.stats = W.war.stats || { battles: 0, taken: 0 }; W.war.stats.battles++; if (won && !undead) W.war.stats.taken++;
  addEvent(W, { type: 'battle_result', a: c.att.faction, b: c.b.faction, won, location: c.loc, dead: c.att.dead + c.b.dead, key: c.id + ':end', report: { to: [c.loc, 'market', home(W, c.att.faction, null)].filter(Boolean), hours: [2, 24], confidence: 0.85, source: 'Offizieller Bericht' } });
}

// ------------------------------------------------------------ Uebergabe an sichtbare Figuren
export const battleAt = (W, x, y, D, r = 200) => ((W.war || {}).campaigns || []).find((c) => !c.done && c.phase === 'battle' && Math.hypot(D.locationById.get(c.loc).x_m - x, D.locationById.get(c.loc).y_m - y) < r) || null;
export function localizeBattle(D, W, c, max = 12) {
  c.local = c.local || { att: [], b: [], n: 0 };
  const l = D.locationById.get(c.loc);
  for (const s of ['att', 'b']) {
    c.local[s] = c.local[s].filter((id) => { const e = W.entities[id]; if (e && e.alive && (e.status !== 'downed' || (e.hold || 0) > W.time)) return true; if (e) settle(D, W, c, s, e); return false; });
    while (c.local[s].length < max) {
      const pid = Object.keys(c[s].roster).filter((p) => c[s].roster[p] > 0).sort((x, y) => c[s].roster[y] - c[s].roster[x] || x.localeCompare(y))[0]; if (!pid) break;
      c[s].roster[pid]--; const id = 'bat:' + c.id + ':' + (++c.local.n), p = D.profileById.get(pid), e = makeEntity(D, W, id, p, c.loc, false), i = c.local[s].length;
      e.pos = { x: l.x_m - 11 + (i % 6) * 4.4, y: l.y_m + (s === 'att' ? -30 : -8) - Math.floor(i / 6) * 3 }; e.battle = c.id; e.side = s; W.entities[id] = e; c.local[s].push(id);
    }
  }
}
function settle(D, W, c, s, e) {
  // Gleiche Verlustquote wie im Fernkampf (3 von 10 sterben); wen der Spieler am Boden hatte, dessen Schicksal steht schon fest
  const S = c[s]; if (e.alive && !e.hold && !e.met && (S.dead + S.wounded + S.captured) % 10 < 3) { e.alive = false; e.status = 'dead'; e.hp = 0; }
  if (!e.alive || S.faction === 19) { S.dead++; if (S.faction !== 19) W.war.fallen = (W.war.fallen || 0) + 1; if (W.factions[S.faction]) W.factions[S.faction].military = Math.max(0, W.factions[S.faction].military - 1); } else { S.wounded++; if (!e.met) { S.back = S.back || {}; S.back[e.profile] = (S.back[e.profile] || 0) + 1; } }
  if (e.met && e.alive) { delete e.battle; } else delete W.entities[e.id];
}
export function foldLocal(D, W, c) {
  if (!c.local) return;
  for (const s of ['att', 'b']) for (const id of c.local[s]) {
    const e = W.entities[id]; if (!e) continue;
    if (e.alive && e.status !== 'downed') { if (e.met) delete e.battle; else { c[s].roster[e.profile] = (c[s].roster[e.profile] || 0) + 1; delete W.entities[id]; } } else settle(D, W, c, s, e);
  }
  c.local = null;
}
export const atWar = (W, a, b) => a !== b && !!(W.relations[relKey(a, b)] || {}).war;

// ------------------------------------------------------------ Wiederaufbau (taeglich, 07)
export function rebuildDay(D, W) {
  for (const l of D.locations) {
    const L = W.locations[l.id]; if (W.war && W.war.campaigns.some((c) => !c.done && c.loc === l.id)) continue;
    const base = (D.economyByLoc.get(l.id) || {}).initial_safety ?? l.initial_safety, bc = (D.economyByLoc.get(l.id) || {}).initial_condition ?? l.initial_condition;
    if (L.safety < base) L.safety = Math.min(base, L.safety + 1);
    if (L.safety >= 50 && L.condition < bc && (L.stocks.wood || 0) >= 1 && (L.stocks.stone || 0) >= 1) { L.stocks.wood--; L.stocks.stone--; W.economy.ledger.consumed += 2; L.condition = Math.min(bc, L.condition + 2); }
  }
}
export { dayOf };
