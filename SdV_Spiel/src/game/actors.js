// Nahe Darstellung der Personen (06_NPC "Nah"): Records aus dem Weltzustand werden im Umkreis von 180 m
// als Figuren dargestellt (Hysterese 230 m, 10 s). Kampf ueber dasselbe Kernmodell wie der Spieler.
import { mat, toV } from './scene.js';
import { TEX, makeTextures } from './look.js';
import { makeFighter, startAttack, startBlock, stopBlock, startReload, startCast, applySpell, update as updFighter, meleeHit, receiveHit, weaponOf } from '../core/combat.js';
import { decide, canSee, reactionTime } from '../core/ai.js';
import { materialize, hourOf } from '../core/world.js';
import { UNDEAD } from '../core/sim.js';
import { wanted } from '../core/politics.js';
const THREE = window.THREE;

// Fraktionsoptik als Implementierungsdefault (10_ART): Farben/Silhouetten, keine Logos
const LOOK = {
  1: { cloth: 0x7a1a14, accent: 0xc9a040 }, 2: { cloth: 0xc8c0b0, accent: 0x8a8a90 }, 3: { cloth: 0x4a2a1e, accent: 0x6a1a14 },
  4: { cloth: 0x707070, accent: 0x505050 }, 5: { cloth: 0xc8ccd2, accent: 0xe8eaee, helmet: true }, 6: { cloth: 0x5a5a60, accent: 0x8a6a3a },
  7: { cloth: 0x3a3a6a, accent: 0x8a8ac0 }, 8: { cloth: 0x8a8070, accent: 0x6a8aa0 }, 9: { cloth: 0x2a1a1e, accent: 0x6a0a0a },
  10: { cloth: 0x5a4030, accent: 0x7a6a50 }, 11: { cloth: 0xb09a70, accent: 0x7a5a30 }, 12: { cloth: 0x5a4a3a, accent: 0x9a8a5a },
  13: { cloth: 0x4a4038, accent: 0x5a5048 }, 14: { cloth: 0x2a2a3a, accent: 0xc9a040 }, 15: { cloth: 0x3a3632, accent: 0x5a5650 },
  16: { cloth: 0x6a4a30, accent: 0x3a3a3a }, 17: { cloth: 0x5a4a30, accent: 0x7a3a2a }, 18: { cloth: 0x7a6a50, accent: 0x5a4a30 },
  19: { cloth: 0x3a4a2a, accent: 0x7d8a62, skin: 0x7d8a62 }, 0: { cloth: 0x6a6050, accent: 0x5a5040 },
};
const GEAR = { spear: 'stange', pike: 'stange', halberd: 'stange', glaive: 'stange', staff: 'stange', bayonet: 'stange',
  sword: 'klinge', sabre: 'klinge', rapier: 'klinge', knife: 'klinge', club: 'knueppel', hammer: 'knueppel', axe: 'axt',
  greatsword: 'grossklinge', flamberge: 'grossklinge', bow: 'bogen', crossbow: 'armbrust', arquebus: 'gewehr', musket: 'gewehr', shieldmusket: 'gewehr', sling: 'knueppel' };

export function makeHumanoid({ cloth, accent, skin = 0xb08a70, weapon = 'fists', shield = 'none', hunch = false, scale = 1, helmet = false }) {
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const meshes = [];
  const part = (geo, color, parent, x, y, z) => { if (!TEX.cloth) makeTextures(); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.9, map: TEX.cloth })); m.position.set(x, y, z); m.castShadow = true; parent.add(m); meshes.push(m); return m; };
  const pivot = (parent, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };
  const torso = part(new THREE.BoxGeometry(0.46, 0.62, 0.26), cloth, root, 0, 1.18, 0);
  part(new THREE.BoxGeometry(0.48, 0.12, 0.28), accent, root, 0, 0.92, 0);
  const head = part(new THREE.SphereGeometry(0.15, 12, 10), helmet ? accent : skin, root, 0, 1.64, 0);
  const legL = pivot(root, -0.12, 0.88, 0), legR = pivot(root, 0.12, 0.88, 0);
  part(new THREE.BoxGeometry(0.16, 0.86, 0.18), cloth, legL, 0, -0.43, 0); part(new THREE.BoxGeometry(0.16, 0.86, 0.18), cloth, legR, 0, -0.43, 0);
  const armL = pivot(root, -0.31, 1.44, 0), armR = pivot(root, 0.31, 1.44, 0);
  part(new THREE.BoxGeometry(0.12, 0.62, 0.14), cloth, armL, 0, -0.31, 0); part(new THREE.BoxGeometry(0.12, 0.62, 0.14), cloth, armR, 0, -0.31, 0);
  const kind = GEAR[weapon];
  const wood = 0x4a2e1a, steel = 0x8a8a90;
  if (kind === 'stange') { const s = part(new THREE.BoxGeometry(0.04, 0.04, 2.0), wood, armR, 0, -0.6, 0.55); part(new THREE.ConeGeometry(0.05, 0.22, 4), steel, s, 0, 0, 1.1).rotation.x = Math.PI / 2; }
  else if (kind === 'klinge') part(new THREE.BoxGeometry(0.04, 0.05, 0.85), steel, armR, 0, -0.6, 0.4);
  else if (kind === 'grossklinge') part(new THREE.BoxGeometry(0.05, 0.06, 1.3), steel, armR, 0, -0.6, 0.6);
  else if (kind === 'knueppel' || kind === 'axt') part(new THREE.BoxGeometry(0.08, 0.08, 0.62), wood, armR, 0, -0.6, 0.28);
  else if (kind === 'bogen' || kind === 'armbrust' || kind === 'gewehr') part(new THREE.BoxGeometry(0.06, 0.08, 0.9), wood, armR, 0, -0.6, 0.35);
  if (shield === 'tower') part(new THREE.BoxGeometry(0.07, 1.2, 0.6), accent, armL, -0.08, -0.5, 0.05);
  else if (shield !== 'none') part(new THREE.BoxGeometry(0.06, 0.6, 0.48), wood, armL, -0.08, -0.38, 0.05);
  if (hunch) { root.rotation.x = 0.32; armL.rotation.x = armR.rotation.x = -1.35; }
  g.scale.setScalar(scale);
  return { group: g, root, torso, head, armL, armR, legL, legR, meshes, cloth, hunch, phase: Math.random() * 6 };
}

export function animate(h, moving, dt, attacking, blocking) {
  h.phase += dt * (moving ? 9 : 0);
  const sw = moving ? Math.sin(h.phase) * 0.6 : 0;
  h.legL.rotation.x = sw; h.legR.rotation.x = -sw;
  if (h.hunch) { h.armL.rotation.x = -1.35 + sw * 0.15; h.armR.rotation.x = attacking ? -2.0 : -1.35 - sw * 0.15; return; }
  h.armL.rotation.x = blocking ? -1.2 : -sw * 0.8;
  h.armR.rotation.x = attacking ? -1.9 : sw * 0.8;
}

export class Actors {
  constructor(game) {
    this.g = game; this.live = new Map(); // entityId -> actor
    this.nextScan = 0;
  }
  get D() { return this.g.D; } get W() { return this.g.W; }

  scan(now) {
    const D = this.D, W = this.W, P = W.player;
    const lod = D.sim.lod;
    // Personen aus Bevoelkerung materialisieren, wenn Ort in Naehe (persistente IDs)
    for (const l of D.locations) {
      const d = Math.hypot(l.x_m - P.pos.x, l.y_m - P.pos.y);
      if (d < lod.near_enter_m + 60) materialize(D, W, l.id, l.type === 'hq' ? 10 : 6);
    }
    for (const e of Object.values(W.entities)) {
      if (!e.alive || e.status === 'captured' || e.status === 'inactive') continue;
      if (e.requiresFlag && !W.flags[e.requiresFlag]) continue;
      const d = Math.hypot(e.pos.x - P.pos.x, e.pos.y - P.pos.y);
      const a = this.live.get(e.id);
      if (!a && d < lod.near_enter_m && this.live.size < lod.near_actor_budget) this.spawn(e);
      if (a) {
        if (d > lod.near_leave_m) { a.farSince = a.farSince || now; if (now - a.farSince > lod.leave_delay_real_s && a.f.state !== 'windup' && a.f.state !== 'active') this.despawn(a); }
        else a.farSince = 0;
      }
    }
  }

  spawn(e) {
    const D = this.D, p = D.profileById.get(e.profile);
    const look = LOOK[e.faction] || LOOK[0];
    const undead = UNDEAD.test(e.role);
    const h = makeHumanoid({ cloth: look.cloth, accent: look.accent, skin: look.skin, weapon: e.weapon || p.weapon_id, shield: e.shield || p.shield_id,
      hunch: undead && /Zombie/.test(e.role), helmet: look.helmet, scale: (p.height_m || 1.8) / 1.8 });
    h.meshes.forEach((m) => { m.userData.entityId = e.id; });
    this.g.world.scene.add(h.group);
    const f = makeFighter(D, { id: e.id, x: e.pos.x, y: e.pos.y, yaw: e.yaw || 0, hp: e.hp, hpMax: p.hp, stamina: p.stamina, mana: p.mana, weaponId: e.weapon || p.weapon_id || 'fists',
      armorId: e.armor || p.armor_id || 'cloth', shieldId: e.shield || p.shield_id || 'none', combatSkill: e.skill, poiseBonus: p.poise_bonus || 0, undead, construct: p.body_kind === 'construct', tier: p.runtime_balance_tier || 1, spells: p.spells });
    if ((weaponOf(D, f) || {}).kind === 'ranged') f.loaded = true;
    const a = { e, p, h, f, home: { ...e.pos }, target: null, intent: 'routine', nextThink: 0, wander: null, speed: p.walk_m_s || 2.1, run: p.run_m_s || 4.2, reaction: reactionTime(p), farSince: 0 };
    this.live.set(e.id, a);
    this.place(a);
  }

  despawn(a) { this.flush(a); this.g.world.scene.remove(a.h.group); this.live.delete(a.e.id); }
  flush(a) { const e = a.e; e.pos = { x: a.f.x, y: a.f.y }; e.yaw = a.f.yaw; e.hp = a.f.hp; e.lastSeen = this.W.time; e.version++; }
  flushAll() { for (const a of this.live.values()) this.flush(a); }
  clear() { for (const a of [...this.live.values()]) { this.g.world.scene.remove(a.h.group); } this.live.clear(); }

  place(a) {
    const T = this.g.terrain, ug = this.g.world.underground;
    let h = T.height(a.f.x, a.f.y);
    if (a.e.location === 'schinder' && ug) h = ug.base;
    a.h.group.position.copy(toV(a.f.x, a.f.y, h));
    a.h.group.rotation.y = -a.f.yaw + Math.PI;
    // Zu-Boden-Gehen ueber ca. 0,6 s statt sofortigem Umkippen; Taumeln bei stagger
    const tgt = a.f.state === 'downed' ? -Math.PI / 2 : (a.h.hunch ? 0.32 : 0) + (a.f.state === 'stagger' ? -0.25 : 0);
    a.h.fall = a.h.fall ?? tgt; a.h.fall += (tgt - a.h.fall) * Math.min(1, 0.12);
    a.h.root.rotation.x = a.h.fall;
    a.h.root.position.y = a.f.state === 'downed' ? 0.2 * Math.min(1, -a.h.fall / (Math.PI / 2)) : 0;
  }

  hostileToPlayer(a) {
    const W = this.W, e = a.e;
    if (e.hostile || e.spar) return true;
    if (UNDEAD.test(e.role)) return W.flags.active_plague;
    // Verhaftungsversuch: Wachen der zustaendigen Kontrolle bei schwerem bekanntem Delikt (02: Recht)
    const L = W.locations[W.player.location];
    if (L && L.controller === e.faction && a.p.ai_role !== 'civilian' && a.p.ai_role !== 'merchant' && wanted(W, e.faction)) return true;
    return (W.player.rep[e.faction] || 0) <= -50;
  }

  update(dt, now) {
    const D = this.D, W = this.W, G = this.g, P = W.player, pf = G.player.f;
    if (now >= this.nextScan) { this.nextScan = now + 0.5; this.scan(now); }
    const playerTarget = pf;
    let meleeOnPlayer = 0;
    for (const a of this.live.values()) {
      const f = a.f;
      updFighter(D, f, dt, now, {
        onActive: (att) => this.resolveAttack(a, now),
        onCastComplete: (ff, cast) => this.castDone(a, cast, now),
      });
      if (f.state === 'downed') { this.downed(a); this.place(a); continue; }
      // Entscheidung mit 5 Hz und Reaktionszeit
      if (now >= a.nextThink) {
        a.nextThink = now + Math.max(0.2, a.reaction);
        const los = (o, t) => !G.world.segmentBlocked(o.x, o.y, G.terrain.height(o.x, o.y) + 1.6, t.x, t.y, G.terrain.height(t.x, t.y) + 1.4);
        const pd = Math.hypot(pf.x - f.x, pf.y - f.y);
        const playerVisible = !P.captive && pd < 40 && canSee(W, D, { x: f.x, y: f.y, yaw: f.yaw }, pf, los) || (pd < 6 && !P.captive);
        let threat = null, td = Infinity;
        for (const o of this.live.values()) {
          if (o === a || o.f.state === 'downed') continue;
          if (UNDEAD.test(o.e.role) !== UNDEAD.test(a.e.role) && (UNDEAD.test(o.e.role) ? W.flags.active_plague : W.flags.active_plague)) {
            const d = Math.hypot(o.f.x - f.x, o.f.y - f.y);
            if (d < td && d < 30) { td = d; threat = o; }
          }
        }
        const hostile = this.hostileToPlayer(a);
        if (hostile && playerVisible && (!threat || pd < td)) { threat = { f: pf, isPlayer: true }; td = pd; }
        // Gefolge: Feinde des Spielers sind Bedrohungen (nur gesehene, Reichweite 30 m)
        if (a.e.following && !a.e.escortOnly) {
          const ord = W.player.retinueOrder || 'follow';
          for (const o of this.live.values()) {
            if (o === a || o.f.state === 'downed' || !this.hostileToPlayer(o) || o.e.spar) continue;
            const d = Math.hypot(o.f.x - f.x, o.f.y - f.y);
            if (d < (ord === 'attack' ? 45 : 25) && d < td && los(f, o.f)) { td = d; threat = o; }
          }
          if (ord === 'retreat') threat = null;
        }
        a.intent = decide(a.p, { threat: !!threat, threatVisible: !!threat, threatDist: td, hostileToPlayer: hostile, playerVisible, hour: hourOf(W.time) });
        a.target = threat;
        if (a.intent === 'engage' && threat && threat.isPlayer) a.engagedPlayer = true;
      }
      // 06: 00-06 Schlaf - Zivilisten sind im Haus (unsichtbar, nicht ansprechbar), Wachen bleiben im Dienst
      const asleep = a.intent === 'routine:sleep' && ['civilian', 'merchant', 'worker'].includes(a.p.ai_role) && !a.e.following && !a.e.mandatory;
      a.h.group.visible = !asleep;
      if (asleep) { a.moving = false; continue; }
      this.act(a, dt, now, () => meleeOnPlayer++ < 3);
      this.place(a);
      animate(a.h, a.moving, dt, f.state === 'windup' || f.state === 'active', f.state === 'block');
    }
  }

  act(a, dt, now, slotFree) {
    const f = a.f, G = this.g;
    a.moving = false;
    const mf = { block: 0.45, reload: 0.45, cast: 0.35, stagger: 0, downed: 0 }[f.state] ?? 1;
    const go = (tx, ty, speed, stop) => {
      const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy);
      if (d <= stop) return d;
      const s = Math.min(d - stop, speed * mf * (f.effects.bind ? 0.35 : 1) * dt);
      f.x += dx / d * s; f.y += dy / d * s; f.yaw = Math.atan2(dx, dy);
      const pos = { x: f.x, y: f.y };
      G.world.collide(pos, 0.35, G.terrain.height(f.x, f.y));
      f.x = pos.x; f.y = pos.y; a.moving = true;
      return d;
    };
    const ord = this.W.player.retinueOrder || 'follow';
    if (a.e.following && ord === 'hold' && a.e.retainer && !(a.intent === 'engage' && a.target && Math.hypot(a.target.f.x - f.x, a.target.f.y - f.y) < 4)) { a.moving = false; return; }
    if (a.e.following && a.intent !== 'flee') {
      const pf = G.player.f, d = Math.hypot(pf.x - f.x, pf.y - f.y);
      if (d > 30) { f.x = pf.x - Math.sin(pf.yaw) * 3; f.y = pf.y - Math.cos(pf.yaw) * 3; } // Geleit bleibt zusammen (Abstraktion)
      if (a.intent !== 'engage' || !a.target || a.target.isPlayer) { go(pf.x, pf.y, d > 6 ? a.run : a.speed, 2.5); return; }
    }
    if (a.intent === 'engage' && a.target) {
      const t = a.target.f;
      const w = weaponOf(this.D, f);
      const range = w.kind === 'ranged' ? 18 : w.range_m;
      const d = Math.hypot(t.x - f.x, t.y - f.y);
      const pref = w.kind === 'ranged' ? Math.max(8, a.p.preferred_combat_range_m || 12) : 0;
      if (pref && d < pref * 0.6) { const dx = f.x - t.x, dy = f.y - t.y; go(f.x + dx / d * 6, f.y + dy / d * 6, a.run, 0); } // Fernkaempfer halten Abstand
      else if (!a.target.isPlayer || slotFree() || d > 4) go(t.x, t.y, a.e.role.includes('Zombie') ? a.speed * 0.8 : a.run, pref ? pref : Math.max(0.9, range * 0.8));
      f.yaw = Math.atan2(t.x - f.x, t.y - f.y);
      if (w.kind === 'ranged' && !f.loaded && f.state === 'idle') startReload(this.D, f, () => true, now); // abstrakte NPC-Munition
      if (this.tryCast(a, d, now)) return;
      if (d <= range + 0.2 && f.state === 'idle' && (!a.lastAttack || now - a.lastAttack > 0.9 + a.reaction)) {
        if (a.p.runtime_balance_tier >= 5 && G.player.f.state === 'windup' && Math.random() < 0.5) { startBlock(this.D, f, now); a.blockUntil = now + 0.6; }
        else { startAttack(this.D, f, Math.random() < 0.2, now); a.lastAttack = now; }
      }
      if (f.state === 'block' && now > (a.blockUntil || 0)) stopBlock(f);
    } else if (a.intent === 'flee' && a.target) {
      const t = a.target.f; const dx = f.x - t.x, dy = f.y - t.y, d = Math.hypot(dx, dy) || 1;
      go(f.x + dx / d * 10, f.y + dy / d * 10, a.run, 0);
    } else {
      // Routine nach 06-Tagesplan: Arbeit am Platz, 18-22 Uhr Treffpunkt am Ortszentrum (Taverne/Feuer),
      // Ruhe/Vorbereitung langsam am Heim, Soldaten patrouillieren zwischen zwei Punkten.
      const routine = (a.intent || '').split(':')[1] || 'work';
      const civ = ['civilian', 'merchant', 'worker'].includes(a.p.ai_role);
      if (!a.wander || now > a.wander.until) {
        const L = this.D.locationById.get(a.e.location) || { x_m: a.home.x, y_m: a.home.y };
        let cx = a.home.x, cy = a.home.y, r = a.e.mandatory ? 2 : 8, stay = 6 + Math.random() * 8;
        if (routine === 'social' && civ && !a.e.mandatory) { cx = L.x_m + 4; cy = L.y_m - 6; r = 5; stay = 15; }
        else if ((routine === 'rest' || routine === 'prepare') && !a.e.mandatory) { r = 3; stay = 12; }
        else if (!civ && !a.e.mandatory && !a.e.following) { a.patrol = !a.patrol; cx = a.home.x + (a.patrol ? 12 : -12); cy = a.home.y + (a.patrol ? 6 : -6); r = 2; stay = 10; }
        a.wander = { x: cx + (Math.random() - 0.5) * r * 2, y: cy + (Math.random() - 0.5) * r * 2, until: now + stay };
      }
      a.routine = routine;
      go(a.wander.x, a.wander.y, a.speed * 0.6, 0.5);
    }
  }

  // NPC-Zauber: nur die dem Profil zugewiesenen (04); 'raise' laeuft ausschliesslich ueber die Plage-Regeln.
  tryCast(a, d, now) {
    const f = a.f, sp = (a.p.spells || []).filter((x) => x !== 'raise');
    if (!sp.length || f.state !== 'idle' || (a.nextCast || 0) > now) return false;
    const S = (id) => this.D.spellById.get(id);
    const hurt = f.hp < f.hpMax * 0.6, tu = a.target && a.target.f && a.target.f.undead;
    let pick = null;
    if (hurt && sp.includes('heal')) pick = 'heal';
    else if (!f.effects.ward && sp.includes('ward') && d < 12) pick = 'ward';
    else if (!f.effects.field && sp.includes('defense') && d < 10) pick = 'defense';
    else if (!f.effects.boost && sp.includes('blood_boost') && d < 10) pick = 'blood_boost';
    else if (tu && sp.includes('banish') && d <= S('banish').range_m) pick = 'banish';
    else if (sp.includes('flame') && d <= S('flame').range_m && d > 2) pick = 'flame';
    else if (sp.includes('bind') && d <= S('bind').range_m && !a.target.f.effects.bind) pick = 'bind';
    else if (sp.includes('blood_weaken') && d <= S('blood_weaken').range_m && !a.target.f.effects.weaken) pick = 'blood_weaken';
    if (!pick) return false;
    const r = startCast(this.D, f, pick, now, { skillMagic: 60 });
    a.nextCast = now + 2.5 + Math.random() * 2;
    return r.ok;
  }
  castDone(a, cast, now) {
    const G = this.g, f = a.f, id = cast.spell.id;
    const self = ['heal', 'ward', 'defense', 'blood_boost'].includes(id);
    const t = self ? null : a.target && a.target.f;
    const los = (c, tt) => !G.world.segmentBlocked(c.x, c.y, G.terrain.height(c.x, c.y) + 1.5, tt.x, tt.y, G.terrain.height(tt.x, tt.y) + 1.2);
    const r = applySpell(this.D, f, cast, t, now, { los });
    if (r.ok && r.hit && a.target) { if (a.target.isPlayer) G.player.receiveSpell ? G.player.receiveSpell(r.hit, a) : G.fx.hit(G.player.f, r.hit, true); else G.fx.hit(a.target.f, r.hit); }
    if (r.ok && !self && a.target && a.target.isPlayer && ['bind', 'blood_weaken'].includes(id)) G.ui.notify(a.e.role + ': ' + cast.spell.name + ' auf dich');
  }

  resolveAttack(a, now) {
    const G = this.g, f = a.f, w = weaponOf(this.D, f);
    const t = a.target;
    if (!t) return;
    const tf = t.f;
    const d = Math.hypot(tf.x - f.x, tf.y - f.y);
    const range = w.kind === 'ranged' ? 30 : w.range_m + 0.3;
    if (d > range) return;
    if (G.world.segmentBlocked(f.x, f.y, G.terrain.height(f.x, f.y) + 1.4, tf.x, tf.y, G.terrain.height(tf.x, tf.y) + 1.2)) return;
    const hit = meleeHit(this.D, f);
    if (t.isPlayer) G.player.receive(hit, a, now);
    else { const r = receiveHit(this.D, tf, hit, now, f); G.fx.hit(tf, r); }
  }

  downed(a) {
    const e = a.e;
    if (e.status === 'downed' || !e.alive) return;
    if (e.spar) { // Uebungskampf endet nicht toedlich (03_KAMPF, 08 "nonlethal arena/training")
      e.spar = false; a.f.hp = Math.round(a.f.hpMax * 0.5); a.f.state = 'idle'; a.f.t = 0; a.intent = 'routine'; a.target = null;
      this.g.onSparEnd(a, true); return;
    }
    e.status = 'downed';
    e.hp = 0;
    const W = this.W;
    // Benannte/einzigartige NPCs: Tod dauerhaft, ausser geschuetzt (Meister-Nekromant zieht sich zurueck)
    if (e.role === 'Meister-Nekromant') { e.status = 'subdued'; e.alive = true; W.flags.necromancer_subdued = true; return; }
    if (UNDEAD.test(e.role)) { e.alive = false; e.status = 'dead'; return; }
    if (a.lastHitByPlayer && !a.nonlethal) { e.alive = false; e.status = 'dead'; this.g.onNpcKilled(a); }
    else { e.status = 'downed'; }
  }

  // Treffer des Spielers verarbeiten
  playerHits(hit, now) {
    const G = this.g, out = [];
    for (const a of this.live.values()) {
      const f = a.f;
      if (f.state === 'downed') continue;
      const d = Math.hypot(f.x - hit.fromX, f.y - hit.fromY);
      if (d > (hit.range || 1.5) + 0.35) continue;
      const ang = Math.abs(((Math.atan2(f.x - hit.fromX, f.y - hit.fromY) - G.player.f.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (ang > 0.9) continue;
      if (G.world.segmentBlocked(hit.fromX, hit.fromY, G.player.feet() + 1.4, f.x, f.y, G.terrain.height(f.x, f.y) + 1.2)) continue;
      a.lastHitByPlayer = true;
      const r = receiveHit(this.D, f, hit, now, G.player.f);
      out.push({ a, r });
      G.fx.hit(f, r);
      G.onPlayerHitNpc(a, r);
    }
    return out;
  }

  nearestTalkable(px, py, maxD = 3) {
    let best = null, bd = maxD;
    for (const a of this.live.values()) {
      if (a.f.state === 'downed' || UNDEAD.test(a.e.role) || a.intent === 'engage' || !a.h.group.visible) continue;
      const d = Math.hypot(a.f.x - px, a.f.y - py);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
}
