// Spielersteuerung (03_KAMPF "Bedienung und Perspektiven"). Beide Kameras nutzen dieselbe Figur, denselben
// Kampfzustand und dieselben Treffer; die Perspektive ist reine Darstellung.
import { makeFighter, startAttack, verstaerken, startBlock, stopBlock, startParry, startDodge, startReload, startCast, update as updFighter,
  meleeHit, receiveHit, applySpell, moveFactor, setArmor, weaponOf, outgoingMult } from '../core/combat.js';
import { winkel } from '../core/kampftaktik.js';
import { makeHumanoid, animate } from './actors.js';
import { toV } from './scene.js';
import { FIG, disposeFigure } from './figuren.js';
import { farbeVon, talent } from '../core/herkunft.js';
import { ichKoerper } from './ichwaffe.js';
import { makeSpieler, bewege, ichAnsicht } from './gestalt.js';
import { makePferd } from './pferd.js';
import { practice } from '../core/world.js';
import { durabilityOf, setDurability, hasMount } from '../core/services.js';
const THREE = window.THREE;

export class Player {
  constructor(game) {
    this.g = game;
    const W = game.W, D = game.D, P = W.player;
    this.f = makeFighter(D, { id: 'player', x: P.pos.x, y: P.pos.y, yaw: P.yaw, hp: P.hp, hpMax: P.hpMax, stamina: P.stamina, staminaMax: P.staminaMax,
      mana: P.mana, manaMax: P.manaMax, weaponId: P.drawn ? P.weapon : 'fists', armorId: P.armor, shieldId: P.shield, skills: P.skills, spells: P.spells }); this.f.fluss = true;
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
    if (FIG.ready) return makeSpieler({ armor: berserk ? 'light' : P.armor, weapon: weapon === 'fists' && !berserk ? P.weapon : weapon, shield: P.shield, berserk, steckt: weapon === 'fists' && P.weapon !== 'fists' && !berserk, farbe: farbeVon(P.herkunft), aussehen: P.aussehen });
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
    return this.g.world.stand(x, y, this.z ?? -1e9);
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
    f.mana = P.mana; f.manaMax = P.manaMax; f.state = 'idle'; f.loaded = !!P.loaded; f.knownSpells = new Set(P.spells); f.skills = P.skills; f.atem = talent(P, 'atem', 1.15); f.geist = talent(P, 'geist', 1.25);
    this.underground = P.location === 'schinder';
    this.g.world.stadt.wohnungen.update(f.x, f.y); this.z = Number.isFinite(P.pos.z) ? P.pos.z : -1e9; this.z = this.groundAt(f.x, f.y); this.vz = 0;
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
    dx = Math.max(-400, Math.min(400, dx)); dy = Math.max(-400, Math.min(400, dy)); // einzelne Sprungwerte des Zeigers kappen
    if (this.lock) { this.wisch = (this.wisch || 0) + dx * s.sens; dx = 0; } // bei Zielfixierung wechselt ein Wisch das Ziel
    const fein = 1 - 0.5 * (this.zielK || 0); dx *= fein; dy *= fein; // beim Zielen ruhiger
    this.yaw += dx * 0.0022 * s.sens;
    this.pitch = Math.max(-1.45, Math.min(1.0, this.pitch - dy * 0.0022 * s.sens * (s.invert ? -1 : 1)));
  }
  /** Nahkampf schlaegt beim Druecken los; wird gehalten, waechst der Hieb zum schweren (Zeit bis zum Treffer wie zuvor). Fernkampf: halten = zielen, loslassen = schiessen */
  lmb(down, now) {
    const fern = weaponOf(this.D, this.f).kind === 'ranged';
    if (down) { this.lmbDown = now || 1e-6; this.hiebAb = 0; if (!fern) { this.attack(false, now); if (this.f.state === 'windup') this.hiebAb = now; } return; }
    if (!this.lmbDown) return;
    const lang = now - this.lmbDown > 0.35; this.lmbDown = 0;
    if (fern) this.attack(lang, now);
  }
  halten(now) {
    if (!this.lmbDown) return; const f = this.f; if (weaponOf(this.D, f).kind === 'ranged') return;
    if (!this.hiebAb) { if ((f.state === 'idle' || f.state === 'recovery') && now - this.lmbDown > 0.02) { this.attack(false, now); if (f.state === 'windup') this.hiebAb = now; else if (f.state === 'idle') this.lmbDown = 0; } return; }
    const seit = now - this.hiebAb; if (seit < 0.2) return; this.lmbDown = 0; verstaerken(this.D, f, seit, 0.36);
  }
  rmb(down, now) {
    const D = this.D, f = this.f;
    this.rmbHalt = down;
    if (down) { this.rmbDown = now; if (!this.W.player.captive && !this.mounted) this.zieheWaffe(); startBlock(D, f, now); return; }
    const held = now - this.rmbDown;
    stopBlock(f);
    if (held < 0.2) startParry(D, f, now); // Antippen = Parade
  }
  attack(heavy, now) {
    if (this.W.player.captive || this.g.tactical) return;
    if (this.mounted) { this.g.ui.notify('Erst absteigen (G)'); return; }
    this.zieheWaffe();
    if (this.f.state === 'block') stopBlock(this.f); // aus der Deckung zuschlagen
    const r = startAttack(this.D, this.f, heavy, now);
    if (!r.ok && r.why === 'busy') { this.puffer = heavy; this.pufferBis = now + this.D.combat.melee_attack_buffer_s; } // 03: Eingabepuffer 0,15 s
    if (r.ok) { this.pufferBis = 0; this.zielA = weaponOf(this.D, this.f).kind === 'ranged' ? null : this.hiebZiel(weaponOf(this.D, this.f).range_m + 1.5); }
    if (!r.ok && r.why === 'empty') this.reload(now); // Klick mit leerer Waffe laedt
    if (!r.ok && r.why === 'stamina') { this.g.ui.flashStat('stamina'); if (now - (this.mattAb ?? -9) > 4) { this.mattAb = now; this.g.ui.notify('Zu erschöpft für einen Hieb'); } }
  }
  /** Gegner in Laufrichtung zuerst (Verfolgerkamera), sonst vor der Kamera */
  hiebZiel(m) {
    const e = this.eingabe; if (this.lock) return this.lock;
    if (e && !this.W.player.fp && this.g.settings.zielhilfe !== false) { const z = this.vorne(m, 0.6, e); if (z) return z; }
    return this.vorne(m, 0.75) || this.vorne(m - 0.6, 0.45, 0, true); // kein Feind da: wer unmittelbar vor einem steht
  }
  dodge(now) { if (!startDodge(this.D, this.f, now)) { if (this.f.stamina < this.D.combat.dodge_stamina) this.g.ui.flashStat('stamina'); else this.rolleBis = now + 0.2; /* kurz zu frueh gedrueckt: sobald moeglich */ } else { this.rolleBis = 0; /* in Laufrichtung, ohne Eingabe nach hinten */
    const i = this.g.input, v = (i.KeyW ? 1 : 0) - (i.KeyS ? 1 : 0), q = (i.KeyD ? 1 : 0) - (i.KeyA ? 1 : 0), w = this.yaw + (v || q ? Math.atan2(q, v) : Math.PI); this.dodgeDir = { x: Math.sin(w), y: Math.cos(w), back: false }; } }
  /** Naechster Feind vor dem Spieler: Reichweite m, halber Winkel w */
  vorne(m, w, richtung = 0, alle = false) {
    let b = null, bd = m; const f = this.f, yaw = this.yaw + richtung;
    for (const a of this.g.actors.live.values()) { const dx = a.f.x - f.x, dy = a.f.y - f.y, d = Math.hypot(dx, dy); if (d < bd && a.f.state !== 'downed' && a.h.group.visible && Math.abs(winkel(Math.atan2(dx, dy) - yaw)) < w && (alle || this.g.actors.hostileToPlayer(a))) { b = a; bd = d; } }
    return b;
  }
  reload(now) {
    const P = this.W.player, w = weaponOf(this.D, this.f);
    if (w.kind !== 'ranged') return;
    if (this.f.state === 'block') stopBlock(this.f); // aus dem Zielen heraus nachladen
    if (!startReload(this.D, this.f, () => (P.inventory[w.ammo_id] || 0) >= (w.ammo_per_attack || 1), now)) this.g.ui.notify(this.f.loaded ? 'Bereits geladen' : 'Keine Munition (' + this.D.itemName(w.ammo_id) + ')');
  }
  // Leihzauber (Uebung im Arkaneum) steht vorn, solange er gilt
  setLeih(id) { if (id === this.leih) return; this.leih = id; this.spellIndex = 0; this._zl = id ? [id, ...this.W.player.spells.filter((x) => x !== id)] : null; }
  zauber() { return this._zl || this.W.player.spells; }
  cast(now) {
    const P = this.W.player;
    const L = this.zauber(); if (!L.length) { this.g.ui.notify('Du kennst keinen Zauber. Lehrer findest du nach Q02 im Lazarett der Miliz.'); return; }
    const id = L[this.spellIndex % L.length], leih = id === this.leih; if (leih) this.f.knownSpells.add(id);
    const r = startCast(this.D, this.f, id, now, { skillMagic: leih ? 100 : P.skills.magic });
    if (!r.ok) this.g.ui.notify({ mana: 'Nicht genug Mana', cooldown: 'Noch nicht bereit', gcd: 'Noch nicht bereit', skill: 'Magie-Fertigkeit zu gering', busy: 'Gerade beschäftigt' }[r.why] || 'Zauber nicht möglich');
  }
  cycleSpell() {
    const L = this.zauber();
    if (!L.length) return this.g.ui.notify('Keine Zauber bekannt');
    this.spellIndex = (this.spellIndex + 1) % L.length;
    this.g.ui.notify('Zauber: ' + this.D.spellById.get(L[this.spellIndex]).name);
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
  /** Naechstes Ziel links (-1) oder rechts (1) vom fixierten */
  zielWechsel(seite) {
    const f = this.f, w0 = Math.atan2(this.lock.f.x - f.x, this.lock.f.y - f.y); let b = null, bw = 2.2;
    for (const a of this.g.actors.live.values()) { if (a === this.lock || a.f.state === 'downed' || !a.h.group.visible || !this.g.actors.hostileToPlayer(a) || Math.hypot(a.f.x - f.x, a.f.y - f.y) > 15) continue; const w = winkel(Math.atan2(a.f.x - f.x, a.f.y - f.y) - w0) * seite; if (w > 0 && w < bw) { bw = w; b = a; } }
    if (b) this.lock = b; return !!b;
  }
  /** Huefthohes Hindernis in Laufrichtung (dx, dy) ueberspringen: freie Landestelle dahinter noetig */
  uebersprung(dx, dy, now) {
    const f = this.f, w = this.g.world, p = this._up || (this._up = { x: 0, y: 0 }); if (this.underground || this.mounted || this.W.player.captive) return false;
    const frei = (d, z) => { p.x = f.x + dx * d; p.y = f.y + dy * d; const x = p.x, y = p.y; w.collide(p, 0.3, z); return Math.abs(p.x - x) + Math.abs(p.y - y) < 0.01; };
    let a = 0; for (let d = 0.1; d <= 0.9 && !a; d += 0.1) if (!frei(d, this.z)) a = d; if (!a) return false;
    let b = 0; for (let d = a + 0.2; d <= a + 2.3 && !b; d += 0.1) if (frei(d, this.z)) b = d + 0.1; if (!b || !frei(b, this.z)) return false;
    for (let d = 0.1; d <= b; d += 0.15) if (!frei(d, this.z + 1.05)) return false; // hoeher als 1,25 m
    const x = f.x + dx * b, y = f.y + dy * b, z = this.groundAt(x, y); if (Math.abs(z - this.z) > 0.9 || !this.g.terrain.inside(x, y) || w.segmentBlocked(f.x, f.y, this.z + 1.6, x, y, z + 1.6)) return false;
    this.satz = { x0: f.x, y0: f.y, z0: this.z, x, y, z, t: 0, d: 0.34 + b * 0.09 }; return true;
  }
  swapWeapons() {
    const P = this.W.player; if (this.f.state !== 'idle') return;
    const o = P.weaponSet2 || { weapon: 'fists', shield: 'none' }, has = (k, z) => k === z || (P.inventory[k] || 0) > 0;
    P.weaponSet2 = { weapon: P.weapon, shield: P.shield }; P.weapon = has(o.weapon, 'fists') ? o.weapon : 'fists'; P.shield = has(o.shield, 'none') ? o.shield : 'none';
    P.drawn = P.weapon !== 'fists'; this.setWeapon(P.weapon); this.g.ui.notify('Waffensatz: ' + this.D.itemName(P.weapon) + (P.shield !== 'none' ? ' + ' + this.D.itemName(P.shield) : ''));
  }
  // Heilung ueber Zeit: Verband 20 HP/4 s (Treffer unterbricht), Mahlzeit 10 % in 10 Spielminuten
  addRegen(kind, hp, secs) { this.regen = (this.regen || []).filter((r) => r.kind !== kind); this.regen.push({ kind, rate: hp * talent(this.W.player, 'zaeh', 1.25) / secs, left: secs }); }
  /** Wer zuschlaegt oder deckt, zieht dabei die Waffe: sonst kaempft man unbemerkt mit blossen Faeusten */
  zieheWaffe() { const P = this.W.player; if (P.drawn || P.weapon === 'fists' || !['idle', 'block'].includes(this.f.state)) return; P.drawn = true; this.setWeapon(P.weapon); }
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
    this.g.fx.hit(this.f, r, true, attackerActor ? attackerActor.f.weaponId : '');
    if (r.damage > 0) { this.mounted = false; if ((this.regen || []).some((x) => x.kind === 'bandage')) { this.regen = this.regen.filter((x) => x.kind !== 'bandage'); this.g.ui.notify('Verbinden unterbrochen'); } }
    if (r.result === 'blocked') practice(W, 'shield', 'block');
    if (r.result === 'parried') practice(W, this.W.player.shield !== 'none' ? 'shield' : 'onehand', 'parry');
    this.g.onPlayerHit(r, attackerActor);
  }

  // ------------------------------------------------------------ Aktualisierung
  update(dt, now, input) {
    const D = this.D, W = this.W, f = this.f, C = D.combat, G = this.g;
    const P = W.player, dreht = this.zielA && f.attack && (f.state === 'windup' || f.state === 'active') && this.zielA.f.state !== 'downed' && G.settings.zielhilfe !== false;
    { // Hiebrichtung dreht waehrend des Ausholens zum Gegner; in der Ich-Ansicht nur eine kleine Korrektur
      let soll = dreht ? winkel(Math.atan2(this.zielA.f.x - f.x, this.zielA.f.y - f.y) - this.yaw) : 0; if (P.fp) soll = Math.max(-0.35, Math.min(0.35, soll)); this.hy = (this.hy || 0) + winkel(soll - (this.hy || 0)) * Math.min(1, dt * (dreht ? 16 : 10)); if (Math.abs(this.hy) < 1e-4) this.hy = 0; f.yaw = this.yaw + this.hy; }
    updFighter(D, f, dt, now, {
      onActiveFrame: () => {
        if (f.attack && !f.attack.resolved) {
          f.attack.resolved = true;
          const w = weaponOf(D, f);
          const hit = meleeHit(D, f);
          hit.base *= outgoingMult(f);
          if (w.kind === 'ranged') G.fireProjectile(f, hit, this.aimPoint());
          else { const res = G.actors.playerHits(hit, now); if (res.length && G.settings.shake !== false) G.shake = Math.max(G.shake, hit.heavy ? 0.16 : 0.08); if (G.settings.zeitlupe !== false && res.some((q) => q.r.downed && !q.a.e.spar) && !G.actors.bedraengt()) G.zeitlupe = 0.5; if (res.length + G.tiere.hieb(hit)) practice(W, skillFor(w), 'hit'); }
        }
      },
      consumeAmmo: () => { const w = weaponOf(D, f); const n = w.ammo_per_attack || 1; if ((P.inventory[w.ammo_id] || 0) < n) return false; P.inventory[w.ammo_id] -= n; if (!P.inventory[w.ammo_id]) delete P.inventory[w.ammo_id]; return true; },
      onCastComplete: (ff, cast) => G.castComplete(ff, cast, now),
    });
    if (this.rolleBis > now && !G.dialogOpen) { const bis = this.rolleBis; this.dodge(now); if (this.rolleBis) this.rolleBis = bis; } // auch im Ausweichfenster am Ende der Erholung
    if ((f.state === 'idle' || (f.state === 'recovery' && this.pufferBis > now)) && !G.dialogOpen) {
      if (this.pufferBis > now && !this.lmbDown) { const bis = this.pufferBis; this.attack(this.puffer, now); if (this.pufferBis) this.pufferBis = bis; }
      else if (this.lmbDown && !this.hiebAb) this.halten(now);
      else if (f.state === 'idle' && this.rmbHalt && now - this.rmbDown > 0.2) startBlock(D, f, now); // gehaltene Deckung steht nach Hieb oder Taumeln wieder
    }
    if (this.lmbDown && this.hiebAb && !G.dialogOpen) this.halten(now);
    // Bewegung
    const tactical = G.tactical;
    let fwd = 0, side = 0;
    if (!G.dialogOpen && !tactical && f.state !== 'downed') {
      fwd = (input.KeyW ? 1 : 0) - (input.KeyS ? 1 : 0);
      side = (input.KeyD ? 1 : 0) - (input.KeyA ? 1 : 0);
      if (input.stick) { fwd = input.stick.v; side = input.stick.q; } // stufenlos vom Gamepad
    }
    const stark = input.stick ? Math.min(1, Math.hypot(fwd, side)) : 1; this.eingabe = fwd || side ? Math.atan2(side, fwd) : 0;
    const T = G.settings.toggleMove;
    if (T) { if (input.KeyC && !this._c) this._ct = !this._ct; this._c = !!input.KeyC; if (input.ShiftLeft && !this._s) this._st = !this._st; this._s = !!input.ShiftLeft; if (!fwd && !side) this._st = false; }
    this.crouch = !this.mounted && (T ? !!this._ct : !!input.KeyC);
    const wantSprint = (T ? !!this._st : !!input.ShiftLeft) && (fwd > 0 || (!P.fp && !this.lock && !!side) || (!P.fp && !this.lock && fwd < 0)) && stark > 0.6 && !this.crouch; // frei laufend in jede Richtung, fixiert und in der Ich-Ansicht nur nach vorn
    if (this.regen && this.regen.length && f.state !== 'downed') { for (const r of this.regen) { const k = Math.min(dt, r.left); f.hp = Math.min(f.hpMax, f.hp + r.rate * k); r.left -= k; } this.regen = this.regen.filter((r) => r.left > 0); }
    if (this.lock) { const l = this.lock, d = Math.hypot(l.f.x - f.x, l.f.y - f.y); if (l.f.state === 'downed' || d > 18 || !G.actors.live.has(l.e.id)) this.lock = l.f.state === 'downed' ? this.vorne(9, Math.PI) : null; /* naechster Gegner */ else { const w = Math.atan2(l.f.x - f.x, l.f.y - f.y); this.yaw += Math.atan2(Math.sin(w - this.yaw), Math.cos(w - this.yaw)) * Math.min(1, dt * 10); if (Math.abs(this.wisch || 0) > 130 && now > (this.wechselAb || 0)) { this.zielWechsel(Math.sign(this.wisch)); this.wisch = 0; this.wechselAb = now + 0.35; } this.wisch = (this.wisch || 0) * Math.exp(-dt * 6); } }
    if (this.mounted && (this.underground || !hasMount(W))) this.mounted = false;
    const load = this.g.carryLoad();
    let speed = this.crouch ? C.crouch_m_s : C.jog_m_s;
    if (wantSprint && f.stamina > 1 && load <= 1) { speed = C.sprint_m_s; f.stamina = Math.max(0, f.stamina - C.sprint_cost_s * dt); f.lastActionAt = now; }
    if (input.stick && !wantSprint && !this.crouch) speed *= Math.max(0.35, stark);
    if (load > 0.8) speed *= 0.9;
    if (this.mounted) speed = wantSprint ? 12 : 8;
    if (P.injuries.some((i) => i.kind === 'heavy')) speed *= 0.8; else if (wantSprint && P.injuries.length) speed *= 0.9;
    this.sprinting = wantSprint && !!(fwd || side);
    speed *= moveFactor(f, this.D);
    if (weaponOf(D, f).kind !== 'ranged') speed *= f.state === 'windup' ? 0.92 : f.state === 'active' ? 0.7 : f.state === 'recovery' ? 0.88 : 1; // Gewicht im Hieb
    let mx = 0, my = 0;
    if (fwd || side) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      mx = s * fwd + c * side; my = c * fwd - s * side;
      const n = Math.hypot(mx, my); mx /= n; my /= n;
    }
    if (f.state === 'dodge' && this.dodgeDir) { const k = this.dodgeDir.back ? -1 : 1; mx = this.dodgeDir.x * k; my = this.dodgeDir.y * k; speed = 6.5 * (1 - (this.D.armorById.get(f.armorId).mobility_penalty || 0)); }
    // Gewicht: schwere Schritte beim Anlaufen, Auslaufen und Richtungswechsel; Ruestung macht traeger. Hoechsttempo bleibt nach Vorgabe
    { const vx = mx * speed, vy = my * speed, k = f.state === 'dodge' ? 1 : this.luft ? Math.min(1, dt * 3) : /* im Sprung kaum lenkbar */ Math.min(1, dt * (this.mounted ? 2.4 : (fwd || side ? (f.inCombat ? 14 : wantSprint ? 8 : 10) : f.inCombat ? 15 : 11) /* im Kampf zaehlt der schnelle Ausfallschritt */ * (1 - (D.armorById.get(f.armorId).mobility_penalty || 0) * 1.5))); this.gx = (this.gx || 0) + (vx - (this.gx || 0)) * k; this.gy = (this.gy || 0) + (vy - (this.gy || 0)) * k; if (!vx && !vy && Math.hypot(this.gx, this.gy) < 0.15) this.gx = this.gy = 0; }
    const pos = { x: f.x + this.gx * dt, y: f.y + this.gy * dt };
    { const z = this.zielA, A = f.attack; // Ausfallschritt zum Gegner im letzten Teil des Ausholens
      if (z && A && z.f.state !== 'downed' && (f.state === 'active' || (f.state === 'windup' && f.t > A.windup * 0.45))) { const dx = z.f.x - f.x, dy = z.f.y - f.y, d = Math.hypot(dx, dy), soll = Math.max(0.95, weaponOf(D, f).range_m * 0.72); if (d > soll) { const k = Math.min(d - soll, (A.heavy ? 5.6 : 4.6) * dt) / d; pos.x += dx * k; pos.y += dy * k; } }
      if (f.kx || f.ky) { pos.x += f.kx * dt; pos.y += f.ky * dt; const k = Math.exp(-8 * dt); f.kx *= k; f.ky *= k; if (Math.abs(f.kx) + Math.abs(f.ky) < 0.05) f.kx = f.ky = 0; } }
    if (!this.underground && !this.satz) { // Felswaende: bergauf wird es ab rund 40 Grad muehsam, ab 52 Grad geht es nicht weiter
      const T = this.g.terrain, h0 = T.height(f.x, f.y), l = Math.hypot(pos.x - f.x, pos.y - f.y); if (l > 1e-5 && this.z < h0 + 0.3) { const st = (T.height(f.x + (pos.x - f.x) / l * 0.8, f.y + (pos.y - f.y) / l * 0.8) - h0) / 0.8; if (st > 0.85) { const k = Math.max(0, 1 - (st - 0.85) / 0.45); pos.x = f.x + (pos.x - f.x) * k; pos.y = f.y + (pos.y - f.y) * k; } } }
    if (!this.underground && !this.g.terrain.inside(pos.x, pos.y)) { pos.x = f.x; pos.y = f.y; }
    const S = this.satz; // Ueberspringen: feste Bahn ueber das Hindernis
    if (S) { S.t += dt; const q = Math.min(1, S.t / S.d); pos.x = S.x0 + (S.x - S.x0) * q; pos.y = S.y0 + (S.y - S.y0) * q; this.z = S.z0 + (S.z - S.z0) * q + Math.sin(q * Math.PI) * 0.95; this.vz = 0; if (q >= 1 || f.state === 'stagger' || f.state === 'downed') { this.satz = null; this.z = Math.max(this.z, S.z); } }
    else G.world.collide(pos, 0.35, this.z);
    if (this.underground) this.clampUnderground(pos);
    f.x = pos.x; f.y = pos.y;
    // Sprung (0,6 m, Ausdauer 8) und Schwerkraft
    const ground = this.groundAt(f.x, f.y);
    if (this.z <= ground + 0.05) this.bodenAb = now;
    if (input._jump) { input._jump = false; this.sprungBis = now + 0.15; }
    if (this.sprungBis > now && !this.satz && f.stamina >= 8 && f.state === 'idle' && now - (this.bodenAb ?? -9) < 0.1 && this.vz <= 0.01) { // etwas zu frueh oder knapp hinter der Kante gedrueckt zaehlt noch
      this.sprungBis = 0; this.bodenAb = -9; f.stamina -= 8; f.lastActionAt = now; if (!((mx || my) && this.uebersprung(mx, my, now))) { this.vz = 3.43; this.sprung = true; }
    }
    if (this.vz <= 0 && !this.sprung && this.z > ground && this.z - ground < 0.35) this.z = ground; // Treppe abwaerts ohne Fall
    if (!this.satz) { this.vz -= 9.81 * dt; this.z += this.vz * dt; }
    if (this.z <= ground) { this.z = ground; this.vz = 0; this.sprung = false; }
    this.luft = !!this.satz || this.z > ground + 0.05; this.moving = !!(fwd || side);
    // Figur
    if (!this.horse) { this.horse = makePferd(); G.world.scene.add(this.horse); }
    this.horse.visible = !!this.mounted;
    let sitz = 0; if (this.mounted) { this.horse.position.copy(toV(f.x, f.y, this.z)); this.horse.rotation.y = -this.yaw; sitz = this.horse.userData.bewege(dt, this.v || 0, now); }
    this.h.group.position.copy(toV(f.x, f.y, this.z + (this.mounted ? 0.72 + sitz : 0)));
    // Koerper: unterwegs in Laufrichtung, im Kampf, beim Zielen und in der Ich-Ansicht zur Kamera
    { const P2 = Math.PI * 2, wi = (a) => a - Math.round(a / P2) * P2, kampf = f.weaponId !== 'fists' && (now - (f.lastActionAt || -99) < 6 && !this.sprinting || !!this.lock), fest = P.fp || !!this.lock || this.mounted || kampf || (f.state !== 'idle' && f.state !== 'dodge'), gw = Math.atan2(this.gx, this.gy), lauf = Math.hypot(this.gx, this.gy) > 0.4;
      if (this.kyaw === undefined) this.kyaw = this.yaw; const ziel = f.state === 'dodge' && this.dodgeDir ? Math.atan2(this.dodgeDir.x, this.dodgeDir.y) : fest ? f.yaw : lauf ? gw : this.kyaw, d = wi(ziel - this.kyaw), alt = this.kyaw; this.kyaw += d * (P.fp ? 1 : Math.min(1, dt * (f.state === 'dodge' ? 30 : fest ? 14 : 7)));
      this.kurve = (this.kurve || 0) + ((dt > 0 ? wi(this.kyaw - alt) / dt : 0) - (this.kurve || 0)) * Math.min(1, dt * 8); this.rel = lauf ? wi(gw - this.kyaw) : 0; this.blickX = fest ? 0 : -wi(this.yaw - this.kyaw); if (Math.abs(this.blickX) > 1.9) this.blickX = 0; }
    this.h.group.rotation.y = -this.kyaw + Math.PI;
    this.h.root.position.y = this.crouch && !this.h.real ? -0.35 : 0;
    // Ausweichrolle sichtbar (Verfolgerkamera) und Riposte-Hinweis nach erfolgreicher Parade
    this.h.root.rotation.x = f.state === 'dodge' && !this.h.real ? (this.dodgeDir && this.dodgeDir.back ? -1 : 1) * Math.sin(Math.min(1, f.t / this.D.combat.dodge_duration_s) * Math.PI) * 0.9 : 0;
    if (f.riposte && !this._ripo) this.g.ui.notify('Riposte bereit: jetzt angreifen (×1,3)');
    this._ripo = f.riposte;
    if (this.h.real) {
      const v = dt > 0 && this.lx !== undefined ? Math.min(12, Math.hypot(f.x - this.lx, f.y - this.ly) / dt) : 0; this.lx = f.x; this.ly = f.y; this.v = (this.v || 0) + (v - (this.v || 0)) * Math.min(1, dt * 12);
      const s = this.stS || (this.stS = {}); s.v = this.v; s.crouch = this.crouch; s.luft = !!this.satz || this.z > ground + 0.25; s.satz = this.satz ? this.satz.d : 0; s.mounted = !!this.mounted; s.kampf = f.weaponId !== 'fists' && (now - (f.lastActionAt || -99) < 6 || !!this.lock); s.routine = 'stehen'; s.rel = this.rel; s.kurve = this.kurve; s.blickX = this.blickX; s.blickY = -this.pitch * 0.6; if (s.luft) this.fallV = Math.max(0, -this.vz); s.fall = this.fallV || 0;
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

  /** Punkt unter dem Fadenkreuz: Entfernung der anvisierten Figur, sonst 40 m. Gleicht den Versatz der Schulterkamera aus */
  aimPoint() {
    const cam = this.g.camera, dir = new THREE.Vector3(), c = cam.position; cam.getWorldDirection(dir); let weit = 40;
    for (const a of this.g.actors.live.values()) {
      if (a.f.state === 'downed' || !a.h.group.visible) continue; const p = a.h.group.position, dx = p.x - c.x, dy = p.y + 1.1 - c.y, dz = p.z - c.z, t = dx * dir.x + dy * dir.y + dz * dir.z;
      if (t < 2 || t > weit) continue; const qx = dx - dir.x * t, qy = dy - dir.y * t, qz = dz - dir.z * t; if (Math.hypot(qx, qz) < 0.45 && Math.abs(qy) < 1) weit = t;
    }
    const p = c.clone().addScaledVector(dir, weit); return { x: p.x, y: -p.z, h: p.y };
  }

  /** Waehrend eines Gespraechs: stehen, atmen, das Gegenueber ansehen */
  zuhoeren(dt, ziel) {
    if (!this.h.real || this.mounted) return; const P2 = Math.PI * 2, d = ziel - (this.kyaw ?? ziel); this.kyaw = (this.kyaw ?? ziel) + (d - Math.round(d / P2) * P2) * Math.min(1, dt * 7); this.h.group.rotation.y = -this.kyaw + Math.PI;
    const s = this.stS || (this.stS = {}); s.v = 0; s.kampf = false; s.crouch = false; s.luft = false; s.satz = 0; s.routine = 'stehen'; s.rel = 0; s.kurve = 0; s.blickX = 0; s.blickY = 0; bewege(this.h, this.f, s, dt);
  }

  updateCamera(dt) {
    const cam = this.g.camera, f = this.f, s = this.g.settings, SH = this.leftShoulder ? -1 : 1;
    const fp = this.W.player.fp;
    this.camBlend += ((fp ? 1 : 0) - this.camBlend) * Math.min(1, dt / 0.25 * 3); // Wechsel in ca. 0,25 s
    const sc = this.W.player.transformed === 'blood_berserker' ? 1.3 : 1;
    // Kamera federt der Figur nach: Stufen, Ducken und Richtungswechsel ohne Ruck; in der Ich-Ansicht nur die Hoehe
    const zielH = (this.mounted ? 0.95 : 0) + this.z + (this.crouch ? 1.2 : 1.65) * sc, K = this.kf || (this.kf = { x: f.x, y: f.y, h: zielH }), weg = Math.hypot(K.x - f.x, K.y - f.y) + Math.abs(K.h - zielH);
    if (weg > 2.5) { K.x = f.x; K.y = f.y; K.h = zielH; } else { const a = 1 - Math.exp(-dt * 11); K.x += (f.x - K.x) * a; K.y += (f.y - K.y) * a; K.h += (zielH - K.h) * (1 - Math.exp(-dt * 13)); }
    const eyeH = K.h, ex = K.x + (f.x - K.x) * this.camBlend, ey = K.y + (f.y - K.y) * this.camBlend;
    const eye = AUGE.set(ex, eyeH, -ey);
    const dir = BLICK.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = RECHTS.set(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    // Fernkampf: Angriff oder Block gehalten = Zielen, Kamera rueckt heran
    const zielt = weaponOf(this.D, f).kind === 'ranged' && !this.mounted && (!!this.lmbDown || !!this.rmbHalt || f.state === 'windup'), zk = this.zielK = (this.zielK || 0) + ((zielt ? 1 : 0) - (this.zielK || 0)) * Math.min(1, dt * 9);
    // Third Person: 3 m Arm, 0,55 m Schulter; bei Hindernis verkuerzen
    const voll = this.g.D.combat.camera_boom_m * sc * (1 + 0.16 * (this.weitK = (this.weitK || 0) + ((this.lock || (f.inCombat && f.weaponId !== 'fists') ? 1 : 0) - (this.weitK || 0)) * Math.min(1, dt * 2.5))) * (1 - 0.42 * zk); let boom = voll; // im Kampf etwas mehr Ueberblick
    const tp = ARM.copy(eye).addScaledVector(dir, -boom).addScaledVector(right, 0.55 * SH); tp.y += 0.25;
    // drei Strahlen (Mitte, links, rechts), damit auch der Bildrand nicht in die Wand ragt; Abstand durch Halbieren statt in groben Stufen
    const welt = this.g.world; let frei = 1;
    for (let q = -1; q <= 1; q++) {
      const zx = tp.x + right.x * 0.22 * q, zy = -(tp.z + right.z * 0.22 * q), zh = tp.y; if (!welt.segmentBlocked(ex, ey, eyeH, zx, zy, zh)) continue;
      let u = 0, o = 1; for (let k = 0; k < 6; k++) { const m = (u + o) / 2; if (welt.segmentBlocked(ex, ey, eyeH, ex + (zx - ex) * m, ey + (zy - ey) * m, eyeH + (zh - eyeH) * m)) o = m; else u = m; } if (u < frei) frei = u;
    }
    if (frei < 1) boom = Math.max(0.25, voll * frei - 0.12);
    // Arm weich nachfuehren: schnell heran, langsam zurueck; bei sehr kurzem Arm ueber die Schulter ausweichen
    this.arm = this.arm === undefined || Math.abs((this.camX ?? f.x) - f.x) + Math.abs((this.camY ?? f.y) - f.y) > 6 ? boom : this.arm + (boom - this.arm) * Math.min(1, dt * (boom < this.arm ? 34 : 3.5)); this.camX = f.x; this.camY = f.y;
    { const eng = 1 - Math.min(1, this.arm / (voll * 0.55)); tp.copy(eye).addScaledVector(dir, -this.arm).addScaledVector(right, (0.55 * Math.min(1, this.arm / 1.6) + eng * 0.12) * SH); tp.y += 0.25 * Math.min(1, this.arm / 2) + eng * 0.22; }
    const ground = this.groundAt(tp.x, -tp.z) + 0.3;
    if (tp.y < ground) tp.y = ground;
    cam.position.lerpVectors(tp, eye, this.camBlend); cam.position.x += 0.004; cam.position.z += 0.003; /* nie genau ueber einem Gelaendeeckpunkt: dort ueberdeckte das Bodendreieck das Bild */
    cam.lookAt(SICHT.copy(eye).addScaledVector(dir, 10).addScaledVector(right, 0.55 * SH * (1 - this.camBlend)));
    // Schrittgewicht: Kopf senkt sich mit jedem Schritt, wiegt leicht zur Standbeinseite; abschaltbar mit dem Kamerawackeln
    { const v = this.luft || this.mounted ? 0 : this.v || 0, k = this.schwK = (this.schwK || 0) + ((s.shake === false ? 0 : Math.min(1, v / 5)) - (this.schwK || 0)) * Math.min(1, dt * 6); this.schw = (this.schw || 0) + dt * (4.2 + v * 0.95) * (v > 0.3 ? 1 : 0); if (k > 0.01) { const m = k * (0.25 + 0.75 * this.camBlend); cam.position.y -= Math.abs(Math.sin(this.schw)) * 0.045 * m; cam.position.addScaledVector(right, Math.sin(this.schw) * 0.022 * m); cam.rotateZ(Math.sin(this.schw) * 0.0045 * m); } }
    if (this.g.shake > 0.002) { const k = this.g.shake, t = this.g.now; cam.rotateX(Math.sin(t * 47) * k * 0.05); cam.rotateY(Math.sin(t * 39 + 2) * k * 0.045); cam.rotateZ(Math.sin(t * 31 + 4) * k * 0.06); this.g.shake *= Math.exp(-dt * 7); } else this.g.shake = 0;
    const targetFov = (fp ? s.fovFirst : s.fovThird) + (this.sprinting && this.v > 5 ? 9 : 0) - 24 * zk;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 8);
    cam.fov = Math.atan(Math.tan(this.fov * Math.PI / 360) * 9 / 16) * 360 / Math.PI; cam.updateProjectionMatrix(); // Sichtfeld der Vorgabe ist waagerecht (bei 16:9), die Kamera rechnet senkrecht
    const ich = this.camBlend > 0.85, eng = !ich && this.arm < 0.75 * sc; // Kamera im Ruecken einer Wand: Figur ausblenden statt Hinterkopf zeigen
    if (this.h.real) { ichAnsicht(this.h, ich); this.h.group.visible = !eng; this.fpArms.visible = false; 
      const auf = ich && f.state !== 'dodge' && f.state !== 'downed' && !this.mounted && (f.state !== 'idle' || !!this.h.gezogen || (f.weaponId !== 'fists' && !this.h.platz)); this.heb = (this.heb || 0) + ((auf ? 1 : 0) - (this.heb || 0)) * Math.min(1, dt * 9);
      if (ich) ichKoerper(this.h, cam, VORN.set(Math.sin(this.yaw), 0, -Math.cos(this.yaw)), this.pitch, this.heb, f, dt, this.schw || 0, this.schwK || 0); }
    else { this.h.group.visible = !ich && !eng; this.fpArms.visible = ich; }
    this.fpArms.rotation.x = (this.f.state === 'windup' ? 0.4 : this.f.state === 'active' ? -0.6 : 0);
  }
}
const VORN = new THREE.Vector3(), AUGE = new THREE.Vector3(), BLICK = new THREE.Vector3(), RECHTS = new THREE.Vector3(), ARM = new THREE.Vector3(), SICHT = new THREE.Vector3(); // Kamera ohne Speicheranforderung je Bild
function skillFor(w) { return ['greatsword', 'flamberge', 'hammer', 'axe'].includes(w.id) ? 'twohand' : ['spear', 'pike', 'halberd', 'glaive', 'staff'].includes(w.id) ? 'polearm' : 'onehand'; }
