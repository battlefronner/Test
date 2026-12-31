// Kampfmodell v17 (03_KAMPF, 04_MAGIE). Reines Modell ohne Darstellung: dieselbe Logik fuer
// First und Third Person, fuer Spieler und NPCs. Zeitangaben in Sekunden.
import { damage as dmgFormula, block as blockFormula, poiseMax, poiseDamage, angleTo, clamp } from './rules.js';

const SKILL_OF_KIND = { unarmed: 'onehand', melee: 'onehand', natural: 'onehand', ranged: 'bow', siege: 'command' };
export function skillForWeapon(w) {
  if (!w) return 'onehand';
  if (['greatsword', 'flamberge', 'hammer', 'axe'].includes(w.id)) return 'twohand';
  if (['spear', 'pike', 'halberd', 'glaive', 'staff'].includes(w.id)) return 'polearm';
  if (w.id === 'crossbow') return 'crossbow';
  if (['arquebus', 'musket', 'shieldmusket'].includes(w.id)) return 'firearm';
  return SKILL_OF_KIND[w.kind] || 'onehand';
}

let actionCounter = 0;
export const newActionId = (prefix) => prefix + ':' + (++actionCounter);

export function makeFighter(D, o) {
  const armor = D.armorById.get(o.armorId || 'cloth');
  const f = {
    id: o.id, x: o.x || 0, y: o.y || 0, yaw: o.yaw || 0,
    hp: o.hp ?? D.combat.hp_start, hpMax: o.hpMax ?? o.hp ?? D.combat.hp_start,
    stamina: o.stamina ?? D.combat.stamina_start, staminaMax: o.staminaMax ?? o.stamina ?? D.combat.stamina_start,
    mana: o.mana ?? D.combat.mana_start, manaMax: o.manaMax ?? o.mana ?? D.combat.mana_start,
    weaponId: o.weaponId || 'fists', armorId: armor.id, shieldId: o.shieldId || 'none',
    skills: o.skills || null, combatSkill: o.combatSkill ?? 5, durability: o.durability ?? 100,
    poiseBonus: o.poiseBonus || 0, construct: !!o.construct, undead: !!o.undead, elite: !!o.elite, tier: o.tier || 1,
    state: 'idle', t: 0, attack: null, loaded: false, reloadProgress: 0,
    effects: {}, cooldowns: {}, lastActionAt: -99, lastHitAt: -99, lastCastAt: -99,
    hitBy: new Set(), hitsConfirmed: 0, blocksDone: 0, inCombat: false, riposte: false, open: 0, knownSpells: new Set(o.spells || []),
    damageDealtMult: o.damageDealtMult || 1, damageTakenMult: o.damageTakenMult || 1, log: [],
  };
  f.poiseMax = poiseMax(armor.armor, f.poiseBonus);
  f.poise = f.poiseMax;
  return f;
}

export const weaponOf = (D, f) => D.weaponById.get(f.weaponId);
const skillValue = (f, w) => (f.skills ? f.skills[skillForWeapon(w)] ?? 5 : f.combatSkill);
const busy = (f) => !['idle', 'block'].includes(f.state);

function setState(f, s) { f.state = s; f.t = 0; }

// ---------------------------------------------------------------- Aktionen
export function startAttack(D, f, heavy, now) {
  const w = weaponOf(D, f);
  const folge = f.fluss && f.state === 'recovery' && f.attack && w.kind !== 'ranged' && f.t >= f.attack.recovery * 0.45; // Spieler: der naechste Hieb faellt aus dem Schwung (D-224)
  if (f.state !== 'idle' && !folge) return { ok: false, why: 'busy' };
  if (w.kind === 'ranged' && !f.loaded) return { ok: false, why: 'empty' };
  const cost = w.stamina * (heavy ? w.heavy_stamina_multiplier : 1);
  if (f.stamina < cost) return { ok: false, why: 'stamina' };
  f.stamina -= cost;
  const mastery = 1 - Math.min(0.1, Math.max(0, (skillValue(f, w) - 5) / 950)); // max 10% schnelleres Ausholen
  f.attack = { id: newActionId(f.id), heavy, windup: w.windup_s * (heavy ? w.heavy_windup_multiplier : 1) * mastery * (f.fluss && w.kind !== 'ranged' ? 0.85 : 1),
    active: w.active_s, recovery: w.recovery_s * (heavy ? 1.2 : 1), hits: new Set(), fired: false, riposte: f.riposte };
  f.riposte = false;
  f.lastActionAt = now;
  f.inCombat = true;
  setState(f, 'windup');
  return { ok: true, actionId: f.attack.id };
}

/** Gehaltener Angriff: macht aus dem laufenden leichten Ausholen einen schweren Hieb. gesamt = Zeit vom Druecken bis zum Treffer */
export function verstaerken(D, f, seit, gesamt) {
  const w = weaponOf(D, f), A = f.attack; if (f.state !== 'windup' || !A || A.heavy || w.kind === 'ranged') return false;
  const mehr = w.stamina * (w.heavy_stamina_multiplier - 1); if (f.stamina < mehr) return false; f.stamina -= mehr;
  const leicht = A.windup / w.windup_s; A.heavy = true; A.recovery = w.recovery_s * 1.2; A.windup = Math.max(0.1, gesamt + w.windup_s * w.heavy_windup_multiplier * leicht - seit); setState(f, 'windup'); return true;
}

export function startBlock(D, f, now) { if (f.state !== 'idle') return false; setState(f, 'block'); f.lastActionAt = now; return true; }
export function stopBlock(f) { if (f.state === 'block') setState(f, 'idle'); }

export function startParry(D, f, now) {
  if (!['idle', 'block'].includes(f.state) || (f.cooldowns.parry || 0) > now) return false;
  if (f.stamina < D.combat.parry_cost) return false;
  f.stamina -= D.combat.parry_cost;
  f.cooldowns.parry = now + D.combat.parry_cd_s;
  f.lastActionAt = now;
  setState(f, 'parry');
  return true;
}

export function startDodge(D, f, now) {
  const fenster = f.state === 'recovery' && f.attack && f.t >= f.attack.recovery * 0.6; // 03: Ausweichfenster am Ende der Erholung
  if ((busy(f) && !fenster) || (f.cooldowns.dodge || 0) > now) return false;
  if (f.stamina < D.combat.dodge_stamina) return false;
  f.stamina -= D.combat.dodge_stamina;
  f.attack = null;
  f.cooldowns.dodge = now + D.combat.dodge_cd_s;
  f.lastActionAt = now;
  setState(f, 'dodge');
  return true;
}

// hasAmmo: () => bool ; Munition wird erst bei Vollendung ueber consumeAmmo() verbraucht.
export function startReload(D, f, hasAmmo, now) {
  const w = weaponOf(D, f);
  if (w.kind !== 'ranged' || f.loaded || f.state !== 'idle' || !hasAmmo()) return false;
  f.reloadProgress = 0;
  f.lastActionAt = now;
  setState(f, 'reload');
  return true;
}

export function startCast(D, f, spellId, now, { skillMagic = 5 } = {}) {
  const sp = D.spellById.get(spellId);
  if (!sp || !f.knownSpells.has(spellId)) return { ok: false, why: 'unknown' };
  if (f.state !== 'idle') return { ok: false, why: 'busy' };
  if (now - f.lastCastAt < 0.5) return { ok: false, why: 'gcd' };
  if ((f.cooldowns['spell:' + spellId] || 0) > now) return { ok: false, why: 'cooldown' };
  if (skillMagic < sp.min_magic_skill) return { ok: false, why: 'skill' };
  if (f.mana < sp.mana_cost) return { ok: false, why: 'mana' };
  f.mana -= sp.mana_cost;
  f.cast = { spell: sp, id: newActionId(f.id + ':cast') };
  f.lastCastAt = now; f.lastActionAt = now;
  setState(f, 'cast');
  return { ok: true, actionId: f.cast.id };
}

// ---------------------------------------------------------------- Zeitfortschritt
// cb: { onActive(f), onReloaded(f), onCastComplete(f, cast), consumeAmmo(f) }
export function update(D, f, dt, now, cb = {}) {
  const C = D.combat;
  f.t += dt;
  const w = weaponOf(D, f);
  switch (f.state) {
    case 'windup': if (f.t >= f.attack.windup) { setState(f, 'active'); if (w.kind === 'ranged' && !f.attack.fired) { f.attack.fired = true; f.loaded = false; } cb.onActive && cb.onActive(f); } break;
    case 'active': cb.onActiveFrame && cb.onActiveFrame(f); if (f.attack && f.t >= f.attack.active) setState(f, 'recovery'); break;
    case 'recovery': if (f.t >= f.attack.recovery) { f.attack = null; setState(f, 'idle'); } break;
    case 'parry': if (f.t >= C.parry_window_s) setState(f, 'parry_recovery'); break;
    case 'parry_recovery': if (f.t >= C.parry_recovery_s) setState(f, 'idle'); break;
    case 'dodge': if (f.t >= C.dodge_duration_s) setState(f, 'idle'); break;
    case 'reload':
      f.reloadProgress = f.t;
      if (f.t >= w.reload_s) { if (cb.consumeAmmo ? cb.consumeAmmo(f) : true) f.loaded = true; f.reloadProgress = 0; setState(f, 'idle'); cb.onReloaded && cb.onReloaded(f); }
      break;
    case 'cast': if (f.t >= f.cast.spell.cast_s) { const c = f.cast; f.cast = null; setState(f, 'idle'); f.cooldowns['spell:' + c.spell.id] = now + c.spell.cooldown_s; cb.onCastComplete && cb.onCastComplete(f, c); } break;
    case 'stagger': if (f.t >= f.staggerFor) setState(f, 'idle'); break;
    default: break;
  }
  if (f.open > 0) f.open = Math.max(0, f.open - dt);
  // Ausdauer (keine negativen Werte)
  if (f.state !== 'downed' && now - f.lastActionAt >= C.regen_delay_s && !['windup', 'active', 'dodge'].includes(f.state)) {
    const rate = f.state === 'block' ? C.stamina_regen_blocking_s : (f.inCombat ? C.stamina_regen_combat_s : C.stamina_regen_out_s);
    f.stamina = Math.min(f.staminaMax, f.stamina + rate * (f.atem || 1) * dt);
  }
  // Haltung: 2 s nach letztem Treffer 18/s
  if (now - f.lastHitAt >= 2) f.poise = Math.min(f.poiseMax, f.poise + 18 * dt);
  // Mana: ausserhalb Kampf 3/s nach 4 s ohne Zauber, im Kampf 0,5/s
  if (f.state !== 'downed') {
    if (!f.inCombat && now - f.lastCastAt >= 4) f.mana = Math.min(f.manaMax, f.mana + 3 * (f.geist || 1) * dt);
    else if (f.inCombat) f.mana = Math.min(f.manaMax, f.mana + 0.5 * (f.geist || 1) * dt);
  }
  for (const k of Object.keys(f.effects)) if (f.effects[k].until <= now) delete f.effects[k];
  if (now - Math.max(f.lastActionAt, f.lastHitAt) > 6) f.inCombat = false;
}

// Ruestungswechsel: Haltung folgt dem Panzerungswert (Anteil bleibt erhalten)
// factor: Verletzung (08: leicht -10 % Haltung)
export function setArmor(D, f, armorId, factor = 1) {
  const share = f.poiseMax > 0 ? f.poise / f.poiseMax : 1;
  f.armorId = armorId;
  f.poiseMax = poiseMax(D.armorById.get(armorId).armor, f.poiseBonus) * factor;
  f.poise = f.poiseMax * share;
}

// D (optional): dann zaehlt auch der Beweglichkeitsabzug der Ruestung (Spieler; NPC-Tempo steht im Profil)
export function moveFactor(f, D = null) {
  let m = { block: 0.45, reload: 0.45, cast: 0.35, stagger: 0, downed: 0, parry_recovery: 0.6 }[f.state] ?? 1;
  if (f.effects.bind) m *= 1 - f.effects.bind.factor;
  if (D) m *= 1 - (D.armorById.get(f.armorId).mobility_penalty || 0);
  return m;
}

export function dodgeInvulnerable(D, f) {
  const [a, b] = D.combat.dodge_invulnerability_s;
  return f.state === 'dodge' && f.t >= a && f.t <= b;
}

// ---------------------------------------------------------------- Treffer
// Baut einen Treffer fuer die aktuelle Angriffsaktion des Angreifers.
export function meleeHit(D, att) {
  const w = weaponOf(D, att);
  return { attackerId: att.id, actionId: att.attack.id, kind: w.kind === 'ranged' ? 'projectile' : 'melee', parryable: w.kind !== 'siege' && w.id !== 'golem_fist',
    base: w.damage * (att.attack.riposte ? 1.3 : 1) * att.damageDealtMult, penetration: w.armor_penetration, heavy: att.attack.heavy, heavyMult: w.heavy_multiplier,
    skill: skillValue(att, w), durability: att.durability, fromX: att.x, fromY: att.y, range: w.range_m };
}

function staggerTarget(f, secs, now) {
  if (f.state === 'cast' && f.cast) { f.mana = Math.min(f.manaMax, f.mana + f.cast.spell.mana_cost * 0.5); f.cast = null; } // 50% zurueck
  if (f.state === 'reload') f.reloadProgress = 0; // Fortschritt verloren
  f.attack = null;
  f.staggerFor = secs;
  setState(f, 'stagger');
}

// Ergebnis: { result: 'ignored'|'dodged'|'parried'|'blocked'|'guardbreak'|'hit'|'absorbed', damage, downed }
export function receiveHit(D, tgt, hit, now, attacker = null) {
  if (tgt.state === 'downed') return { result: 'ignored', damage: 0 };
  if (tgt.hitBy.has(hit.actionId)) return { result: 'ignored', damage: 0 }; // eine Aktion trifft ein Ziel hoechstens einmal
  tgt.hitBy.add(hit.actionId);
  if (tgt.hitBy.size > 256) tgt.hitBy = new Set([...tgt.hitBy].slice(-128));
  tgt.inCombat = true;
  tgt.hitFrom = Math.atan2(hit.fromX - tgt.x, hit.fromY - tgt.y); tgt.hitHeavy = !!hit.heavy; // fuer Rueckstoss und Trefferhaltung
  if (dodgeInvulnerable(D, tgt)) return { result: 'dodged', damage: 0 };
  const frontal = angleTo(tgt.yaw, tgt.x, tgt.y, hit.fromX, hit.fromY) <= D.combat.block_arc_deg / 2;
  const armor = D.armorById.get(tgt.armorId);
  const shield = D.shieldById.get(tgt.shieldId);
  // Parade: nur Nahkampf, parierbar, frontal, innerhalb des Fensters
  if (tgt.state === 'parry' && hit.kind === 'melee' && hit.parryable && frontal) {
    if (attacker) { staggerTarget(attacker, D.combat.parry_enemy_stagger_s, now); attacker.open = D.combat.parry_enemy_stagger_s; }
    tgt.riposte = true;
    setState(tgt, 'idle');
    return { result: 'parried', damage: 0 };
  }
  let raw;
  if (hit.kind === 'spell') raw = Math.max(1, Math.round(hit.base * (1 - (hit.effect === 'fire' ? (armor.fire_resistance_pct || 0) / 100 : 0))));
  else raw = dmgFormula(hit.base, armor.armor, hit.penetration, { skill: hit.skill, durability: hit.durability, heavy: hit.heavy, heavyMult: hit.heavyMult, back: !frontal, weakpoint: hit.weakpoint || 1 });
  raw = Math.max(1, Math.round(raw * tgt.damageTakenMult));
  let result = 'hit', dmg = raw, poiseHit = poiseDamage(hit.base, hit.heavy);
  if (tgt.state === 'block' && frontal && hit.kind !== 'spell') {
    const hasShield = shield && shield.id !== 'none';
    const pct = hasShield ? shield.block_pct : (hit.kind === 'melee' ? 0.65 : 0); // Fernbeschuss nur mit Schild
    if (pct > 0) {
      const [after, stam, broken] = blockFormula(raw, tgt.stamina, hasShield ? shield.stability : 0, pct, true);
      tgt.stamina = stam; dmg = after; tgt.blocksDone++;
      result = broken ? 'guardbreak' : 'blocked';
      poiseHit = broken ? 0 : poiseHit * 0.3;
      if (broken) staggerTarget(tgt, D.combat.guard_break_stagger_s, now);
    }
  }
  // Schutzfeld / Schild-Zauber
  if (tgt.effects.field) dmg = Math.round(dmg * 0.7);
  if (tgt.effects.ward && dmg > 0) {
    const ab = Math.min(tgt.effects.ward.amount, dmg);
    tgt.effects.ward.amount -= ab; dmg -= ab;
    if (tgt.effects.ward.amount <= 0) delete tgt.effects.ward;
    if (dmg === 0 && result === 'hit') result = 'absorbed';
  }
  if (tgt.effects.weaken && hit.kind !== 'spell') dmg = Math.round(dmg * 1); // Schwaechung wirkt auf Ausgehendes (siehe damageDealtMult)
  tgt.hp = Math.max(0, tgt.hp - dmg);
  tgt.lastHitAt = now;
  if (attacker && dmg > 0) { attacker.hitsConfirmed++; if (attacker.hitsConfirmed % 10 === 0) attacker.durability = Math.max(0, attacker.durability - 1); }
  if (tgt.hp <= 0) { tgt.attack = null; tgt.cast = null; setState(tgt, 'downed'); return { result, damage: dmg, downed: true }; }
  if (result === 'hit' || result === 'absorbed') {
    tgt.poise -= poiseHit;
    if (tgt.poise <= 0) { staggerTarget(tgt, 0.65, now); tgt.poise = tgt.poiseMax; result = 'stagger'; }
  }
  return { result, damage: dmg, downed: false };
}

// ---------------------------------------------------------------- Zauberwirkung
// target: Fighter oder null; ctx.los(caster, target) muss Sichtlinie bestaetigen.
export function applySpell(D, caster, cast, target, now, ctx = {}) {
  const sp = cast.spell;
  const inRange = (t) => t && Math.hypot(t.x - caster.x, t.y - caster.y) <= sp.range_m + 0.01 && (!ctx.los || ctx.los(caster, t));
  switch (sp.id) {
    case 'flame': {
      if (!inRange(target) || target === caster) return { ok: false, why: 'target' };
      return { ok: true, hit: receiveHit(D, target, { attackerId: caster.id, actionId: cast.id, kind: 'spell', effect: 'fire', base: sp.amount * caster.damageDealtMult, fromX: caster.x, fromY: caster.y }, now, caster) };
    }
    case 'banish': {
      if (!inRange(target) || !target.undead) return { ok: false, why: 'target' };
      return { ok: true, hit: receiveHit(D, target, { attackerId: caster.id, actionId: cast.id, kind: 'spell', effect: 'holy', base: sp.amount, fromX: caster.x, fromY: caster.y }, now, caster) };
    }
    case 'ward': { const t = target && inRange(target) ? target : caster; t.effects.ward = { amount: 55, until: now + sp.duration_s }; return { ok: true }; }
    case 'heal': {
      const t = target && inRange(target) ? target : caster;
      if (t.state === 'downed' || t.hp <= 0) return { ok: false, why: 'no_revival' };
      if (t.construct || t.undead) return { ok: false, why: 'target' };
      t.hp = Math.min(t.hpMax, t.hp + sp.amount); return { ok: true };
    }
    case 'bind': {
      if (!inRange(target)) return { ok: false, why: 'target' };
      const dur = sp.duration_s * (target.tier >= 10 ? 0.25 : target.elite ? 0.5 : 1);
      target.effects.bind = { factor: 0.65, until: now + dur }; return { ok: true };
    }
    case 'defense': { caster.effects.field = { until: now + sp.duration_s, radius: 4 }; return { ok: true }; }
    case 'blood_boost': { const t = target && inRange(target) ? target : caster; if (t.construct || t.undead) return { ok: false, why: 'target' }; t.effects.boost = { until: now + sp.duration_s }; return { ok: true }; }
    case 'blood_weaken': { if (!inRange(target) || target.construct || target.undead) return { ok: false, why: 'target' }; target.effects.weaken = { until: now + sp.duration_s }; return { ok: true }; }
    default: return { ok: false, why: 'special' }; // 'raise' nur ueber Plage-/Endgame-Regeln
  }
}

// Effektive Schadensmultiplikatoren aus Staerkung/Schwaechung (nicht stapelbar, hoechster Wert)
export function outgoingMult(f) { return (f.effects.boost ? 1.15 : 1) * (f.effects.weaken ? 0.85 : 1); }
export { clamp };
