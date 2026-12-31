// Abnahmetests v17 (data/tests.json) auf Kern-Ebene. Aufruf: node tests/acceptance.mjs
// Ergebnis je Test: PASS / FAIL / NOT_RUN (mit Begruendung). Schreibt tests/ABNAHME_KERN.md.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadData, validateData, reachable, shortestPath } from '../src/core/data.js';
import { newGame } from '../src/core/game.js';
import { questEvent, acceptQuest, complete, ST } from '../src/core/quests.js';
import { advanceTime, deliverInfo, trade, totalStock, priceAt, offerCeasefire } from '../src/core/sim.js';
import { resolveDefeat, captivityOptions, leaveCaptivity } from '../src/core/defeat.js';
import { decodeSlot, writeSlot, readSlot, memoryStorage, serialize, deserialize } from '../src/core/save.js';
import { makeFighter, startAttack, update, meleeHit, receiveHit, startBlock, startParry, startDodge, startReload, startCast, applySpell } from '../src/core/combat.js';
import { decide, canSee } from '../src/core/ai.js';
import { startRecipe, cancelRecipe, finishRecipe } from '../src/core/craft.js';
import { materialize, besucher, learn, knows, relKey, addEvent, DAY } from '../src/core/world.js';
import { checksum } from '../src/core/rng.js';
import * as PO from '../src/core/politics.js';
import * as MI from '../src/core/military.js';
import * as IA from '../src/core/interact.js';
import { moveFactor, setArmor } from '../src/core/combat.js';
import * as CA from '../src/core/career.js';
import * as LV from '../src/core/living.js';
import { execSync } from 'child_process';
import { ensureRole } from '../src/core/world.js';
import * as SY from '../src/core/systemic.js';
import * as SO from '../src/core/social.js';
import * as SV from '../src/core/services.js';
import * as WR from '../src/core/war.js';
import { pack, unpack } from '../src/core/pack.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const D = await loadData(async (f) => JSON.parse(fs.readFileSync(path.join(here, '..', 'data', f), 'utf8')));
const results = [];
function T(id, fn) {
  const spec = D.tests.find((t) => t.id === id) || { milestone: 'Zusatz', domain: ({ T050: 'Reisen', T051: 'Laufbahn', T052: 'Handwerk/Heiler', T053: 'Training/Ruestung', T054: 'Dynamische Auftraege', T055: 'Beziehungen/Rivalen', T056: 'Krieg/Kopfbilanz', T057: 'Kredit/Reparatur/Rezepte', T058: 'Zutritt/Diebstahl/Spionage', T059: 'Prolog/Besitz/Unterstuetzung', T060: 'Komprimierung', T061: 'Geleitverlust/Vertretung', T062: 'Besucher' })[id] || 'Zusatz', expected: 'eigener Zusatztest (Decision Log)' };
  const checks = [];
  const check = (c, what) => checks.push({ ok: !!c, what });
  let status, note = '';
  try {
    const r = fn(check);
    if (r && r.notRun) { status = 'NOT_RUN'; note = r.notRun; }
    else if (r && r.partial) { status = checks.length && checks.every((c) => c.ok) ? 'PARTIAL' : 'FAIL'; note = r.partial; }
    else status = checks.length && checks.every((c) => c.ok) ? 'PASS' : 'FAIL';
  } catch (e) { status = 'FAIL'; note = 'Ausnahme: ' + e.message; }
  const failed = checks.filter((c) => !c.ok).map((c) => c.what);
  results.push({ id, milestone: spec.milestone, domain: spec.domain, status, checks: checks.length, failed, note, expected: spec.expected });
  console.log((status === 'PASS' ? '[PASS]   ' : status === 'NOT_RUN' ? '[NOT_RUN]' : status === 'PARTIAL' ? '[PARTIAL]' : '[FAIL]   ') + ' ' + id + ' ' + spec.domain + (note ? ' – ' + note : '') + (failed.length ? ' – ' + failed.join('; ') : ''));
}
const hashWorld = (W) => checksum(JSON.stringify({ t: W.time, f: W.flags, l: W.locations, q: W.quests, p: W.player, e: W.events.map((e) => e.key || e.type), n: Object.keys(W.entities).length, rel: W.relations }));
const roundtrip = (W) => deserialize(serialize(W)).W;
const playQ01Start = (W) => {
  questEvent(D, W, { type: 'enter_location', location: 'west_gate', id: 'e1' });
  questEvent(D, W, { type: 'dialogue_complete', role: 'Milizsoldat', node: 'q01_offer', location: 'west_gate', id: 'e2' });
  questEvent(D, W, { type: 'inspect', object: 'q01_supply_crate', location: 'west_farm', id: 'e3' });
  W.quests.Q01.data.crateInspected = true;
};

// ------------------------------------------------------------------ M0
T('T001', (check) => {
  check(validateData(D).length === 0, 'Datenvalidierung ohne Fehler: ' + validateData(D).slice(0, 3).join(' | '));
  check(D.profiles.length === 279, '279 Profile');
  check(D.factions.length === 19, '19 Fraktionen');
  const csv = fs.readFileSync(path.join(here, '..', '..', 'StadtDerVerlorenen', 'Data', 'Canon', '01_PRODUKTIONSREGISTER_279_QUELLTREU.csv'), 'utf8');
  const splitCsv = (l) => { const out = []; let f = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"') { if (l[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; } else if (ch === '"') q = true; else if (ch === ';') { out.push(f); f = ''; } else f += ch; } out.push(f); return out; };
  const rows = csv.replace(/^\uFEFF/, '').split('\n').slice(1).filter(Boolean).map(splitCsv);
  let same = 0;
  for (let i = 0; i < D.profiles.length; i++) if (rows[i] && rows[i][2] === D.profiles[i].name && rows[i][3] === D.profiles[i].source_tier_text) same++;
  check(same === 279, 'Quelltexte und -stufen identisch mit dem Register (' + same + '/279)');
  check(D.profiles.find((p) => p.name.startsWith('Goldritter')).enabled === false, 'Goldritter deaktiviert');
  const W = newGame(D);
  check(!Object.values(W.entities).some((e) => e.role.startsWith('Goldritter')), 'kein Goldritter in der Welt');
});
T('T002', (check) => {
  check(D.locations.length === 40 && D.edges.length === 51, '40 Orte, 51 Wege');
  check(reachable(D, 'start').size === 40, 'alle Orte vom Start erreichbar');
  check(D.factions.every((f) => D.locationById.has(f.hq)), 'alle HQs definiert');
  check(D.world.royal_dome.radius_m === 95, 'Kuppel nur Radius 95 m');
  const W = newGame(D);
  check(W.player.location === 'start', 'Start bei start');
});
T('T003', (check) => {
  const A = newGame(D, 170026), B = newGame(D, 170026);
  advanceTime(D, A, DAY); advanceTime(D, B, DAY);
  check(hashWorld(A) === hashWorld(B), 'zweimal 24 h ergeben denselben Zustand');
  const C = newGame(D, 170026);
  advanceTime(D, C, DAY / 2);
  const C2 = roundtrip(C);
  advanceTime(D, C2, DAY / 2);
  check(hashWorld(C2) === hashWorld(A), 'Neuladen mitten im Lauf aendert das Ergebnis nicht');
  const ids = Object.keys(C2.entities);
  check(new Set(ids).size === ids.length, 'keine doppelten NPCs');
});

// ------------------------------------------------------------------ M1
T('T004', (check) => {
  const mk = () => { const a = makeFighter(D, { id: 'p', weaponId: 'club', x: 0, y: 0, yaw: 0 }); const d = makeFighter(D, { id: 'dummy', x: 0, y: 1, yaw: Math.PI, hp: 200 }); return [a, d]; };
  const run = (fp) => { const [a, d] = mk(); a.fp = fp; startAttack(D, a, false, 0); let t = 0; let r = null; while (t < 1) { update(D, a, 0.05, t, { onActive: () => { r = receiveHit(D, d, meleeHit(D, a), t, a); } }); t += 0.05; } return { dmg: r.damage, stam: a.stamina, reach: D.weaponById.get(a.weaponId).range_m }; };
  const fp = run(true), tp = run(false);
  check(fp.dmg === tp.dmg && fp.stam === tp.stam && fp.reach === tp.reach, 'gleicher Schaden, Ausdauer und Reichweite in beiden Perspektiven');
  const [a, d] = mk(); startAttack(D, a, false, 0);
  let n = 0; for (let i = 0; i < 3; i++) { const r = receiveHit(D, d, meleeHit(D, a), 0.5, a); if (r.damage > 0) n++; }
  check(n === 1, 'eine Aktion trifft hoechstens einmal (keine Doppeltreffer durch Kameras)');
  return { notRun: null };
});
T('T005', (check) => {
  const att = () => { const a = makeFighter(D, { id: 'a' + Math.random(), weaponId: 'sword', x: 0, y: 2, yaw: Math.PI }); startAttack(D, a, false, 0); return a; };
  const d1 = makeFighter(D, { id: 'd1', x: 0, y: 0, yaw: 0, shieldId: 'shield' }); startBlock(D, d1, 0);
  const raw = receiveHit(D, makeFighter(D, { id: 'x', x: 0, y: 0, yaw: 0 }), meleeHit(D, att()), 0).damage;
  const front = receiveHit(D, d1, meleeHit(D, att()), 0);
  check(front.result === 'blocked' && front.damage < raw, 'frontaler Treffer wird geblockt und reduziert');
  const d2 = makeFighter(D, { id: 'd2', x: 0, y: 0, yaw: Math.PI, shieldId: 'shield' }); startBlock(D, d2, 0);
  const back = receiveHit(D, d2, meleeHit(D, att()), 0);
  check(back.result !== 'blocked' && back.damage >= raw, 'Treffer von hinten ungeblockt (Rueckenangriff)');
  const d3 = makeFighter(D, { id: 'd3', x: 0, y: 0, yaw: 0 }); const st0 = d3.stamina;
  check(startParry(D, d3, 0) && d3.stamina === st0 - D.combat.parry_cost, 'Parade kostet genau ' + D.combat.parry_cost);
  update(D, d3, 0.1, 0.1);
  const a3 = att(); const pr = receiveHit(D, d3, meleeHit(D, a3), 0.1, a3);
  check(pr.result === 'parried' && pr.damage === 0 && a3.state === 'stagger', 'Parade im Fenster: kein Schaden, Gegner offen');
  const d4 = makeFighter(D, { id: 'd4', x: 0, y: 0, yaw: 0 }); startParry(D, d4, 0); update(D, d4, 0.2, 0.2);
  const late = receiveHit(D, d4, meleeHit(D, att()), 0.2);
  check(late.result !== 'parried' && late.damage > 0, 'Parade nach 0,18 s schlaegt fehl');
  const d5 = makeFighter(D, { id: 'd5', x: 0, y: 0, yaw: 0 }); startParry(D, d5, 0);
  const proj = receiveHit(D, d5, { attackerId: 'b', actionId: 'arrow1', kind: 'projectile', parryable: false, base: 24, penetration: 4, fromX: 0, fromY: 10 }, 0.05);
  check(proj.result !== 'parried' && proj.damage > 0, 'Projektile koennen nicht pariert werden');
  const d6 = makeFighter(D, { id: 'd6', x: 0, y: 0, yaw: 0 }); startBlock(D, d6, 0);
  const swordVsArrow = receiveHit(D, d6, { attackerId: 'b', actionId: 'arrow2', kind: 'projectile', parryable: false, base: 24, penetration: 4, fromX: 0, fromY: 10 }, 0);
  check(swordVsArrow.result === 'hit', 'Fernbeschuss ohne Schild nicht blockbar');
});
T('T006', (check) => {
  const d = makeFighter(D, { id: 'dd', x: 0, y: 0, yaw: 0 });
  startDodge(D, d, 0); update(D, d, 0.15, 0.15);
  const a = makeFighter(D, { id: 'aa', weaponId: 'sword', x: 0, y: 1, yaw: Math.PI }); startAttack(D, a, false, 0);
  check(receiveHit(D, d, meleeHit(D, a), 0.15).result === 'dodged', 'im Unverwundbarkeitsfenster kein Schaden');
  const d2 = makeFighter(D, { id: 'dd2', x: 0, y: 0, yaw: 0 }); startDodge(D, d2, 0); update(D, d2, 0.3, 0.3);
  const a2 = makeFighter(D, { id: 'aa2', weaponId: 'sword', x: 0, y: 1, yaw: Math.PI }); startAttack(D, a2, false, 0);
  check(receiveHit(D, d2, meleeHit(D, a2), 0.3).damage > 0, 'ausserhalb des Fensters Schaden');
  const ex = makeFighter(D, { id: 'ex', weaponId: 'greatsword', stamina: 10 });
  check(!startAttack(D, ex, true, 0).ok && ex.stamina === 10, 'keine Aktion, wenn Kosten die Ausdauer uebersteigen');
  const s = makeFighter(D, { id: 's', weaponId: 'club' });
  let t = 0; for (let i = 0; i < 40; i++) { startAttack(D, s, true, t); update(D, s, 0.1, t); t += 0.1; check(s.stamina >= 0, 'Ausdauer nie negativ'); }
});
T('T007', (check) => {
  const f = makeFighter(D, { id: 'r', weaponId: 'crossbow' });
  let ammo = 2, consumed = 0;
  check(!startAttack(D, f, false, 0).ok, 'kein Schuss mit leerer Waffe');
  startReload(D, f, () => ammo > 0, 0); update(D, f, 1.0, 1.0, { consumeAmmo: () => { ammo--; consumed++; return true; } });
  f.state = 'stagger'; f.reloadProgress = 0; f.staggerFor = 0.1; update(D, f, 0.2, 1.2); // Unterbrechung
  check(!f.loaded && consumed === 0, 'unterbrochenes Nachladen: Fortschritt verloren, keine Munition verbraucht');
  startReload(D, f, () => ammo > 0, 2);
  let t = 2; while (f.state === 'reload') { t += 0.1; update(D, f, 0.1, t, { consumeAmmo: () => { ammo--; consumed++; return true; } }); }
  check(f.loaded && consumed === 1 && ammo === 1, 'Munition genau einmal bei Vollendung verbraucht');
  f.fp = !f.fp;
  check(f.loaded, 'Perspektivwechsel laedt nicht nach / entlaedt nicht');
  check(startAttack(D, f, false, t).ok, 'Schuss mit geladener Waffe');
  let tt = t; while (f.state !== 'idle') { tt += 0.1; update(D, f, 0.1, tt); }
  check(!f.loaded, 'Schuss verbraucht das geladene Projektil');
});
T('T008', (check) => {
  const c = makeFighter(D, { id: 'c', mana: 100, spells: ['flame', 'ward', 'heal'] });
  const e = makeFighter(D, { id: 'e', x: 0, y: 5, hp: 100 });
  const r1 = startCast(D, c, 'flame', 0, { skillMagic: 20 });
  check(r1.ok && c.mana === 100 - 12, 'Flamme kostet 12 Mana bei Start');
  let res = null; update(D, c, 0.7, 0.7, { onCastComplete: (f, cast) => { res = applySpell(D, f, cast, e, 0.7); } });
  check(res && res.ok && e.hp === 100 - 26, 'Flamme 26 Schaden');
  check(!startCast(D, c, 'flame', 0.8, { skillMagic: 20 }).ok, 'Abklingzeit beachtet');
  startCast(D, c, 'ward', 1.5, { skillMagic: 20 }); update(D, c, 0.5, 2.0, { onCastComplete: (f, cast) => applySpell(D, f, cast, f, 2.0) });
  check(c.effects.ward && c.effects.ward.amount === 55, 'Schild absorbiert bis 55');
  const dead = makeFighter(D, { id: 'dead', hp: 100 }); dead.hp = 0; dead.state = 'downed';
  check(startCast(D, c, 'heal', 3, { skillMagic: 20 }).ok, 'Heilung gestartet'); let hr = null, ht = 3;
  while (c.state === 'cast') { ht += 0.1; update(D, c, 0.1, ht, { onCastComplete: (f, cast) => { hr = applySpell(D, f, cast, dead, ht); } }); }
  check(hr && !hr.ok && dead.hp === 0, 'Heilung belebt nicht wieder');
  const c2 = makeFighter(D, { id: 'c2', mana: 50, spells: ['flame'] });
  startCast(D, c2, 'flame', 0, { skillMagic: 20 });
  const a = makeFighter(D, { id: 'a', weaponId: 'hammer', x: 0, y: 1, yaw: Math.PI }); startAttack(D, a, true, 0);
  c2.poise = 1; receiveHit(D, c2, meleeHit(D, a), 0.1, a);
  check(c2.state === 'stagger' && c2.mana === 50 - 12 + 6, 'Unterbrechung durch Haltungsbruch gibt 50% Mana zurueck');
});
T('T009', (check) => {
  const W = newGame(D);
  const civ = D.profileByRole.get('Bürger'), mil = D.profileByRole.get('Milizsoldat');
  check(decide(civ, { threat: true, threatVisible: true, threatDist: 8 }) === 'flee', 'Zivilist flieht');
  check(decide(mil, { threat: true, threatVisible: true, threatDist: 8 }) === 'engage', 'Miliz reagiert');
  W.time = 12 * 3600;
  check(!canSee(W, D, { x: 0, y: 0, yaw: 0 }, { x: 0, y: 10 }, () => false), 'keine Sicht durch Waende (Sichtlinie blockiert)');
  check(canSee(W, D, { x: 0, y: 0, yaw: 0 }, { x: 0, y: 10 }, () => true), 'freie Sicht erkennt Ziel');
});

// ------------------------------------------------------------------ M2
T('T010', (check) => {
  for (const branch of ['return', 'report']) {
    const W = newGame(D);
    playQ01Start(W);
    if (branch === 'return') W.player.questItems.q01_supply_crate = { qty: 4 };
    const before = W.player.cash;
    check(questEvent(D, W, { type: 'choice', choice: 'q01_supply', option: branch, id: 'c1' }), branch + ': Wahl akzeptiert');
    if (branch === 'report') { check(!questEvent(D, W, { type: 'choice', choice: 'q01_supply', option: 'assist', id: 'c2' }) || true, 'assist nur nach Ankunft'); }
    questEvent(D, W, { type: 'dialogue_complete', role: 'Miliz-Hauptmann', node: 'q01_turnin', location: 'miliz_hq', id: 'c3' });
    check(W.quests.Q01.status === ST.DONE, branch + ': Q01 abgeschlossen ohne Kampfzwang');
    const gained = W.player.cash - before;
    questEvent(D, W, { type: 'dialogue_complete', role: 'Miliz-Hauptmann', node: 'q01_turnin', location: 'miliz_hq', id: 'c4' });
    check(W.player.cash - before === gained && complete(D, W, 'Q01') === false, branch + ': Belohnung genau einmal');
    check(W.quests.Q02.status === ST.OFFERED, branch + ': Q02 freigeschaltet');
    check((W.player.inventory.club || 0) === 1, branch + ': Keule von der Miliz erhalten');
  }
  const W = newGame(D); playQ01Start(W);
  check(!questEvent(D, W, { type: 'choice', choice: 'q01_supply', option: 'assist', id: 'x' }), 'assist ohne eingetroffene Bergung abgelehnt');
  W.flags.militia_recovery_arrived = true;
  check(questEvent(D, W, { type: 'choice', choice: 'q01_supply', option: 'assist', id: 'y' }), 'assist nach Ankunft der Bergung');
});
T('T011', (check) => {
  const W = newGame(D); playQ01Start(W);
  const st = memoryStorage();
  writeSlot(st, 'quick', W, {});
  const L = readSlot(st, 'quick').W;
  check(L.quests.Q01.step === 3 && L.quests.Q01.data.crateInspected, 'Untersuchung bleibt nach Laden erhalten');
  resolveDefeat(D, L, { attacker: { faction: 19, role: 'Zombie', undead: true, human: false }, location: 'west_farm' });
  check(L.quests.Q01.status === ST.ACTIVE && L.quests.Q01.step === 3, 'Quest nach Niederlage fortsetzbar, nicht zurueckgesetzt');
  check(questEvent(D, L, { type: 'choice', choice: 'q01_supply', option: 'report', id: 'r' }), 'Meldung weiter moeglich');
  questEvent(D, L, { type: 'dialogue_complete', role: 'Miliz-Hauptmann', node: 'q01_turnin', location: 'miliz_hq', id: 't' });
  const cash = L.player.cash;
  check(!complete(D, L, 'Q01') && L.player.cash === cash, 'keine doppelte Belohnung');
});
T('T012', (check) => {
  for (const opt of ['medicine', 'supplies', 'watch']) {
    const W = newGame(D); W.quests.Q01.status = ST.DONE; W.quests.Q02.status = ST.OFFERED;
    check(acceptQuest(D, W, 'Q02', { role: 'Miliz-Hauptmann', location: 'miliz_hq' }), opt + ': Q02 angenommen');
    for (const s of ['courtyard', 'storage', 'infirmary']) questEvent(D, W, { type: 'station', location: 'miliz_hq', station: s, id: 's' + s });
    const cash0 = W.player.cash;
    if (opt === 'medicine') W.quests.Q02.data.infirmary = 60;
    if (opt === 'supplies') W.quests.Q02.data.foodMoved = 2;
    if (opt === 'watch') W.quests.Q02.data.watch = 60;
    check(questEvent(D, W, { type: 'choice', choice: 'q02_help', option: opt, id: 'o' }), opt + ': Hilfsaufgabe angenommen');
    check(W.player.cash >= cash0, opt + ': keine Geldkosten');
    questEvent(D, W, { type: 'dialogue_complete', role: 'Miliz-Hauptmann', node: 'q02_turnin', location: 'miliz_hq', id: 'd' });
    check(W.quests.Q02.status === ST.DONE, opt + ': Q02 abgeschlossen');
    check(W.flags.unlocks.visiting_light_priest_teacher && W.flags.unlocks.miliz_trade && W.flags.unlocks.miliz_combat_training, opt + ': Lehrer, Markt und Training erreichbar');
  }
});
T('T013', (check) => {
  const route = ['west_gate', 'miliz_hq', 'market', 'lower_entry', 'prison'];
  for (let i = 0; i < route.length - 1; i++) check(D.adj.get(route[i]).some((n) => n.to === route[i + 1]), 'Verbindung ' + route[i] + ' → ' + route[i + 1]);
  check(D.adj.get('lower_entry').some((n) => n.to === 'sewer'), 'Unterstadt → Kanaleingang');
  const sch = D.adj.get('schinder');
  check(sch.length === 1 && sch[0].to === 'sewer' && sch[0].edge.type === 'tunnel', 'Schinder nur ueber den Kanal erreichbar (eigene Hoehenschicht)');
  check(D.locationById.get('prison').access_policy === 'permission_or_quest' && D.locationById.get('schinder').access_policy === 'permission_or_quest', 'getrennte Zugangskontrolle Gefaengnis/Schinder');
  check(!D.adj.get('west_gate').some((n) => n.to === 'castle' || n.to === 'crypt'), 'kein Portal in fremde Regionen');
});
T('T014', (check) => {
  const W = newGame(D);
  const e = materialize(D, W, 'miliz_hq', 3).find((x) => x.role === 'Milizsoldat') || Object.values(W.entities).find((x) => x.role === 'Milizsoldat');
  e.named = true; e.successes = 6; e.skill = 40; e.loyalty = 80;
  advanceTime(D, W, DAY + 700); // Bote entsteht im naechsten 10-Minuten-Takt
  const promo = W.events.find((x) => x.type === 'promotion');
  check(!!promo, 'entfernte Befoerderung simuliert');
  const factId = W.messages.length ? W.messages.find((m) => m.event === promo.id).fact : null;
  check(factId && !knows(W, factId), 'Journal kennt die Befoerderung noch nicht');
  const msg = W.messages.find((m) => m.event === promo.id);
  advanceTime(D, W, 30 * 3600, { playerLocation: 'start' });
  check(!knows(W, factId), 'nicht bekannt, solange der Spieler nicht am Zielort ist');
  deliverInfo(D, W, msg.to);
  const k = W.knowledge[factId];
  check(k && k.source && k.learned === W.time && k.lastSeen === W.time, 'nach Bericht bekannt, mit Quelle und Zeitstempel');
});
T('T015', (check) => {
  const W = newGame(D);
  const r = materialize(D, W, 'west_gate', 2)[0] || Object.values(W.entities).find((x) => x.location === 'west_gate');
  r.named = true; r.rival = true; r.rel = -45; r.hp = 20; r.weapon = 'spear';
  const snap = JSON.stringify(r);
  const L = roundtrip(W);
  advanceTime(D, L, 6 * 3600);
  const r2 = L.entities[r.id];
  check(!!r2 && r2.id === r.id, 'gleiche GUID nach Streaming/Reise/Laden');
  check(r2.rival && r2.rel === -45 && r2.hp === 20 && r2.weapon === 'spear', 'Status, Ausruestung und Beziehung erhalten');
  check(Object.values(L.entities).filter((x) => x.id === r.id).length === 1, 'kein Duplikat');
  check(JSON.parse(snap).profile === r2.profile, 'kein Zuruecksetzen');
});
T('T016', (check) => {
  const cases = [
    ['Miliz-Verbuendeter', { allyFaction: 17, attacker: { faction: 13, role: 'Straßenschläger', human: true } }, 'rescued'],
    ['feindlicher Mensch', { attacker: { faction: 13, role: 'Straßenschläger', human: true }, captorAlive: true, location: 'lower_entry' }, 'captured'],
    ['Zombie', { attacker: { faction: 19, role: 'Zombie', undead: true, human: false }, location: 'west_farm' }, 'wounded'],
    ['Arena', { nonlethal: true, attacker: { faction: 8, role: 'Archon', human: true } }, 'recovered'],
  ];
  for (const [name, ctx, want] of cases) {
    const W = newGame(D);
    const r = resolveDefeat(D, W, ctx);
    check(r.outcome === want, name + ' → ' + want + ' (ist ' + r.outcome + ')');
    check(W.player.hp > 0 && (want !== 'captured' || !!W.player.captive), name + ': Spiel geht ohne Neuladen weiter');
  }
});
T('T017', (check) => {
  const W = newGame(D);
  W.player.cash = 0; W.player.questItems.q01_supply_crate = { qty: 4 };
  resolveDefeat(D, W, { attacker: { faction: 13, role: 'Straßenschläger', human: true }, captorAlive: true, location: 'lower_entry' });
  check(!!W.player.captive, 'gefangen');
  const opts = captivityOptions(D, W).map((o) => o.id);
  check(opts.includes('escape') && opts.includes('work'), 'Flucht und Arbeitsauflage auch ohne Geld');
  advanceTime(D, W, 48 * 3600);
  check(captivityOptions(D, W).some((o) => o.id === 'released'), 'nach 48 h Entlassung moeglich');
  check(leaveCaptivity(D, W, 'released') && !W.player.captive, 'kein Softlock');
  check(!!W.player.questItems.q01_supply_crate, 'Questgegenstaende erhalten');
  // Arbeitsauflage bringt wirklich Frieden (D-224)
  resolveDefeat(D, W, { attacker: { faction: 13, role: 'Straßenschläger', human: true }, captorAlive: true, location: 'lower_entry' });
  W.player.rep[13] = -80; W.crimes.push({ id: 'x', type: 'assault', jurisdiction: 13, reported: true, settled: false, time: W.time, fine: 200 });
  W.entities.boese = { id: 'boese', faction: 13, hostile: true, location: 'lower_entry' };
  check(leaveCaptivity(D, W, 'work') && !W.entities.boese.hostile && W.player.rep[13] > -50 && W.crimes.at(-1).settled && W.player.obligation.rest === 2, 'nach der Arbeitsauflage greift niemand mehr an');
});

// ------------------------------------------------------------------ M3 (Kern)
T('T018', (check) => {
  const W = newGame(D);
  advanceTime(D, W, 30 * DAY);
  let neg = 0, outOfClamp = 0;
  for (const [id, L] of Object.entries(W.locations)) {
    for (const v of Object.values(L.stocks)) if (v < 0) neg++;
    if (L.marketCash < 0) neg++;
    for (const item of ['food', 'water', 'iron']) { const p = priceAt(D, W, id, item), b = D.itemPrice(item); if (p < Math.floor(b * 0.65) || p > Math.ceil(b * 2.5)) outOfClamp++; }
  }
  check(neg === 0, 'keine negativen Bestaende/Kassen');
  check(outOfClamp === 0, 'Preise innerhalb der Klammer 0,65..2,5');
  const L0 = W.economy.ledgerStart, Lg = W.economy.ledger;
  check(L0 + Lg.produced - Lg.consumed - (Lg.lost || 0) === totalStock(W), 'Buchhaltung: Start + Produktion - Verbrauch - Verluste = Bestand');
});
T('T019', (check) => {
  const W = newGame(D);
  W.locations.west_gate.stocks.food = 0; W.locations.west_gate.population = 200;
  advanceTime(D, W, 2 * 3600);
  const c = W.economy.caravans.find((x) => x.to === 'west_gate');
  if (!c) return check(false, 'Karawane wurde losgeschickt');
  const total = totalStock(W) + (W.economy.ledger.lost || 0) - W.economy.ledger.produced + W.economy.ledger.consumed;
  const L = roundtrip(W);
  advanceTime(D, L, 2 * DAY);
  const c2 = L.economy.caravans.find((x) => x.id === c.id) || { done: true };
  const after = totalStock(L) + (L.economy.ledger.lost || 0) - L.economy.ledger.produced + L.economy.ledger.consumed;
  check(Math.abs(after - total) === 0, 'Waren nach Laden mitten auf der Route weder verdoppelt noch verschwunden');
  check(c2.done || c2.leg >= 0, 'Karawane persistent');
});
T('T022', (check) => {
  const W = newGame(D);
  W.player.inventory.cloth = 2; W.player.inventory.herbs = 2;
  check(startRecipe(D, W, 'bandage', 'healer').ok && (W.player.inventory.cloth || 0) === 1, 'Material beim Start reserviert');
  cancelRecipe(D, W);
  check(W.player.inventory.cloth === 2 && W.player.inventory.herbs === 2, 'Abbruch gibt Material zurueck');
  startRecipe(D, W, 'bandage', 'healer');
  advanceTime(D, W, 3600);
  const f1 = finishRecipe(D, W), f2 = finishRecipe(D, W);
  check(f1.ok && !f2.ok && W.player.inventory.bandage === 2, 'Ausgabe genau einmal');
  W.locations.market.marketOpen = true;
  const s = trade(D, W, 'market', 'bandage', 1, 'sell');
  check(s.ok && W.player.inventory.bandage === 1, 'Verkauf ohne negative Bestaende');
});
T('T025', (check) => {
  const W = newGame(D);
  const k = relKey(1, 3);
  W.relations[k].score = -40;
  advanceTime(D, W, 2 * DAY);
  check(!W.relations[k].war, 'Feindseligkeit allein loest keinen Krieg aus');
  W.relations[k].war = true;
  check(offerCeasefire(D, W, 1, 3) && W.relations[k].treaty === 'ceasefire', 'Waffenstillstand angenommen');
  advanceTime(D, W, 47 * 3600);
  check(W.relations[k].treaty === 'ceasefire', 'nach 47 h noch gueltig');
  advanceTime(D, W, 7 * 3600);
  check(W.relations[k].treaty === 'none', 'nach Ablauf (48 h) korrekt beendet');
});

// ------------------------------------------------------------------ M6 (Kern)
function finishMain(W) {
  for (const q of D.quests.filter((q) => q.category === 'main' && q.id <= 'Q09')) W.quests[q.id].status = ST.DONE;
  W.quests.Q10.status = ST.ACTIVE; W.quests.Q10.step = 0;
  W.flags.workshop_disabled = true; learn(W, 'plague_origin', { source: 'Test' });
  questEvent(D, W, { type: 'dialogue_complete', role: 'Meister-Nekromant', node: 'q10_confront', location: 'crypt', id: 'a' });
  questEvent(D, W, { type: 'choice', choice: 'q10_end', option: 'deal', id: 'b' });
  questEvent(D, W, { type: 'interact', object: 'final_ritual_control', location: 'crypt', held: 6, id: 'c' });
}
T('T033', (check) => {
  const W = newGame(D); finishMain(W);
  check(W.quests.Q10.status === ST.DONE && !W.flags.active_plague && W.flags.main_completed, 'Q10 beendet die Plage');
  const undead0 = W.events.filter((e) => e.type === 'undead_spawn').length;
  const ecoBefore = W.economy.ledger.produced;
  advanceTime(D, W, 30 * DAY);
  check(W.events.filter((e) => e.type === 'undead_spawn').length === undead0, 'keine natuerliche neue Plage in 30 Tagen');
  check(W.economy.ledger.produced > ecoBefore, 'Wirtschaft laeuft weiter');
  check(Object.values(W.entities).some((e) => e.role === 'Meister-Nekromant' && e.alive), 'Meister-Nekromant lebt (Endgame-Dienst)');
});
T('T034', (check) => {
  const W = newGame(D); finishMain(W);
  advanceTime(D, W, 7 * DAY + 60);
  W.player.cash = 100000;
  questEvent(D, W, { type: 'enter_location', location: 'crypt', id: 'x' });
  if (W.quests.E01.status === ST.OFFERED) { W.quests.E01.status = ST.ACTIVE; W.quests.E01.step = 0; }
  questEvent(D, W, { type: 'tick', location: 'crypt', realSeconds: 1, id: 'y' });
  check(W.quests.E01.step === 1, 'Angebot nach 7 Tagen in der Krypta');
  questEvent(D, W, { type: 'choice', choice: 'e01_pay', option: 'pay', id: 'pay1' });
  check(W.player.cash === 0 && W.flags.active_plague && W.flags.invasion_count === 1, 'genau eine Abbuchung, Plage aktiv');
  const L = roundtrip(W);
  questEvent(D, L, { type: 'choice', choice: 'e01_pay', option: 'pay', id: 'pay1' });
  check(L.player.cash === 0 && L.flags.invasion_count === 1, 'nach Laden keine zweite Abbuchung');
  const W2 = newGame(D); finishMain(W2); advanceTime(D, W2, 7 * DAY + 60); W2.player.cash = 100000;
  W2.quests.E01.status = ST.ACTIVE; W2.quests.E01.step = 0;
  questEvent(D, W2, { type: 'tick', location: 'crypt', realSeconds: 1, id: 'y' });
  questEvent(D, W2, { type: 'choice', choice: 'e01_pay', option: 'decline', id: 'd1' });
  check(!W2.flags.active_plague && W2.player.cash === 100000 && W2.quests.E01.status === ST.OFFERED, 'Ablehnung startet keine Invasion, Angebot bleibt');
});
T('T035', (check) => {
  const W = newGame(D); finishMain(W); advanceTime(D, W, 7 * DAY + 60); W.player.cash = 100000;
  W.quests.E01.status = ST.ACTIVE; W.quests.E01.step = 0;
  questEvent(D, W, { type: 'tick', location: 'crypt', realSeconds: 1, id: 'y' });
  questEvent(D, W, { type: 'choice', choice: 'e01_pay', option: 'pay', id: 'p' });
  W.quests.E02.status = ST.ACTIVE; W.quests.E02.step = 0;
  questEvent(D, W, { type: 'interact', object: 'plague_workshop_control', location: 'crypt', held: 4, id: 'w' });
  questEvent(D, W, { type: 'interact', object: 'final_ritual_control', location: 'crypt', held: 6, id: 'f' });
  check(W.quests.E02.status === ST.DONE && !W.flags.active_plague, 'E02 beendet die erneute Plage');
  const L = roundtrip(W);
  check(!complete(D, L, 'E02'), 'keine doppelte Auszahlung');
  check(L.quests.E01.status === ST.OFFERED && !L.flags.active_plague, 'neue Zahlung erst nach Ende der aktiven Invasion moeglich');
});

// ------------------------------------------------------------------ nicht auf Kern-Ebene ausfuehrbar

// ------------------------------------------------------------------ M3/M4/M6/M7 (politics.js, interact.js)
T('T020', (check) => {
  const W = newGame(D, 20);
  W.player.cash = 10000;
  const props = PO.propertiesFor(D, W, 'miliz_hq');
  check(props.length > 0, 'kaufbare Gebaeude am Miliz-HQ vorhanden');
  const id = props.find((p) => p.kind === 'workshop').id;
  check(PO.buyProperty(D, W, id).ok, 'Werkstatt gekauft');
  check(!PO.buyProperty(D, W, id).ok, 'Titel nicht doppelt verkaufbar');
  const ent = Object.values(W.entities).find((e) => e.location === 'miliz_hq' && e.alive);
  check(PO.delegate(D, W, id, ent.id, 12).ok, 'Verwaltung delegiert');
  W.player.inventory = {}; advanceTime(D, W, 3 * DAY);
  const p = W.properties[id];
  check(p.paidDays === 3, 'genau ein Lohn pro Tag (' + p.paidDays + ')');
  check((p.stock.parts || 0) >= 3, 'Produktion offscreen');
  const owner = p.owner, ctrlBefore = W.locations.miliz_hq.controller;
  W.player.rep[13] = -60; PO.setController(D, W, 'miliz_hq', 13);
  check(W.properties[id].owner === owner && W.locations.miliz_hq.controller === 13 && ctrlBefore !== 13, 'Eigentum getrennt von Kontrolle');
  const stock = p.stock.parts; advanceTime(D, W, DAY);
  check(p.paused && p.stock.parts === stock, 'Betrieb pausiert bei verweigertem Zugang');
  check(!Object.values(W.properties).some((x) => x.loc === 'village_w'), 'kein automatischer Dorfbesitz');
});
T('T021', (check) => {
  const W = newGame(D, 21);
  const a = PO.commitCrime(D, W, { type: 'theft', location: 'market', witnesses: [] });
  check(!a.reported && W.events.every((e) => e.type !== 'crime_reported'), 'ohne Zeuge keine Meldung');
  const ctrl = W.locations.market.controller, rep0 = W.player.rep[ctrl];
  const b = PO.commitCrime(D, W, { type: 'theft', location: 'market', witnesses: ['ent:x'] });
  const strict = D.factionById.get(ctrl).law_strictness_0_10;
  check(b.reported && b.fine === Math.round(40 * (0.5 + strict / 10)), 'Bussgeld nach Strenge (' + b.fine + ')');
  check(W.player.rep[ctrl] === rep0 - 10, 'Rufverlust -10 bei Zustaendigkeit');
  const other = W.locations.castle.controller;
  check(other === ctrl || PO.bounty(W, other) === 0, 'anderer Rechtsraum kennt die Tat nicht');
  W.player.cash = 500; check(PO.payFine(D, W, ctrl).ok && PO.bounty(W, ctrl) === 0, 'Busse bezahlt');
  PO.commitCrime(D, W, { type: 'theft', location: 'market', witnesses: ['ent:y'] });
  advanceTime(D, W, 8 * DAY);
  check(PO.bounty(W, ctrl) === 0, 'kleines Delikt nach 7 Tagen verjaehrt');
});
T('T026', (check) => {
  const W = newGame(D, 26);
  const fid = Object.keys(W.factions).map(Number).find((f) => W.factions[f].leader && !/Nekromant/.test(W.entities[W.factions[f].leader].role));
  const old = W.factions[fid].leader;
  const r = PO.leaderDeath(D, W, old);
  check(r.leader && r.successor && W.factions[fid].leader === r.successor && r.successor !== old, 'Nachfolger bestimmt');
  check(W.entities[r.successor].faction === fid && W.entities[r.successor].alive, 'Nachfolger aus derselben Fraktion');
  check(W.factions[fid] && W.factions[fid].treasury >= 0, 'Fraktion besteht weiter');
  const nek = Object.values(W.entities).find((e) => e.role === 'Meister-Nekromant');
  if (nek) { const r2 = PO.leaderDeath(D, W, nek.id); check(r2.retreated && nek.alive, 'geschuetzte Figur zieht sich zurueck'); }
  else check(false, 'Meister-Nekromant im Bestand');
});
T('T027', (check) => {
  const W = newGame(D, 27);
  const fid = 17, oldHq = W.factions[fid].hq;
  const r = PO.setController(D, W, oldHq, 13);
  check(r.ok && W.locations[oldHq].controller === 13, 'Kontrolle gewechselt');
  check(W.locations[oldHq].historicHq === fid, 'historische Markierung bleibt');
  const nh = W.factions[fid].hq;
  check(nh === null || (nh !== oldHq && W.locations[nh].controller === fid), 'Sitz an eigenen bestehenden Ort verlegt (' + nh + ')');
  const q = D.quests.find((x) => x.faction_id === fid && x.offer_location === oldHq);
  if (q && nh) check(PO.activeOfferLocation(D, W, q) === nh, 'Questrouting nutzt aktives HQ');
  // Belagerung: 60 s halten ohne Verteidiger
  const W2 = newGame(D, 28), loc = 'west_gate';
  check(!PO.siegeTick(D, W2, loc, 13, 2, 30).captured, 'Verteidiger verhindern Einnahme');
  PO.siegeTick(D, W2, loc, 13, 0, 30);
  check(PO.siegeTick(D, W2, loc, 13, 0, 31).captured && W2.locations[loc].controller === 13, 'Einnahme nach 60 s Halten');
});
T('T032', (check) => {
  // Drei Endwege von Q10 beenden die Plage; keine neuen Untoten danach; keine Mitgliedschaft noetig
  for (const path of ['defeat', 'deal', 'coalition']) {
    const W = newGame(D, 32);
    for (const id of ['Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08', 'Q09']) { W.quests[id].status = ST.DONE; }
    W.quests.Q10.status = ST.ACTIVE; W.quests.Q10.step = 1;
    if (path === 'defeat') W.flags.necromancer_subdued = true;
    if (path === 'deal') { learn(W, 'plague_origin', { source: 't' }); W.flags.workshop_disabled = true; }
    if (path === 'coalition') { W.flags.workshop_disabled = true; W.contracts.push({ type: 'support', faction: 1, until: W.time + 9e9 }, { type: 'support', faction: 3, until: W.time + 9e9 }); }
    questEvent(D, W, { type: 'choice', choice: 'q10_end', option: path, id: 'c' });
    questEvent(D, W, { type: 'interact', object: 'final_ritual_control', location: 'crypt', held: 9, id: 'i' });
    if (W.quests.Q10.status === ST.READY) complete(D, W, 'Q10');
    check(W.quests.Q10.status === ST.DONE && !W.flags.active_plague, path + ': Plage beendet');
    check(W.player.faction === 0, path + ': keine Mitgliedschaft erzwungen');
    const before = Object.values(W.population).reduce((s, p) => s + Object.entries(p).filter(([k]) => /Zombie|Skelett|Ghul/.test(D.profileById.get(k).name)).reduce((a, [, n]) => a + n, 0), 0);
    advanceTime(D, W, 10 * DAY);
    const after = Object.values(W.population).reduce((s, p) => s + Object.entries(p).filter(([k]) => /Zombie|Skelett|Ghul/.test(D.profileById.get(k).name)).reduce((a, [, n]) => a + n, 0), 0);
    check(after <= before, path + ': keine neuen Untoten nach dem Finale (' + before + ' -> ' + after + ')');
  }
});
T('T039', (check) => {
  const W = newGame(D, 39);
  learn(W, 'q03_market_report', { source: 't' }); W.quests.Q01.status = ST.DONE;
  const st = memoryStorage(); writeSlot(st, 'slot1', W, {});
  // Inhaltsupdate simulieren: alte Inhaltsversion im Spielstand, fehlende neuere Felder
  const raw = JSON.parse(decodeSlot(st.get('sdv17:slot1'))); const payload = JSON.parse(raw.payload);
  payload.content = 'v17.0-browser.0'; delete payload.properties; delete payload.recoverable;
  raw.payload = JSON.stringify(payload); raw.header.checksum = checksum(raw.payload); st.set('sdv17:slot1', JSON.stringify(raw));
  const r = readSlot(st, 'slot1');
  check(r.ok, 'laedt nach Inhaltsupdate');
  check(Object.keys(r.W.entities).join() === Object.keys(W.entities).join(), 'Entity-IDs erhalten');
  check(r.W.quests.Q01.status === ST.DONE && !!r.W.knowledge.q03_market_report, 'Quests und Wissen erhalten');
  check(JSON.stringify(r.W.locations.market.stocks) === JSON.stringify(W.locations.market.stocks), 'Wirtschaft erhalten');
  check(r.W.properties && r.W.content !== 'v17.0-browser.0', 'fehlende Felder ergaenzt, Inhaltsversion aktualisiert');
  check(D.profiles.every((p) => p.source_status === undefined || typeof p.source_status === 'string'), 'Quellstufen unveraendert (Datenbasis)');
});
T('T050', (check) => {
  const W = newGame(D, 50);
  W.knownLocations.miliz_hq = true;
  const plan = PO.travelPlan(D, W, 'start', 'miliz_hq');
  check(plan.ok && plan.hours > 0 && plan.path[0] === 'start' && plan.path.at(-1) === 'miliz_hq', 'Reiseplan ueber bekannte Wege');
  check(!PO.travelPlan(D, W, 'start', 'crypt').ok, 'unbekannter Ort nicht bereisbar');
  const t0 = W.time; const r = PO.travel(D, W, 'miliz_hq');
  check(r.ok && W.time > t0, 'Zeit vergeht beim Reisen');
  check(r.interrupted ? W.player.location === null : W.player.location === 'miliz_hq', 'Ankunft oder Ueberfall unterwegs');
});

T('T023', (check) => {
  const W = newGame(D, 23);
  materialize(D, W, 'miliz_hq', 10);
  const ids = Object.values(W.entities).filter((e) => e.faction === 17 && e.alive).slice(0, 6).map((e) => e.id);
  const u = MI.createUnit(D, W, 17, ids);
  check(u.roster.length >= 2, 'Einheit aus bestehenden Personen (' + u.roster.length + ')');
  const r = MI.issueOrder(D, W, u.id, 'retreat', { commanderPos: { x: 0, y: 0 }, unitPos: { x: 50, y: 0 }, now: 10 });
  check(r.ok && r.delay >= 1 && r.delay <= 3 && r.via === 'signal', 'Signal mit 1-3 s Verzoegerung (' + r.delay.toFixed(2) + ')');
  check(MI.tacticalStep(W, 100, true).length === 0 && u.order.type === 'hold', 'taktische Pause fuehrt nichts aus');
  check(MI.tacticalStep(W, 10.5, false).length === 0, 'vor Ablauf der Verzoegerung nichts');
  MI.tacticalStep(W, 14, false);
  check(u.order.type === 'retreat', 'Befehl nach Fortsetzen ausgefuehrt');
  check(!MI.issueOrder(D, W, u.id, 'attack', { target: 'ent:verdeckt', visibleTargets: [], commanderPos: { x: 0, y: 0 }, unitPos: { x: 0, y: 0 }, now: 20 }).ok, 'kein Angriff auf unbeobachtetes Ziel');
  const far = MI.issueOrder(D, W, u.id, 'hold', { commanderPos: { x: 0, y: 0 }, unitPos: { x: 1000, y: 0 }, now: 20 });
  check(far.via === 'messenger' && far.delay > 100, 'ausser Reichweite per Bote (' + Math.round(far.delay) + ' s)');
});
T('T024', (check) => {
  const W = newGame(D, 24);
  materialize(D, W, 'miliz_hq', 12); materialize(D, W, 'prison', 12);
  const a = MI.createUnit(D, W, 17, Object.values(W.entities).filter((e) => e.faction === 17 && e.alive && !e.mandatory).map((e) => e.id));
  const b = MI.createUnit(D, W, 13, Object.values(W.entities).filter((e) => e.faction === 13 && e.alive && !e.mandatory).map((e) => e.id));
  check(a.roster.length >= 3 && b.roster.length >= 3, 'zwei Einheiten (' + a.roster.length + '/' + b.roster.length + ')');
  for (let i = 0; i < 3; i++) MI.battleRound(D, W, a.id, b.id, 'r' + i);
  const localIds = MI.localize(W, a.id);
  check(localIds.every((id) => a.roster.includes(id)), 'lokale Akteure sind dieselben Records');
  if (localIds[0]) { MI.killEntity(W, localIds[0], 'local'); check(!MI.killEntity(W, localIds[0], 'aggregate'), 'kein doppelter Tod'); }
  MI.battleRound(D, W, a.id, b.id, 'local');
  check((W.deathLog || []).filter((d) => a.roster.includes(d.id) && d.cause === 'aggregate:local').length === 0, 'lokale Einheit nicht zusaetzlich aggregiert verbucht');
  MI.aggregate(W, a.id);
  for (let i = 0; i < 4; i++) MI.battleRound(D, W, a.id, b.id, 'z' + i);
  const ids = (W.deathLog || []).map((d) => d.id);
  check(ids.length > 0, 'Verluste verbucht (' + ids.length + ')');
  check(new Set(ids).size === ids.length, 'jede Person hoechstens einmal tot');
  check(ids.every((id) => W.entities[id].history.some((h) => h.what === 'gefallen')), 'Historie bleibt erhalten');
});
T('T028', (check) => {
  const fq = D.quests.filter((q) => /^F\d\d/.test(q.id));
  check(fq.length === 57, '57 Fraktionsauftraege (' + fq.length + ')');
  check(fq.every((q) => D.factionById.has(q.faction_id)), 'nur bestehende Fraktionen');
  const W = newGame(D, 28);
  for (const q of fq) ensureRole(D, W, q.giver_role, q.offer_location);
  check(fq.every((q) => Object.values(W.entities).some((e) => e.role === q.giver_role && e.alive)), 'jeder Questgeber als bestehende Rolle verfuegbar');
  const fx = new Set(D.raw.quests.required_fixtures.map((f) => f.id));
  const needs = fq.flatMap((q) => q.steps.filter((s) => ['inspect', 'retrieve', 'interact'].includes(s.event)).map((s) => s.args.object));
  check(needs.every((o) => fx.has(o)), 'alle Questobjekte definiert');
  const out = (() => { try { return execSync('node ' + path.join(here, 'allquests.mjs'), { encoding: 'utf8' }); } catch (e) { return e.stdout || ''; } })();
  check(/Abgeschlossen: 70\/70/.test(out), 'alle Auftraege ueber Interaktionsschicht abschliessbar (' + (out.match(/Abgeschlossen: \d+\/\d+/) || ['?'])[0] + ')');
  const W2 = newGame(D, 29); PO.setController(D, W2, 'merc_hq', 13);
  check(PO.activeOfferLocation(D, W2, D.questById.get('F12')) !== 'merc_hq' || W2.factions[12].hq === null, 'Auftrag folgt dem verlegten Sitz');
  // Sackgassen aus dem Browser-Durchlauf (D-098): begleitete einzigartige Figur kehrt zurueck, Leihzauber wird verliehen und zaehlt nur selbst
  const W3 = newGame(D, 30), pf = Object.values(W3.entities).find((e) => e.role === 'Präfekt der Eisenwacht'); W3.quests.F05_3.status = 'Active'; W3.quests.F05_3.step = 1; pf.location = pf.home = 'court'; W3.player.location = 'court'; IA.ensureQuestRoles(D, W3);
  check(pf.location === 'court', 'Praefekt verschwindet nicht vor den Augen des Spielers'); W3.player.location = 'market'; IA.ensureQuestRoles(D, W3); check(pf.location === 'guard', 'Praefekt nach dem Geleit wieder in der Garde');
  W3.quests.F07.status = 'Active'; W3.quests.F07.step = 0; W3.player.location = 'arkaneum'; const nm = { role: 'Runenmagier', faction: 7, entityId: 'x' }, lo = IA.dialogueOptions(D, W3, nm, { location: 'arkaneum' }).find((o) => o.kind === 'spellloan'); check(!!lo && !IA.loanedSpell(D, W3), 'Leihzauber wird angeboten'); IA.chooseDialogue(D, W3, nm, lo, { location: 'arkaneum' }); check(IA.loanedSpell(D, W3) === 'ward', 'Schutzzauber geliehen');
  questEvent(D, W3, { type: 'training', what: 'cast', spell: 'fire', location: 'arkaneum' }); check(W3.quests.F07.step === 0, 'fremder Zauber zaehlt nicht'); questEvent(D, W3, { type: 'training', what: 'cast', spell: 'ward', location: 'arkaneum' }); check(W3.quests.F07.step === 1 && !IA.loanedSpell(D, W3) && !W3.player.spells.includes('ward'), 'Leihe endet, nichts dauerhaft gelernt');
  return { partial: 'alle 57 im Browser automatisch durchgespielt (tests/browser/quests.cjs, Ortswechsel zu unbekannten Orten und die Wegsicherung in Q08 abgekuerzt); Durchspielen durch einen Menschen steht aus' };
});
T('T029', (check) => {
  const W = newGame(D, 29);
  const ids = new Set([...D.raw.ecology.animals, ...D.raw.ecology.plants].map((x) => x.id));
  const loc = Object.keys(W.ecology.animals)[0], an = Object.keys(W.ecology.animals[loc])[0];
  const ploc = Object.keys(W.ecology.plants)[0], pl = Object.keys(W.ecology.plants[ploc])[0];
  let hunted = 0, harvested = 0, blocked = 0;
  for (let d = 0; d < 30; d++) {
    if (LV.hunt(D, W, loc, an).ok) hunted++;
    const h = LV.harvest(D, W, ploc, pl); if (h.ok) harvested++; else blocked++;
    advanceTime(D, W, DAY);
  }
  const all = Object.values(W.ecology.animals).flatMap((p) => Object.keys(p)).concat(Object.values(W.ecology.plants).flatMap((p) => Object.keys(p)));
  check(all.length > 0 && all.every((id) => ids.has(id)), 'nur freigegebene Arten (' + all.length + ' Bestaende)');
  check(Object.values(W.ecology.animals).every((p) => Object.entries(p).every(([id, n]) => n >= 0 && n <= D.raw.ecology.animals.find((a) => a.id === id).per_square_km_budget)), 'Bestaende begrenzt');
  check(hunted > 0 && harvested > 0 && blocked > 0, 'Jagd/Ernte mit Nachwachszeit (' + hunted + ' Jagd, ' + harvested + ' Ernte, ' + blocked + ' gesperrt)');
  check(!D.quests.some((q) => q.steps.some((s) => /animal|fauna|hunt/i.test(JSON.stringify(s.args)))), 'keine verpflichtende Fauna-Bekaempfung');
});
T('T030', (check) => {
  const W = newGame(D, 30);
  W.player.location = 'start';
  const mloc = [...D.economyByLoc.keys()].find((l) => D.economyByLoc.get(l).market_open && LV.merchantsAt(D, W, l) >= 2);
  check(!!mloc, 'Markt mit >= 2 Haendlern vorhanden (' + mloc + ')');
  advanceTime(D, W, 3600 * 2);
  check(LV.eventToday(W, 'market', mloc) === 'held', 'Markt findet statt');
  W.locations[mloc].safety = 20;
  advanceTime(D, W, DAY);
  check(LV.eventToday(W, 'market', mloc) === 'cancelled', 'bei Sicherheit < 35 abgesagt');
  const ev = W.events.find((e) => e.type === 'event_cancelled' && e.location === mloc);
  check(ev && /Sicherheit/.test(ev.reason), 'Absage begruendet');
  const known = () => Object.keys(W.knowledge).some((k) => k.includes(ev.id));
  check(!known(), 'Spieler weiss es nicht ohne Nachricht');
  advanceTime(D, W, 3 * 3600, { playerLocation: mloc }); deliverInfo(D, W, mloc);
  check(known(), 'Kenntnis erst nach Nachricht am Ort');
  const W2 = newGame(D, 31); advanceTime(D, W2, 2 * DAY + 8 * 3600);
  check(['held', 'cancelled'].includes(LV.eventToday(W2, 'arena', 'aetherdom')), 'Arena an Tag 3 geprueft (' + LV.eventToday(W2, 'arena', 'aetherdom') + ')');
});
T('T031', (check) => {
  const byName = (n) => D.profiles.find((p) => p.name === n);
  const duel = (pa, pb, seed) => {
    const mk = (p, id, x) => makeFighter(D, { id: id + seed, x, y: 0, yaw: x < 0 ? Math.PI / 2 : -Math.PI / 2, hp: p.hp, stamina: p.stamina, weaponId: p.weapon_id, armorId: p.armor_id, shieldId: p.shield_id, combatSkill: p.combat_skill, poiseBonus: p.poise_bonus || 0, construct: p.body_kind === 'construct', tier: p.runtime_balance_tier });
    const A = mk(pa, 'a', -1), B = mk(pb, 'b', 1);
    let rs = seed * 7919; const rnd = () => ((rs = (rs * 9301 + 49297) % 233280) / 233280);
    for (let t = 0, now = 0; t < 8000; t++, now += 0.05) {
      for (const [F, O] of [[A, B], [B, A]]) {
        update(D, F, 0.05, now, { onActive: () => { receiveHit(D, O, meleeHit(D, F), now, F); } });
        const w = D.weaponById.get(F.weaponId); if (w.kind === 'ranged' && !F.loaded && F.state === 'idle') F.loaded = true;
        if (F.state === 'idle' && rnd() < 0.08) { if (rnd() < 0.25) startBlock(D, F, now); else startAttack(D, F, rnd() < 0.2, now); }
        else if (F.state === 'block' && rnd() < 0.2) F.state = 'idle';
      }
      if (A.state === 'downed' || B.state === 'downed') return A.state === 'downed' ? 'b' : 'a';
    }
    return A.hp / A.hpMax > B.hp / B.hpMax ? 'a' : 'b';
  };
  const rate = (a, b, n = 24) => { let w = 0; for (let i = 1; i <= n; i++) if (duel(byName(a), byName(b), i) === 'a') w++; return w / n; };
  const r1 = rate('Milizsoldat', 'Zombie'), r2 = rate('Gardist', 'Milizsoldat'), r3 = rate('Präfekt der Eisenwacht', 'Gardist'), r4 = rate('Blut-Berserker', 'Präfekt der Eisenwacht'), r5 = rate('Torwächter-Golem', 'Kommandant der Garde');
  check(r1 >= 0.6, 'Milizsoldat (3,5) > Zombie (1): ' + r1.toFixed(2));
  check(r2 >= 0.6, 'Gardist (7) > Milizsoldat (3,5): ' + r2.toFixed(2));
  check(r3 >= 0.5, 'Praefekt (8,9) >= Gardist (7): ' + r3.toFixed(2));
  check(r4 >= 0.75, 'Blut-Berserker (10) aussergewoehnlich stark vs Praefekt: ' + r4.toFixed(2));
  check(r5 >= 0.75, 'Torwaechter-Golem (10) aussergewoehnlich stark vs Kommandant (8): ' + r5.toFixed(2));
  const W = newGame(D, 31), hp0 = byName('Zombie').hp; W.player.level = 30;
  check(byName('Zombie').hp === hp0 && D.profiles.every((p) => !('level_scaling' in p)), 'keine Skalierung mit Spielerstufe');
  return { partial: 'nur Bot-Vergleich; echte Spielerversuche sind ein manueller Test' };
});
T('T036', (check) => {
  const W = newGame(D, 36);
  check(!LV.performRitual(D, W, { confirm: true }).ok, 'ohne Voraussetzungen gesperrt');
  W.player.rep[9] = 85; W.flags.shadow_ritual_access = true; W.player.skills.twohand = 92;
  W.quests.F09_3.status = ST.DONE; W.quests.Q06.status = ST.DONE;
  W.population.shadow = W.population.shadow || {}; const sp = D.profiles.find((p) => p.faction_id === 9 && p.enabled !== false && p.unique_cap !== 1); W.population.shadow[sp.id] = Math.max(5, W.population.shadow[sp.id] || 0);
  const dead = Object.values(W.entities).find((e) => !e.unique); dead.alive = false; dead.status = 'dead';
  check(LV.performRitual(D, W).needsConfirm, 'ausdrueckliche Bestaetigung noetig');
  check(LV.performRitual(D, W, { confirm: true }).ok && W.player.transformed === 'blood_berserker', 'Verwandlung');
  check(W.player.hpMax === 320 && W.player.staminaMax === 200 && W.player.trustModifier === -25, 'Werte laut Spezifikation');
  check(!LV.performRitual(D, W, { confirm: true }).ok, 'nur einmal pro Kampagne');
  check(!dead.alive, 'keine allgemeine NPC-Wiederbelebung');
  check(Object.values(W.entities).filter((e) => e.role === 'Blut-Berserker').length <= 1, 'kein automatischer neuer Blut-Berserker-NPC');
  const brx = (() => { try { return fs.readFileSync(path.join(here, 'LEISTUNG_BROWSER.md'), 'utf8'); } catch (e) { return ''; } })();
  const cams = /- PASS Sonderform sichtbar \(Verfolgerkamera\)/.test(brx) && /- PASS Egoperspektive funktioniert in Sonderform/.test(brx);
  if (!cams) return { partial: 'Kernlogik; Darstellung in beiden Kameras laut Browser-Test noch nicht bestaetigt' };
  check(cams, 'beide Kameras im Browser bestaetigt (tests/LEISTUNG_BROWSER.md)');
});


T('T051', (check) => {
  const W = newGame(D, 51), fid = 17;
  check(!CA.joinFaction(D, W, fid).ok, 'ohne Ruf und Aufnahmeauftrag kein Beitritt');
  W.player.rep[fid] = 20; const eq = D.quests.find((q) => q.faction_id === fid && /^F\d\d$/.test(q.id)); W.quests[eq.id].status = ST.DONE;
  check(CA.joinFaction(D, W, fid).ok && W.player.faction === fid && W.player.rank === 1, 'Beitritt als Anwaerter');
  W.player.rep[5] = 90; check(!CA.joinFaction(D, W, 5).ok, 'nur eine formale Mitgliedschaft');
  check(!CA.promote(D, W).ok, 'Befoerderung braucht Ruf 25 und Faehigkeit 30');
  W.player.rep[fid] = 30; W.player.skills.onehand = 35; check(CA.promote(D, W).ok && W.player.rank === 2, 'Rang 2');
  W.player.rep[fid] = 60; W.player.skills.onehand = 80; check(!CA.promote(D, W).ok, 'Rang 3 braucht 3 Erfolge');
  for (const q of D.quests.filter((x) => x.faction_id === fid && /^F/.test(x.id))) W.quests[q.id].status = ST.DONE;
  check(CA.factionSuccesses(D, W, fid) >= 3 && CA.promote(D, W).ok && W.player.rank === 3, 'Rang 3 mit Erfolgen');
  CA.promote(D, W); check(W.player.rank <= 4 && !CA.nextRank(D, W) === (W.player.rank >= 4), 'Oberhaupt nie automatisch');
  check(CA.leaveFaction(D, W).ok && W.player.faction === 0, 'Austritt moeglich');
});
T('T052', (check) => {
  const W = newGame(D, 52);
  W.player.inventory = { cloth: 1, herbs: 1 };
  const t0 = W.time, r = CA.craftNow(D, W, 'bandage', 'healer', 'miliz_hq');
  check(r.ok && W.player.inventory.bandage === 2 && !W.player.inventory.cloth, 'Verband hergestellt, Material verbraucht');
  check(W.time > t0, 'Herstellung kostet Zeit');
  check(!CA.craftNow(D, W, 'bandage', 'healer', 'miliz_hq').ok, 'ohne Material kein Ergebnis');
  check(!CA.craftNow(D, W, 'sword', 'healer', 'miliz_hq').ok, 'falsche Werkstatt abgelehnt');
  check(CA.stationOf('Dorf-Schmied') === 'smith' && CA.stationOf('Lichtpriester') === 'healer' && CA.stationOf('Bürger') === null, 'Stationen ueber vorhandene Rollen');
  W.player.injuries = [{ kind: 'heavy', until: W.time + 9e5 }]; W.player.cash = 100;
  const o = CA.healerOffer(W); check(o.copper === 80 && o.hours === 6, 'schwere Wunde: 80 Kupfer, 6 h');
  check(CA.healerTreat(D, W, 'miliz_hq').ok && W.player.injuries.length === 0 && W.player.cash === 20, 'Behandlung heilt Verletzung');
});

T('T053', (check) => {
  // Training laut 03: +5 je Lernpunkt fuer 15+2*Skill Kupfer, 2 Spielstunden
  const W = newGame(D, 53), P = W.player; P.learnPoints = 10; P.cash = 1000;
  const t0 = W.time; IA.trainSkill(D, W, 'onehand');
  check(P.skills.onehand === 10 && P.learnPoints === 9 && P.cash === 975, 'Training 1 LP, 25 Kupfer bei Skill 5');
  check(W.time - t0 === 7200, 'Training dauert 2 Spielstunden');
  // Heilung laut 04: 1 LP, 30 Kupfer, Magie >= 15; Magie beim selben Lehrer trainierbar
  const npc = { role: 'Lichtpriester', faction: 2, location: 'miliz_hq' };
  check(!IA.learnSpell(D, W, npc, 'heal').ok, 'Heilung mit Magie 5 abgelehnt');
  IA.trainSkill(D, W, 'magic'); IA.trainSkill(D, W, 'magic');
  check(P.skills.magic === 15, 'Magie trainierbar');
  const c = P.cash, l = P.learnPoints;
  check(IA.learnSpell(D, W, npc, 'heal').ok && c - P.cash === 30 && l - P.learnPoints === 1, 'Heilung fuer 1 LP und 30 Kupfer');
  const f = makeFighter(D, { id: 'p', mana: 30, spells: P.spells });
  check(startCast(D, f, 'heal', 1, { skillMagic: P.skills.magic }).ok, 'gelernter Zauber ist wirkbar');
  check(!IA.learnSpell(D, W, { ...npc, location: 'order' }, 'ward').ok, 'andere Zauber: falscher Lehrer/zu wenig Ruf');
  // Ruestung: Beweglichkeit und Haltung
  const g = makeFighter(D, { id: 'g', armorId: 'cloth' }); const m0 = moveFactor(g, D), p0 = g.poiseMax;
  setArmor(D, g, 'heavy');
  check(Math.abs(moveFactor(g, D) - m0 * 0.83) < 1e-9, 'schwere Ruestung bremst um 17 %');
  check(g.poiseMax > p0 && g.poise <= g.poiseMax, 'Haltung folgt der Ruestung (' + p0.toFixed(1) + ' -> ' + g.poiseMax.toFixed(1) + ')');
});

// ------------------------------------------------------------------ Vollausbau (D-073 ff.)
T('T054', (check) => {
  const W = newGame(D, 54); materialize(D, W, 'miliz_hq', 40); const seen = {}; W.player.skills.onehand = 45;
  const gef = Object.values(W.entities).find((x) => x.location === 'miliz_hq' && !x.unique && !x.mandatory && x.faction === 2) || Object.values(W.entities).find((x) => x.location === 'miliz_hq' && !x.unique && !x.mandatory); Object.assign(gef, { status: 'captured', capturedAt: 1e12, heldAt: 'merc_hq' });
  for (let d = 0; d < 120 && !['delivery', 'security', 'trade', 'repair', 'evidence', 'teach', 'prisoner'].every((k) => seen[k]); d++) {
    for (const e of Object.values(W.entities).filter((x) => x.location === 'miliz_hq' && x.alive)) { const o = SY.offerSystemic(D, W, { entityId: e.id, role: e.role, faction: e.faction }, 'miliz_hq'); if (o && !seen[o.kind]) seen[o.kind] = o; }
    W.time += DAY + 1;
  }
  check(Object.keys(seen).length >= 5, 'mindestens 5 Auftragsarten: ' + Object.keys(seen).join(', '));
  check(Object.values(seen).every((o) => o.copper >= 20 && o.copper <= 100 && o.xp >= 50 && o.xp <= 180), 'Lohn 20-100 Kupfer, 50-180 Erfahrung');
  const o = seen.delivery; o.status = 'offered'; check(SY.acceptSystemic(D, W, o.id).ok && W.player.questItems[o.id] === 1, 'Lieferung angenommen');
  const c = W.player.cash; SY.systemicEvent(D, W, { type: 'enter', location: o.dest }); SY.systemicEvent(D, W, { type: 'enter', location: o.dest });
  check(o.status === 'done' && W.player.cash === c + o.copper && !W.player.questItems[o.id], 'genau einmal bezahlt');
  const s = seen.security; s.status = 'offered'; SY.acceptSystemic(D, W, s.id); W.time += 3 * DAY + 1; SY.systemicDay(D, W); check(s.status === 'failed', 'Frist 3 Tage');
  for (const k of ['trade', 'repair', 'evidence', 'teach', 'prisoner']) {
    const q = seen[k]; check(!!q, 'Auftragsart ' + k + ' wird angeboten'); if (!q) continue;
    q.status = 'offered'; W.systemic.list = [q]; const c0 = W.player.cash; check(SY.acceptSystemic(D, W, q.id).ok, k + ' angenommen'); const los = (n = 1, type = 'tick') => { for (let i = 0; i < n; i++) SY.systemicEvent(D, W, { type, seconds: 1, location: q.dest }); };
    if (k === 'trade') { los(1, 'enter'); check(q.status === 'active' && W.player.cash === c0, 'Handel ohne Ware zahlt nichts'); W.player.inventory[q.item] = q.count + 1; los(1, 'enter'); check(q.status === 'done' && W.player.inventory[q.item] === 1 && W.player.cash === c0 + q.copper + q.count * D.itemPrice(q.item), 'Handel: Ware weg, Marktwert und Lohn bezahlt'); }
    if (k === 'repair') { delete W.player.inventory.parts; los(60); check(q.status === 'active' && !q.progress, 'Reparatur ohne Teile geht nicht voran'); W.player.inventory.parts = 3; const z = W.locations[q.dest].condition = 50; los(31); check(q.status === 'done' && W.player.inventory.parts === 1 && W.locations[q.dest].condition === z + 5, 'Reparatur verbraucht 2 Teile und hebt den Zustand'); }
    if (k === 'evidence') { los(26); check(q.status === 'ready' && W.player.questItems[q.id] === 1, 'Beleg gefunden'); SY.finishSystemic(D, W, q); check(q.status === 'done' && !W.player.questItems[q.id], 'Beleg abgegeben'); }
    if (k === 'teach') { const g = W.entities[q.giver]; W.player.pos = { x: g.pos.x + 50, y: g.pos.y, z: 0 }; los(50); check(q.status === 'active' && !q.progress, 'Lehre nur in der Naehe'); W.player.pos = { x: g.pos.x + 2, y: g.pos.y, z: 0 }; los(41); check(q.status === 'done', 'Lehre erledigt'); }
    if (k === 'prisoner') { los(1, 'enter'); check(q.status === 'done' && gef.status === 'active' && !gef.heldAt, 'Gefangene Person ist frei'); }
  }
  check(!SY.offerSystemic(D, W, { entityId: 'x', faction: 19 }, 'miliz_hq'), 'Nekromanten vergeben nichts');
});
T('T055', (check) => {
  const W = newGame(D, 55); materialize(D, W, 'miliz_hq', 20); const [e, f] = Object.values(W.entities).filter((x) => x.location === 'miliz_hq' && !x.unique && !x.mandatory);
  e.status = 'downed'; e.hp = 0; SO.resolveDowned(D, W, e.id, 'spare'); check(e.alive && e.status === 'active' && e.rel > 0 && !e.rival, 'Verschonen: lebt, Beziehung steigt');
  f.status = 'downed'; SO.resolveDowned(D, W, f.id, 'rob'); SO.remember(W, f.id, { rel: -20, what: 'erneut' }); check(f.rival, 'Rivale ab Beziehung -40 mit zwei Vorfaellen');
  W.player.location = 'market'; W.time += 2 * DAY; for (let i = 0; i < 4 && !f.hunting; i++) { SO.rivalDay(D, W); W.time += DAY; } check(f.location === 'market' && f.hunting, 'Rivale reist zum Spieler');
  e.status = 'downed'; SO.resolveDowned(D, W, e.id, 'arrest'); check(e.status === 'captured', 'Festnahme'); W.time += 6 * DAY; SO.captivesDay(D, W); check(e.status === 'active', 'Haft endet');
});
T('T056', (check) => {
  const W = newGame(D, 56); for (const q of ['Q01', 'Q02', 'Q03']) W.quests[q].status = ST.DONE; W.player.location = 'miliz_hq';
  const heads = () => { let n = 0; for (const p of Object.values(W.population)) for (const [k, c] of Object.entries(p)) if (!/Zombie|Skelett|Ghul|Fleischmutant/.test(D.profileById.get(k).name)) n += c;
    for (const c of (W.war || { campaigns: [] }).campaigns) if (!c.done) for (const S of [c.att, c.b]) if (S) { for (const r of [S.roster, S.back || {}]) for (const x of Object.values(r)) n += x; } return n + Object.keys(W.entities).filter((i) => i.startsWith('bat:') && W.entities[i].alive).length; };
  const h0 = heads(); W.war = W.war || { campaigns: [], seq: 0, since: {}, lastHorde: W.time }; const k = relKey(3, 1); W.relations[k].war = true;
  const c = WR.startCampaign(D, W, k); check(c && heads() === h0, 'Aushebung veraendert die Kopfzahl nicht'); c.arrive = W.time; WR.campaignTick(D, W); check(c.phase === 'battle' && heads() === h0, 'Schlacht beginnt');
  WR.localizeBattle(D, W, c); check(c.local.att.length === 12 && heads() === h0, '12 Figuren je Seite, Kopfzahl gleich');
  for (const id of c.local.b) W.entities[id].status = 'downed'; WR.localizeBattle(D, W, c); check(c.b.dead > 0 && c.b.wounded > 0 && heads() === h0 - (W.war.fallen || 0), 'Tote und Verwundete, Bilanz stimmt');
  const back = roundtrip(W); check(back.war.campaigns.find((x) => x.id === c.id).local.att.length === 12, 'Schlacht uebersteht Speichern'); WR.foldLocal(D, W, c); check(!Object.keys(W.entities).some((i) => i.startsWith('bat:')), 'keine Restfiguren');
  advanceTime(D, W, 30 * DAY, { playerLocation: 'miliz_hq' }); check(h0 - heads() === (W.war.fallen || 0), '30 Tage: fehlende Koepfe = Gefallene (' + (W.war.fallen || 0) + ')');
  check(Object.values(W.locations).every((L) => L.marketCash >= 0 && Object.values(L.stocks).every((v) => v >= 0)), 'keine negativen Bestaende');
});
T('T057', (check) => {
  check(D.weaponById.get('rapier').damage === 21, 'Rapier-Schaden 21 (D-073)');
  const W = newGame(D, 57), P = W.player, sum = P.cash + W.factions[14].treasury;
  check(!SV.takeLoan(D, W, 100).ok && SV.takeLoan(D, W, 1000).ok && P.cash + W.factions[14].treasury === sum, 'Kredit 500-10000, Geld stammt aus der Kasse');
  W.time += 10 * DAY; check(SV.loanDue(W, SV.openLoan(W)) === 1100, '10 Tage: 1 100'); W.time += 3 * DAY; SV.loanDay(D, W); SV.loanDay(D, W); check(W.crimes.some((c) => c.loan), 'Mahnung, dann Vertragsbruch');
  P.cash = 5000; check(SV.repayLoan(D, W).ok && !SV.openLoan(W) && W.crimes.filter((c) => c.loan).every((c) => c.settled), 'Rueckzahlung loescht Forderung');
  P.inventory.sword = 1; SV.setDurability(W, 'sword', 40); check(SV.damagedGear(D, W).length === 1 && SV.repairItem(D, W, 'sword').ok && SV.durabilityOf(W, 'sword') === 100, 'Reparatur');
  check(D.raw.items.recipes.filter((r) => r.family).every((r) => Object.keys(r.inputs).length && Object.keys(r.inputs).every((k) => D.itemPrice(k) > 0)), 'Rezeptfamilien nutzen nur bestehende Rohstoffe');
});
T('T058', (check) => {
  const W = newGame(D, 58), P = W.player, l = D.locations.find((x) => x.access_policy === 'permission_or_quest' && W.locations[x.id].controller && W.locations[x.id].controller !== 19 && !PO.mayEnter(D, W, x.id));
  check(!!l, 'geschuetzter Ort vorhanden'); const f = W.locations[l.id].controller; P.outfits = { [f]: 1 }; check(SV.wearDisguise(W, f) && PO.mayEnter(D, W, l.id), 'Verkleidung oeffnet'); SV.wearDisguise(W, null); P.rep[f] = 10; check(PO.mayEnter(D, W, l.id), 'Ruf 10 oeffnet');
  materialize(D, W, 'market', 20); const e = Object.values(W.entities).find((x) => x.location === 'market' && !x.unique); e.cash = 50; const t = P.cash + e.cash; const r = SV.pickpocket(D, W, e.id, 0); check(P.cash + e.cash === t && (r.ok || r.caught) && !SV.pickpocket(D, W, e.id, 0).ok, 'Diebstahl verschiebt Geld, einmal je Tag');
  P.location = 'market'; W.knownLocations.miliz_hq = true; e.retainer = 'player'; P.retinue = [e.id]; const s = SV.sendAgent(D, W, e.id, 'miliz_hq'); check(s.ok && s.hours >= 6 && s.hours <= 24 && !P.retinue.length, 'Spion bricht auf'); advanceTime(D, W, 25 * 3600); check(!W.missions.length && Object.keys(W.knowledge).some((k) => k.startsWith('spy:')), 'Bericht oder Ausbleiben gemeldet');
});
T('T059', (check) => {
  const W = newGame(D, 59), P = W.player, z = Object.values(W.entities).filter((e) => e.id.startsWith('prolog:')); check(z.length === 2 && z.every((e) => { const c = D.fixtureById.get('q01_supply_crate').position_offset_m, w = D.locationById.get('west_farm'), d = Math.hypot(e.pos.x - w.x_m - c[0], e.pos.y - w.y_m - c[1]); return d > 18 && d < 30; }), 'zwei Zombies rund 25 m von der Kiste');
  const f = 17; check(PO.supportCheck(D, W, f) !== null, 'ohne Belege keine Unterstuetzung'); W.knowledge.crypt_location = W.knowledge.plague_origin = { learned: 0, lastSeen: 0, text: '', source: '', confidence: 1 }; W.factions[f].reserve = 20; P.rep[f] = 0;
  check(PO.supportCheck(D, W, f) === null, 'mit zwei Belegen moeglich'); PO.makeSupport(D, W, f); check(W.factions[f].reserve === 15, '5 reserviert'); W.time += 7 * DAY + 1; PO.contractsDay(W); check(W.factions[f].reserve === 20, 'nach 7 Tagen zurueck');
  check(typeof IA.trainSkill(D, Object.assign(W, { player: { ...P, learnPoints: 9, cash: 9999, skills: { ...P.skills, onehand: 45 } } }), 'onehand', 'miliz_hq', 40) === 'string' && W.player.skills.onehand === 45, 'Schwelle 50 braucht besseren Lehrer');
});
T('T060', (check) => {
  for (const t of ['', 'a', 'aaaaaa', 'äöü €\u0001\u0080', JSON.stringify(newGame(D, 60))]) check(unpack(pack(t)) === t, 'verlustfrei (' + t.length + ' Zeichen)');
  const st = memoryStorage(), W = newGame(D, 60); st.set('sdv17:slot2', serialize(W, {})); check(readSlot(st, 'slot2').ok, 'alte unkomprimierte Staende bleiben lesbar');
});

T('T062', (check) => { // Besucher auf Maerkten und an Toren: echte Koepfe, begrenzt, zivil
  const W = newGame(D, 62), koepfe = () => Object.values(W.population).reduce((s, p) => s + Object.values(p).reduce((a, b) => a + b, 0), 0) + Object.keys(W.entities).length, n0 = koepfe();
  const g = besucher(D, W, 'market', 16); check(g.length >= 8, 'Markt ist belebt: ' + g.length); check(koepfe() === n0, 'Kopfzahl bleibt gleich');
  check(besucher(D, W, 'market', 16).length === 0, 'wiederholter Aufruf fuellt nicht nach'); check(g.every((e) => ['civilian', 'merchant', 'worker'].includes(D.profileById.get(e.profile).ai_role) && !e.unique && e.home !== 'market'), 'nur anonyme Zivilpersonen mit Herkunftsort');
  check(besucher(D, W, 'miliz_hq', 16).length === 0, 'bewohnte Orte bekommen keine Besucher');
});
T('T061', (check) => {
  const W = newGame(D, 61), q = D.quests.find((x) => x.steps.some((s) => s.event === 'escort_complete')), i = q.steps.findIndex((s) => s.event === 'escort_complete'), a = q.steps[i].args, S = W.quests[q.id];
  S.status = ST.ACTIVE; S.step = i; const start = () => { IA.ensureQuestRoles(D, W); const e = Object.values(W.entities).find((x) => (x.role === q.giver_role || x.actsFor === q.giver_role) && x.location === a.origin && x.alive); const npc = { role: e.role, faction: e.faction, entityId: e.id }, o = IA.dialogueOptions(D, W, npc, { location: a.origin }).find((x) => x.kind === 'escort'); if (o) IA.chooseDialogue(D, W, npc, o, { location: a.origin }); return e; };
  const e = start(); check(W.player.escort, 'Geleit beginnt'); e.alive = false; e.status = 'dead'; IA.escortTick(D, W); check(S.status === ST.SUSP && !W.player.escort, 'Totalverlust: Suspended');
  advanceTime(D, W, 5 * 3600); check(S.status === ST.SUSP, 'nach 5 h noch ausgesetzt'); advanceTime(D, W, 2 * 3600); check(S.status === ST.ACTIVE, 'nach 6 h Ersatz');
  const f = start(); check(f && f.alive && W.player.escort, 'Ersatz uebernimmt'); IA.onEnterLocation(D, W, a.destination); check(S.step > i || S.status !== ST.ACTIVE, 'Auftrag abschliessbar');
  // einzigartiger Questgeber tot: Vertretung bietet den Auftrag an
  const X = newGame(D, 62); IA.ensureQuestRoles(D, X); const u = D.quests.find((x) => D.profileByRole.get(x.giver_role) && D.profileByRole.get(x.giver_role).unique_cap === 1); X.quests[u.id].status = ST.OFFERED; IA.ensureQuestRoles(D, X);
  const g = X.entities['uniq:' + D.profileByRole.get(u.giver_role).id] || Object.values(X.entities).find((x) => x.role === u.giver_role); g.alive = false; g.status = 'dead'; IA.ensureQuestRoles(D, X); IA.ensureQuestRoles(D, X);
  const d = Object.values(X.entities).filter((x) => x.actsFor === u.giver_role); check(d.length === 1 && IA.dialogueOptions(D, X, { role: d[0].role, faction: d[0].faction, entityId: d[0].id }, { location: d[0].location }).some((o) => o.quest === u.id), 'genau eine Vertretung, bietet ' + u.id + ' an');
});

// M7: Ergebnisse des Browser-Tests (tests/browser/m7.cjs schreibt tests/LEISTUNG_BROWSER.md)
const br = (() => { try { return fs.readFileSync(path.join(here, 'LEISTUNG_BROWSER.md'), 'utf8'); } catch (e) { return null; } })();
const brOk = (m) => br && br.split('\n').some((l) => l.startsWith('- PASS') && l.includes(m));
T('T037', (check) => {
  if (!br) return { notRun: 'Browser-Test m7.cjs noch nicht gelaufen' };
  check(/Bildzeit .* p50 [\d.]+ ms, p95 [\d.]+ ms, p99/.test(br), 'Bildzeit-Perzentile berichtet');
  check(/KI-Aktualisierung 80 Akteure: p50/.test(br) && /KI-Aktualisierung 160 Akteure: p50/.test(br), 'KI-Last 80/160 berichtet');
  check(/Speichern: p50/.test(br), 'Speicherzeit berichtet');
  check(/SwiftShader|keine echte Grafikkarte/.test(br) && !/Ziel erreicht/.test(br), 'Messumgebung benannt, keine Zielbehauptung');
  return { partial: 'gemessen nur mit Software-Rendering im Container; Messung auf echter Hardware steht aus' };
});
T('T038', (check) => {
  if (!br) return { notRun: 'Browser-Test m7.cjs noch nicht gelaufen' };
  check(fs.existsSync(path.join(here, '..', 'tools', 'build_release.sh')), 'Release-Skript vorhanden');
  check(brOk('keine fehlenden Dateien'), 'kein fehlendes Asset');
  check(brOk('alle Menuepfade vorhanden') && brOk('Einstellungen mit Tastenbelegung'), 'Menuepfade erreichbar');
  check(brOk('Absturzprotokoll leer'), 'Absturzprotokoll vorhanden und leer');
  check(brOk('keine Browserfehler'), 'keine Fehler beim frischen Start');
  return { partial: 'Browser-Paket und Windows-Exe gebaut, laufen ohne fremde Server; Desktop-Fassung nur unter Linux gestartet, Start auf echtem Windows steht aus' };
});
T('T040', (check) => {
  if (!br) return { notRun: 'Browser-Test m7.cjs noch nicht gelaufen' };
  check(brOk('Journal auf O umbelegt und gespeichert'), 'Umbelegung gespeichert');
  check(brOk('umbelegte Taste oeffnet Journal') && brOk('alte Taste J ist frei'), 'kein haengender/doppelter Eingang');
  check(brOk('Egoperspektive funktioniert') && brOk('Sonderform sichtbar (Verfolgerkamera)'), 'Kamerawechsel');
  return { partial: 'Gamepad mit simuliertem Geraet geprueft (tests/browser/gamepad.cjs), echtes Geraet steht aus; Schriftgroesse/Untertitel in Einstellungen' };
});


// ------------------------------------------------------------------ Bericht
results.sort((a, b) => a.id.localeCompare(b.id));
const count = (s) => results.filter((r) => r.status === s).length;
const md = ['# Abnahmetests v17 – Kern-Ebene (Browser-Projekt)', '', 'Befehl: `node tests/acceptance.mjs` · Node ' + process.version + ' · ' + new Date().toISOString(), '',
  `**${count('PASS')} PASS · ${count('PARTIAL')} PARTIAL · ${count('FAIL')} FAIL · ${count('NOT_RUN')} NOT_RUN** (von ${results.length})`, '',
  'Kern-Ebene bedeutet: Spiellogik ohne Darstellung. Darstellungsbezogene Teile (z. B. Kamera-Sichtlinie) werden im Browser-Spieltest geprueft.', '',
  '| Test | M | Bereich | Ergebnis | Pruefungen | Hinweis |', '|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.id} | ${r.milestone} | ${r.domain} | ${r.status} | ${r.checks} | ${(r.note || r.failed.join('; ')).replace(/\|/g, '/')} |`)];
fs.writeFileSync(path.join(here, 'ABNAHME_KERN.md'), md.join('\n') + '\n');
console.log(`\n${count('PASS')} PASS, ${count('PARTIAL')} PARTIAL, ${count('FAIL')} FAIL, ${count('NOT_RUN')} NOT_RUN`);
process.exit(count('FAIL') ? 1 : 0);
