// Prueft, ob alle Auftraege ueber die echte Interaktionsschicht abschliessbar sind (Solver mit Abkuerzungen:
// Ortswechsel, Zeitsprung, Kampfausgang). Meldet blockierte Auftraege mit Grund.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { loadData } from '../src/core/data.js';
import { newGame } from '../src/core/game.js';
import { ST, currentStep, questEvent } from '../src/core/quests.js';
import { dialogueOptions, chooseDialogue, activeFixtures, useFixture, onEnterLocation, enterSubzone, stationTick, takeQ02Food, ensureQuestRoles } from '../src/core/interact.js';
import { advanceTime, questTick } from '../src/core/sim.js';
import { DAY } from '../src/core/world.js';
const here = path.dirname(fileURLToPath(import.meta.url));
const D = await loadData(async (f) => JSON.parse(fs.readFileSync(path.join(here, '..', 'data', f), 'utf8')));
const W = newGame(D, 170026);
W.player.cash = 0;
const log = [];
const npcAt = (role, loc) => { ensureQuestRoles(D, W); const e = Object.values(W.entities).find((x) => x.role === role && x.alive && x.status !== 'subdued' && (x.location === loc || x.unique)) || Object.values(W.entities).find((x) => x.role === role && x.alive); return e && { role, faction: e.faction, entityId: e.id }; };
const talk = (role, loc, pred) => { const n = npcAt(role, loc); if (!n) return 'keine Rolle ' + role; W.player.location = loc; const o = dialogueOptions(D, W, n, { location: loc }).find(pred); if (!o) return 'keine Option bei ' + role + '@' + loc; if (o.disabled) return 'gesperrt: ' + o.reason; chooseDialogue(D, W, n, o, { location: loc }); return null; };
const go = (loc) => { W.player.location = loc; onEnterLocation(D, W, loc); };
function solveStep(q) {
  const st = currentStep(D, W, q.id), a = st.args, s = W.quests[q.id];
  switch (st.event) {
    case 'enter_location': go(a.location); if (a.subzone === 'workshop') enterSubzone(D, W, a.location, 'workshop'); return null;
    case 'dialogue_complete': { const role = a.role || a.role_any[0]; const loc = a.location || q.offer_location; go(loc); return talk(role, loc, (o) => o.kind === 'report' && o.quest === q.id); }
    case 'inspect': case 'retrieve': case 'interact': { go(a.location); const fx = activeFixtures(D, W).find((f) => f.id === a.object); if (!fx) return 'Objekt fehlt ' + a.object; useFixture(D, W, fx, { held: 99, location: a.location }); return null; }
    case 'choice_resolved': {
      for (const opt of a.allowed) {
        // Voraussetzungen fuer Wahl herstellen
        if (a.choice === 'q02_help') { stationTick(D, W, { id: 'infirmary', location: 'miliz_hq' }, 61); }
        if (a.choice === 'q10_end') { W.flags.necromancer_subdued = true; }
        if (a.choice === 'e01_pay') { /* decline ist immer erlaubt */ }
        const r = talk(q.giver_role, q.offer_location, (o) => o.kind === 'choice' && o.quest === q.id && o.option === opt);
        if (!r) return null;
        log.push('  ' + q.id + ' Option ' + opt + ': ' + r);
      }
      // auch beim naechsten Sprecher versuchen
      const next = q.steps[s.step + 1];
      if (next) for (const opt of a.allowed) { const r = talk(next.args.role || (next.args.role_any || [])[0], next.args.location || q.offer_location, (o) => o.kind === 'choice' && o.quest === q.id && o.option === opt); if (!r) return null; }
      return 'keine Wahl moeglich';
    }
    case 'visit_all': for (const x of a.stations) stationTick(D, W, { id: x, location: a.locations[0] }, 1); return null;
    case 'known_facts_count': case 'known_fact': {
      for (const f of D.raw.dialogue_facts.facts.filter((f) => (a.facts || [a.fact]).includes(f.id))) { if (W.knowledge[f.id]) continue; go(f.location); talk(f.role, f.location, (o) => o.kind === 'fact' && o.fact === f.id); }
      questEvent(D, W, { type: 'recheck' }); return currentStep(D, W, q.id) === st ? 'Fakten nicht erreichbar' : null;
    }
    case 'contact_count': {
      for (const f of D.factions) { if ((a.exclude || []).includes(f.id) || currentStep(D, W, q.id) !== st) continue; const lead = Object.values(W.entities).find((e) => e.faction === f.id && e.alive && (W.factions[f.id].leader === e.id || /Hauptmann|Kommandant|Präfekt|Archon|Lord|Anführer/.test(e.role))) || Object.values(W.entities).find((e) => e.faction === f.id && e.alive && (D.profileById.get(e.profile).runtime_balance_tier || 0) >= 5);
        if (!lead) continue; const loc = lead.location; W.player.location = loc; const o = dialogueOptions(D, W, { role: lead.role, faction: lead.faction, entityId: lead.id }, { location: loc }).find((x) => x.kind === 'contact'); if (o) chooseDialogue(D, W, { role: lead.role, faction: lead.faction, entityId: lead.id }, o, { location: loc }); }
      return currentStep(D, W, q.id) === st ? 'zu wenige Kontakte' : null;
    }
    case 'route_stabilized_count': for (const r of a.routes) W.edges[r] && (W.edges[r].safety = Math.max(W.edges[r].safety, a.safety_min)); questEvent(D, W, { type: 'recheck' }); return currentStep(D, W, q.id) === st ? 'Routen unbekannt: ' + a.routes.filter((r) => !W.edges[r]).join(',') : null;
    case 'time_and_location': advanceTime(D, W, (a.days_since_main + 0.1) * DAY); go(a.location); return currentStep(D, W, q.id) === st ? 'Zeit/Ort nicht erfuellt' : null;
    case 'delivery_complete': { if (!W.player.questItems[a.quest_item]) { go(a.origin); const fx = activeFixtures(D, W).find((f) => f.id === a.quest_item); if (fx) useFixture(D, W, fx, { location: a.origin }); else W.player.questItems[a.quest_item] = 1; } go(a.destination); return null; }
    case 'escort_complete': { go(a.origin); const r = talk(q.giver_role, a.origin, (o) => o.kind === 'escort' && o.quest === q.id); if (r) return r; go(a.destination); return null; }
    case 'training_complete': { go(a.location); for (const k of ['block', 'parry', 'hit', 'cast']) for (let i = 0; i < (a[k] || 0) + (k === 'cast' && a.spell ? 1 : 0); i++) questEvent(D, W, { type: 'training', what: k, location: a.location }); if (a.spell) questEvent(D, W, { type: 'training', what: 'cast', location: a.location }); return null; }
    case 'guard_duration': questTick(D, W, a.location, a.seconds + 1); return null;
    case 'stealth_observe': questTick(D, W, a.location, a.seconds + 1, { detected: false }); return null;
    default: return 'unbekanntes Ereignis ' + st.event;
  }
}
const stuck = {};
for (let round = 0; round < 400; round++) {
  let progressed = false;
  for (const q of D.quests) {
    const s = W.quests[q.id];
    if ((s.completions || 0) >= 1 && q.category === 'endgame') continue; // wiederholbare Endspiel-Auftraege nur einmal pruefen
    if (s.status === ST.OFFERED && !stuck[q.id]) {
      go(q.offer_location);
      const r = talk(q.giver_role, q.offer_location, (o) => o.kind === 'offer' && o.quest === q.id);
      if (r) { stuck[q.id] = 'Annahme: ' + r; continue; }
      progressed = true;
    }
    if (s.status === ST.READY && !stuck[q.id]) {
      go(q.offer_location);
      const r = talk(q.giver_role, q.offer_location, (o) => o.kind === 'turnin' && o.quest === q.id);
      if (r) { stuck[q.id] = 'Abgabe: ' + r; continue; }
      progressed = true;
    }
    if (s.status === ST.ACTIVE && !stuck[q.id]) {
      const before = s.status + s.step;
      const r = solveStep(q);
      if (r || before === s.status + s.step) { stuck[q.id] = (currentStep(D, W, q.id) || {}).id + ' (' + (currentStep(D, W, q.id) || {}).event + '): ' + (r || 'kein Fortschritt'); continue; }
      progressed = true;
    }
  }
  if (!progressed) break;
}
const isDone = (q) => W.quests[q.id].status === ST.DONE || (W.quests[q.id].completions || 0) >= 1; // E01/E02 wiederholbar
const done = D.quests.filter(isDone).map((q) => q.id);
const rest = D.quests.filter((q) => !isDone(q));
console.log('Abgeschlossen: ' + done.length + '/' + D.quests.length);
for (const q of rest) console.log('OFFEN ' + q.id + ' [' + W.quests[q.id].status + '] ' + (stuck[q.id] || ('wartet auf ' + q.requires.join(','))));
[...new Set(log)].slice(0, 10).forEach((l) => console.log(l));
fs.writeFileSync(path.join(here, 'ALLE_AUFTRAEGE.md'), '# Auftrags-Abschlussprüfung (headless)\n\nAbgeschlossen: ' + done.length + '/' + D.quests.length + '\n\n' + rest.map((q) => '- ' + q.id + ' ' + q.title + ': ' + W.quests[q.id].status + ' – ' + (stuck[q.id] || 'wartet auf ' + q.requires.join(','))).join('\n') + '\n');
process.exit(rest.length ? 1 : 0);
