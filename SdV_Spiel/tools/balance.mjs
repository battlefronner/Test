// Balance-Messung Kampf: node tools/balance.mjs
// Nutzt den echten Kampfkern; die NPC-Entscheidungen sind aus game/actors.js (act) nachgebildet.
// Vereinfachung: beide stehen durchgehend in Reichweite, kein Ausweichen, keine Zauber, Munition unbegrenzt.
import fs from 'fs';
import { loadData } from '../src/core/data.js';
import { makeFighter, update, startAttack, startBlock, stopBlock, startParry, startReload, meleeHit, receiveHit, weaponOf } from '../src/core/combat.js';
import { damage } from '../src/core/rules.js';
import { reactionTime } from '../src/core/ai.js';
const D = await loadData(async (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url))));
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const med = (a) => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN;
const prof = (n) => D.profiles.find((p) => p.name === n);
const N = 100, DT = 1 / 60;

function duel(pl, npcName, policy, seed) {
  const R = rng(seed * 7919 + 13), p = prof(npcName);
  const A = makeFighter(D, { id: 'p', x: 0, y: 0, yaw: 0, hp: pl.hp, stamina: pl.sta, weaponId: pl.w, armorId: pl.a, shieldId: pl.s, skills: new Proxy({}, { get: () => pl.skill }) });
  const B = makeFighter(D, { id: 'n', x: 0, y: 1.2, yaw: Math.PI, hp: p.hp, stamina: p.stamina, weaponId: p.weapon_id, armorId: p.armor_id, shieldId: p.shield_id, combatSkill: p.combat_skill, poiseBonus: p.poise_bonus, construct: p.body_kind === 'construct', tier: p.runtime_balance_tier });
  A.loaded = B.loaded = true;
  const reac = reactionTime(p); let last = -9, blockUntil = 0, think = 0, parryPlan = null, seen = null;
  for (let now = 0; now < 180; now += DT) {
    update(D, A, DT, now, { onActive: () => receiveHit(D, B, meleeHit(D, A), now, A) });
    update(D, B, DT, now, { onActive: () => receiveHit(D, A, meleeHit(D, B), now, B) });
    if (A.state === 'downed' || B.state === 'downed') return { win: B.state === 'downed', t: now, hp: A.hp / A.hpMax };
    // NPC wie actors.act
    const wb = weaponOf(D, B);
    if (wb.kind === 'ranged' && !B.loaded) startReload(D, B, () => true, now);
    if (B.state === 'idle' && now - last > 0.9 + reac) {
      if (p.runtime_balance_tier >= 5 && A.state === 'windup' && R() < 0.5) { startBlock(D, B, now); blockUntil = now + 0.6; }
      else { startAttack(D, B, R() < 0.2, now); last = now; }
    }
    if (B.state === 'block' && now > blockUntil) stopBlock(B);
    // Spieler
    const wa = weaponOf(D, A);
    if (wa.kind === 'ranged' && !A.loaded) startReload(D, A, () => true, now);
    if (policy === 'light' && A.state === 'idle') startAttack(D, A, false, now);
    if (policy === 'heavy' && A.state === 'idle') startAttack(D, A, true, now);
    if (policy === 'block' || policy === 'parry') {
      const threat = B.state === 'windup' && wb.kind !== 'ranged' || B.state === 'active';
      if (policy === 'parry' && B.state === 'windup' && B.attack.id !== seen) { seen = B.attack.id; parryPlan = R() < 0.6 ? 'parry' : 'block'; } // 60 % getroffene Paraden
      if (policy === 'parry' && B.state === 'windup' && parryPlan === 'parry') { if (A.state === 'block') stopBlock(A); if (B.attack.windup - B.t < 0.1) startParry(D, A, now); }
      else if (threat) { if (A.state === 'idle') startBlock(D, A, now); }
      else { if (A.state === 'block') stopBlock(A); if (A.state === 'idle' && ['recovery', 'stagger', 'block', 'idle', 'reload'].includes(B.state)) startAttack(D, A, false, now); }
    }
  }
  return { win: false, t: 180, hp: A.hp / A.hpMax, timeout: true };
}
const run = (pl, n, pol) => { const r = Array.from({ length: N }, (_, i) => duel(pl, n, pol, i + 1)); const w = r.filter((x) => x.win); return { rate: w.length / N, t: med(w.map((x) => x.t)), hp: med(w.map((x) => x.hp)), to: r.filter((x) => x.timeout).length }; };

console.log('## 1. Waffen: Schaden pro Sekunde (leicht, Fertigkeit 50) | Dauer-DPS ist durch Ausdauer begrenzt (Regeneration erst nach ' + D.combat.regen_delay_s + ' s Pause)');
console.log('id | Zyklus s | DPS Stoff | DPS mittel | DPS elite | Schaden/Ausdauer mittel | Schläge bis leer | Haltung/s | Preis');
for (const w of D.weaponById.values()) {
  if (w.kind === 'siege') continue;
  const cyc = w.windup_s * (1 - 45 / 950) + w.active_s + w.recovery_s + (w.reload_s || 0), d = (a) => damage(w.damage, a, w.armor_penetration, { skill: 50 });
  console.log([w.id, cyc.toFixed(2), (d(2) / cyc).toFixed(1), (d(30) / cyc).toFixed(1), (d(62) / cyc).toFixed(1), (d(30) / w.stamina).toFixed(2), Math.floor(100 / w.stamina), (w.damage * 0.75 / cyc).toFixed(0), w.price_copper].join(' | '));
}
const ST = {
  Start: { hp: 100, sta: 100, w: 'club', a: 'cloth', s: 'none', skill: 5 },
  Frueh: { hp: 110, sta: 105, w: 'sword', a: 'gambeson', s: 'buckler', skill: 30 },
  Mitte: { hp: 130, sta: 115, w: 'sword', a: 'medium', s: 'shield', skill: 60 },
  Spaet: { hp: 176, sta: 138, w: 'greatsword', a: 'elite', s: 'none', skill: 95 },
};
const EN = ['Zombie', 'Skelettkrieger', 'Straßenschläger', 'Milizsoldat', 'Stadtwache', 'Söldner (Standard)', 'Legionär', 'Gardist', 'Kommandant der Garde', 'Präfekt der Eisenwacht', 'Blut-/Schattenchampion', 'Blut-Berserker', 'Torwächter-Golem'].filter(prof);
console.log('\n## 2. Spielerstufe gegen Gegner: Siegquote % (Median Kampfdauer s) für leicht / schwer / Block / Parade60');
for (const [n, pl] of Object.entries(ST)) { console.log('### ' + n + ' ' + JSON.stringify(pl)); for (const e of EN) console.log(prof(e).runtime_balance_tier + ' ' + e + ': ' + ['light', 'heavy', 'block', 'parry'].map((po) => { const r = run(pl, e, po); return Math.round(r.rate * 100) + '%' + (r.t ? ' (' + r.t.toFixed(0) + 's)' : '') + (r.to ? ' ZEIT' + r.to : ''); }).join(' / ')); }
console.log('\n## 3. Waffenvergleich: Mitte-Werte, ohne Schild, gegen Söldner / Legionär / Gardist, leichte Angriffe');
for (const w of D.weaponById.values()) if (w.kind !== 'siege') console.log(w.id + ': ' + ['Söldner (Standard)', 'Legionär', 'Gardist'].map((e) => { const r = run({ ...ST.Mitte, w: w.id, s: 'none' }, e, 'light'); return Math.round(r.rate * 100) + '%' + (r.t ? ' ' + r.t.toFixed(0) + 's' : ''); }).join(' | '));
console.log('\n## 4. Rüstungsvergleich: Mitte-Werte gegen Legionär / Gardist');
for (const a of ['cloth', 'gambeson', 'light', 'medium', 'heavy', 'elite', 'shieldheavy']) console.log(a + ': ' + ['Legionär', 'Gardist'].map((e) => Math.round(run({ ...ST.Mitte, a }, e, 'light').rate * 100) + '%').join(' | '));
console.log('\n## 5. Endgegner: Hauptgeschichte allein ergibt Stufe 12 (122 Leben, 111 Ausdauer), Fertigkeit 60');
const L12 = { hp: 122, sta: 111, w: 'sword', a: 'medium', s: 'shield', skill: 60 };
for (const w of ['sword', 'rapier']) for (const a of ['medium', 'heavy']) console.log(w + '/' + a + ': ' + ['light', 'heavy', 'block', 'parry'].map((po) => { const r = run({ ...L12, w, a }, 'Meister-Nekromant', po); return Math.round(r.rate * 100) + '%'; }).join(' / '));
