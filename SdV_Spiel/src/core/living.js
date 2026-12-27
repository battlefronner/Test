// M5/M6-Kern: Oekologie (09 Flora/Fauna), Ereignisse (09 Markt/Arena/Turnier), Blut-Berserker-Ritual (04).
// Nur bestaetigte Arten aus ecology.json; keine neuen Arten, keine Pflicht-Aggro-Fauna.
import { addEvent, learn, changeRep, DAY, dayOf, hourOf } from './world.js';
import { rand, randInt } from './rng.js';
import { ST } from './quests.js';

// ------------------------------------------------------------ Oekologie (D-060)
// Je Ort mit passendem Habitat (Region oder Ortstyp) Bestand bis per_square_km_budget (Ort ~ 1 km^2 Annahme).
// Taeglich +10 % Erholung bis zur Obergrenze; Pflanzen nach regrowth_days wieder erntbar.
const habitatOf = (l) => [l.region, l.type];
export function initEcology(D, W) {
  const E = D.raw.ecology;
  W.ecology = { animals: {}, plants: {}, lastDay: dayOf(W.time) };
  for (const l of D.locations) {
    if (['interior', 'entrance'].includes(l.type) || l.region === 'city' || l.region === 'royal') continue;
    const h = habitatOf(l);
    for (const a of E.animals) if (a.habitat.some((x) => h.includes(x))) (W.ecology.animals[l.id] = W.ecology.animals[l.id] || {})[a.id] = a.per_square_km_budget;
    for (const p of E.plants) if (p.habitat.some((x) => h.includes(x))) (W.ecology.plants[l.id] = W.ecology.plants[l.id] || {})[p.id] = { ready: true, regrowAt: 0 };
  }
}
export function ecologyDay(D, W) {
  if (!W.ecology) initEcology(D, W);
  const E = D.raw.ecology, day = dayOf(W.time);
  while (W.ecology.lastDay < day) {
    W.ecology.lastDay++;
    for (const [loc, pop] of Object.entries(W.ecology.animals)) for (const id of Object.keys(pop)) {
      const a = E.animals.find((x) => x.id === id);
      pop[id] = Math.min(a.per_square_km_budget, pop[id] + Math.max(pop[id] > 0 ? 1 : 0, Math.floor(pop[id] * 0.1))); // ausgerottet bleibt ausgerottet am Ort
    }
    for (const plants of Object.values(W.ecology.plants)) for (const st of Object.values(plants)) if (!st.ready && W.time >= st.regrowAt) st.ready = true;
  }
}
export function harvest(D, W, loc, plantId) {
  const st = W.ecology && W.ecology.plants[loc] && W.ecology.plants[loc][plantId];
  const p = D.raw.ecology.plants.find((x) => x.id === plantId);
  if (!st || !p) return { ok: false, why: 'Hier wächst das nicht' };
  if (!st.ready) return { ok: false, why: 'Noch nicht nachgewachsen' };
  st.ready = false; st.regrowAt = W.time + p.regrowth_days * DAY;
  W.player.inventory[p.resource] = (W.player.inventory[p.resource] || 0) + p.harvest_qty;
  return { ok: true, item: p.resource, qty: p.harvest_qty };
}
export function hunt(D, W, loc, animalId) {
  const pop = W.ecology && W.ecology.animals[loc];
  const a = D.raw.ecology.animals.find((x) => x.id === animalId);
  if (!pop || !a || !(pop[animalId] > 0)) return { ok: false, why: 'Keine Tiere dieser Art hier' };
  pop[animalId]--;
  if (a.loot) W.player.inventory[a.loot] = (W.player.inventory[a.loot] || 0) + 1; // Igel, Biber, Frosch und Kroete geben nichts her
  return { ok: true, item: a.loot || null };
}
export const plantsAt = (D, W, loc) => Object.entries((W.ecology && W.ecology.plants[loc]) || {}).map(([id, st]) => ({ ...D.raw.ecology.plants.find((x) => x.id === id), ...st }));
export const animalsAt = (D, W, loc) => Object.entries((W.ecology && W.ecology.animals[loc]) || {}).map(([id, n]) => ({ ...D.raw.ecology.animals.find((x) => x.id === id), count: n }));

// ------------------------------------------------------------ Ereignisse (09)
// Markt: taeglich 08-17 bei safety >= 35 und >= 2 Haendlern. Arena (Aetherdom): Tag 3/6/9.. 14:00, safety >= 50.
// Turnier (Aetherdom): Tag 7/14/21.. 12:00, >= 4 Kaempfer. Absage mit Grund; Journal nur ueber Nachricht.
// Haendler = Profil mit ai_role 'merchant' oder Versorgungsrolle (Quartiermeister, Vorratsmeister, Schuldbuchfuehrer) (D-061)
const MERCHANT = /Händler|Krämer|Quartiermeister|Vorratsmeister|Schuldbuchführer|Schwarzmarkt-Träger/;
const isMerchant = (p) => p && (p.ai_role === 'merchant' || MERCHANT.test(p.name));
export function merchantsAt(D, W, loc) {
  let n = Object.values(W.entities).filter((e) => e.alive && e.location === loc && isMerchant(D.profileById.get(e.profile))).length;
  for (const [pid, c] of Object.entries(W.population[loc] || {})) if (isMerchant(D.profileById.get(pid))) n += c;
  return n;
}
function fightersAt(D, W, loc) {
  let n = 0;
  for (const [pid, c] of Object.entries(W.population[loc] || {})) { const p = D.profileById.get(pid); if (p && !['civilian', 'merchant', 'worker'].includes(p.ai_role) && !/Zombie|Skelett|Ghul/.test(p.name)) n += c; }
  return n + Object.values(W.entities).filter((e) => e.alive && e.location === loc && D.profileById.get(e.profile) && !['civilian', 'merchant'].includes(D.profileById.get(e.profile).ai_role)).length;
}
export function eventHourTick(D, W) {
  const d = dayOf(W.time), h = hourOf(W.time);
  W.eventState = W.eventState || {};
  const emit = (type, loc, ok, reason) => {
    const key = type + ':' + loc + ':' + d;
    if (W.eventState[key]) return;
    W.eventState[key] = ok ? 'held' : 'cancelled';
    addEvent(W, { type: ok ? type : 'event_cancelled', event: type, location: loc, reason, key, report: { to: [loc], hours: [0, 2] } });
  };
  if (h === 8) for (const [loc, L] of Object.entries(W.locations)) {
    if (!(D.economyByLoc.get(loc) || {}).market_open) continue;
    const m = merchantsAt(D, W, loc);
    emit('market', loc, L.safety >= 35 && m >= 2, L.safety < 35 ? 'Sicherheit zu gering (' + L.safety + ')' : 'zu wenige Händler (' + m + ')');
  }
  const ae = 'aetherdom';
  if (W.locations[ae]) {
    const L = W.locations[ae], danger = L.siege || L.safety < 50;
    if (h === 14 && d % 3 === 0) emit('arena', ae, !danger && fightersAt(D, W, ae) >= 2, danger ? 'Gefahr am Ätherdom' : 'keine Teilnehmer');
    if (h === 12 && d % 7 === 0) emit('tournament', ae, !danger && fightersAt(D, W, ae) >= 4, danger ? 'Gefahr am Ätherdom' : 'zu wenige Kämpfer');
  }
}
export const eventToday = (W, type, loc) => (W.eventState || {})[type + ':' + loc + ':' + dayOf(W.time)] || null;
// Arenaduell: freiwillig, nicht toedlich, Sieg 30-80 Kupfer, Ruf +3 bei Kontrolle des Ortes
export function arenaReward(D, W, loc) {
  const key = 'arena_win:' + loc + ':' + dayOf(W.time);
  if (W.flags.applied[key]) return 0;
  W.flags.applied[key] = true;
  const c = 30 + randInt(W, 'arena', 0, 50);
  W.player.cash += c; W.player.fame = Math.min(100, (W.player.fame || 0) + 3);
  changeRep(W, W.locations[loc].controller, 3);
  return c;
}

// ------------------------------------------------------------ Ritual Blut-Berserker (04)
export const BERSERKER_FORM = { hp: 320, stamina: 200, mana: 40, damageMult: 1.35, armor: 45, trustPenalty: -25 };
export function ritualRequirements(D, W) {
  const P = W.player, done = (q) => W.quests[q] && W.quests[q].status === ST.DONE;
  const willing = Object.values(W.entities).filter((e) => e.alive && e.faction === 9 && e.location === 'shadow' && e.rel >= 0).length
    + Object.entries(W.population.shadow || {}).reduce((s, [pid, c]) => s + (D.profileById.get(pid).faction_id === 9 ? c : 0), 0);
  return [
    { id: 'rep', ok: (P.rep[9] || 0) >= 80, text: 'Ruf bei den Nachtschatten ≥ 80 (' + (P.rep[9] || 0) + ')' },
    { id: 'access', ok: P.faction === 9 || !!W.flags.shadow_ritual_access, text: 'Mitgliedschaft oder Ritualzugang' },
    { id: 'skill', ok: Math.max(P.skills.onehand, P.skills.twohand, P.skills.magic) >= 90, text: 'Einhand, Zweihand oder Magie ≥ 90' },
    { id: 'F09_3', ok: done('F09_3'), text: 'Fraktionsauftrag F09_3 abgeschlossen' },
    { id: 'Q06', ok: ['Q06', 'Q07', 'Q08', 'Q09', 'Q10', 'Q11'].some(done), text: 'Hauptgeschichte mindestens Q06' },
    { id: 'willing', ok: willing >= 5, text: 'Mindestens 5 zustimmende Nachtschatten im Blutbecken (' + willing + ')' },
    { id: 'once', ok: !W.flags.ritual_done, text: 'Einmal pro Kampagne' },
  ];
}
export function performRitual(D, W, { confirm = false } = {}) {
  const req = ritualRequirements(D, W);
  if (req.some((r) => !r.ok)) return { ok: false, missing: req.filter((r) => !r.ok).map((r) => r.text) };
  if (!confirm) return { ok: false, needsConfirm: true };
  const P = W.player;
  W.flags.ritual_done = true;
  P.transformed = 'blood_berserker';
  P.hpMax = BERSERKER_FORM.hp; P.hp = P.hpMax; P.staminaMax = BERSERKER_FORM.stamina; P.stamina = P.staminaMax; P.manaMax = BERSERKER_FORM.mana; P.mana = Math.min(P.mana, P.manaMax);
  P.trustModifier = BERSERKER_FORM.trustPenalty;
  addEvent(W, { type: 'ritual_blood_berserker', key: 'ritual:player' });
  learn(W, 'ritual_done', { source: 'eigene Erfahrung', text: 'Im Blutbecken der Nachtschatten wurde ich verwandelt. Es gibt kein Zurück.', location: 'shadow' });
  return { ok: true };
}
export { rand };
