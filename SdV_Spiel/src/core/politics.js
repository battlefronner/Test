// M3/M4-Kern: Reisen, Recht, Besitz, Nachfolge, Kontrolle/Belagerung (02, 07, 08). Ohne Darstellung, headless pruefbar.
import { addEvent, learn, changeRep, DAY, locRadius } from './world.js';
import { advanceTime } from './sim.js';
import { shortestPath } from './data.js';
import { rand } from './rng.js';

// ------------------------------------------------------------ Reisen (D-050)
// Schnellreise nur zwischen bekannten Orten ueber bestehende Wege. Dauer = Weglaenge / 1,4 m/s (Gehen) x Wetter.
// Je Wegstueck Begegnungsrisiko (100 - Sicherheit)/100 x 0,25; bei Begegnung endet die Reise am Wegpunkt.
export const TRAVEL_SPEED_M_S = 1.4;
export function travelPlan(D, W, from, to) {
  if (!W.knownLocations[to]) return { ok: false, why: 'Ort unbekannt' };
  if (from === to) return { ok: false, why: 'Du bist bereits dort' };
  const sp = shortestPath(D, from, to);
  if (!sp) return { ok: false, why: 'Kein bekannter Weg' };
  const wf = { rain: D.sim.weather.rain_travel_cost_multiplier, fog: D.sim.weather.fog_travel_cost_multiplier }[W.weather.state] || 1;
  let meters = 0, risk = 0, at = from;
  const legs = [], path = [from];
  for (const e of sp.edges) {
    const next = e.a === at ? e.b : e.a;
    const r = (100 - W.edges[e.id].safety) / 100 * 0.25;
    legs.push({ edge: e.id, from: at, to: next, length: e.length_m, risk: r });
    meters += e.length_m; risk = 1 - (1 - risk) * (1 - r);
    at = next; path.push(at);
  }
  return { ok: true, path, legs, meters, hours: meters / TRAVEL_SPEED_M_S / 3600 * wf, risk };
}
export function travel(D, W, to, speed = 1) {
  const P = W.player, plan = travelPlan(D, W, P.location, to);
  if (!plan.ok) return plan;
  let t = 0;
  for (const leg of plan.legs) {
    const secs = leg.length / (TRAVEL_SPEED_M_S * speed) * (plan.hours * 3600 / (plan.meters / TRAVEL_SPEED_M_S));
    if (rand(W, 'travel:' + leg.edge) < leg.risk) {
      advanceTime(D, W, Math.round(t + secs / 2), { playerLocation: null });
      const A = D.locationById.get(leg.from), B = D.locationById.get(leg.to);
      P.pos = { x: (A.x_m + B.x_m) / 2, y: (A.y_m + B.y_m) / 2, z: (A.z_m + B.z_m) / 2 };
      P.location = null;
      addEvent(W, { type: 'travel_ambush', edge: leg.edge, key: 'ambush:' + leg.edge + ':' + W.time });
      return { ok: true, interrupted: true, edge: leg.edge, at: P.pos, hours: (t + secs / 2) / 3600 };
    }
    t += secs;
  }
  advanceTime(D, W, Math.round(t), { playerLocation: to });
  const L = D.locationById.get(to);
  P.pos = { x: L.x_m + 6, y: L.y_m - Math.min(30, locRadius(L) * 0.5), z: L.z_m };
  P.location = to;
  return { ok: true, interrupted: false, hours: t / 3600 };
}

// ------------------------------------------------------------ Recht (02: Straftaten)
// Nur ein eindeutiger Zeuge erzeugt eine Meldung; zustaendig ist die Kontrolle des Tatorts (kein Weltgesetz).
export const CRIMES = ['trespass', 'theft', 'assault', 'kill', 'breach'];
export function commitCrime(D, W, { type, location, witnesses = [], victimFaction = null }) {
  const L = W.locations[location];
  const jurisdiction = L ? L.controller : null;
  const id = 'crime:' + W.crimes.length + ':' + W.time;
  const c = { id, type, location, jurisdiction, time: W.time, witnessed: witnesses.length > 0, witnesses: witnesses.slice(0, 5), reported: false, settled: false, victimFaction };
  W.crimes.push(c);
  if (!c.witnessed || jurisdiction == null) return c; // ohne Zeugen: kein Wissen, keine Verfolgung
  const f = D.factionById.get(jurisdiction);
  const strict = f ? f.law_strictness_0_10 : 5;
  c.fine = Math.round(D.sim.law.fine_copper[type] * (0.5 + strict / 10));
  c.reported = true;
  changeRep(W, jurisdiction, -D.sim.law.reputation_loss[type]);
  if (victimFaction != null && victimFaction !== jurisdiction) changeRep(W, victimFaction, -D.sim.law.reputation_loss[type]);
  addEvent(W, { type: 'crime_reported', crime: type, faction: jurisdiction, location, key: id });
  return c;
}
// Offene, gemeldete, nicht verjaehrte Delikte bei einer Fraktion (klein 7, schwer 30 Tage)
export function openCrimes(W, faction) {
  return W.crimes.filter((c) => c.reported && !c.settled && c.jurisdiction === faction && (W.time - c.time) / DAY < (['assault', 'kill'].includes(c.type) ? 30 : 7));
}
export const bounty = (W, faction) => openCrimes(W, faction).reduce((s, c) => s + c.fine, 0);
// Schwere bekannte Delikte -> Verhaftungsversuch durch Wachen dieser Fraktion
export const wanted = (W, faction) => openCrimes(W, faction).some((c) => ['assault', 'kill'].includes(c.type)) || bounty(W, faction) >= 100;
export function payFine(D, W, faction) {
  const sum = bounty(W, faction);
  if (!sum) return { ok: false, why: 'Nichts offen' };
  if (W.player.cash < sum) return { ok: false, why: 'Zu wenig Kupfer (' + sum + ')' };
  W.player.cash -= sum;
  if (W.factions[faction]) W.factions[faction].treasury += sum;
  for (const c of openCrimes(W, faction)) c.settled = true;
  for (const e of Object.values(W.entities)) if (e.faction === faction && e.hostileAt !== undefined) { e.hostile = false; e.hostileAt = undefined; }
  addEvent(W, { type: 'fine_paid', faction, amount: sum, key: 'fine:' + faction + ':' + W.time });
  return { ok: true, paid: sum };
}

// Bestechung: nur bei Unterstadt und Soeldnern; loescht die Forderung fuer 60 % der Summe, kann scheitern
export function bribe(D, W, faction) {
  const sum = Math.ceil(bounty(W, faction) * 0.6); if (!sum || W.player.cash < sum) return { ok: false, why: 'Zu wenig Kupfer (' + sum + ')' };
  if (rand(W, 'bribe') > 0.4 + W.player.skills.trade / 200) { changeRep(W, faction, -3); return { ok: false, why: '„Willst du mich beleidigen?“ (Ruf −3)' }; }
  W.player.cash -= sum; for (const c of openCrimes(W, faction)) c.settled = true; return { ok: true, paid: sum };
}
// Zutritt: 'permission_or_quest' erlaubt Mitglieder, guten Ruf (>= 10), laufende/angebotene Auftraege am Ort oder Verkleidung
export function mayEnter(D, W, loc) {
  const l = D.locationById.get(loc), L = W.locations[loc], P = W.player; if (!l || l.access_policy !== 'permission_or_quest' || !L.controller || L.controller === 19) return true;
  if (P.faction === L.controller || (P.rep[L.controller] || 0) >= 10 || P.disguise === L.controller || W.knowledge['access:' + loc] || (W.contracts || []).some((c) => c.faction === L.controller && c.until > W.time)) return true;
  if (((W.systemic || {}).list || []).some((o) => ['active', 'ready'].includes(o.status) && (o.dest === loc || o.origin === loc))) return true;
  return D.quests.some((q) => { const s = W.quests[q.id]; return ['Offered', 'Active', 'Ready'].includes(s.status) && (q.offer_location === loc || (s.status === 'Active' && Object.values((q.steps[s.step] || { args: {} }).args).flat().includes(loc))); });
}

// ------------------------------------------------------------ Besitz (07)
export const PROPERTY_TYPES = {
  dwelling: { name: 'Wohnung', price: 600, rent: 15 },
  workshop: { name: 'Werkstatt', price: 3000, output: { parts: 2 }, inputs: { iron: 2, coal: 1 } },
  tavern: { name: 'Taverne', price: 5000, income: 40, inputs: { food: 5 } },
  trade: { name: 'Handelsbetrieb', price: 3500, income: 30 },
  fortress: { name: 'Festung', price: 25000, income: 0 },
};
// Kaufbare Objekte: bestehende Gebaeude an Orten mit Siedlungscharakter (D-051), je Ort und Art ein Titel.
export function propertiesFor(D, W, loc) {
  const L = D.locationById.get(loc);
  if (!L) return [];
  const kinds = { hq: ['dwelling', 'workshop', 'trade'], market: ['dwelling', 'trade', 'tavern'], village: ['dwelling', 'workshop', 'tavern'], farm: ['dwelling'], gate: [], road: [] }[L.type] || [];
  if (['graf', 'castle'].includes(loc)) kinds.push('fortress'); // 07: vorhandene geeignete Festung
  return kinds.map((k) => ({ id: 'prop:' + loc + ':' + k, kind: k, loc, ...PROPERTY_TYPES[k], owner: (W.properties['prop:' + loc + ':' + k] || {}).owner || null }));
}
export function canAccess(W, faction) { return faction == null || (W.player.rep[faction] || 0) >= -20; }
export function buyProperty(D, W, propId) {
  const [, loc, kind] = propId.split(':');
  const t = PROPERTY_TYPES[kind];
  if (!t || !propertiesFor(D, W, loc).some((p) => p.id === propId)) return { ok: false, why: 'Kein solches Gebäude' };
  if (W.properties[propId] && W.properties[propId].owner) return { ok: false, why: 'Eigentumstitel nicht frei' };
  const ctrl = W.locations[loc].controller;
  if (!canAccess(W, ctrl)) return { ok: false, why: 'Die Kontrolle des Ortes verweigert dir den Zugang' };
  if (kind === 'fortress' && !(W.player.faction === ctrl && W.player.rank >= 4)) return { ok: false, why: 'Politische Zulassung fehlt (Offizier der kontrollierenden Fraktion)' };
  if (W.player.cash < t.price) return { ok: false, why: 'Zu wenig Kupfer (' + t.price + ')' };
  W.player.cash -= t.price;
  W.properties[propId] = { id: propId, kind, loc, owner: 'player', since: W.time, cash: 0, stock: {}, worker: null, wage: 0, level: 0, paused: false, lastDay: Math.floor(W.time / DAY) };
  addEvent(W, { type: 'property_bought', property: propId, key: propId + ':buy' });
  return { ok: true };
}
// Verwaltung an vorhandene Person mit Vertrag (Lohn 5-30/Tag)
export function delegate(D, W, propId, entityId, wage) {
  const p = W.properties[propId];
  if (!p || p.owner !== 'player') return { ok: false, why: 'Nicht dein Eigentum' };
  const e = W.entities[entityId];
  if (!e || !e.alive) return { ok: false, why: 'Person nicht verfügbar' };
  p.worker = entityId; p.wage = Math.max(5, Math.min(30, wage));
  return { ok: true };
}
// Taeglicher Betrieb (auch offscreen). Kontrolle bestimmt Zugang; Titel bleibt bei Eroberung.
export function propertyDay(D, W) {
  const day = Math.floor(W.time / DAY);
  for (const p of Object.values(W.properties)) {
    if (p.owner !== 'player') continue;
    while (p.lastDay < day) {
      p.lastDay++;
      const ctrl = W.locations[p.loc].controller;
      p.paused = !canAccess(W, ctrl) || (W.locations[p.loc].safety < 15);
      if (p.paused) continue;
      const t = PROPERTY_TYPES[p.kind], cap = [1, 1.5, 2][p.level];
      // Rohstoffe werden dem Ort real entnommen und bezahlt; fehlen sie, ruht der Betrieb an dem Tag (kein Geld aus Nichts)
      const L = W.locations[p.loc], need = Object.entries(t.inputs || {}).map(([k, n]) => [k, Math.ceil(n * cap)]);
      const cost = need.reduce((s, [k, n]) => s + D.itemPrice(k) * n, 0), runs = (!t.output || p.worker) && need.every(([k, n]) => (L.stocks[k] || 0) >= n) && p.cash + W.player.cash >= cost;
      p.idle = !runs;
      if (runs) {
        for (const [k, n] of need) { L.stocks[k] -= n; W.economy.ledger.consumed += n; }
        const own = Math.min(p.cash, cost); p.cash -= own; W.player.cash -= cost - own; L.marketCash += cost;
        if (t.income) p.cash += Math.round(t.income * cap * L.safety / 100) + (t.inputs ? cost : 0);
        if (t.output) for (const [k, n] of Object.entries(t.output)) p.stock[k] = (p.stock[k] || 0) + Math.floor(n * cap);
      }
      if (p.kind === 'dwelling' && p.rented) p.cash += t.rent;
      if (p.worker) { // genau eine Lohnzahlung pro Tag
        if (p.cash >= p.wage) p.cash -= p.wage; else if (W.player.cash >= p.wage) W.player.cash -= p.wage; else { const e = W.entities[p.worker]; if (e) e.loyalty = Math.max(0, e.loyalty - 5); }
        p.paidDays = (p.paidDays || 0) + 1;
      }
    }
  }
}
// Ausbau: 2 Stufen, 50 % Kaufpreis + Rohstoffe aus dem Ortsbestand (Kapazitaet x1,5 / x2)
export function upgradeProperty(D, W, propId) {
  const p = W.properties[propId]; if (!p || p.owner !== 'player') return { ok: false, why: 'Nicht dein Eigentum' };
  const L = W.locations[p.loc], price = PROPERTY_TYPES[p.kind].price / 2;
  if (p.level >= 2) return { ok: false, why: 'Voll ausgebaut' };
  if (W.player.cash < price) return { ok: false, why: 'Zu wenig Kupfer (' + price + ')' };
  if ((L.stocks.wood || 0) < 10 || (L.stocks.stone || 0) < 5) return { ok: false, why: 'Im Ort fehlen 10 Holz und 5 Stein' };
  W.player.cash -= price; L.stocks.wood -= 10; L.stocks.stone -= 5; W.economy.ledger.consumed += 15; p.level++; return { ok: true, level: p.level };
}
// 05/Q07: Zusage ab Ruf 0, zwei Belegen, 5 freien Reservestellen und ohne Krieg mit der Fraktion des Spielers; 7 Tage, 5 Reservierte
export function supportCheck(D, W, f) {
  const S = D.sim.politics.support_q07, F = W.factions[f];
  if ((W.player.rep[f] || 0) < S.min_faction_reputation) return 'Ruf zu gering';
  if (['crypt_location', 'plague_origin'].filter((x) => W.knowledge[x]).length < S.min_player_proof_count) return 'Zwei Belege aus „Quellen der Plage“ und „Wissen vor Gewalt“ fehlen';
  if (F.reserve < S.min_available_reserve) return 'Keine freien Leute';
  if (W.player.faction && (W.relations[W.player.faction < f ? W.player.faction + ':' + f : f + ':' + W.player.faction] || {}).war) return 'Offener Krieg mit deiner Fraktion';
  return null;
}
export function makeSupport(D, W, f) {
  const S = D.sim.politics.support_q07, c = W.contracts.find((x) => x.type === 'support' && x.faction === f && x.until > W.time);
  if (c) { c.until = W.time + S.support_contract_days * DAY; return c; }
  W.factions[f].reserve -= S.reserved_unit_size;
  const n = { id: 'support:' + f + ':' + W.time, type: 'support', faction: f, from: W.time, until: W.time + S.support_contract_days * DAY, reserved: S.reserved_unit_size }; W.contracts.push(n); return n;
}
export function contractsDay(W) { for (const c of W.contracts) if (c.type === 'support' && c.until <= W.time && c.reserved) { if (W.factions[c.faction]) W.factions[c.faction].reserve += c.reserved; c.reserved = 0; } }
export function collectProperty(D, W, propId) {
  const p = W.properties[propId];
  if (!p || p.owner !== 'player') return 0;
  const c = p.cash; W.player.cash += c; p.cash = 0;
  for (const [k, n] of Object.entries(p.stock)) W.player.inventory[k] = (W.player.inventory[k] || 0) + n;
  p.stock = {};
  return c;
}

// ------------------------------------------------------------ Kontrolle, HQ und Nachfolge (08)
// Eroberung aendert Kontrolle und Zugang, nie den Eigentumstitel. Verliert eine Fraktion ihr HQ, zieht der Sitz
// an einen eigenen, geeigneten bestehenden Ort; die historische Markierung bleibt erhalten.
export function setController(D, W, loc, faction, { reason = 'capture' } = {}) {
  const L = W.locations[loc];
  const old = L.controller;
  if (old === faction) return { ok: false };
  L.controller = faction;
  if (W.factions[old]) W.factions[old].territory = W.factions[old].territory.filter((x) => x !== loc);
  if (W.factions[faction]) W.factions[faction].territory.push(loc);
  addEvent(W, { type: 'control_change', location: loc, from: old, to: faction, reason, key: 'ctrl:' + loc + ':' + W.time, report: { to: [loc], hours: [1, 6] } });
  let moved = null;
  if (W.factions[old] && W.factions[old].hq === loc) moved = moveHq(D, W, old);
  return { ok: true, from: old, moved };
}
export function moveHq(D, W, faction) {
  const F = W.factions[faction], from = F.hq;
  const pref = ['hq', 'castle', 'market', 'village', 'gate', 'farm'];
  const cands = F.territory.filter((l) => l !== from).map((l) => D.locationById.get(l)).filter((l) => l && pref.includes(l.type))
    .sort((a, b) => pref.indexOf(a.type) - pref.indexOf(b.type) || a.id.localeCompare(b.id));
  W.locations[from].historicHq = W.locations[from].historicHq || faction;
  W.locations[from].hq = null;
  if (!cands.length) { F.hq = null; F.flags.exiled = true; addEvent(W, { type: 'hq_moved', faction, from, to: null, key: 'hq:' + faction + ':' + W.time }); return null; }
  F.hq = cands[0].id; W.locations[F.hq].hq = faction;
  addEvent(W, { type: 'hq_moved', faction, from, to: F.hq, key: 'hq:' + faction + ':' + W.time, report: { to: [from, F.hq], hours: [2, 12] } });
  return F.hq;
}
// Aktuelles Angebots-/Abgabeziel eines Auftrags: Angebotsort, ausser die Fraktion hat ihren Sitz verlegt.
export function activeOfferLocation(D, W, q) {
  const F = q.faction_id && W.factions[q.faction_id];
  const original = D.factionById.get(q.faction_id);
  if (F && original && q.offer_location === original.hq && F.hq && F.hq !== original.hq) return F.hq;
  return q.offer_location;
}
const PROTECTED_RETREAT = new Set(['Meister-Nekromant']); // explizite Endspiel-Sonderfunktion
export function leaderDeath(D, W, entityId) {
  const e = W.entities[entityId];
  if (!e) return { ok: false };
  if (PROTECTED_RETREAT.has(e.role)) { e.status = 'subdued'; e.alive = true; e.hp = 1; return { ok: true, retreated: true }; }
  e.alive = false; e.status = 'dead';
  const F = W.factions[e.faction];
  if (!F || F.leader !== entityId) return { ok: true, leader: false };
  // Nachfolger: hoechster Rang, dann Erfolge, dann stabile ID (bestehende Person der Fraktion)
  const pool = Object.values(W.entities).filter((x) => x.alive && x.faction === e.faction && x.id !== entityId && x.status !== 'captured');
  pool.sort((a, b) => b.rank - a.rank || b.successes - a.successes || a.id.localeCompare(b.id));
  let succ = pool[0];
  if (!succ) { // aus dem aggregierten Bestand eine vorhandene Offiziersrolle materialisieren
    const pid = Object.keys(W.population[F.hq] || {}).filter((p) => W.population[F.hq][p] > 0 && D.profileById.get(p).faction_id === e.faction)
      .sort((a, b) => (D.profileById.get(b).runtime_balance_tier || 0) - (D.profileById.get(a).runtime_balance_tier || 0) || a.localeCompare(b))[0];
    if (pid) { const id = 'succ:' + e.faction + ':' + W.time; const p = D.profileById.get(pid); W.population[F.hq][pid]--; W.entities[id] = { ...e, id, profile: pid, role: p.name, unique: false, alive: true, status: 'active', rank: 4, history: [], hp: p.hp, location: F.hq, home: F.hq }; succ = W.entities[id]; }
  }
  F.leader = succ ? succ.id : null;
  if (succ) { succ.rank = 5; succ.history.push({ time: W.time, what: 'Nachfolge als Oberhaupt' }); }
  addEvent(W, { type: 'leader_death', faction: e.faction, role: e.role, successorRole: succ ? succ.role : null, key: 'lead:' + entityId, report: { to: [F.hq || e.location], hours: [2, 12] } });
  return { ok: true, leader: true, successor: succ ? succ.id : null };
}
// Belagerung: Halten der Flaggenzone 60 s ohne kampffaehige Verteidiger -> Kontrollereignis
export function siegeTick(D, W, loc, attacker, defendersAlive, realSeconds) {
  const L = W.locations[loc];
  L.siege = L.siege || { by: attacker, hold: 0 };
  if (L.siege.by !== attacker) L.siege = { by: attacker, hold: 0 };
  if (defendersAlive > 0) { L.siege.hold = 0; return { captured: false }; }
  L.siege.hold += realSeconds;
  if (L.siege.hold >= D.sim.military.capture_hold_s) { L.siege = null; return Object.assign({ captured: true }, setController(D, W, loc, attacker, { reason: 'siege' })); }
  return { captured: false, hold: L.siege.hold };
}
export { learn };
