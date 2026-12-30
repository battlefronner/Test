// Weltsimulation v17 (06_NPC, 07_WIRTSCHAFT, 08_KRIEG, 09_WELTJOURNAL). Deterministisch, ohne Darstellung.
import { talent } from './herkunft.js';
import { rand, randInt } from './rng.js';
import { addEvent, learn, DAY, dayOf, hourOf, relKey } from './world.js';
import { marketPrice, clamp } from './rules.js';
import { shortestPath } from './data.js';
import { questEvent } from './quests.js';
import { propertyDay } from './politics.js';
import { ecologyDay, eventHourTick } from './living.js';
import { retinueDay } from './military.js';
import { politicsTick, hordeTick, campaignTick, rebuildDay, garrison } from './war.js';
import { systemicDay } from './systemic.js';
import { rivalDay, captivesDay } from './social.js';
import { loanDay, missionTick } from './services.js';
import { contractsDay } from './politics.js';
import { escortTick } from './interact.js';

const FOOD_KINDS = ['food', 'fish', 'fruit', 'meat'];
const UNDEAD = /Zombie|Skelett|Ghul|Fleischmutant/;

export function initSim(D, W) {
  // 3 Tage Nahrung/Wasser je Person einmalig bei Kampagnenstart (population_buffer_rule)
  for (const [id, L] of Object.entries(W.locations)) {
    L.stocks.food = (L.stocks.food || 0) + 3 * L.population;
    L.stocks.water = (L.stocks.water || 0) + 3 * L.population;
  }
  W.weather = { state: 'clear', since: W.time };
  W.economy.ledgerStart = totalStock(W);
}

export function totalStock(W) {
  let t = 0;
  for (const L of Object.values(W.locations)) for (const v of Object.values(L.stocks)) t += v;
  for (const c of W.economy.caravans) if (!c.done) for (const v of Object.values(c.cargo)) t += v;
  return t;
}

// Zeit vorspulen; Ticks werden chronologisch und begrenzt abgearbeitet.
export function advanceTime(D, W, gameSeconds, ctx = {}) {
  const C = D.sim.clock;
  let left = gameSeconds;
  while (left > 0) {
    const toNext = 600 - (W.accum.far % 600);
    const step = Math.min(left, toNext > 0 ? toNext : 600);
    W.time += step; left -= step;
    for (const k of ['far', 'eco', 'dip', 'career']) W.accum[k] += step;
    if (W.accum.far >= C.far_tick_game_minutes * 60) { W.accum.far -= C.far_tick_game_minutes * 60; farTick(D, W); }
    if (W.accum.eco >= C.economy_tick_game_minutes * 60) { W.accum.eco -= C.economy_tick_game_minutes * 60; ecoTick(D, W); }
    if (W.accum.dip >= C.diplomacy_tick_game_minutes * 60) { W.accum.dip -= C.diplomacy_tick_game_minutes * 60; diplomacyTick(D, W); weatherTick(D, W); }
    if (W.accum.career >= C.career_tick_game_minutes * 60) { W.accum.career -= C.career_tick_game_minutes * 60; careerTick(D, W); plagueDailyTick(D, W); }
  }
  if (ctx.playerLocation) deliverInfo(D, W, ctx.playerLocation);
}

// ---------------------------------------------------------------- Fern-Takt (10 Spielminuten)
function farTick(D, W) {
  campaignTick(D, W);
  missionTick(D, W, garrison);
  escortTick(D, W);
  // Karawanen
  for (const c of W.economy.caravans) {
    if (c.done) continue;
    const edge = c.edges[c.leg];
    if (!edge) continue;
    // Ueberfall-Risiko je Takt aus Wegsicherheit (technische Setzung D-021)
    const es = W.edges[edge.id];
    if (!c.attackChecked[c.leg] && rand(W, 'caravan:' + c.id) < (100 - es.safety) / 100 * 0.08) {
      c.attackChecked[c.leg] = true;
      const lostShare = 0.5;
      for (const k of Object.keys(c.cargo)) { const lost = Math.floor(c.cargo[k] * lostShare); c.cargo[k] -= lost; W.economy.ledger.lost = (W.economy.ledger.lost || 0) + lost; }
      c.escortLost = (c.escortLost || 0) + 1;
      addEvent(W, { type: 'caravan_attacked', caravan: c.id, edge: edge.id, key: 'cattack:' + c.id + ':' + c.leg, report: { to: [c.from, c.to], hours: [6, 24] } });
    } else c.attackChecked[c.leg] = true;
    c.progress += (c.speedKmh * 1000 / 6) / edge.length_m; // 10 Minuten
    while (c.progress >= 1 && c.leg < c.edges.length) { c.progress -= 1; c.leg++; }
    if (c.leg >= c.edges.length) {
      const L = W.locations[c.to];
      for (const [k, v] of Object.entries(c.cargo)) L.stocks[k] = (L.stocks[k] || 0) + v;
      // 07: lokale Abgabe je Handelszug an die tatsaechliche Kontrolle (Koenigreich 5 %, Miliz 2 %, Unterstadt 4 %)
      const rate = { 1: 0.05, 17: 0.02, 13: 0.04 }[L.controller] || 0, tax = Math.min(L.marketCash, Math.round(Object.entries(c.cargo).reduce((s, [k, v]) => s + D.itemPrice(k) * v, 0) * rate));
      if (tax > 0) { L.marketCash -= tax; W.factions[L.controller].treasury += tax; }
      c.delivered = { ...c.cargo }; c.cargo = {}; // Ware nur einmal am Ziel
      c.done = true; c.doneAt = W.time;
      addEvent(W, { type: 'caravan_arrived', caravan: c.id, key: 'carrive:' + c.id });
    }
  }
  W.economy.caravans = W.economy.caravans.filter((c) => !c.done || W.time - (c.doneAt || W.time) < DAY);
  // Nachrichten aus Ereignissen erzeugen (Boten/Geruechte entlang Strassen)
  for (const e of W.events) {
    if (!e.report || e.reported) continue;
    e.reported = true;
    for (const to of e.report.to) {
      const hours = e.report.hours ? randInt(W, 'news', e.report.hours[0], e.report.hours[1]) : 6;
      W.messages.push({ id: 'msg:' + e.id + ':' + to, event: e.id, fact: e.fact || ('event:' + e.id), text: e.text || describeEvent(D, e), to,
        arrival: W.time + hours * 3600, confidence: e.report.confidence ?? D.sim.journal.rumor_confidence, source: e.report.source || 'Gerücht von Reisenden' });
    }
  }
}

export function describeEvent(D, e) {
  const loc = (id) => (D.locationById.get(id) || {}).name || id;
  const fac = (id) => (D.factionById.get(id) || {}).name || id;
  switch (e.type) {
    case 'promotion': return e.role + ' (' + fac(e.faction) + ') wurde befördert.';
    case 'caravan_attacked': return 'Eine Karawane wurde auf dem Weg ' + e.edge.replace(':', ' – ') + ' überfallen.';
    case 'leader_death': return 'Das Oberhaupt der Fraktion ' + fac(e.faction) + ' ist tot. Nachfolge: ' + (e.successorRole || 'offen') + '.';
    case 'hq_moved': return fac(e.faction) + ' hat den Führungssitz nach ' + loc(e.to) + ' verlegt.';
    case 'control_change': return loc(e.location) + ' wird jetzt von ' + fac(e.to) + ' kontrolliert.';
    case 'war': return fac(e.a) + ' und ' + fac(e.b) + ' befinden sich im Krieg.';
    case 'ceasefire': return 'Waffenstillstand zwischen ' + fac(e.a) + ' und ' + fac(e.b) + '.';
    case 'horde': return 'Eine große Untotenhorde wurde bei ' + loc(e.location) + ' gesichtet.';
    case 'market_cancelled': return 'Der Markt bei ' + loc(e.location) + ' fällt aus: ' + e.reason + '.';
    case 'border_incident': return 'Grenzzwischenfall zwischen ' + fac(e.a) + ' und ' + fac(e.b) + '.';
    case 'treaty': return fac(e.a) + ' und ' + fac(e.b) + ' schließen ein ' + (e.treaty === 'alliance' ? 'Bündnis' : 'Handelsabkommen') + '.';
    case 'march': return 'Truppen (' + fac(e.faction) + ') marschieren auf ' + loc(e.location) + '.';
    case 'battle': return 'Bei ' + loc(e.location) + ' wird gekämpft: ' + fac(e.a) + ' gegen ' + (e.b ? fac(e.b) : 'örtliche Verteidiger') + '.';
    case 'battle_result': return 'Schlacht bei ' + loc(e.location) + ': ' + fac(e.a) + (e.won ? ' hat gesiegt.' : ' wurde zurückgeschlagen.') + ' ' + e.dead + ' Tote.';
    case 'npc_killed': return e.role + ' (' + fac(e.faction) + ') wurde bei ' + loc(e.location) + ' getötet.';
    case 'arena': return 'Am Ätherdom finden Arenakämpfe statt.';
    case 'tournament': return 'Am Ätherdom findet das Turnier statt.';
    case 'market': return 'Der Markt bei ' + loc(e.location) + ' ist geöffnet.';
    case 'event_cancelled': return ({ market: 'Der Markt', arena: 'Die Arena', tournament: 'Das Turnier' }[e.event] || 'Eine Veranstaltung') + ' bei ' + loc(e.location) + ' fällt aus: ' + e.reason + '.';
    default: return e.type;
  }
}

// Spieler erfaehrt Nachrichten erst bei Ankunft am Ort, an dem er sich befindet (kein Allwissen).
export function deliverInfo(D, W, playerLocation) {
  let n = 0;
  for (const m of W.messages) {
    if (m.delivered || m.to !== playerLocation || m.arrival > W.time) continue;
    m.delivered = true;
    if (learn(W, m.fact, { source: m.source, text: m.text, confidence: m.confidence, location: m.to })) n++;
  }
  return n;
}

// ---------------------------------------------------------------- Wirtschaft (stuendlich)
const isSoldierRole = (p) => p && !['civilian', 'merchant', 'worker', 'animal', 'plant'].includes(p.ai_role);

function ecoTick(D, W) {
  eventHourTick(D, W);
  const E = D.sim.economy;
  const weatherF = { clear: 1, cloud: 0.95, rain: 0.85, fog: 0.9 }[W.weather.state] || 1;
  for (const [id, L] of Object.entries(W.locations)) {
    const def = D.locationById.get(id);
    const pop = L.population;
    const safetyF = 0.4 + 0.006 * L.safety, condF = L.condition / 100;
    // Produktion (Aggregat, ganzzahlig ueber Mikroeinheiten)
    const prod = {};
    if (['village', 'farm'].includes(def.type)) prod.food = pop * 1.3 / 24;
    if (def.type === 'wood' || def.region === 'west' && def.type === 'village') prod.wood = Math.max(1, pop * 0.15 / 24);
    if (id === 'harbor' || id === 'marsh') prod.fish = Math.max(1, pop * 0.2 / 24);
    if (pop > 0) prod.water = pop / 24; // Brunnen/Fluesse (Decision Log D-020)
    L.micro = L.micro || {};
    for (const [k, v] of Object.entries(prod)) {
      L.micro[k] = (L.micro[k] || 0) + Math.round(v * safetyF * condF * weatherF * 1000);
      const whole = Math.floor(L.micro[k] / 1000);
      if (whole > 0) { L.micro[k] -= whole * 1000; L.stocks[k] = (L.stocks[k] || 0) + whole; W.economy.ledger.produced += whole; }
    }
    // Verbrauch (keine negativen Bestaende)
    const soldiers = militaryAt(D, W, id);
    const civ = Math.max(0, pop - soldiers);
    const need = { food: (civ * E.civilian_food_day + soldiers * E.soldier_food_day) / 24, water: (civ * E.civilian_water_day + soldiers * E.soldier_water_day) / 24 };
    for (const [k, v] of Object.entries(need)) {
      L.microNeed = L.microNeed || {};
      L.microNeed[k] = (L.microNeed[k] || 0) + Math.round(v * 1000);
      let whole = Math.floor(L.microNeed[k] / 1000);
      if (whole <= 0) continue;
      L.microNeed[k] -= whole * 1000;
      const kinds = k === 'food' ? FOOD_KINDS : [k];
      for (const kind of kinds) {
        const take = Math.min(whole, L.stocks[kind] || 0);
        L.stocks[kind] = (L.stocks[kind] || 0) - take; whole -= take; W.economy.ledger.consumed += take;
        if (whole <= 0) break;
      }
      if (whole > 0) L.shortage = (L.shortage || 0) + whole;
    }
    // Markt oeffnet nur bei ausreichender Sicherheit
    const wasOpen = L.marketOpen;
    if (L.safety < 25 && wasOpen) { L.marketOpen = false; addEvent(W, { type: 'market_cancelled', location: id, reason: 'Sicherheit zu gering', key: 'mclose:' + id + ':' + dayOf(W.time), report: { to: [id], hours: [1, 3] } }); }
    else if (L.safety >= 35 && D.economyByLoc.get(id) && D.economyByLoc.get(id).market_open) L.marketOpen = true;
  }
  planCaravans(D, W);
}

function militaryAt(D, W, loc) {
  let n = 0;
  for (const [pid, c] of Object.entries(W.population[loc] || {})) if (isSoldierRole(D.profileById.get(pid))) n += c;
  return n;
}

export function targetStock(W, loc, item) {
  const L = W.locations[loc];
  if (item === 'food' || item === 'water') return Math.max(10, L.population * 3);
  return 20;
}

export function priceAt(D, W, loc, item) {
  const L = W.locations[loc];
  return marketPrice(D.itemPrice(item), targetStock(W, loc, item), L.stocks[item] || 0, L.safety, D.sim.economy.market_price_clamp);
}
// Haendler verkauft x1,15 / kauft x0,85 (Ruf>50 und Handel senken Aufschlag bis 0,05)
export function tradeQuote(D, W, loc, item, side) {
  const base = priceAt(D, W, loc, item), L = W.locations[loc], P = W.player;
  let markup = D.sim.economy.merchant_sell_multiplier - 1;
  if ((P.rep[L.controller] || 0) > 50) markup -= 0.05;
  markup -= talent(P, 'feilscher', 0.05, 0);
  markup = Math.max(0.05, markup - (P.skills.trade - 5) * 0.001);
  return side === 'buy' ? Math.max(1, Math.round(base * (1 + markup))) : Math.max(1, Math.round(base * D.sim.economy.merchant_buy_multiplier));
}

// Atomarer Handel Spieler <-> Markt
export function trade(D, W, loc, item, qty, side) {
  const L = W.locations[loc], P = W.player;
  if (!L.marketOpen || qty <= 0) return { ok: false, why: 'Markt geschlossen' };
  const unit = tradeQuote(D, W, loc, item, side), total = unit * qty;
  if (side === 'buy') {
    if ((L.stocks[item] || 0) < qty) return { ok: false, why: 'nicht genug Ware' };
    if (P.cash < total) return { ok: false, why: 'nicht genug Kupfer' };
    L.stocks[item] -= qty; P.inventory[item] = (P.inventory[item] || 0) + qty; P.cash -= total; L.marketCash += total;
  } else {
    if ((P.inventory[item] || 0) < qty) return { ok: false, why: 'nicht im Inventar' };
    if (L.marketCash < total) return { ok: false, why: 'Händler hat nicht genug Geld' };
    P.inventory[item] -= qty; if (!P.inventory[item]) delete P.inventory[item];
    L.stocks[item] = (L.stocks[item] || 0) + qty; P.cash += total; L.marketCash -= total;
  }
  W.economy.ledger.traded += qty;
  return { ok: true, unit, total };
}

function planCaravans(D, W) {
  const E = D.sim.economy;
  const today = dayOf(W.time);
  for (const item of ['food', 'water']) {
    const needy = Object.keys(W.locations).filter((id) => W.locations[id].population > 0 && (W.locations[id].stocks[item] || 0) < E.trade_min_destination_pct * targetStock(W, id, item));
    if (!needy.length) continue;
    const rich = Object.keys(W.locations).filter((id) => (W.locations[id].stocks[item] || 0) > E.trade_min_source_pct * targetStock(W, id, item) + 40);
    for (const to of needy) {
      if (W.economy.caravans.some((c) => !c.done && c.to === to && c.item === item)) continue;
      let best = null;
      for (const from of rich) {
        if (from === to) continue;
        const path = shortestPath(D, from, to, (e) => (W.edges[e.id].safety < E.trade_min_route_safety ? Infinity : e.length_m));
        if (!path) continue;
        const routeKey = from + '>' + to + ':' + today;
        if ((W.economy.routeCount || {})[routeKey] >= E.caravan_max_per_route_day) continue;
        if (!best || path.length < best.path.length) best = { from, path, routeKey };
      }
      if (!best) continue;
      const src = W.locations[best.from];
      const load = Math.max(0, Math.min(200, Math.floor((src.stocks[item] - targetStock(W, best.from, item)) / 2), targetStock(W, to, item) - (W.locations[to].stocks[item] || 0)));
      if (load < 40) continue;
      src.stocks[item] -= load; // Ware real reserviert
      W.economy.routeCount = W.economy.routeCount || {};
      W.economy.routeCount[best.routeKey] = (W.economy.routeCount[best.routeKey] || 0) + 1;
      const id = 'car:' + W.time + ':' + best.from + ':' + to + ':' + item;
      W.economy.caravans.push({ id, from: best.from, to, item, cargo: { [item]: load }, edges: best.path.edges, leg: 0, progress: 0, speedKmh: 3, escort: 2 + randInt(W, 'caravan', 0, 4), attackChecked: {} });
      addEvent(W, { type: 'caravan_sent', caravan: id, key: 'csend:' + id });
    }
  }
}

// ---------------------------------------------------------------- Diplomatie (6 h)
function diplomacyTick(D, W) {
  politicsTick(D, W);
  hordeTick(D, W);
  const P = D.sim.politics;
  for (const [k, r] of Object.entries(W.relations)) {
    const [a, b] = k.split(':').map(Number);
    if (r.treaty !== 'none' && r.treatyUntil && r.treatyUntil <= W.time) {
      addEvent(W, { type: 'treaty_expired', a, b, treaty: r.treaty, key: 'texp:' + k + ':' + r.treatyUntil });
      r.treaty = 'none'; r.treatyUntil = 0;
    }
    if (r.war || a === 19 || b === 19) continue;
    if (r.treaty === 'ceasefire' || r.treaty === 'alliance') continue;
    if (r.score <= P.declare_war_threshold) {
      // Nutzen = 0.35 Bedrohung + 0.25 Zielwert + 0.20 Erfolg + 0.10 Versorgung + 0.10 Praeferenz - Kosten
      const fa = W.factions[a], fb = W.factions[b];
      const success = clamp(fa.military / Math.max(1, fa.military + fb.military), 0, 1);
      const utility = 0.35 * clamp(-r.score / 100, 0, 1) + 0.25 * 0.5 + 0.2 * success + 0.1 * clamp(fa.treasury / 50000, 0, 1) + 0.1 * 0.5 - 0.2;
      if (utility > P.action_utility_threshold) {
        r.war = true;
        addEvent(W, { type: 'war', a, b, key: 'war:' + k + ':' + dayOf(W.time), report: { to: [W.factions[a].hq, W.factions[b].hq, 'market'], hours: [6, 24], confidence: 0.85, source: 'Offizieller Bericht' } });
      }
    }
  }
}

export function offerCeasefire(D, W, a, b) {
  const r = W.relations[relKey(a, b)];
  if (!r || !r.war) return false;
  r.war = false; r.treaty = 'ceasefire'; r.treatyUntil = W.time + D.sim.politics.minimum_ceasefire_game_hours * 3600;
  addEvent(W, { type: 'ceasefire', a, b, key: 'cease:' + relKey(a, b) + ':' + W.time, report: { to: ['market'], hours: [6, 24] } });
  return true;
}

// ---------------------------------------------------------------- Wetter (Markov alle 6 h)
function weatherTick(D, W) {
  const R = D.sim.weather;
  if (rand(W, 'weather') < R.remain_chance) return;
  const total = Object.values(R.weights).reduce((a, b) => a + b, 0);
  let x = rand(W, 'weather') * total;
  for (const [k, w] of Object.entries(R.weights)) { x -= w; if (x <= 0) { W.weather = { state: k, since: W.time }; return; } }
}

// ---------------------------------------------------------------- Karriere (taeglich)
// Alte Protokolldaten begrenzen (Spielstandgroesse). Wissen, Quests, Personen und Belohnungsschluessel bleiben unangetastet.
function pruneDay(W) {
  W.messages = W.messages.filter((m) => !m.delivered && W.time - m.arrival < 14 * DAY);
  const old = W.events.filter((e) => W.time - e.time > 14 * DAY && (!e.report || e.reported));
  if (old.length) { const drop = new Set(old); W.events = W.events.filter((e) => !drop.has(e)); for (const e of old) if (e.key && !/^(reward|accept|q01|crime|lead|kill|join|prom|ritual|plague_end|inv)/.test(e.key)) delete W.eventKeys[e.key]; }
  for (const k of Object.keys(W.eventState || {})) if (Number(k.split(':').pop()) < dayOf(W.time) - 3) delete W.eventState[k];
  for (const k of Object.keys(W.economy.routeCount || {})) if (Number(k.split(':').pop()) < dayOf(W.time) - 1) delete W.economy.routeCount[k];
}
function careerTick(D, W) {
  pruneDay(W);
  propertyDay(D, W);
  ecologyDay(D, W);
  retinueDay(D, W);
  systemicDay(D, W); rivalDay(D, W); captivesDay(D, W); loanDay(D, W); contractsDay(W); rebuildDay(D, W);
  for (const e of Object.values(W.entities)) {
    if (!e.alive || !e.named || e.unique) continue;
    const score = e.successes * 3 + e.skill / 10 + e.loyalty / 20 - e.failures * 2;
    if (score >= 12 && W.time - e.lastPromotion >= 7 * DAY && e.rank < 4) {
      e.rank++; e.lastPromotion = W.time; e.history.push({ time: W.time, type: 'promotion', rank: e.rank });
      addEvent(W, { type: 'promotion', entity: e.id, role: e.role, faction: e.faction, key: 'promo:' + e.id + ':' + e.rank,
        report: { to: [W.factions[e.faction] ? W.factions[e.faction].hq : e.location, 'market'], hours: D.sim.journal.travel_rumor_hours, confidence: 0.85, source: 'Bekanntmachung' } });
    }
  }
}

// ---------------------------------------------------------------- Plage (taeglich)
function plagueDailyTick(D, W) {
  if (!W.flags.active_plague) return; // nach dem Finale keine natuerlichen Neuspawns
  const zombie = D.profileByRole.get('Zombie');
  const cap = D.sim.world_events.normal_max_new_undead_per_region_per_day;
  let active = 0;
  for (const loc of Object.keys(W.population)) for (const [pid, c] of Object.entries(W.population[loc])) if (UNDEAD.test((D.profileById.get(pid) || {}).name || '')) active += c;
  for (const e of Object.values(W.entities)) if (e.alive && UNDEAD.test(e.role)) active++;
  const day = dayOf(W.time);
  const byRegion = {};
  for (const l of D.locations) if (W.locations[l.id].safety < 45 && ['ruins', 'marsh', 'crypt', 'ruin_court', 'ruin_gate', 'wood'].some((k) => l.id.includes(k) || l.type === k)) (byRegion[l.region] = byRegion[l.region] || []).push(l.id);
  for (const [region, locs] of Object.entries(byRegion)) {
    const n = Math.min(cap, W.flags.plague_budget, D.sim.world_events.max_active_plague_entities - active);
    if (n <= 0) break;
    const loc = locs[randInt(W, 'plague', 0, locs.length - 1)];
    W.population[loc] = W.population[loc] || {};
    W.population[loc][zombie.id] = (W.population[loc][zombie.id] || 0) + n;
    W.locations[loc].population += n;
    W.flags.plague_budget -= n; active += n;
    addEvent(W, { type: 'undead_spawn', location: loc, count: n, region, key: 'plague:' + region + ':' + day });
  }
}

// Laufende Questziele, die von Zeit/Ort abhaengen (Wache, Beobachtung) bekommen reale Sekunden.
export function questTick(D, W, location, realSeconds, extra = {}) {
  questEvent(D, W, Object.assign({ type: 'tick', location, realSeconds }, extra));
}
export { UNDEAD };
