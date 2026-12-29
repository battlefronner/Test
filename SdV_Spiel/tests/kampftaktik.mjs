// Reine Kampftaktik: Drehrate, Trefferbogen, Abwehr, Angriffsrecht, Rueckstoss, Ausweichfenster
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drehe, drehrate, imHieb, abwehr, darfSchlagen, rueckstoss, winkel } from '../src/core/kampftaktik.js';
import { startDodge, startAttack, update, makeFighter, meleeHit, receiveHit } from '../src/core/combat.js';
const C = JSON.parse(readFileSync(new URL('../data/combat_rules.json', import.meta.url)));
let n = 0; const t = (name, f) => { f(); n++; console.log('PASS ' + name); };
t('Drehung nimmt den kurzen Weg und haelt die Rate', () => { assert.ok(Math.abs(winkel(drehe(3.1, -3.1, 1) + 3.1)) < 1e-9); assert.equal(drehe(0, 1, 0.2), 0.2); });
t('Im Ausholen legt sich der Hieb fest, bei Veteranen spaeter', () => { const f = { state: 'windup', t: 0.1, attack: { windup: 0.4 } }; const a = drehrate(f); f.t = 0.2; assert.ok(a > 4 && drehrate(f) < 0.5 && drehrate(f, false, false, 7) > 4); assert.equal(drehrate({ state: 'stagger' }), 0); });
t('Treffer nur im Bogen, Stich schmaler als Hieb', () => { const a = { x: 0, y: 0, yaw: 0, attack: { heavy: false } }; assert.ok(imHieb(a, 'sword', 0.5, 1.2)); assert.ok(!imHieb(a, 'spear', 0.6, 1.2)); assert.ok(!imHieb(a, 'sword', 0, -1.2)); assert.ok(imHieb(a, 'sword', 0, -0.4)); });
t('Abwehr waechst mit der Stufe', () => { assert.equal(abwehr(1, 0), null); const q = (s) => { let k = 0; for (let i = 0; i < 100; i++) if (abwehr(s, i / 100)) k++; return k; }; assert.ok(q(3) < q(6) && q(6) < q(9) && q(10) <= 70); });
t('Hoechstens zwei schlagen, nie im selben Augenblick', () => { assert.ok(darfSchlagen(1, 1)); assert.ok(!darfSchlagen(2, 1)); assert.ok(!darfSchlagen(0, 0.1)); });
t('Rueckstoss: schwer staerker, Konstrukt steht', () => { const r = { result: 'hit' }; assert.ok(rueckstoss(r, true) > rueckstoss(r, false)); assert.equal(rueckstoss(r, true, true), 0); assert.equal(rueckstoss({ result: 'dodged' }, true), 0); });
t('Ausweichen erst am Ende der Erholung', () => { const D = { combat: C }, f = { state: 'recovery', t: 0.1, attack: { recovery: 0.4 }, cooldowns: {}, stamina: 50 }; assert.equal(startDodge(D, f, 1), false); f.t = 0.3; assert.equal(startDodge(D, f, 1), true); assert.equal(f.state, 'dodge'); });
t('Parierter Hieb bricht ab, ohne Fehler', () => { const w = { id: 'sword', kind: 'melee', windup_s: 0.4, active_s: 0.16, recovery_s: 0.43, stamina: 16, heavy_windup_multiplier: 1.45, heavy_stamina_multiplier: 1.65, damage: 20, armor_penetration: 0, heavy_multiplier: 1.55, range_m: 1.65 }, D = { combat: C, armorById: new Map([['cloth', { id: 'cloth', armor: 0 }]]), weaponById: new Map([['sword', w]]), shieldById: new Map() }, a = makeFighter(D, { id: 'a', weaponId: 'sword' }), b = makeFighter(D, { id: 'b', y: 1, yaw: Math.PI, weaponId: 'sword' }); startAttack(D, a, false, 0); let r = null; for (let i = 0; i < 60 && !r; i++) { if (a.state === 'active') { b.state = 'parry'; b.t = 0; } update(D, a, 0.02, i * 0.02, { onActiveFrame: () => { r = receiveHit(D, b, meleeHit(D, a), 1, a); } }); } assert.equal(r.result, 'parried'); assert.equal(a.state, 'stagger'); assert.equal(a.attack, null); });
console.log(n + ' PASS, 0 FAIL');
