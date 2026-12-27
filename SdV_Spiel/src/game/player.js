// Spielersteuerung (03_KAMPF "Bedienung und Perspektiven"). Beide Kameras nutzen dieselbe Figur, denselben
// Kampfzustand und dieselben Treffer; die Perspektive ist reine Darstellung.
import { makeFighter, startAttack, startBlock, stopBlock, startParry, startDodge, startReload, startCast, update as updFighter,
  meleeHit, receiveHit, applySpell, moveFactor, setArmor, weaponOf, outgoingMult } from '../core/combat.js';
import { makeHumanoid, animate } from './actors.js';
import { toV } from './scene.js';
import { FIG, disposeFigure } from './figuren.js';
import { makeSpieler, bewege, ichAnsicht } from './gestalt.js';
import { practice } from '../core/world.js';
import { durabilityOf, setDurability, hasMount } from '../core/services.js';
const THREE = window.THREE;

function makeMount() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 }), legs = [];
  const box = (w, h, d, x, y, z, p = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; p.add(b); return b; };
  box(0.55, 0.6, 1.6, 0, 1.2, 0); box(0.3, 0.8, 0.35, 0, 1.75, -0.85).rotation.x = -0.5; box(0.26, 0.28, 0.6, 0, 2.05, -1.2); box(0.1, 0.6, 0.1, 0, 1.15, 0.85);
  for (const [x, z] of [[-0.18, -0.6], [0.18, -0.6], [-0.18, 0.6], [0.18, 0.6]]) { const p = new THREE.Group(); p.position.set(x, 0.95, z); g.add(p); box(0.15, 0.95, 0.15, 0, -0.47, 0, p); legs.push(p); }
  g.userData.legs = legs; return g;
}

export class Player {
  constructor(game) {
    this.g = game;
    const W = game.W, D = game.D, P = W.player;
    this.f = makeFighter(D, { id: 'player', x: P.pos.x, y: P.pos.y, yaw: P.yaw, hp: P.hp, hpMax: P.hpMax, stamina: P.stamina, staminaMax: P.staminaMax,
      mana: P.mana, manaMax: P.manaMax, weaponId: P.drawn ? P.weapon : 'fists', armorId: P.armor, shieldId: P.shield, skills: P.skills, spells: P.spells });
    this.f.loaded = !!P.loaded;
    this.applyDifficulty();
    this.h = this.figur(P.drawn ? P.weapon : 'fists');
    game.world.scene.add(this.h.group);
    this.yaw = P.yaw; this.pitch = -0.1; this.vz = 0; this.z = this.groundAt(P.pos.x, P.pos.y);
    this.crouch = false; this.sprint = false; this.camBlend = P.fp ? 1 : 0; this.fov = 80;
    this.lmbDown = 0; this.rmbDown = 0; this.spellIndex = 0; this.underground = P.location === 'schinder';
    // FP-Arme (kosmetisch)
    this.fpArms = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.5), new THREE.MeshStandardMaterial({ color: 0x2a2e36 }));
    arm.position.set(0.22, -0.2, -0.35); this.fpArms.add(arm);
    this.fpWeapon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.7), new THREE.MeshStandardMaterial({ color: 0x8a8a90 }));
    this.fpWeapon.position.set(0.25, -0.18, -0.75); this.fpArms.add(this.fpWeapon);
    game.camera.add(this.fpArms);
  }
  get D() { return this.g.D; } get W() { return this.g.W; }

  figur(weapon) {
    const P = this.W.player, berserk = P.transformed === 'blood_berserker';
    if (FIG.ready) return makeSpieler({ armor: berserk ? 'light' : P.armor, weapon, shield: P.shield, berserk });
    return makeHumanoid({ cloth: berserk ? 0x3a0a0a : 0x5a5048, accent: berserk ? 0x6a0a0a : 0x7a5a3a, weapon, shield: P.shield, scale: berserk ? 1.3 : 1 });
  }

  applyDifficulty() {
    const d = this.W.player.difficulty;
    this.f.damageDealtMult = d === 'easy' ? 1.2 : d === 'hard' ? 0.9 : 1;
    this.f.damageTakenMult = d === 'easy' ? 0.8 : d === 'hard' ? 1.15 : 1;
    if (this.W.player.transformed === 'blood_berserker') this.f.damageDealtMult *= 1.35; // 04: DamageMult 1,35
  }

  groundAt(x, y) {
    const ug = this.g.world.underground;
    if (this.underground && ug) return ug.base;
    return this.g.terrain.height(x, y);
  }
  feet() { return this.z; }

  syncToWorld() {
    const P = this.W.player, f = this.f;
    setDurability(this.W, f.weaponId, f.durability);
    Object.assign(P, { hp: Math.round(f.hp), stamina: Math.round(f.stamina), mana: Math.round(f.mana), yaw: this.yaw, loaded: f.loaded });
    P.pos = { x: f.x, y: f.y, z: this.z };
  }
  loadFromWorld() {
    const P = this.W.player, f = this.f;
    this.mounted = false; this.lock = null; this.regen = [];
    f.x = P.pos.x; f.y = P.pos.y; this.yaw = f.yaw = P.yaw; f.hp = P.hp; f.hpMax = P.hpMax; f.stamina = P.stamina; f.staminaMax = P.staminaMax * (P.injuries.some((i) => i.kind === 'heavy') ? 0.8 : 1); f.stamina = Math.min(f.stamina, f.staminaMax);
    f.mana = P.mana; f.manaMax = P.manaMax; f.state = 'idle'; f.loaded = !!P.loaded; f.knownSpells = new Set(P.spells); f.skills = P.skills;
    this.underground = P.location === 'schinder';
    this.z = this.groundAt(f.x, f.y); this.vz = 0;
    this.setWeapon(P.drawn ? P.weapon : 'fists');
  }

  setWeapon(id) {
    const P = this.W.player, berserk = P.transformed === 'blood_berserker';
    setDurability(this.W, this.f.weaponId, this.f.durability);
    this.f.weaponId = id; this.f.durability = durabilityOf(this.W, id);
    this.f.shieldId = P.shield;
    if (berserk && !this.D.armorById.has('berserker_form')) this.D.armorById.set('berserker_form', { id: 'berserker_form', name: 'Sonderform (Ritual)', armor: 45, mass_kg: 0, mobility_penalty: 0, price_copper: 0, fire_resistance_pct: 0 });
    setArmor(this.D, this.f, berserk ? 'berserker_form' : P.armor, P.injuries.some((i) => i.kind === 'light') ? 0.9 : 1);
    this.applyDifficulty();
    this.g.world.scene.remove(this.h.group);
    if (this.h.body) disposeFigure(this.h);
    this.h = this.figur(id);
    this.g.world.scene.add(this.h.group);
    this.fpWeapon.visible = id !== 'fists';
  }

  // ------------------------------------------------------------ Eingaben
  onMouse(dx, dy) {
    const s = this.g.settings;
    this.yaw += dx * 0.0022 * s.sens;
    this.pitch = Math.max(-1.25, Math.min(1.0, this.pitch - dy * 0.0022 * s.sens * (s.invert ? -1 : 1)));
  }
  lmb(down, now) {
    if (down) { this.lmbDown = now; return; }
    if (!this.lmbDown) return;
    const heavy = now - this.lmbDown > 0.35;
    this.lmbDown = 0;
    this.attack(heavy, now);
  }
  rmb(down, now) {
    const D = this.D, f = this.f;
    if (down) { this.rmbDown = now; startBlock(D, f, now); return; }
    const held = now - this.rmbDown;
    stopBlock(f);
    if (held < 0.2) startParry(D, f, now); // Antippen = Parade
  }
  attack(heavy, now) {
    if (this.W.player.captive || this.g.tactical) return;
    if (this.mounted) { this.g.ui.notify('Erst absteigen (G)'); return; }
    const r = startAttack(this.D, this.f, heavy, now);
    if (!r.ok && r.why === 'empty') this.g.ui.notify('Waffe ist nicht geladen (R)');
    if (!r.ok && r.why === 'stamina') this.g.ui.flashStat('stamina');
  }
  dodge(now) { if (!startDodge(this.D, this.f, now)) this.g.ui.flashStat('stamina'); else this.dodgeDir = { x: Math.sin(this.yaw), y: Math.cos(this.yaw), back: !this.g.input.KeyW }; }
  reload(now) {
    const P = this.W.player, w = weaponOf(this.D, this.f);
    if (w.kind !== 'ranged') return;
    if (!startReload(this.D, this.f, () => (P.inventory[w.ammo_id] || 0) >= (w.ammo_per_attack || 1), now)) this.g.ui.notify(this.f.loaded ? 'Bereits geladen' : 'Keine Munition (' + this.D.itemName(w.ammo_id) + ')');
  }
  cast(now) {
    const P = this.W.player;
    if (!P.spells.length) { this.g.ui.notify('Du kennst keinen Zauber. Lehrer findest du nach Q02 im Lazarett der Miliz.'); return; }
    const id = P.spells[this.spellIndex % P.spells.length];
    const r = startCast(this.D, this.f, id, now, { skillMagic: P.skills.magic });
    if (!r.ok) this.g.ui.notify({ mana: 'Nicht genug Mana', cooldown: 'Noch nicht bereit', gcd: 'Noch nicht bereit', skill: 'Magie-Fertigkeit zu gering', busy: 'Gerade beschäftigt' }[r.why] || 'Zauber nicht möglich');
  }
  cycleSpell() {
    const P = this.W.player;
    if (!P.spells.length) return this.g.ui.notify('Keine Zauber bekannt');
    this.spellIndex = (this.spellIndex + 1) % P.spells.length;
    this.g.ui.notify('Zauber: ' + this.D.spellById.get(P.spells[this.spellIndex]).name);
  }
  togglePerspective() {
    if (this.g.dialogOpen) return;
    this.W.player.fp = !this.W.player.fp;
  }
  // Reiten (generischer Transport, kein bestaetigter Arteintrag)
  toggleMount() {
    if (this.mounted) { this.mounted = false; return; }
    if (!hasMount(this.W)) return this.g.ui.notify('Kein Reittier geliehen. Frag Händler oder Hirten.');
    if (this.underground || this.f.inCombat || this.f.state !== 'idle') return this.g.ui.notify('Hier nicht möglich');
    this.mounted = true; this.lock = null;
  }
  // Zielfixierung, max. 15 m
  toggleLock() {
    if (this.lock) { this.lock = null; return; }
    let b = null, bd = 15;
    for (const a of this.g.actors.live.values()) { const d = Math.hypot(a.f.x - this.f.x, a.f.y - this.f.y); if (a.f.state !== 'downed' && a.h.group.visible && !a.e.following && d < bd && (this.g.actors.hostileToPlayer(a) || !b)) { bd = this.g.actors.hostileToPlayer(a) ? d : bd; b = a; } }
    this.lock = b; if (!b) this.g.ui.notify('Kein Ziel in 15 m');
  }
  swapWeapons() {
    const P = this.W.player; if (this.f.state !== 'idle') return;
    const o = P.weaponSet2 || { weapon: 'fists', shield: 'none' }, has = (k, z) => k === z || (P.inventory[k] || 0) > 0;
    P.weaponSet2 = { weapon: P.weapon, shield: P.shield }; P.weapon = has(o.weapon, 'fists') ? o.weapon : 'fists'; P.shield = has(o.shield, 'none') ? o.shield : 'none';
    P.drawn = P.weapon !== 'fists'; this.setWeapon(P.weapon); this.g.ui.notify('Waffensatz: ' + this.D.itemName(P.weapon) + (P.shield !== 'none' ? ' + ' + this.D.itemName(P.shield) : ''));
  }
  // Heilung ueber Zeit: Verband 20 HP/4 s (Treffer unterbricht), Mahlzeit 10 % in 10 Spielminuten
  addRegen(kind, hp, secs) { this.regen = (this.regen || []).filter((r) => r.kind !== kind); this.regen.push({ kind, rate: hp / secs, left: secs }); }
  toggleDraw() {
    const P = this.W.player;
    if (this.f.state !== 'idle') return;
    if (P.weapon === 'fists' && !P.drawn) { this.g.ui.notify('Keine Waffe ausgerüstet (Inventar: I)'); return; }
    P.drawn = !P.drawn;
    this.setWeapon(P.drawn ? P.weapon : 'fists');
  }

  receive(hit, attackerActor, now) {
    const W = this.W, D = this.D;
    if (W.player.captive || W.time < W.player.protectedUntil) return;
    const r = receiveHit(D, this.f, hit, now, attackerActor ? attackerActor.f : null);
    this.g.fx.hit(this.f, r, true);
    if (r.damage > 0) { this.mounted = false; if ((this.regen || []).some((x) => x.kind === 'bandage')) { this.regen = this.regen.filter((x) => x.kind !== 'bandage'); this.g.ui.notify('Verbinden unterbrochen'); } }
    if (r.result === 'blocked') practice(W, 'shield', 'block');
    if (r.result === 'parried') practice(W, this.W.player.shield !== 'none' ? 'shield' : 'onehand', 'parry');
    this.g.onPlayerHit(r, attackerActor);
  }

  // ------------------------------------------------------------ Aktualisierung
  update(dt, now, input) {
    const D = this.D, W = this.W, f = this.f, C = D.combat, G = this.g;
    f.yaw = this.yaw;
    const P = W.player;
    updFighter(D, f, dt, now, {
      onActiveFrame: () => {
        if (f.attack && !f.attack.resolved) {
          f.attack.resolved = true;
          const w = weaponOf(D, f);
          const hit = meleeHit(D, f);
          hit.base *= outgoingMult(f);
          if (w.kind === 'ranged') G.fireProjectile(f, hit, this.aimPoint());
          else { const res = G.actors.playerHits(hit, now); if (res.length) practice(W, skillFor(w), 'hit'); }
        }
      },
      consumeAmmo: () => { const w = weaponOf(D, f); const n = w.ammo_per_attack || 1; if ((P.inventory[w.ammo_id] || 0) < n) return false; P.inventory[w.ammo_id] -= n; if (!P.inventory[w.ammo_id]) delete P.inventory[w.ammo_id]; return true; },
      onCastComplete: (ff, cast) => G.castComplete(ff, cast, now),
    });
    if (P.captive) f.x = Math.max(f.x, f.x); // Bewegung im Gewahrsam begrenzt durch Waende
    // Bewegung
    const tactical = G.tactical;
    let fwd = 0, side = 0;
    if (!G.dialogOpen && !tactical && f.state !== 'downed') {
      fwd = (input.KeyW ? 1 : 0) - (input.KeyS ? 1 : 0);
      side = (input.KeyD ? 1 : 0) - (input.KeyA ? 1 : 0);
    }
    const T = G.settings.toggleMove;
    if (T) { if (input.KeyC && !this._c) this._ct = !this._ct; this._c = !!input.KeyC; if (input.ShiftLeft && !this._s) this._st = !this._st; this._s = !!input.ShiftLeft; if (!fwd) this._st = false; }
    this.crouch = !this.mounted && (T ? !!this._ct : !!input.KeyC);
    const wantSprint = (T ? !!this._st : !!input.ShiftLeft) && fwd > 0 && !this.crouch;
    if (this.regen && this.regen.length && f.state !== 'downed') { for (const r of this.regen) { const k = Math.min(dt, r.left); f.hp = Math.min(f.hpMax, f.hp + r.rate * k); r.left -= k; } this.regen = this.regen.filter((r) => r.left > 0); }
    if (this.lock) { const l = this.lock, d = Math.hypot(l.f.x - f.x, l.f.y - f.y); if (l.f.state === 'downed' || d > 18 || !G.actors.live.has(l.e.id)) this.lock = null; else { const w = Math.atan2(l.f.x - f.x, l.f.y - f.y); this.yaw += Math.atan2(Math.sin(w - this.yaw), Math.cos(w - this.yaw)) * Math.min(1, dt * 10); } }
    if (this.mounted && (this.underground || !hasMount(W))) this.mounted = false;
    const load = this.g.carryLoad();
    let speed = this.crouch ? C.crouch_m_s : C.jog_m_s;
    if (wantSprint && f.stamina > 1 && load <= 1) { speed = C.sprint_m_s; f.stamina = Math.max(0, f.stamina - C.sprint_cost_s * dt); f.lastActionAt = now; }
    if (load > 0.8) speed *= 0.9;
    if (this.mounted) speed = wantSprint ? 12 : 8;
    if (P.injuries.some((i) => i.kind === 'heavy')) speed *= 0.8; else if (wantSprint && P.injuries.length) speed *= 0.9;
    this.sprinting = wantSprint && !!(fwd || side);
    speed *= moveFactor(f, this.D);
    let mx = 0, my = 0;
    if (fwd || side) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      mx = s * fwd + c * side; my = c * fwd - s * side;
      const n = Math.hypot(mx, my); mx /= n; my /= n;
    }
    if (f.state === 'dodge' && this.dodgeDir) { const k = this.dodgeDir.back ? -1 : 1; mx = this.dodgeDir.x * k; my = this.dodgeDir.y * k; speed = 6.5 * (1 - (this.D.armorById.get(f.armorId).mobility_penalty || 0)); }
    const pos = { x: f.x + mx * speed * dt, y: f.y + my * speed * dt };
    if (!this.underground && !this.g.terrain.inside(pos.x, pos.y)) { pos.x = f.x; pos.y = f.y; }
    G.world.collide(pos, 0.35, this.z);
    if (this.underground) this.clampUnderground(pos);
    f.x = pos.x; f.y = pos.y;
    // Sprung (0,6 m, Ausdauer 8) und Schwerkraft
    const ground = this.groundAt(f.x, f.y);
    if (input._jump) { input._jump = false; if (this.z <= ground + 0.05 && f.stamina >= 8 && f.state === 'idle') { f.stamina -= 8; this.vz = 3.43; f.lastActionAt = now; } }
    this.vz -= 9.81 * dt; this.z += this.vz * dt;
    if (this.z < ground) { this.z = ground; this.vz = 0; }
    this.moving = !!(fwd || side);
    // Figur
    if (!this.horse) { this.horse = makeMount(); G.world.scene.add(this.horse); }
    this.horse.visible = !!this.mounted;
    if (this.mounted) { this.horse.position.copy(toV(f.x, f.y, this.z + (this.moving ? Math.abs(Math.sin(now * 9)) * 0.08 : 0))); this.horse.rotation.y = -this.yaw; this.horse.userData.legs.forEach((l, i) => { l.rotation.x = this.moving ? Math.sin(now * 11 + (i % 3 ? 0 : Math.PI)) * 0.6 : 0; }); }
    this.h.group.position.copy(toV(f.x, f.y, this.z + (this.mounted ? 0.95 : 0)));
    this.h.group.rotation.y = -this.yaw + Math.PI;
    this.h.root.position.y = this.crouch && !this.h.real ? -0.35 : 0;
    // Ausweichrolle sichtbar (Verfolgerkamera) und Riposte-Hinweis nach erfolgreicher Parade
    this.h.root.rotation.x = f.state === 'dodge' && !this.h.real ? (this.dodgeDir && this.dodgeDir.back ? -1 : 1) * Math.sin(Math.min(1, f.t / this.D.combat.dodge_duration_s) * Math.PI) * 0.9 : 0;
    if (f.riposte && !this._ripo) this.g.ui.notify('Riposte bereit: jetzt angreifen (×1,3)');
    this._ripo = f.riposte;
    if (this.h.real) {
      const v = dt > 0 && this.lx !== undefined ? Math.min(12, Math.hypot(f.x - this.lx, f.y - this.ly) / dt) : 0; this.lx = f.x; this.ly = f.y; this.v = (this.v || 0) + (v - (this.v || 0)) * Math.min(1, dt * 12);
      const s = this.stS || (this.stS = {}); s.v = this.v; s.crouch = this.crouch; s.luft = this.z > ground + 0.25; s.mounted = !!this.mounted; s.kampf = f.weaponId !== 'fists' && (now - (f.lastActionAt || -99) < 6 || !!this.lock); s.routine = 'stehen';
      bewege(this.h, f, s, dt);
    } else animate(this.h, this.moving, dt, f.state === 'windup' || f.state === 'active', f.state === 'block');
    this.updateCamera(dt);
  }

  clampUnderground(pos) {
    const ug = this.g.world.underground;
    const r = ug.room;
    pos.x = Math.max(r.minX + 0.6, Math.min(r.maxX - 0.6, pos.x));
    pos.y = Math.max(r.minY + 0.6, Math.min(r.maxY - 0.6, pos.y));
  }

  aimPoint() {
    const cam = this.g.camera, dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const p = cam.position.clone().addScaledVector(dir, 40);
    return { x: p.x, y: -p.z, h: p.y };
  }

  updateCamera(dt) {
    const cam = this.g.camera, f = this.f, s = this.g.settings, SH = this.leftShoulder ? -1 : 1;
    const fp = this.W.player.fp;
    this.camBlend += ((fp ? 1 : 0) - this.camBlend) * Math.min(1, dt / 0.25 * 3); // Wechsel in ca. 0,25 s
    const sc = this.W.player.transformed === 'blood_berserker' ? 1.3 : 1;
    const eyeH = (this.mounted ? 0.95 : 0) + this.z + (this.crouch ? 1.2 : 1.65) * sc;
    const eye = new THREE.Vector3(f.x, eyeH, -f.y);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    // Third Person: 3 m Arm, 0,55 m Schulter; bei Hindernis verkuerzen
    let boom = this.g.D.combat.camera_boom_m * sc;
    const tp = eye.clone().addScaledVector(dir, -boom).addScaledVector(right, 0.55 * SH).add(new THREE.Vector3(0, 0.25, 0));
    for (let k = 0; k < 6; k++) {
      if (!this.g.world.segmentBlocked(f.x, f.y, eyeH, tp.x, -tp.z, tp.y)) break;
      boom *= 0.7; tp.copy(eye).addScaledVector(dir, -boom).addScaledVector(right, 0.55 * SH * boom / 3);
    }
    const ground = this.groundAt(tp.x, -tp.z) + 0.3;
    if (tp.y < ground) tp.y = ground;
    cam.position.lerpVectors(tp, eye, this.camBlend);
    cam.lookAt(eye.clone().addScaledVector(dir, 10).addScaledVector(right, 0.55 * SH * (1 - this.camBlend)));
    const targetFov = fp ? s.fovFirst : s.fovThird;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 8);
    cam.fov = this.fov; cam.updateProjectionMatrix();
    const ich = this.camBlend > 0.85;
    if (this.h.real) { ichAnsicht(this.h, ich); this.h.group.visible = true; this.fpArms.visible = false; if (ich) cam.position.addScaledVector(dir, 0.12); }
    else { this.h.group.visible = !ich; this.fpArms.visible = ich; }
    this.fpArms.rotation.x = (this.f.state === 'windup' ? 0.4 : this.f.state === 'active' ? -0.6 : 0);
  }
}
function skillFor(w) { return ['greatsword', 'flamberge', 'hammer', 'axe'].includes(w.id) ? 'twohand' : ['spear', 'pike', 'halberd', 'glaive', 'staff'].includes(w.id) ? 'polearm' : 'onehand'; }
