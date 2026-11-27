// Tests fuer den Browser-Kern. Aufruf: node tests/core.test.js
// Prueft dieselben Regeln wie die C++-Tests und gleicht die IDs mit der C++-Sperrdatei ab.
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('../sdv-core.js');

let checks = 0, fails = 0, current = '';
function check(cond, what) { checks++; if (!cond) { fails++; console.log('  FEHLGESCHLAGEN [' + current + ']: ' + what); } }
const D = (f) => fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8');
const inputs = () => ({ factionsCsv: D('fraktionen.csv'), registerCsv: D('01_PRODUKTIONSREGISTER_279_QUELLTREU.csv'),
  decisionsCsv: D('canon_entscheidungen.csv'), rejectionsCsv: D('Bestiarium_2_0_ABLEHNUNGEN_UND_OFFENE.csv') });
const roundtrip = (W) => S.loadWorld(S.saveWorld(W));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const tests = {
  'Stufen-Parser'() {
    const EN = '–';
    const c = (raw, dom, min, max, approx, cond) => {
      const v = S.parseStage(raw);
      check(v.domain === dom && Math.abs(v.min - min) < 1e-9 && Math.abs(v.max - max) < 1e-9 && v.approx === approx && v.conditional === cond, raw);
    };
    c('7', 'Kampf', 7, 7, false, false);
    c('8.8' + EN + '9', 'Kampf', 8.8, 9, false, false);
    c('8,8' + EN + '9', 'Kampf', 8.8, 9, false, false);
    c('5-7', 'Kampf', 5, 7, false, false);
    c('ca. 8' + EN + '9 (je nach Interpretation)', 'Kampf', 8, 9, true, true);
    c('9 (nur Macht, kein Duellant)', 'SozialeMacht', 9, 9, false, false);
    c('als Kämpfer unwichtig; als Machtfaktor ~10 (sozial)', 'SozialeMacht', 10, 10, true, false);
    check(S.parseStage('—').domain === 'NichtAnwendbar', 'Gedankenstrich');
    check(S.parseStage('OFFEN ' + EN + ' x').domain === 'Unbekannt', 'OFFEN');
    for (const bad of ['', 'stark', '11', '7' + EN + '5']) { let thrown = false; try { S.parseStage(bad); } catch (e) { thrown = true; } check(thrown, 'abgelehnt: ' + bad); }
  },
  'Registerimport'() {
    const { reg, errors } = S.loadRegistry(inputs());
    errors.forEach((e) => console.log('    ' + e));
    check(errors.length === 0, 'keine Importfehler');
    check(reg.entities.length === 279, '279 Positionen');
    check(reg.entities.filter((e) => e.original_).length === 85, '85 Ursprung');
    check(reg.factions.filter((f) => f.type === 'FRAKTION').length === 19, '19 Fraktionen');
    // Paritaet mit dem C++-Kern: IDs muessen der C++-Sperrdatei entsprechen.
    const lock = fs.readFileSync(path.join(__dirname, '..', '..', 'StadtDerVerlorenen', 'Data', 'entity_ids.lock.csv'), 'utf8');
    const lockIds = lock.trim().split('\n').slice(1).map((l) => l.split(';')[0]);
    check(same(lockIds, reg.entities.map((e) => e.id)), 'IDs identisch mit C++-Sperrdatei (entity_ids.lock.csv)');
  },
  'Canon-Regeln'() {
    const { reg } = S.loadRegistry(inputs());
    const pr = reg.entity('f05.praefekt_der_eisenwacht');
    check(pr && pr.role === 'OBERHAUPT' && pr.stage.min === 8.8 && pr.stage.max === 9, 'Praefekt Oberhaupt, 8,8-9');
    check(reg.entities.filter((e) => e.factionId === 'f05').length === 3, 'Eiserne Garde 3 Raenge');
    check(reg.entities.filter((e) => e.role).length === 1, 'nur eine Fuehrungsrolle');
    check(reg.entity('f09.blut_berserker') && reg.entity('f09.blut_berserker').stage.min === 10, 'Blut-Berserker bei Nachtschatten, Stufe 10');
    check(!reg.entity('f10.blut_berserker'), 'Blut-Berserker nicht bei Barbaren');
    check(!S.hasCombatValue(reg.entity('f14.muenzherr').stage) && !S.hasCombatValue(reg.entity('f13.schwarzhaendler').stage), 'Machtwerte ohne Kampfwert');
    check(reg.entity('f01.goldritter_hofgardist_optional').optional, 'Goldritter optional');
    check(reg.entity('f15.verborgener_bote') && !reg.entity('f09.verborgener_bote'), 'Verborgener Bote korrekt getrennt');
    const inp = inputs();
    inp.registerCsv = 'herkunft;kategorie;bezeichnung;stufe;beschreibung;canon_status\nErweiterung;09 Nachtschatten;Verborgener Bote;3;x;y\n';
    inp.decisionsCsv = 'entscheidung_id;fraktion_id;bezeichnung;feld;wert\n';
    check(S.loadRegistry(inp).errors.some((e) => e.includes('Abgelehnter Vorschlag')), 'eingeschleuster abgelehnter Vorschlag erkannt');
  },
  'Slice-Welt'() {
    const { reg } = S.loadRegistry(inputs());
    const W = S.createSliceWorld();
    check(S.validateWorld(W, reg).length === 0, 'nur registrierte Einheiten');
    check(same(roundtrip(W), W), 'Save/Load');
  },
  'Fernereignis + Journal'() {
    const W = S.createSliceWorld();
    S.advanceWorld(W, 12);
    check(W.events.length === 1 && W.events[0].type === 'KONTROLLWECHSEL' && W.events[0].tick === 12, 'Kontrollwechsel nach 12 Takten');
    check(W.journal.length === 0, 'Journal weiss noch nichts');
    S.advanceWorld(W, 20);
    check(W.journal.length === 0, 'Bote da, Spieler nicht vor Ort');
    S.movePlayer(W, 'proto.umland');
    check(W.journal.length === 1 && W.journal[0].channel === 'BOTE', 'Journal ueber Boten');
    const { reg } = S.loadRegistry(inputs());
    const t = S.describeJournal(W, reg, W.journal[0]);
    check(t.includes('Miliz und Städter') && t.includes('Nekromanten und Untote'), 'Journaltext mit Canon-Namen: ' + t);
  },
  'Niederlage + keine Endlosschleife'() {
    const W = S.createSliceWorld();
    S.movePlayer(W, 'proto.umland');
    W.npcs.forEach((n) => { if (n.faction === 'f19') n.pos = { x: 1500, y: 0, z: 100 }; });
    const r = S.applyPlayerDamage(W, 500, { victorFaction: 'f19' });
    check(r.happened && r.outcome === 'Verletzt', 'verwundet');
    check(W.npcs.filter((n) => n.faction === 'f19').every((n) => same(n.pos, n.home)), 'Verfolger zurueck am Ausgangspunkt');
    check(!S.applyPlayerDamage(W, 500, { victorFaction: 'f19' }).happened && W.player.health === 20, 'Schonfrist');
    const W2 = S.createSliceWorld();
    const g = S.applyPlayerDamage(W2, 200, { victorFaction: 'f01', takesPrisoners: true, victorNpc: 'npc.f01.stadtwache.0001' });
    check(g.outcome === 'Gefangen' && W2.player.captive && same(W2.player.pos, W2.regions[0].holding), 'Gefangen im Gewahrsam');
    check(S.releasePlayer(W2, 'proto.stadtzone') && !W2.player.captive, 'Ausbruch');
  },
  'Gefecht + taktische Uebersicht'() {
    const W = S.createSliceWorld();
    S.movePlayer(W, 'proto.umland');
    check(S.startSkirmishFromNpcs(W, 'proto.umland', 'trupp.miliz', 'trupp.untote'), 'Gefecht');
    check(!S.issueOrder(W, 'trupp.miliz', 'ANGREIFEN', 'trupp.untote'), 'Befehl nur mit Uebersicht');
    S.openTactical(W);
    check(S.issueOrder(W, 'trupp.miliz', 'ANGREIFEN', 'trupp.untote'), 'Angriffsbefehl');
    check(!S.issueOrder(W, 'trupp.untote', 'RUECKZUG'), 'Feind nimmt keine Befehle');
    for (let i = 1; i <= 4; i++) S.reportIncapacitated(W, 'npc.f19.zombie.000' + i, true);
    check(!W.battle && W.events[W.events.length - 1].type === 'GEFECHT_GEWONNEN', 'Gefecht gewonnen');
    check(W.journal[W.journal.length - 1].channel === 'BEOBACHTUNG', 'selbst erlebt im Journal');
  },
  'Rivale kehrt zurueck'() {
    const W = S.createSliceWorld();
    S.reportAggression(W, 'npc.f01.stadtwache.0001');
    check(W.npcs.filter((n) => n.faction === 'f01').every((n) => n.hostile), 'Wachen alarmiert');
    S.reportIncapacitated(W, 'npc.f01.stadtwache.0001', true);
    S.advanceWorld(W, 30);
    const n = S.findNpc(W, 'npc.f01.stadtwache.0001');
    check(!n.down && n.rival && n.hostile, 'Rivale steht wieder auf und ist feindselig');
  },
  'Spielstand-Robustheit'() {
    let bad = 0;
    for (const t of ['{}', '{"format":"SDV-BROWSER","version":9,"world":{}}', '{"format":"X"}']) { try { S.loadWorld(t); } catch (e) { bad++; } }
    check(bad === 3, 'fremde/kaputte Spielstaende abgelehnt');
  },
};

for (const [name, fn] of Object.entries(tests)) {
  current = name;
  const before = fails;
  try { fn(); } catch (e) { fails++; console.log('  AUSNAHME [' + name + ']: ' + e.stack); }
  console.log((fails === before ? '[OK]     ' : '[FEHLER] ') + name);
}
console.log('\n' + checks + ' Pruefungen, ' + fails + ' fehlgeschlagen');
process.exit(fails ? 1 : 0);
