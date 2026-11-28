// Laufbahn des Spielers (02: Mitgliedschaft/Raenge), Handwerk an Stationen und Heilerdienste (07, 08).
import { addEvent, changeRep, DAY } from './world.js';
import { ST } from './quests.js';
import { advanceTime } from './sim.js';
import { startRecipe, finishRecipe } from './craft.js';

// Erfolge = abgeschlossene Auftraege der Fraktion. Aufnahmeauftrag = erster Auftrag der Kette (Fxx).
export const factionSuccesses = (D, W, fid) => D.quests.filter((q) => q.faction_id === fid && /^F/.test(q.id) && W.quests[q.id].status === ST.DONE).length;
const entryQuest = (D, fid) => D.quests.find((q) => q.faction_id === fid && /^F\d\d$/.test(q.id));
const bestSkill = (W) => Math.max(...['onehand', 'twohand', 'polearm', 'shield', 'bow', 'crossbow', 'firearm', 'magic'].map((k) => W.player.skills[k] || 0));
// Anzeige ueber vorhandene Bezeichnungen, keine neuen Fraktionsraenge
export const RANK_NAMES = ['Außenstehender', 'Anwärter', 'Reguläres Mitglied', 'Veteran', 'Offizier', 'Oberhaupt'];

export function joinRequirements(D, W, fid) {
  const F = D.factionById.get(fid), P = W.player, eq = entryQuest(D, fid);
  return [
    { ok: P.faction === 0 || P.faction == null, text: 'Keine andere formale Mitgliedschaft' },
    { ok: (P.rep[fid] || 0) >= (F.recruit_threshold ?? 15), text: 'Ruf ≥ ' + (F.recruit_threshold ?? 15) + ' (' + (P.rep[fid] || 0) + ')' },
    { ok: !eq || W.quests[eq.id].status === ST.DONE, text: 'Aufnahmeauftrag erledigt' + (eq ? ' („' + eq.title + '“)' : '') },
    { ok: fid !== 19, text: 'Diese Fraktion nimmt niemanden auf' },
  ];
}
export function joinFaction(D, W, fid) {
  const req = joinRequirements(D, W, fid);
  if (req.some((r) => !r.ok)) return { ok: false, why: req.filter((r) => !r.ok).map((r) => r.text).join('; ') };
  W.player.faction = fid; W.player.rank = 1;
  addEvent(W, { type: 'player_joined', faction: fid, key: 'join:' + fid + ':' + W.time });
  return { ok: true };
}
export function leaveFaction(D, W) {
  const fid = W.player.faction;
  if (!fid) return { ok: false };
  W.player.faction = 0; W.player.rank = 0; changeRep(W, fid, -10);
  addEvent(W, { type: 'player_left', faction: fid, key: 'leave:' + fid + ':' + W.time });
  return { ok: true };
}
// Rang 2: Ruf 25 + Faehigkeit 30; Rang 3: 40 + 60 + 3 Erfolge; Rang 4: 50 + 75 + 5 Erfolge + Stelle frei. Oberhaupt nie automatisch.
export function nextRank(D, W) {
  const P = W.player, fid = P.faction;
  if (!fid || P.rank >= 4) return null;
  const rep = P.rep[fid] || 0, sk = bestSkill(W), su = factionSuccesses(D, W, fid);
  const need = { 2: [25, 30, 0], 3: [40, 60, 3], 4: [50, 75, 5] }[P.rank + 1];
  const officers = Object.values(W.entities).filter((e) => e.alive && e.faction === fid && e.rank === 4).length;
  const req = [
    { ok: rep >= need[0], text: 'Ruf ≥ ' + need[0] + ' (' + rep + ')' },
    { ok: sk >= need[1], text: 'Kampf- oder Magiefähigkeit ≥ ' + need[1] + ' (' + sk + ')' },
    { ok: su >= need[2], text: 'Erfolge ≥ ' + need[2] + ' (' + su + ')' },
  ];
  if (P.rank + 1 === 4) req.push({ ok: officers < 6, text: 'Offiziersstelle frei' });
  return { rank: P.rank + 1, name: RANK_NAMES[P.rank + 1], req };
}
export function promote(D, W) {
  const n = nextRank(D, W);
  if (!n) return { ok: false, why: 'Kein höherer Rang erreichbar' };
  if (n.req.some((r) => !r.ok)) return { ok: false, why: n.req.filter((r) => !r.ok).map((r) => r.text).join('; ') };
  W.player.rank = n.rank;
  addEvent(W, { type: 'player_promoted', faction: W.player.faction, rank: n.rank, key: 'prom:' + W.player.faction + ':' + n.rank });
  return { ok: true, rank: n.rank };
}

// Stationen ueber vorhandene Rollen
export function stationOf(role) {
  if (/Schmied|Feldschmied|Hammermeister/.test(role)) return 'smith';
  if (/Lichtpriester|Feldscher|Ordensnovize/.test(role)) return 'healer';
  if (/Mechanik-Lehrling|Bergungsmeister|Erz-Ingenieur/.test(role)) return 'machine';
  return null;
}
export const recipesAt = (D, station) => D.raw.items.recipes.filter((r) => r.station === station);
// Arbeit am Stueck: Zeit vergeht, Ausgabe genau einmal
export function craftNow(D, W, recipeId, station, location) {
  const r = startRecipe(D, W, recipeId, station);
  if (!r.ok) return r;
  advanceTime(D, W, r.job.done - W.time, { playerLocation: location });
  return finishRecipe(D, W);
}
// Heiler: leicht 30 Kupfer / 2 h, schwer 80 Kupfer / 6 h
export function healerOffer(W) {
  const inj = W.player.injuries.filter((i) => i.until > W.time);
  if (!inj.length) return null;
  const heavy = inj.some((i) => i.kind === 'heavy');
  return { copper: heavy ? 80 : 30, hours: heavy ? 6 : 2, heavy };
}
export function healerTreat(D, W, location) {
  const o = healerOffer(W);
  if (!o) return { ok: false, why: 'Keine Verletzung' };
  if (W.player.cash < o.copper) return { ok: false, why: 'Zu wenig Kupfer (' + o.copper + ')' };
  W.player.cash -= o.copper;
  advanceTime(D, W, o.hours * 3600, { playerLocation: location });
  W.player.injuries = [];
  W.player.hp = Math.min(W.player.hpMax, W.player.hp + 40);
  return { ok: true, ...o };
}
export { DAY };
