// Regeln der Vorgeschichten und Talente (D-192). Aufruf: node tests/herkunft.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { loadData } from '../src/core/data.js'; import { newGame } from '../src/core/game.js'; import { ETAPPEN, PUNKTE, ergebnis, reinerName, wegGueltig } from '../src/core/herkunft.js';
import { tradeQuote } from '../src/core/sim.js'; import { praxisZiel } from '../src/core/world.js'; import { makeFighter, update } from '../src/core/combat.js';
const D = await loadData(async (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8')));
let n = 0; const t = (name, f) => { f(); n++; console.log('PASS ' + name); }, sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), B = D.raw.initial_world.player, alle = ETAPPEN.flatMap((e) => e.wahl.map((w) => [e, w]));
const itemWert = (D, E) => E.geld + Object.entries(E.habe).reduce((q, [x, y]) => q + D.itemPrice(x) * y, 0);
const WEG = ['soldaten', 'kraft', 'knappe', 'miliz', 'arbeit', 'zaeh'], mit = (i, id) => WEG.map((x, k) => (k === i ? id : x)), spiel = (weg) => newGame(D, 5, { weg, name: 'A' });
t('Ohne Vorgeschichte bleibt der Start nach 03', () => { assert.deepEqual(newGame(D, 5), newGame(D, 5, { name: '' })); assert.equal(newGame(D, 5).player.cash, 0); });
t('Unvollstaendiger oder falscher Weg wird abgelehnt', () => { for (const w of [null, [], WEG.slice(1), mit(3, 'koenig')]) { assert.equal(wegGueltig(w), false); assert.equal(newGame(D, 5, { weg: w }).player.herkunft, undefined); } });
t('Jede Etappe gibt gleich viele Fertigkeitspunkte, Koerperwerte in Summe 0', () => { for (const [e, w] of alle) { assert.equal(sum(w.skills), PUNKTE[e.id] || 0, w.id); assert.equal(sum(w.werte), 0, w.id); } });
t('Nur vorhandene Fertigkeiten, Gegenstaende, Zauber und Fraktionen', () => { for (const [, w] of alle) { for (const k of Object.keys(w.skills)) assert.ok(k in B.skills, k); for (const k of [...Object.keys(w.habe), w.waffe, w.schild, w.ruestung].filter(Boolean)) assert.notEqual(D.itemName(k), k, k); for (const f of Object.keys(w.ruf)) assert.ok(D.factionById.get(Number(f)), f); } });
t('Alle Kombinationen halten die Grenzen', () => {
  const [a, b, c, d, e] = ETAPPEN.map((x) => x.wahl.map((w) => w.id)); let z = 0, lo = 1e9, hi = 0;
  for (const i of a) for (const j of b) for (const k of c) for (const l of d) for (const m of e) {
    const E = ergebnis([i, j, k, l, m, 'zaeh']); z++; for (const v of Object.values(E.skills)) assert.ok(v <= 20, [i, j, k, l].join()); for (const v of Object.values(E.ruf)) assert.ok(Math.abs(v) <= 14); assert.ok(E.waffe && E.geld >= 0); assert.ok(100 + E.werte.hp >= 70 && 100 + E.werte.stamina >= 70 && 30 + E.werte.mana >= 0, [i, j, k, l].join() + JSON.stringify(E.werte));
    for (const s of E.zauber) assert.ok(5 + E.skills.magic >= D.spellById.get(s).min_magic_skill, s); const kg = Object.entries(E.habe).reduce((q, [x, y]) => q + D.itemMass(x) * y, 0); assert.ok(kg < D.combat.inventory_capacity_kg * 0.8);
    const P = D.weaponById.get(E.waffe); if (P.ammo_id && P.ammo_id !== 'stone') assert.ok(E.habe[P.ammo_id] >= 5, E.waffe); const w = itemWert(D, E); lo = Math.min(lo, w); hi = Math.max(hi, w); }
  console.log('     ' + z + ' Wege, Wert von Ausruestung und Geld ' + lo + ' bis ' + hi + ' Kupfer');
});
t('Wirkung im Spielstand entspricht der Anzeige', () => { const E = ergebnis(WEG), P = spiel(WEG).player; assert.equal(P.cash, E.geld); assert.equal(P.weapon, 'sword'); assert.equal(P.shield, 'buckler'); assert.equal(P.armor, 'gambeson'); assert.equal(P.inventory.club, 1); assert.equal(P.hp, 100 + E.werte.hp); assert.equal(P.skills.onehand, 5 + E.skills.onehand); assert.equal(P.rep[17], 9); assert.equal(P.talent, 'zaeh'); });
t('Talent Feilscher senkt den Kaufpreis', () => { const q = (id) => tradeQuote(D, spiel(mit(5, id)), 'market', 'cassette', 'buy'); assert.ok(q('feilscher') < q('zaeh')); });
t('Talent Gelehrig senkt die noetige Praxis', () => { const q = (id) => praxisZiel(spiel(mit(5, id)).player, 'magic'); assert.equal(q('zaeh'), 35); assert.equal(q('gelehrig'), 28); });
t('Talente Langer Atem und Wacher Geist beschleunigen die Erholung', () => { const q = (a, g) => { const f = makeFighter(D, { id: 'x', x: 0, y: 0, yaw: 0, hp: 100, hpMax: 100, stamina: 100, staminaMax: 100, mana: 30, manaMax: 30 }); f.stamina = 0; f.mana = 0; f.atem = a; f.geist = g; f.lastActionAt = f.lastCastAt = -99; update(D, f, 1, 10, {}); return [f.stamina, f.mana]; }; const [s, m] = q(), [s2, m2] = q(1.15, 1.25); assert.ok(Math.abs(s2 / s - 1.15) < 1e-6 && Math.abs(m2 / m - 1.25) < 1e-6); });
t('Name wird bereinigt', () => { assert.equal(reinerName('  <b>Ida\u0007  Rot '), 'bIda Rot'); assert.equal(reinerName(''), 'Reisender'); assert.equal(reinerName('x'.repeat(60)).length, 24); });
console.log(n + ' PASS, 0 FAIL');
