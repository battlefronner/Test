// Weltzustand v17 (06_NPC, 01_WELTKARTE, 02_FRAKTIONEN). Reine Daten + Transaktionen, ohne Darstellung.
// Weltzustand und Spielerwissen sind strikt getrennt (09_WELTJOURNAL).
import { talent } from './herkunft.js';
import { rand, randInt } from './rng.js';

export const SCHEMA_VERSION = 17;
export const CONTENT_VERSION = 'v17.0-browser.1';
export const DAY = 86400;
export const relKey = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
export const dayOf = (t) => Math.floor(t / DAY) + 1;
export const hourOf = (t) => Math.floor((t % DAY) / 3600);
// Radius, in dem der Spieler als "an einem Ort" gilt (Greybox-Festlegung, Decision Log D-004)
export const LOCATION_RADIUS = { hq: 85, castle: 160, gate: 45, market: 70, road: 40, farm: 70, village: 90, interior: 14, entrance: 18 };
export const locRadius = (l) => LOCATION_RADIUS[l.type] ?? 60;

export function createWorld(D, seed = D.raw.initial_world.seed) {
  const IW = D.raw.initial_world;
  const start = D.locationById.get(IW.player.location);
  const W = {
    schema: SCHEMA_VERSION, content: CONTENT_VERSION, seed, rng: {},
    time: ((IW.day - 1) * 24 + IW.hour) * 3600, accum: { far: 0, eco: 0, dip: 0, career: 0, weather: 0, event: 0 },
    flags: { active_plague: IW.active_plague, main_completed: IW.main_completed, invasion_count: IW.invasion_count, workshop_disabled: false,
      main_completed_time: null, plague_budget: D.sim.world_events.max_active_plague_entities, last_horde_day: -99, unlocks: {}, applied: {} },
    player: {
      id: 'player', name: 'Reisender', pos: { x: start.x_m, y: start.y_m, z: start.z_m }, yaw: Math.PI / 2, location: start.id,
      cash: IW.player.cash, hp: IW.player.hp, hpMax: IW.player.hp, stamina: IW.player.stamina, staminaMax: IW.player.stamina,
      mana: IW.player.mana, manaMax: IW.player.mana, inventory: { ...IW.player.inventory }, questItems: {},
      weapon: IW.player.weapon, armor: IW.player.equipped_armor, shield: 'none', weaponSet2: null, loaded: false,
      level: IW.player.level, xp: IW.player.experience, learnPoints: 0, skills: { ...IW.player.skills }, practice: {}, practiceAt: {},
      spells: [], injuries: [], faction: IW.player.faction_id, rank: 0, rep: {}, fame: 0, captive: null, fp: false, protectedUntil: 0,
      successes: {}, difficulty: 'normal',
    },
    locations: {}, edges: {}, factions: {}, relations: {}, entities: {}, population: {}, events: [], eventKeys: {},
    messages: [], knowledge: {}, knownLocations: { [start.id]: true }, quests: {}, weather: { state: 'clear' },
    economy: { caravans: [], ledger: { produced: 0, consumed: 0, traded: 0 }, loans: [] }, contracts: [], properties: {}, crimes: [],
    units: {}, battles: [], spawned: {}, log: [],
  };
  for (const l of D.locations) {
    const e = D.economyByLoc.get(l.id) || {};
    W.locations[l.id] = { owner: l.initial_controller, controller: e.controller ?? l.initial_controller, access: l.access_policy,
      condition: e.initial_condition ?? l.initial_condition, safety: e.initial_safety ?? l.initial_safety, population: 0,
      stocks: { ...(e.stock || {}) }, marketCash: e.market_cash_copper || 0, marketOpen: !!e.market_open, hq: null };
  }
  for (const e of D.edges) W.edges[e.id] = { safety: e.initial_safety, condition: e.initial_condition, control: 0 };
  for (const f of D.factions) {
    W.factions[f.id] = { id: f.id, treasury: f.treasury_copper, hq: f.hq, trust: f.initial_public_trust, reserve: f.reserve_budget,
      military: f.active_military_budget, leader: null, territory: [], flags: {}, supportContracts: 0 };
    W.locations[f.hq].hq = f.id;
    W.player.rep[f.id] = 0;
  }
  for (const r of D.raw.factions.relations) W.relations[relKey(r.a, r.b)] = { score: r.score, war: r.war, treaty: r.treaty, treatyUntil: 0 };
  for (const [id, l] of Object.entries(W.locations)) if (l.controller) W.factions[l.controller] && W.factions[l.controller].territory.push(id);
  // Bevoelkerung: einzigartige Figuren als persistente Einzel-Records, Rest aggregiert
  for (const ps of IW.population_seed) {
    const p = D.profileById.get(ps.profile_id);
    if (!p || p.enabled === false || !ps.active) continue;
    if (ps.unique) {
      const id = 'uniq:' + p.id;
      if (!W.entities[id]) {
        W.entities[id] = makeEntity(D, W, id, p, ps.location, true);
        const lead = D.factionById.get(p.faction_id);
        if (lead && W.factions[p.faction_id] && !W.factions[p.faction_id].leader && /Oberhaupt|König|Graf|Präfekt|Archon-Lord|Maschinenfürst|Hoher Abt|Münzherr|Meister-Nekromant/.test(p.name + ' ' + (lead.leader || ''))) {
          if (lead.leader && lead.leader.includes(p.name.replace('Der ', ''))) W.factions[p.faction_id].leader = id;
        }
      }
    } else {
      W.population[ps.location] = W.population[ps.location] || {};
      W.population[ps.location][p.id] = (W.population[ps.location][p.id] || 0) + ps.count;
    }
    W.locations[ps.location].population += ps.count;
  }
  // Pflichtrollen der Startregion (initial_world.mandatory_scene_roles)
  for (const m of IW.mandatory_scene_roles) ensureRole(D, W, m.role, m.location, m.condition ? { requiresFlag: 'Q02_done' } : {});
  // 05 Prolog: zwei Zombies 25 m von der Kiste am Westhof als erste bekannte Bedrohung (nur bei aktiver Plage)
  const z = D.profileByRole.get('Zombie'), wf = D.locationById.get('west_farm');
  if (z && wf && W.flags.active_plague) for (let i = 0; i < 2; i++) { const id = 'prolog:zombie:' + (i + 1); W.entities[id] = makeEntity(D, W, id, z, 'west_farm', false); W.entities[id].pos = { x: wf.x_m + 10 + 24 - i * 3, y: wf.y_m + 4 + 7 + i * 4 }; W.entities[id].guard = true; }
  return W;
}

export function makeEntity(D, W, id, p, loc, unique = false) {
  const L = D.locationById.get(loc);
  const ang = rand(W, 'spawn:' + id) * Math.PI * 2, r = unique ? 4 : 6 + rand(W, 'spawn:' + id) * Math.min(30, locRadius(L) * 0.6);
  return { id, profile: p.id, role: p.name, faction: p.faction_id, unique, alive: true, status: 'active', location: loc,
    home: loc, pos: { x: L.x_m + Math.sin(ang) * r, y: L.y_m + Math.cos(ang) * r }, hp: p.hp, stamina: p.stamina, mana: p.mana,
    wounds: [], skill: p.combat_skill, weapon: p.weapon_id, armor: p.armor_id, shield: p.shield_id, cash: p.starting_cash_copper || 0,
    inventory: { ...(p.starting_inventory || {}) }, rel: 0, loyalty: 50, fame: 0, fear: 0, rival: false, consequential: 0,
    rank: unique ? 5 : 2, successes: 0, failures: 0, lastPromotion: -1e9, history: [], hostile: false, protected: false,
    named: unique, version: 1, lastSeen: W.time };
}

// Stellt sicher, dass eine bestehende Rolle an einem Ort verfuegbar ist (nie Duplikat einer einzigartigen Figur).
export function ensureRole(D, W, role, loc, extra = {}) {
  const found = Object.values(W.entities).find((e) => e.role === role && e.location === loc && e.alive);
  if (found) return found;
  const p = D.profileByRole.get(role);
  if (!p) return null;
  const uniqueId = 'uniq:' + p.id;
  if (p.unique_cap === 1 || W.entities[uniqueId]) {
    const u = W.entities[uniqueId];
    if (u) return u; // einzigartige Figur existiert bereits an ihrem Ort -> kein Duplikat
  }
  const id = 'role:' + loc + ':' + p.id;
  W.entities[id] = Object.assign(makeEntity(D, W, id, p, loc, false), extra, { mandatory: true });
  return W.entities[id];
}

// Materialisiert bis zu max Personen aus der aggregierten Bevoelkerung eines Ortes als persistente Records.
export function materialize(D, W, loc, max = 6) {
  const pop = W.population[loc];
  const out = [];
  if (!pop) return out;
  const existing = Object.values(W.entities).filter((e) => e.location === loc && e.materialized && e.alive).length;
  let budget = Math.max(0, max - existing);
  // Reihum ueber alle Profile (deterministisch), damit nahe Orte gemischt besetzt sind (D-062)
  const pids = Object.keys(pop).sort();
  let progress = true;
  while (budget > 0 && progress) {
    progress = false;
    for (const pid of pids) {
      if (budget <= 0) break;
      if (!(pop[pid] > 0)) continue;
      const p = D.profileById.get(pid);
      W.spawned[loc + ':' + pid] = (W.spawned[loc + ':' + pid] || 0) + 1;
      const id = 'ent:' + loc + ':' + pid + ':' + W.spawned[loc + ':' + pid];
      W.entities[id] = Object.assign(makeEntity(D, W, id, p, loc, false), { materialized: true });
      pop[pid]--; budget--; out.push(W.entities[id]); progress = true;
    }
  }
  return out;
}

const ZIVIL = new Set(['civilian', 'merchant', 'worker']);
/** Orte ohne eigene Einwohner (Maerkte, Tore): Zivilpersonen der naechsten bewohnten Orte sind dort unterwegs.
 *  Es sind echte Koepfe aus deren Bevoelkerung, nichts wird dazuerfunden; weite, zerstoerte oder fremde Orte liefern niemanden. */
export function besucher(D, W, loc, max, weite = 2500) {
  const L = D.locationById.get(loc), out = []; if (!L || Object.values(W.population[loc] || {}).some((n) => n > 0)) return out;
  let frei = max - Object.values(W.entities).filter((e) => e.location === loc && e.alive && !e.unique).length; if (frei <= 0) return out;
  const quellen = Object.keys(W.population).filter((id) => id !== loc && D.locationById.has(id)).map((id) => { const q = D.locationById.get(id); return { id, d: Math.hypot(q.x_m - L.x_m, q.y_m - L.y_m) }; }).filter((q) => q.d <= weite).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  const koepfe = quellen.flatMap((q) => Object.keys(W.population[q.id]).sort().filter((pid) => { const p = D.profileById.get(pid); return p && ZIVIL.has(p.ai_role) && p.body_kind !== 'construct' && !/Zombie|Skelett|Ghul|Untot|Schildträger|Belagerung|Schinder|Litanei/.test(p.name) && ((D.factionById.get(p.faction_id) || {}).id !== 19); }).map((pid) => ({ loc: q.id, pid })));
  for (let weiter = true; frei > 0 && weiter;) {
    weiter = false;
    for (const k of koepfe) {
      if (frei <= 0) break; if (!(W.population[k.loc][k.pid] > 0)) continue;
      const s = loc + ':' + k.pid; W.spawned[s] = (W.spawned[s] || 0) + 1; const id = 'gast:' + s + ':' + W.spawned[s];
      W.entities[id] = Object.assign(makeEntity(D, W, id, D.profileById.get(k.pid), loc, false), { materialized: true, home: k.loc });
      W.population[k.loc][k.pid]--; frei--; out.push(W.entities[id]); weiter = true;
    }
  }
  return out;
}

// Bewohner und Passanten: namenlose Zivilpersonen des naechsten bewohnten Ortes. Wer entsteht, wird dort abgezogen; wer unveraendert
// ausser Sicht geraet, kehrt in die Bevoelkerung zurueck (sonst wuechse der Spielstand mit jedem Haus).
const UNPASSEND = /Zombie|Skelett|Ghul|Untot|childträger|Belager|Schinder|Litanei|Ausbilder|Sturm|Verborgen/i;
function zivilQuelle(D, W, x, y, zahl, weite) {
  const orte = Object.keys(W.population).map((id) => { const q = D.locationById.get(id); return { id, d: q ? Math.hypot(q.x_m - x, q.y_m - y) : 1e9 }; }).filter((q) => q.d < weite).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  for (const o of orte) {
    const l = Object.keys(W.population[o.id]).sort().filter((pid) => { const p = D.profileById.get(pid); return W.population[o.id][pid] > 0 && p && ZIVIL.has(p.ai_role) && p.body_kind !== 'construct' && p.faction_id !== 19 && !UNPASSEND.test(p.name); });
    if (!l.length) continue; const einfach = l.filter((pid) => /^(Bürger|Bauer)/.test(D.profileById.get(pid).name)); return { ort: o.id, pid: einfach.length && zahl % 10 < 6 ? einfach[zahl % einfach.length] : l[zahl % l.length] };
  } return null;
}
function anwesend(D, W, id, zahl, x, y, weite, extra) {
  const q = zivilQuelle(D, W, x, y, zahl, weite); if (!q) return null; W.population[q.ort][q.pid]--;
  return (W.entities[id] = Object.assign(makeEntity(D, W, id, D.profileById.get(q.pid), q.ort, false), { location: null, home: q.ort, pos: { x, y } }, extra));
}
/** Lebende Bewohner eines Hauses (fest je Haus); gut jedes vierte Haus steht leer */
export function hausBewohner(D, W, h, weite = 4000) {
  const out = [], n = h.seed % 11 < 3 ? 0 : h.seed % 3 === 0 ? 2 : 1;
  for (let i = 0; i < n; i++) { const id = 'haus:' + h.id + ':' + i, e = W.entities[id] || anwesend(D, W, id, h.seed + i * 7, h.x, h.y, weite, { haus: h.id }); if (e && e.alive && e.status === 'active') out.push(e); }
  return out;
}
export function passant(D, W, x, y, weite = 3500) { W.passNr = (W.passNr || 0) + 1; return anwesend(D, W, 'pass:' + W.passNr, Math.floor(rand(W, 'pass') * 1e6), x, y, weite, { passant: true }); }
/** Unveraenderte Person zurueck in die Bevoelkerung; true = aufgeloest */
export function heimkehr(D, W, e) {
  const p = D.profileById.get(e.profile); if (!e.alive || e.status !== 'active' || e.hostile || e.met || e.rel || e.fame || e.fear || e.following || e.battle || e.hp !== p.hp || e.cash !== (p.starting_cash_copper || 0) || !W.population[e.home]) return false;
  W.population[e.home][e.profile] = (W.population[e.home][e.profile] || 0) + 1; delete W.entities[e.id]; return true;
}

// ---------------------------------------------------------------- Ereignisse & Wissen
export function addEvent(W, ev) {
  const key = ev.key || null;
  if (key && W.eventKeys[key]) return null; // persistente Ereignis-Keys deduplizieren
  const e = Object.assign({ id: 'ev' + (W.events.length + 1) + ':' + W.time, time: W.time, witnesses: [], confidence: 1 }, ev);
  if (key) W.eventKeys[key] = e.id;
  W.events.push(e);
  if (W.events.length > 2000) W.events.splice(0, W.events.length - 2000);
  return e;
}

// Spieler lernt eine Tatsache nur ueber reale Quelle (Dialog, Beobachtung, Dokument, Bote).
export function learn(W, factId, { source, text, confidence = 1, location = null } = {}) {
  const k = W.knowledge[factId];
  if (k) { k.lastSeen = W.time; if (text && text !== k.text) k.history.push({ time: W.time, text, source }); return false; }
  W.knowledge[factId] = { fact: factId, source: source || 'unbekannt', text: text || factId, confidence, learned: W.time, lastSeen: W.time, location, history: [] };
  return true;
}
export const knows = (W, factId) => !!W.knowledge[factId];

export function nearestLocation(D, x, y) {
  let best = null, bd = Infinity;
  for (const l of D.locations) {
    const d = Math.hypot(l.x_m - x, l.y_m - y);
    if (d < bd) { bd = d; best = l; }
  }
  return { loc: best, dist: bd };
}
export function locationAt(D, x, y) {
  const { loc, dist } = nearestLocation(D, x, y);
  return loc && dist <= locRadius(loc) ? loc : null;
}

export function changeRep(W, fid, delta) {
  if (!W.player.rep[fid] && W.player.rep[fid] !== 0) return;
  W.player.rep[fid] = Math.max(-100, Math.min(100, W.player.rep[fid] + delta));
}

export function addItem(W, id, qty = 1) { W.player.inventory[id] = (W.player.inventory[id] || 0) + qty; }
export function removeItem(W, id, qty = 1) {
  if ((W.player.inventory[id] || 0) < qty) return false;
  W.player.inventory[id] -= qty;
  if (W.player.inventory[id] === 0) delete W.player.inventory[id];
  return true;
}

/** Abgelegtes bleibt in der Welt liegen; Gleiches am selben Ort wird ein Haufen, hoechstens 40 Stellen */
export function hinlegen(W, id, n, pos, unten = false) {
  const L = W.boden || (W.boden = []), da = L.find((b) => b.id === id && !!b.unten === !!unten && Math.hypot(b.x - pos.x, b.y - pos.y) < 1.5);
  if (da) { da.n += n; return da; } const b = { id, n, x: pos.x, y: pos.y, unten: !!unten }; L.push(b); if (L.length > 40) L.shift(); return b;
}
export function aufheben(W, b) { const i = (W.boden || []).indexOf(b); if (i < 0) return false; W.boden.splice(i, 1); addItem(W, b.id, b.n); return true; }

export function grantXp(W, D, xp) {
  const P = W.player, C = D.combat;
  P.xp += xp;
  while (P.level < 40 && P.xp >= 150 + 50 * (P.level - 1)) {
    P.xp -= 150 + 50 * (P.level - 1);
    P.level++; P.learnPoints += 2;
    P.hpMax = Math.min(C.max_player_health, P.hpMax + 2);
    P.staminaMax = Math.min(C.max_player_stamina, P.staminaMax + 1);
    P.manaMax = Math.min(C.max_player_mana, P.manaMax + 1);
  }
}

export const praxisZiel = (P, skill) => Math.ceil((30 + P.skills[skill]) * talent(P, 'gelehrig', 0.8));
// Praxis: pro sinnvoller Aktion 1 Punkt, max. 1 je Ziel/Aktionsart pro 30 s; ab 30+Skill +1 Skill; ab 75 nur Herausforderung.
export function practice(W, skill, targetKey) {
  const P = W.player, k = skill + ':' + targetKey;
  if ((P.practiceAt[k] || -1e9) + 30 > W.time / 12) return false; // 30 reale Sekunden
  P.practiceAt[k] = W.time / 12;
  if (P.skills[skill] >= 75) return false;
  P.practice[skill] = (P.practice[skill] || 0) + 1;
  if (P.practice[skill] >= praxisZiel(P, skill)) { P.practice[skill] = 0; P.skills[skill] = Math.min(100, P.skills[skill] + 1); }
  return true;
}
export { randInt };
