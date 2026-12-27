// Quest-Engine v17 (05_STORY). Status Locked/Offered/Active/Ready/Completed/Suspended.
// Uebergaenge idempotent ueber QuestID+StepID+EventID. Keine String-Auswertung: Wahl-Bedingungen und
// -Wirkungen sind explizite Handler (Decision Log D-010).
import { addEvent, learn, knows, changeRep, addItem, removeItem, grantXp, DAY } from './world.js';

export const ST = { LOCKED: 'Locked', OFFERED: 'Offered', ACTIVE: 'Active', READY: 'Ready', DONE: 'Completed', SUSP: 'Suspended' };

export function initQuests(D, W) {
  for (const q of D.quests) W.quests[q.id] = { status: ST.LOCKED, step: 0, data: {}, events: {}, rewarded: false, choice: null };
  refreshOffers(D, W);
  // Q01 bei Spawn automatisch aktiv (Spezifikation: "Q01 bei Spawn automatisch als Offered aktivieren", erster Schritt laeuft sofort)
  W.quests.Q01.status = ST.ACTIVE;
}

export function refreshOffers(D, W) {
  for (const q of D.quests) {
    const s = W.quests[q.id];
    if (s.status !== ST.LOCKED) continue;
    if (q.requires.every((r) => W.quests[r] && W.quests[r].status === ST.DONE)) s.status = ST.OFFERED;
  }
}

export const currentStep = (D, W, qid) => { const q = D.questById.get(qid), s = W.quests[qid]; return s && s.status === ST.ACTIVE ? q.steps[s.step] : null; };

// Annahme ueber Dialog mit Questgeberrolle am Angebotsort (oder aktuellem HQ der Fraktion)
export function acceptQuest(D, W, qid, { role, location }) {
  const q = D.questById.get(qid), s = W.quests[qid];
  if (!q || s.status !== ST.OFFERED) return false;
  if (role !== q.giver_role) return false;
  if (location !== q.offer_location && !(q.faction_id && W.factions[q.faction_id] && W.factions[q.faction_id].hq === location)) return false;
  s.status = ST.ACTIVE; s.step = 0;
  addEvent(W, { type: 'quest_accepted', quest: qid, key: 'accept:' + qid + ':' + (W.flags.invasion_count || 0) });
  journalQuest(W, q, 'Auftrag angenommen: ' + q.title);
  return true;
}

function journalQuest(W, q, text) { learn(W, 'quest:' + q.id + ':' + W.time, { source: 'Auftrag', text, confidence: 1 }); }

// Zentrale Ereignisaufnahme. ev: { type, id (eindeutig), ...args }
export function questEvent(D, W, ev) {
  let changed = false;
  for (const q of D.quests) {
    const s = W.quests[q.id];
    if (s.status !== ST.ACTIVE) continue;
    const step = q.steps[s.step];
    if (!step) continue;
    const dedupe = q.id + ':' + step.id + ':' + (ev.id || '');
    if (ev.id && s.events[dedupe]) continue;
    if (stepMatches(D, W, q, s, step, ev)) {
      if (ev.id) s.events[dedupe] = true;
      advance(D, W, q, s);
      changed = true;
    }
  }
  if (changed) refreshOffers(D, W);
  return changed;
}

function stepMatches(D, W, q, s, step, ev) {
  const a = step.args;
  const at = (loc) => !a.location || ev.location === a.location || ev.location === undefined && loc === undefined;
  switch (step.event) {
    case 'enter_location': return ev.type === 'enter_location' && ev.location === a.location && (!a.subzone || ev.subzone === a.subzone);
    case 'dialogue_complete': return ev.type === 'dialogue_complete' && ev.node === a.node && (ev.role === a.role || (a.role_any || []).includes(ev.role)) && (!a.location || ev.location === a.location);
    case 'inspect': case 'retrieve': case 'interact':
      return ev.type === step.event && ev.object === a.object && (!a.location || ev.location === a.location) && (!a.duration_s || (ev.held || 0) >= a.duration_s);
    case 'choice_resolved': {
      if (ev.type !== 'choice' || ev.choice !== a.choice || !a.allowed.includes(ev.option)) return false;
      const h = CHOICES[a.choice];
      if (h && !h.can(D, W, ev.option, s)) return false;
      if (h) h.apply(D, W, ev.option, s);
      s.choice = ev.option;
      return true;
    }
    case 'visit_all': {
      if (ev.type !== 'station' || !a.locations.includes(ev.location) || !a.stations.includes(ev.station)) return false;
      s.data.visited = s.data.visited || {};
      s.data.visited[ev.station] = true;
      return a.stations.every((x) => s.data.visited[x]);
    }
    case 'known_facts_count': return a.facts.filter((f) => knows(W, f)).length >= a.min;
    case 'known_fact': return knows(W, a.fact);
    case 'contact_count': {
      if (ev.type === 'contact' && !(a.exclude || []).includes(ev.faction)) { s.data.contacts = s.data.contacts || {}; s.data.contacts[ev.faction] = ev.support ? 'support' : 'refused'; }
      return Object.keys(s.data.contacts || {}).length >= a.min;
    }
    case 'route_stabilized_count': return a.routes.filter((r) => W.edges[r] && W.edges[r].safety >= a.safety_min).length >= a.min;
    case 'time_and_location': return ev.location === a.location && W.flags.main_completed_time !== null && (W.time - W.flags.main_completed_time) / DAY >= a.days_since_main;
    case 'delivery_complete': return ev.type === 'deliver' && ev.item === a.quest_item && ev.location === a.destination && (ev.qty || 1) >= (a.qty || 1);
    case 'escort_complete': return ev.type === 'escort_arrived' && ev.destination === a.destination && (ev.survivors || 0) >= (a.min_survivors || 1);
    case 'training_complete': {
      if (ev.type !== 'training' || ev.location !== a.location) return false;
      if (a.spell && ev.what === 'cast' && ev.spell && ev.spell !== a.spell) return false;
      s.data.tr = s.data.tr || {};
      s.data.tr[ev.what] = (s.data.tr[ev.what] || 0) + 1;
      return ['block', 'parry', 'hit', 'cast'].every((k) => !a[k] || (s.data.tr[k] || 0) >= a[k]) && (!a.spell || s.data.tr.cast >= 1);
    }
    case 'guard_duration': {
      if (ev.type !== 'tick' || ev.location !== a.location) return false;
      s.data.guard = (s.data.guard || 0) + ev.realSeconds;
      return s.data.guard >= a.seconds;
    }
    case 'stealth_observe': {
      if (ev.type === 'alarm' && ev.location === a.location) { s.data.observe = 0; return false; } // Fehler setzt nur den Fortschritt zurueck
      if (ev.type !== 'tick' || ev.location !== a.location || ev.detected) return false;
      s.data.observe = (s.data.observe || 0) + ev.realSeconds;
      return s.data.observe >= a.seconds;
    }
    default: return false;
  }
}

function advance(D, W, q, s) {
  s.step++;
  const step = q.steps[s.step - 1];
  journalQuest(W, q, step.journal);
  if (s.step >= q.steps.length) {
    // Schritte, deren letzter Schritt bereits ein Abgabedialog ist, schliessen sofort ab.
    s.status = ST.READY;
    const last = q.steps[q.steps.length - 1];
    if (last.event === 'dialogue_complete' || last.event === 'choice_resolved' || last.event === 'known_fact' || last.event === 'interact') complete(D, W, q.id);
  } else {
    // Bereits erfuellte Wissensziele sofort pruefen (Offscreen-Erfuellung nicht kuenstlich wiederholen)
    questEvent(D, W, { type: 'recheck' });
  }
}

// Atomare Belohnung, genau einmal.
export function complete(D, W, qid) {
  const q = D.questById.get(qid), s = W.quests[qid];
  if (s.status !== ST.READY) return false;
  if (s.rewarded) return false;
  const r = q.rewards || {};
  const ledgerKey = 'reward:' + qid + ':' + (q.category === 'endgame' ? (s.completions || 0) + ':' + W.flags.invasion_count : 0);
  if (W.flags.applied[ledgerKey]) return false;
  W.flags.applied[ledgerKey] = true;
  if (r.xp) grantXp(W, D, r.xp);
  if (r.copper) W.player.cash += r.copper;
  for (const [fid, d] of Object.entries(r.rep || {})) changeRep(W, Number(fid), d);
  for (const [it, n] of Object.entries(r.items || {})) addItem(W, it, n);
  for (const u of r.unlock || []) W.flags.unlocks[u] = true;
  if (Array.isArray(r.flags)) for (const f of r.flags) W.flags[f] = true;
  else for (const [f, v] of Object.entries(r.flags || {})) W.flags[f] = v;
  for (const f of r.facts || []) learn(W, f, { source: 'Auftrag ' + qid, text: (D.factById.get(f) || {}).line || f });
  if (s.data.bonusCopper) W.player.cash += s.data.bonusCopper;
  s.rewarded = true;
  s.completions = (s.completions || 0) + 1;
  s.status = ST.DONE;
  if (HANDLERS[q.completion_handler]) HANDLERS[q.completion_handler](D, W, q);
  if (qid === 'Q02') W.flags.Q02_done = true;
  addEvent(W, { type: 'quest_completed', quest: qid, key: ledgerKey });
  journalQuest(W, q, 'Abgeschlossen: ' + q.title + (q.completion_dialogue ? ' – ' + q.completion_dialogue : ''));
  refreshOffers(D, W);
  return true;
}

// ---------------------------------------------------------------- Wahl-Handler (explizit, keine String-Auswertung)
const always = () => true;
export const CHOICES = {
  q01_supply: {
    can: (D, W, o, s) => o === 'return' ? !!W.player.questItems.q01_supply_crate : o === 'report' ? !!s.data.crateInspected || knows(W, 'loc:q01_crate') : o === 'assist' ? !!W.flags.militia_recovery_arrived : false,
    apply: (D, W, o, s) => {
      if (o === 'return') { delete W.player.questItems.q01_supply_crate; W.locations.miliz_hq.stocks.food = (W.locations.miliz_hq.stocks.food || 0) + 4; changeRep(W, 17, 5); s.data.bonusCopper = 15; }
      if (o === 'report') { changeRep(W, 17, 2); W.flags.q01_recovery_dispatched = true; }
      if (o === 'assist') { changeRep(W, 17, 4); s.data.bonusCopper = 10; W.locations.miliz_hq.stocks.food = (W.locations.miliz_hq.stocks.food || 0) + 4; }
    } },
  q02_help: {
    can: (D, W, o, s) => o === 'medicine' ? (W.player.inventory.bandage || 0) >= 1 || (s.data.infirmary || 0) >= 60
      : o === 'supplies' ? (s.data.foodMoved || 0) >= 2 : o === 'watch' ? (s.data.watch || 0) >= 60 : false,
    apply: (D, W, o, s) => {
      if (o === 'medicine') { if ((s.data.infirmary || 0) < 60) removeItem(W, 'bandage', 1); W.locations.miliz_hq.stocks.bandage = (W.locations.miliz_hq.stocks.bandage || 0) + 1; }
      if (o === 'supplies') W.locations.miliz_hq.stocks.food = (W.locations.miliz_hq.stocks.food || 0) + 2;
      if (o === 'watch') W.locations.miliz_hq.safety = Math.min(100, W.locations.miliz_hq.safety + 2);
    } },
  q03_report: {
    can: (D, W) => ['q03_market_report', 'q03_prison_report', 'q03_schinder_report'].filter((f) => knows(W, f)).length >= 2,
    apply: (D, W, o) => { if (o === 'full') changeRep(W, 17, 5); if (o === 'limited') changeRep(W, 13, 3); } },
  q04_position: {
    can: (D, W) => knows(W, 'royal_position') && knows(W, 'graf_position'),
    apply: (D, W, o) => { if (o === 'royal') { changeRep(W, 1, 10); changeRep(W, 3, -5); } if (o === 'graf') { changeRep(W, 3, 10); changeRep(W, 1, -5); } if (o === 'neutral') changeRep(W, 17, 5); } },
  q06_access: { can: always, apply: (D, W, o) => { W.flags['q06_' + o] = true; } },
  q07_cooperation: {
    can: (D, W, o, s) => { const sup = W.contracts.filter((c) => c.type === 'support' && c.until > W.time).length; return o === 'coalition' ? sup >= 2 : o === 'limited' ? sup >= 1 : true; },
    apply: (D, W, o) => { W.flags.q07_path = o; } },
  q10_end: {
    can: (D, W, o) => o === 'defeat' ? !!W.flags.necromancer_subdued : o === 'deal' ? knows(W, 'plague_origin') && W.flags.workshop_disabled : o === 'coalition' ? W.contracts.filter((c) => c.type === 'support' && c.until > W.time).length >= 2 && W.flags.workshop_disabled : false,
    apply: (D, W) => { W.flags.necromancer_subdued = true; const n = Object.values(W.entities).find((e) => e.role === 'Meister-Nekromant'); if (n) n.status = 'subdued'; } },
  e01_pay: {
    can: (D, W, o) => o === 'decline' || (W.player.cash >= D.sim.world_events.paid_invasion_cost_copper && !W.flags.active_plague && W.flags.main_completed && (W.time - W.flags.main_completed_time) / DAY >= D.sim.world_events.paid_invasion_cooldown_days),
    apply: (D, W, o, s) => { if (o === 'pay') payInvasion(D, W, 'inv:' + (W.flags.invasion_count + 1)); } },
  F08_arena: { can: always, apply: (D, W, o) => { if (o === 'mediation') changeRep(W, 8, 3); else W.player.fame = Math.min(100, W.player.fame + 3); } },
};

// ---------------------------------------------------------------- Abschluss-Handler
export function endPlague(D, W) {
  W.flags.active_plague = false;
  W.flags.main_completed = true;
  W.flags.workshop_disabled = true;
  if (W.flags.main_completed_time === null) W.flags.main_completed_time = W.time;
  W.flags.plague_spawn_queue = [];
  for (const e of Object.values(W.entities)) if (e.faction === 19 && /Zombie|Skelett|Ghul|Fleischmutant|Untot/.test(e.role) && e.alive) { e.alive = false; e.status = 'defeated'; }
  for (const loc of Object.keys(W.population)) for (const pid of Object.keys(W.population[loc])) {
    const p = D.profileById.get(pid);
    if (p && p.faction_id === 19 && /Zombie|Skelett|Ghul|Fleischmutant|Untot/.test(p.name)) W.population[loc][pid] = 0;
  }
  learn(W, 'plague_ended', { source: 'eigene Beobachtung (Krypta)', text: 'Die Zombieplage ist besiegt.', confidence: 1, location: 'crypt' });
  addEvent(W, { type: 'plague_ended', key: 'plague_end:' + W.flags.invasion_count });
}

export function payInvasion(D, W, invasionId) {
  if (W.flags.applied[invasionId]) return false;
  const cost = D.sim.world_events.paid_invasion_cost_copper;
  if (W.player.cash < cost || W.flags.active_plague) return false;
  W.flags.applied[invasionId] = true;
  W.player.cash -= cost; // eine Transaktion
  W.flags.active_plague = true;
  W.flags.invasion_count += 1;
  W.flags.plague_budget = D.sim.world_events.paid_invasion_initial_budget;
  W.flags.workshop_disabled = false;
  addEvent(W, { type: 'paid_invasion', invasion: invasionId, key: invasionId });
  // E02 fuer diese Invasion anbieten
  W.quests.E02.status = 'Offered'; W.quests.E02.step = 0; W.quests.E02.rewarded = false; W.quests.E02.events = {};
  return true;
}

const HANDLERS = {
  atomic_generic_reward: () => {},
  finish_main_end_plague: (D, W) => endPlague(D, W),
  end_paid_invasion: (D, W) => { endPlague(D, W); W.quests.E01.status = 'Offered'; W.quests.E01.step = 0; W.quests.E01.events = {}; W.quests.E01.rewarded = false; },
  paid_invasion_choice_idempotent: (D, W) => {
    // E01 bleibt nach "decline" angeboten; nach Zahlung erneut verfuegbar, sobald die Invasion beendet ist.
    if (!W.flags.active_plague) { W.quests.E01.status = 'Offered'; W.quests.E01.step = 0; W.quests.E01.events = {}; W.quests.E01.rewarded = false; }
  },
};
export { HANDLERS };
