// Nahe Darstellung der Personen (06_NPC "Nah"): Records aus dem Weltzustand werden im Umkreis von 180 m
// als Figuren dargestellt (Hysterese 230 m, 10 s). Kampf ueber dasselbe Kernmodell wie der Spieler.
import { mat, toV } from './scene.js';
import { TEX, makeTextures } from './look.js';
import { FIG, disposeFigure } from './figuren.js';
import { makePerson, personBereit, bewege, geste } from './gestalt.js';
import { makeFighter, startAttack, startBlock, stopBlock, startReload, startParry, startCast, applySpell, update as updFighter, meleeHit, receiveHit, weaponOf } from '../core/combat.js';
import { decide, canSee, reactionTime } from '../core/ai.js';
import { drehe, drehrate, winkel, imHieb, abwehr, darfSchlagen } from '../core/kampftaktik.js';
import { materialize, besucher, hourOf, hausBewohner, passant, heimkehr } from '../core/world.js';
import { UNDEAD } from '../core/sim.js';
import { wanted } from '../core/politics.js';
import { resolveDowned, remember } from '../core/social.js';
const THREE = window.THREE;

// Fraktionsoptik als Implementierungsdefault (10_ART): Farben/Silhouetten, keine Logos
export const LOOK = {
  1: { cloth: 0x621812, accent: 0xc9a040 }, 2: { cloth: 0xc8c0b0, accent: 0x8a8a90 }, 3: { cloth: 0x4a2a1e, accent: 0x6a1a14 },
  4: { cloth: 0x707070, accent: 0x505050 }, 5: { cloth: 0xc8ccd2, accent: 0xe8eaee, helmet: true }, 6: { cloth: 0x5a5a60, accent: 0x8a6a3a },
  7: { cloth: 0x3a3a6a, accent: 0x8a8ac0 }, 8: { cloth: 0x8a8070, accent: 0x6a8aa0 }, 9: { cloth: 0x2a1a1e, accent: 0x4a0a0c },
  10: { cloth: 0x5a4030, accent: 0x7a6a50 }, 11: { cloth: 0xb09a70, accent: 0x7a5a30 }, 12: { cloth: 0x5a4a3a, accent: 0x9a8a5a },
  13: { cloth: 0x4a4038, accent: 0x5a5048 }, 14: { cloth: 0x2a2a3a, accent: 0xc9a040 }, 15: { cloth: 0x3a3632, accent: 0x5a5650 },
  16: { cloth: 0x6a4a30, accent: 0x3a3a3a }, 17: { cloth: 0x5a4a30, accent: 0x7a3a2a }, 18: { cloth: 0x7a6a50, accent: 0x5a4a30 },
  19: { cloth: 0x2a3224, accent: 0x4a5240, skin: 0x7d8a62 }, 0: { cloth: 0x6a6050, accent: 0x5a5040 },
};
const GEAR = { spear: 'stange', pike: 'stange', halberd: 'stange', glaive: 'stange', staff: 'stange', bayonet: 'stange',
  sword: 'klinge', sabre: 'klinge', rapier: 'klinge', knife: 'klinge', club: 'knueppel', hammer: 'knueppel', axe: 'axt',
  greatsword: 'grossklinge', flamberge: 'grossklinge', bow: 'bogen', crossbow: 'armbrust', arquebus: 'gewehr', musket: 'gewehr', shieldmusket: 'gewehr', sling: 'knueppel' };

// Gemeinsame Geometrien und Materialien (einfache Figuren fuer grosse Entfernung und fehlende Netze)
const pm = new Map();
function partMat(color) { if (!TEX.cloth) makeTextures(); if (!pm.has(color)) pm.set(color, new THREE.MeshStandardMaterial({ color, roughness: color === 0x9a9aa2 ? 0.45 : 0.9, metalness: color === 0x9a9aa2 ? 0.6 : 0, map: TEX.cloth })); return pm.get(color); }
const shade = (c, k) => (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k);
let GEO = null;
function geos() {
  if (GEO) return GEO; const C = (a, b, h, n = 9) => new THREE.CylinderGeometry(a, b, h, n), B = (...a) => new THREE.BoxGeometry(...a), S = (r) => new THREE.SphereGeometry(r, 12, 9), flat = (g, x, y, z) => { g.scale(x, y, z); return g; };
  return (GEO = { torso: flat(C(0.25, 0.19, 0.58, 10), 1, 1, 0.62), skirt: flat(C(0.19, 0.25, 0.3, 10), 1, 1, 0.7), belt: flat(C(0.2, 0.2, 0.08, 10), 1.03, 1, 0.7), neck: C(0.06, 0.07, 0.1), head: flat(S(0.14), 0.92, 1.12, 1), hair: flat(new THREE.SphereGeometry(0.15, 12, 7, 0, 7, 0, 1.75), 0.95, 1.05, 1.04), helm: flat(new THREE.SphereGeometry(0.165, 12, 7, 0, 7, 0, 1.7), 0.98, 1.15, 1.05), nose: B(0.03, 0.12, 0.03), eye: S(0.014), shoulder: flat(S(0.1), 1.05, 0.8, 1),
    leg: C(0.09, 0.07, 0.52), boot: C(0.075, 0.07, 0.3), foot: B(0.11, 0.08, 0.25), arm: C(0.07, 0.058, 0.36), fore: C(0.058, 0.05, 0.22), hand: S(0.055), pole: C(0.022, 0.022, 2.1, 6), tip: C(0, 0.05, 0.26, 4), blade: B(0.015, 0.055, 0.82), guard: B(0.2, 0.03, 0.04), grip: B(0.035, 0.035, 0.16), shaft: C(0.022, 0.026, 0.72, 6), axe: B(0.03, 0.24, 0.16), club: B(0.1, 0.1, 0.2), bow: new THREE.TorusGeometry(0.62, 0.018, 5, 16, Math.PI), stock: B(0.05, 0.07, 0.85), cross: B(0.7, 0.03, 0.04), barrel: C(0.02, 0.022, 0.9, 7), tower: B(0.05, 1.15, 0.55), round: C(0.3, 0.3, 0.04, 16), boss: C(0.07, 0.07, 0.04, 10) });
}

export function makeHumanoid({ cloth, accent, skin = 0xb08a70, weapon = 'fists', shield = 'none', hunch = false, scale = 1, helmet = false }) {
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const meshes = [];
  const part = (geo, color, parent, x, y, z) => { const m = new THREE.Mesh(geo, partMat(color)); m.position.set(x, y, z); m.castShadow = true; parent.add(m); meshes.push(m); return m; };
  const pivot = (parent, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); return p; };
  const G = geos(), wood = 0x4a2e1a, steel = 0x9a9aa2, leather = 0x3a2a1c, dark = shade(cloth, 0.72);
  const torso = part(G.torso, cloth, root, 0, 1.2, 0);
  part(G.skirt, dark, root, 0, 0.82, 0); part(G.belt, accent, root, 0, 0.96, 0); part(G.neck, skin, root, 0, 1.52, 0);
  const head = part(G.head, skin, root, 0, 1.66, 0);
  if (helmet) { part(G.helm, accent, root, 0, 1.7, -0.01); part(G.nose, accent, root, 0, 1.66, 0.14); }
  else if (!hunch) part(G.hair, [0x2a1e14, 0x4a3420, 0x1a1512, 0x6a6058][Math.floor(Math.random() * 4)], root, 0, 1.7, -0.025);
  for (const x of [-0.05, 0.05]) part(G.eye, 0x16120e, root, x, 1.67, 0.125);
  part(G.shoulder, accent, root, -0.27, 1.43, 0); part(G.shoulder, accent, root, 0.27, 1.43, 0);
  const legL = pivot(root, -0.11, 0.88, 0), legR = pivot(root, 0.11, 0.88, 0);
  for (const l of [legL, legR]) { part(G.leg, dark, l, 0, -0.36, 0); part(G.boot, leather, l, 0, -0.68, 0); part(G.foot, leather, l, 0, -0.84, 0.05); }
  const armL = pivot(root, -0.3, 1.42, 0), armR = pivot(root, 0.3, 1.42, 0);
  for (const a of [armL, armR]) { part(G.arm, cloth, a, 0, -0.24, 0); part(G.fore, leather, a, 0, -0.45, 0); part(G.hand, skin, a, 0, -0.6, 0); }
  const kind = GEAR[weapon];
  if (kind === 'stange') { const s = part(G.pole, wood, armR, 0, -0.6, 0.45); s.rotation.x = Math.PI / 2; part(G.tip, steel, s, 0, 1.12, 0); }
  else if (kind === 'klinge' || kind === 'grossklinge') { const L = kind === 'klinge' ? 1 : 1.5, s = part(G.blade, steel, armR, 0, -0.6, 0.08 + 0.42 * L); s.scale.z = L; part(G.guard, accent, armR, 0, -0.6, 0.1); part(G.grip, leather, armR, 0, -0.6, 0); }
  else if (kind === 'knueppel' || kind === 'axt') { const s = part(G.shaft, wood, armR, 0, -0.6, 0.26); s.rotation.x = Math.PI / 2; if (kind === 'axt') part(G.axe, steel, armR, 0, -0.52, 0.52); else part(G.club, weapon === 'hammer' ? steel : wood, armR, 0, -0.6, 0.56); }
  else if (kind === 'bogen') { const s = part(G.bow, wood, armL, 0, -0.6, 0.1); s.rotation.set(0, Math.PI / 2, 0); }
  else if (kind === 'armbrust' || kind === 'gewehr') { part(G.stock, wood, armR, 0, -0.6, 0.35); if (kind === 'armbrust') part(G.cross, steel, armR, 0, -0.58, 0.7); else { const b = part(G.barrel, steel, armR, 0, -0.55, 0.65); b.rotation.x = Math.PI / 2; } }
  if (shield === 'tower') part(G.tower, accent, armL, -0.1, -0.45, 0.05);
  else if (shield !== 'none') { const s = part(G.round, wood, armL, -0.1, -0.42, 0.05); s.rotation.z = Math.PI / 2; const b = part(G.boss, steel, armL, -0.14, -0.42, 0.05); b.rotation.z = Math.PI / 2; }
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
  if (h.group.position && moving) h.torso.rotation.y = Math.sin(h.phase) * 0.12;
}

const LAUNE = { stehen: ['arme', 'stehen', 'nein', 'reden'], arme: ['stehen', 'stehen', 'nein'], ernten: ['saeen', 'giessen', 'stehen'], hacken: ['stehen', 'arme'], trinken: ['stehen', 'reden', 'arme'], reden: ['arme', 'ja', 'nein', 'rufen'] };
const TASTEN = [0.6, -0.6, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2];
const BLICK = new window.THREE.Vector3();
const VOLK = { low: 0.6, mid: 0.85, high: 1, ultra: 1 };
export class Actors {
  constructor(game) {
    this.g = game; this.live = new Map(); // entityId -> actor
    this.nextScan = 0; this.warte = []; this.seit = new WeakMap(); this.kalt = true; // kalt: erster Blick auf einen Ort, alle duerfen sofort da sein
  }
  get D() { return this.g.D; } get W() { return this.g.W; }

  scan(now) {
    const D = this.D, W = this.W, P = W.player;
    const lod = D.sim.lod, q = VOLK[this.g.settings.quality] || 1; // wie belebt die Orte sind, nach Grafikstufe
    // Personen aus Bevoelkerung materialisieren, wenn Ort in Naehe (persistente IDs)
    for (const l of D.locations) {
      const d = Math.hypot(l.x_m - P.pos.x, l.y_m - P.pos.y);
      if (d < lod.near_enter_m + 60) { materialize(D, W, l.id, Math.round((l.type === 'hq' ? 24 : 18) * q)); if (l.type === 'market') besucher(D, W, l.id, Math.round(34 * q)); else if (l.type === 'gate') besucher(D, W, l.id, Math.round(12 * q)); else if (l.type === 'village' || l.type === 'farm') besucher(D, W, l.id, Math.round(18 * q), 4500); /* Doerfer ohne eigene Einwohnerzahl: Leute aus der Umgebung arbeiten dort */ }
    }
    if (this.pX !== undefined && Math.hypot(P.pos.x - this.pX, P.pos.y - this.pY) > 45) this.kalt = true; this.pX = P.pos.x; this.pY = P.pos.y; this.warte = this.warte.filter((q) => q.h);
    this.anwohner(now);
    for (const e of Object.values(W.entities)) {
      if (e.haus || e.passant) { if (!this.live.has(e.id) && !this.warte.some((q) => q.e === e)) heimkehr(D, W, e); continue; } // wer noch auf sein Erscheinen wartet, bleibt
      if (!e.alive || e.status === 'captured' || e.status === 'inactive') continue;
      if (e.requiresFlag && !W.flags[e.requiresFlag]) continue;
      const d = Math.hypot(e.pos.x - P.pos.x, e.pos.y - P.pos.y);
      const a = this.live.get(e.id);
      if (e.status === 'downed' && !a && !e.battle) { resolveDowned(D, W, e.id, 'left'); } // ausser Sicht wieder auf die Beine gekommen
      if (e.status === 'subdued' && !a) { e.hp = D.profileById.get(e.profile).hp; e.hostile = false; } // zieht sich zurueck, bleibt ansprechbar (E01)
      if (e.versetzt) { if (a) { this.despawn(a); e.versetzt = false; continue; } e.versetzt = false; }
      // Persoenliche Feindschaft nach einem Uebergriff klingt nach einem Tag ausser Sicht ab (sonst blieben einzigartige Auftraggeber fuer immer gesperrt)
      if (e.hostile && !a && !e.hunting && !e.battle) { if (e.hostileAt === undefined) { if (e.unique) e.hostileAt = W.time; } else if (W.time > e.hostileAt + 86400) { e.hostile = false; e.hostileAt = undefined; } }
      if (!a && d < lod.near_enter_m && e.hp > 0) this.warte.push({ e, d });
      if (a) {
        if (d > lod.near_leave_m) { a.farSince = a.farSince || now; if (now - a.farSince > lod.leave_delay_real_s && a.f.state !== 'windup' && a.f.state !== 'active') this.despawn(a); }
        else a.farSince = 0;
      }
    }
    this.warte.sort((a, b) => (a.d || 0) - (b.d || 0)); if (this.kalt) { while (this.warte.length) this.hole(this.warte.shift(), true); this.kalt = false; }
  }
  /** Sieht der Spieler diese Stelle, und ist sie nah genug, dass ein Auftauchen auffiele? */
  imBlick(x, y, weit) { const c = this.g.camera, p = c.position, dx = x - p.x, dy = -y - p.z, d = Math.hypot(dx, dy); if (d < 6) return true; if (d > weit) return false; c.getWorldDirection(BLICK); return (dx * BLICK.x + dy * BLICK.z) / d > 0.35 * Math.hypot(BLICK.x, BLICK.z); }
  /** Eine wartende Person in die Welt holen; false, wenn sie noch warten muss */
  hole(q, sofort) {
    const e = q.e, B = this.D.sim.lod.near_actor_budget; if (this.live.has(e.id) || e.hp <= 0 || !e.alive) return true;
    if (q.h) { const A = this.g.world.stadt.wohnungen.aktiv.get(q.h); if (!A) return true; const w = this.g.world.raum; if (!sofort && w && w.haus === q.h && this.imBlick(e.pos.x, e.pos.y, 20)) { const seit = this.seit.get(e) || (this.seit.set(e, this.g.now), this.g.now); if (this.g.now - seit < 0.3) return false; } } // wer hineinstuermt, soll kein leeres Haus finden
    else {
      if (!sofort && this.imBlick(e.pos.x, e.pos.y, 60)) { const seit = this.seit.get(e) || (this.seit.set(e, this.g.now), this.g.now); if (!(e.battle || e.hunting) || this.g.now - seit < 3) return false; }
      if (this.live.size >= B && !e.battle) { let f = null, fd = Math.max(q.d + 30, 70); for (const a of this.live.values()) { if (a.e.battle || a.haus || a.f.state !== 'idle') continue; const d = Math.hypot(a.f.x - this.pX, a.f.y - this.pY); if (d > fd) { fd = d; f = a; } } if (!f) return true; this.despawn(f); }
    }
    if (!sofort && !personBereit(e, this.D.profileById.get(e.profile), LOOK[e.faction] || LOOK[0])) return false;
    this.seit.delete(e); const a = this.spawn(e); if (q.h) { a.haus = q.h; a.nr = q.i; a.f.hz = q.s.z; a.platz = q.s; a.wechsel = this.g.now + 15 + Math.random() * 30; this.setzen(a); this.place(a); } return true;
  }
  /** Je Bild hoechstens eine Person, damit nichts ruckelt */
  nachschub() { for (let i = 0; i < this.warte.length; i++) { const q = this.warte[i], n = this.live.size, t = performance.now(); if (this.hole(q, false)) { this.warte.splice(i, 1); i--; } if (this.live.size !== n || performance.now() - t > 1.5) return; } }

  /** Bewohner der ausgebauten Haeuser und Passanten auf den Strassen anlegen und wieder aufloesen */
  anwohner(now) {
    const D = this.D, W = this.W, w = this.g.world, H = w.stadt.wohnungen, pf = this.g.player.f;
    for (const a of [...this.live.values()]) if ((a.haus && !H.aktiv.has(a.haus)) || (a.e.passant && Math.hypot(a.f.x - pf.x, a.f.y - pf.y) > 125)) this.despawn(a);
    if (this.g.player.underground) return;
    for (const [h, A] of H.aktiv) { if (A.bewohnt === W) continue; A.bewohnt = W; hausBewohner(D, W, h).forEach((e, i) => { if (this.live.has(e.id) || e.hp <= 0) return; const s = this.stelle(h, A, i, hourOf(W.time)); if (!s) return; e.pos = { x: s.x, y: s.y }; this.warte.push({ e, h, i, s, d: Math.hypot(h.x - pf.x, h.y - pf.y) }); }); }
    // Passanten: tags bis 12, nachts bis 2, nur auf Strassen und Wegen in der Naehe, Auftauchen ausserhalb des Nahbereichs
    const std = hourOf(W.time), nacht = std >= 21 || std < 6; let n = 0; for (const a of this.live.values()) if (a.e.passant) n++; const q = VOLK[this.g.settings.quality] || 1; if (n >= (nacht ? 5 : 32) * q || this.live.size > 76 * q) return;
    const nah = []; for (const k of D.edges) { if (k.type === 'tunnel') continue; const A = D.locationById.get(k.a), B = D.locationById.get(k.b), dx = B.x_m - A.x_m, dy = B.y_m - A.y_m, l = Math.hypot(dx, dy), t = Math.max(0, Math.min(1, ((pf.x - A.x_m) * dx + (pf.y - A.y_m) * dy) / (l * l))); if (l > 30 && Math.hypot(A.x_m + dx * t - pf.x, A.y_m + dy * t - pf.y) < 60) nah.push([A, dx / l, dy / l, l, t * l, k.type]); }
    if (!nah.length) return; const [A, ux, uy, l, t0, typ] = nah[Math.floor(Math.random() * nah.length)]; if (typ !== 'street' && n >= 14 * q) return;
    for (let nr = this.kalt ? Math.round((nacht ? 5 : 24) * q) : 1; nr > 0; nr--) this.neuerPassant(A, ux, uy, l, t0, this.kalt);
  }
  neuerPassant(A, ux, uy, l, t0, kalt) {
    const D = this.D, W = this.W, vor = Math.random() < 0.5 ? -1 : 1, t = t0 + vor * (kalt ? 8 + Math.random() * 90 : 45 + Math.random() * 70); if (t < 14 || t > l - 14) return; const ri = Math.random() < 0.7 ? -vor : vor, sp = ri * (1.3 + Math.random() * 1.6), x = A.x_m + ux * t + uy * sp, y = A.y_m + uy * t - ux * sp;
    if (!kalt && this.imBlick(x, y, 95)) return; const e = passant(D, W, x, y); if (!e) return; const a = this.spawn(e); a.strasse = { A, ux, uy, l, ri, sp }; a.f.yaw = Math.atan2(ux * ri, uy * ri); a.kyaw = a.f.yaw;
  }
  /** Aufenthaltsort im Haus nach Tageszeit */
  stelle(h, A, i, std) { const l = A.plaetze, bett = l.filter((q) => q.art === 'bett'), rest = l.filter((q) => q.art !== 'bett'); if ((std < 6 || std >= 22) && bett.length) return bett[i % bett.length]; return rest.length ? rest[Math.floor(Math.random() * rest.length)] : null; }
  setzen(a) { const s = a.platz; a.f.x = s.x; a.f.y = s.y; a.f.hz = s.z; a.f.yaw = s.yaw; a.sitzt = s; a.moving = false; a.lx = s.x; a.ly = s.y; a.v = 0; a.h.v0 = 0; }
  /** Alltag im eigenen Haus: Platz am Tisch, am Herd, am Fenster, nachts im Bett */
  daheim(a, now, go) {
    const w = this.g.world, h = a.haus, A = w.stadt.wohnungen.aktiv.get(h); if (!A) return; const f = a.f, std = hourOf(this.W.time), P = this.g.player;
    // Wer nachts nicht schleicht, weckt die Schlafenden (Gehoer 6 m wie bei Wachen)
    if (a.liegt && P.moving && !P.crouch && w.raum && w.raum.haus === h && Math.hypot(P.f.x - f.x, P.f.y - f.y) < 6) a.wach = now + 60;
    const schlaf = (std < 6 || std >= 22) && !(a.wach > now);
    if (!a.platz || (now > a.wechsel && !a.liegt) || schlaf !== (a.platz.art === 'bett')) { const belegt = [...this.live.values()].filter((o) => o !== a && o.haus === h).map((o) => o.platz), l = A.plaetze.filter((q) => (q.art === 'bett') === schlaf && q !== a.platz && !belegt.includes(q)), s = schlaf ? l[a.nr % Math.max(1, l.length)] : l[Math.floor(Math.random() * l.length)]; a.wechsel = now + 25 + Math.random() * 40; if (s) { a.platz = s; a.sitzt = null; a.los = now; } }
    const s = a.platz; if (!s) return; if (a.sitzt === s) { a.f.yaw = s.yaw; return; }
    const d = Math.hypot(s.x - f.x, s.y - f.y); if ((d < 1.05 && Math.abs(w.fuss(f) - s.z) < 0.5) || now - a.los > 14) { this.setzen(a); return; }
    const p = w.stadt.wohnungen.weg(f, w.fuss(f), s.x, s.y, s.z) || s; go(p.x, p.y, a.speed * 0.55, 0.1);
  }

  spawn(e) {
    const D = this.D, p = D.profileById.get(e.profile);
    const look = LOOK[e.faction] || LOOK[0];
    const undead = UNDEAD.test(e.role);
    const h = FIG.ready ? makePerson(e, p, look) : makeHumanoid({ cloth: look.cloth, accent: look.accent, skin: look.skin, weapon: e.weapon || p.weapon_id, shield: e.shield || p.shield_id,
      hunch: undead && /Zombie/.test(e.role), helmet: look.helmet, scale: (p.height_m || 1.8) / 1.8 });
    h.meshes.forEach((m) => { m.userData.entityId = e.id; });
    this.g.world.scene.add(h.group);
    const f = makeFighter(D, { id: e.id, x: e.pos.x, y: e.pos.y, yaw: e.yaw || 0, hp: e.hp, hpMax: p.hp, stamina: p.stamina, mana: p.mana, weaponId: e.weapon || p.weapon_id || 'fists',
      armorId: e.armor || p.armor_id || 'cloth', shieldId: e.shield || p.shield_id || 'none', combatSkill: e.skill, poiseBonus: p.poise_bonus || 0, undead, construct: p.body_kind === 'construct', tier: p.runtime_balance_tier || 1, spells: p.spells });
    if ((weaponOf(D, f) || {}).kind === 'ranged') f.loaded = true;
    const a = { e, p, h, f, home: e.heim && e.heim.l === e.location && Math.hypot(e.heim.x - e.pos.x, e.heim.y - e.pos.y) < 60 ? { x: e.heim.x, y: e.heim.y } : { ...e.pos }, target: null, intent: 'routine', nextThink: 0, wander: null, speed: p.walk_m_s || 2.1, run: p.run_m_s || 4.2, reaction: reactionTime(p), farSince: 0 };
    this.live.set(e.id, a); this.freiRuecken(f, a); this.freiRuecken(a.home, a);
    this.place(a); return a;
  }
  /** Steht der Punkt in einem Hindernis (Mobiliar, Pfeiler), rueckt er an die naechste freie Stelle; true, wenn verschoben */
  freiRuecken(o, a) {
    const w = this.g.world, h = w.fuss(a.f), p = {}, frei = (x, y) => { p.x = x; p.y = y; w.collide(p, 0.35, h, a.haus || true); return Math.hypot(p.x - x, p.y - y) < 0.02; }; if (frei(o.x, o.y)) return false;
    for (let r = 0.4; r < 18; r += r < 4 ? 0.4 : 1) for (let i = 0; i < 12; i++) { const x = o.x + Math.sin(i * 0.5236) * r, y = o.y + Math.cos(i * 0.5236) * r; if (frei(x, y)) { o.x = x; o.y = y; return true; } } return false;
  }

  despawn(a) { this.flush(a); this.g.world.scene.remove(a.h.group); if (a.h.body) disposeFigure(a.h); this.live.delete(a.e.id); }
  flush(a) { const e = a.e; if (!e.versetzt) e.pos = { x: a.f.x, y: a.f.y }; if (a.werk && !e.versetzt) e.heim = { ...a.home, l: e.location }; else if (e.heim) delete e.heim; e.yaw = a.f.yaw; e.hp = a.f.hp; e.lastSeen = this.W.time; e.version++; }
  flushAll() { for (const a of this.live.values()) this.flush(a); }
  clear() { for (const A of this.g.world.stadt.wohnungen.aktiv.values()) A.bewohnt = null; this.kalt = true; this.warte.length = 0; this.pX = undefined; for (const a of [...this.live.values()]) { this.g.world.scene.remove(a.h.group); if (a.h.body) disposeFigure(a.h); } this.live.clear(); }

  place(a) {
    const T = this.g.terrain, ug = this.g.world.underground;
    const w = this.g.world, hs = a.haus || (w.raum && w.raum.haus); let h = T.height(a.f.x, a.f.y); if (hs && Math.abs(a.f.x - hs.x) < 16 && Math.abs(a.f.y - hs.y) < 16) { h = w.stand(a.f.x, a.f.y, a.f.hz === undefined ? Math.max(h, w.stadt.wohnungen.innen(hs, a.f.x, a.f.y) ? hs.g0 : h) : a.f.hz); a.f.hz = h; } else a.f.hz = undefined;
    if (a.e.location === 'schinder' && ug) { const r = ug.room, f = a.f; a.f.hz = h = ug.base; f.x = Math.max(r.minX + 0.6, Math.min(r.maxX - 0.6, f.x)); f.y = Math.max(r.minY + 0.6, Math.min(r.maxY - 0.6, f.y)); } /* Kellerboden, nicht Strassenhoehe: sonst greifen die Waende nicht */
    a.h.group.position.copy(toV(a.f.x, a.f.y, h));
    if (a.kyaw === undefined) a.kyaw = a.f.yaw; { const d = a.f.yaw - a.kyaw; a.kyaw += (d - Math.round(d / 6.2831853) * 6.2831853) * Math.min(1, (this.g._dt || 0.016) * (a.intent === 'engage' ? 12 : 6)); } a.h.group.rotation.y = -a.kyaw + Math.PI;
    if (a.sitzt && a.sitzt.art === 'bett' && a.f.state !== 'downed') { const s = a.sitzt, q = 0.86 * a.h.group.scale.y; a.h.group.rotation.order = 'YXZ'; a.h.group.rotation.x = -Math.PI / 2; a.h.group.position.set(s.x + Math.sin(s.yaw) * q, s.z + 0.62, -(s.y + Math.cos(s.yaw) * q)); a.liegt = true; } else if (a.liegt) { a.h.group.rotation.x = 0; a.liegt = false; }
    if (a.h.real) return; // Figuren mit Skelett fallen und taumeln ueber eigene Ablaeufe
    // Zu-Boden-Gehen ueber ca. 0,6 s statt sofortigem Umkippen; Taumeln bei stagger
    const tgt = a.f.state === 'downed' ? -Math.PI / 2 : (a.h.hunch ? 0.32 : 0) + (a.f.state === 'stagger' ? -0.25 : 0);
    a.h.fall = a.h.fall ?? tgt; a.h.fall += (tgt - a.h.fall) * Math.min(1, 0.12);
    a.h.root.rotation.x = a.h.fall;
    a.h.root.position.y = a.f.state === 'downed' ? 0.2 * Math.min(1, -a.h.fall / (Math.PI / 2)) : 0;
  }

  hostileToPlayer(a) {
    const W = this.W, e = a.e;
    if (e.hostile || e.spar) return true;
    if (e.battle && W.player.faction) { const c = W.war && W.war.campaigns.find((x) => x.id === e.battle); if (c && c.b && (e.side === 'att' ? c.b.faction : c.att.faction) === W.player.faction) return true; }
    // Verkleidung: gewoehnliche Kleidung der Fraktion; wer den Spieler kennt oder ihn voll entdeckt hat, faellt nicht darauf herein
    if (W.player.disguise === e.faction && !e.met && (this.g.detect || 0) < 100) return false;
    if (UNDEAD.test(e.role)) return W.flags.active_plague;
    // Verhaftungsversuch: Wachen der zustaendigen Kontrolle bei schwerem bekanntem Delikt (02: Recht)
    const L = W.locations[W.player.location];
    if (L && L.controller === e.faction && a.p.ai_role !== 'civilian' && a.p.ai_role !== 'merchant' && wanted(W, e.faction)) return true;
    return (W.player.rep[e.faction] || 0) <= -50;
  }

  update(dt, now) {
    const D = this.D, W = this.W, G = this.g, P = W.player, pf = G.player.f;
    if (now >= this.nextScan) { this.nextScan = now + 0.5; this.scan(now); } else if (this.warte.length) this.nachschub();
    const playerTarget = pf;
    this.schlagende = 0; for (const a of this.live.values()) if (a.target && a.target.isPlayer && (a.f.state === 'windup' || a.f.state === 'active')) this.schlagende++;
    let meleeOnPlayer = 0; const w0 = G.world.stadt.wohnungen;
    for (const a of this.live.values()) {
      const f = a.f;
      updFighter(D, f, dt, now, {
        onActive: (att) => this.resolveAttack(a, now),
        onCastComplete: (ff, cast) => this.castDone(a, cast, now),
      });
      if (f.kx || f.ky) this.schub(a, dt);
      if (f.state === 'downed') { this.downed(a); if (a.byPlayer && a.e.alive && a.e.status === 'downed' && !a.e.battle && now - a.downAt > 40) this.recover(a); this.place(a); if (a.h.real) this.anim(a, dt); continue; }
      // Entscheidung mit 5 Hz und Reaktionszeit
      if (now >= a.nextThink) {
        a.nextThink = now + Math.max(0.2, a.reaction);
        const los = (o, t) => !G.world.segmentBlocked(o.x, o.y, G.world.fuss(o) + 1.6, t.x, t.y, G.world.fuss(t) + 1.4);
        const pd = Math.hypot(pf.x - f.x, pf.y - f.y);
        const playerVisible = !P.captive && pd < 40 && canSee(W, D, { x: f.x, y: f.y, yaw: f.yaw }, pf, los) || (pd < 6 && !P.captive);
        let threat = null, td = Infinity;
        for (const o of this.live.values()) {
          if (o === a || o.f.state === 'downed') continue;
          if (a.e.battle && o.e.battle === a.e.battle ? a.e.side !== o.e.side : (UNDEAD.test(o.e.role) !== UNDEAD.test(a.e.role) && W.flags.active_plague && o.e.faction !== a.e.faction)) {
            const d = Math.hypot(o.f.x - f.x, o.f.y - f.y);
            if (d < td && d < (a.e.battle ? 70 : 30)) { td = d; threat = o; }
          }
        }
        const hostile = this.hostileToPlayer(a), angst = a.e.angst > W.time && !a.e.battle && !a.e.spar && !a.e.following;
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
        a.intent = decide(a.p, { threat: !!threat, threatVisible: !!threat, threatDist: td, hostileToPlayer: hostile, playerVisible, angst, playerDist: pd, hour: hourOf(W.time) });
        a.target = angst && a.intent === 'flee' ? { f: pf, isPlayer: true } : threat;
        if (a.intent === 'engage' && threat && threat.isPlayer) a.engagedPlayer = true;
        { const R = this.g.stimme, w = a.intent === 'engage' && threat && threat.isPlayer ? 1 : a.intent === 'flee' && a.target && a.target.isPlayer ? 2 : 0; // Zurufe beim Wechsel der Lage und im Vorbeigehen
          if (w && w !== a.ruft && pd < 14) R.zuruf(a, w === 1 ? 'Das wirst du bereuen!' : 'Genug! Ich gebe auf!', 6);
          else if (!w && pd < 2.6 && !threat && !a.gegruesst && !a.e.following && a.h.group.visible && playerVisible) { a.gegruesst = true; R.zuruf(a, hourOf(W.time) >= 18 || hourOf(W.time) < 6 ? 'Nachts bleibt man besser hinter den Mauern.' : 'Pass auf, wo du hintrittst.', 45); } a.ruft = w; }
      }
      // 06: 00-06 Schlaf - Zivilisten sind im Haus (unsichtbar, nicht ansprechbar), Wachen bleiben im Dienst
      const asleep = a.intent === 'routine:sleep' && ['civilian', 'merchant', 'worker'].includes(a.p.ai_role) && !a.e.following && !a.e.mandatory && !a.haus && !a.e.passant;
      a.h.group.visible = !asleep;
      if (asleep) { a.moving = false; continue; }
      { const Q = a.haus && w0.aktiv.get(a.haus); a.h.group.visible = !Q || Q.inhalt.visible || !w0.innen(a.haus, f.x, f.y); }
      this.act(a, dt, now, () => meleeOnPlayer++ < 3);
      this.place(a);
      this.anim(a, dt);
    }
  }

  /** Rueckstoss nach Treffern, klingt mit 8/s ab */
  schub(a, dt) { const f = a.f, p = this._sp || (this._sp = {}); p.x = f.x + f.kx * dt; p.y = f.y + f.ky * dt; this.g.world.collide(p, 0.35, this.g.world.fuss(f), a.haus || true); f.x = p.x; f.y = p.y; const k = Math.exp(-8 * dt); f.kx *= k; f.ky *= k; if (Math.abs(f.kx) + Math.abs(f.ky) < 0.05) f.kx = f.ky = 0; }
  /** Kaempfende stehen nicht ineinander */
  abstand(a) {
    const f = a.f, pf = this.g.player.f; let x = f.x, y = f.y, neu = false;
    for (const o of this.live.values()) { if (o === a || o.f.state === 'downed') continue; const dx = x - o.f.x, dy = y - o.f.y; if (Math.abs(dx) > 0.8 || Math.abs(dy) > 0.8) continue; const d = Math.hypot(dx, dy); if (d < 0.8 && d > 0.001) { const k = (0.8 - d) * 0.5 / d; x += dx * k; y += dy * k; neu = true; } }
    { const dx = x - pf.x, dy = y - pf.y, d = Math.hypot(dx, dy); if (d < 0.75 && d > 0.001 && !this.g.player.underground) { const k = (0.75 - d) / d; x += dx * k; y += dy * k; neu = true; } }
    if (neu) { const p = this._sp || (this._sp = {}); p.x = x; p.y = y; this.g.world.collide(p, 0.35, this.g.world.fuss(f), a.haus || true); f.x = p.x; f.y = p.y; }
  }
  /** Greift noch jemand den Spieler an? */
  bedraengt() { for (const a of this.live.values()) if (a.f.state !== 'downed' && a.intent === 'engage' && a.target && a.target.isPlayer) return true; return false; }

  anim(a, dt) {
    const f = a.f, h = a.h;
    if (!h.real) { animate(h, a.moving, dt, f.state === 'windup' || f.state === 'active', f.state === 'block'); return; }
    // Tempo aus der tatsaechlichen Bewegung (geglaettet), damit Schritte zum Boden passen
    const v = dt > 0 && a.lx !== undefined ? Math.min(9, Math.hypot(f.x - a.lx, f.y - a.ly) / dt) : 0; const gw = v > 0.2 ? Math.atan2(f.x - a.lx, f.y - a.ly) : 0; a.lx = f.x; a.ly = f.y; a.v = (a.v || 0) + (v - (a.v || 0)) * Math.min(1, dt * 10);
    const c = this.g.camera.position, G = this.g, st = this.stS || (this.stS = {});
    st.v = a.v; st.kampf = a.intent === 'engage' && !!a.target; st.crouch = false; { const wi = (x) => x - Math.round(x / 6.2831853) * 6.2831853; st.rel = v > 0.2 ? wi(gw - a.kyaw) : 0; const alt = a.ky0 ?? a.kyaw; a.ky0 = a.kyaw; a.kurve = (a.kurve || 0) + ((dt > 0 ? wi(a.kyaw - alt) / dt : 0) - (a.kurve || 0)) * Math.min(1, dt * 6); st.kurve = a.kurve; const p = this.g.player.f, d = Math.hypot(p.x - f.x, p.y - f.y); st.blickX = 0; st.blickY = 0; if (d < 6 && d > 0.4 && f.state !== 'downed') { const b = wi(Math.atan2(p.x - f.x, p.y - f.y) - a.kyaw); if (Math.abs(b) < 1.5) st.blickX = -b; } }
    st.routine = a.sitzt ? (G.dialogOpen && G.dialogWith === a.e.id && a.sitzt.art === 'stuhl' ? 'sitzreden' : a.sitzt.pose) : G.dialogOpen && G.dialogWith === a.e.id ? 'reden' : this.laune(a, a.taetig && a.werk ? a.werk.haltung : this.pose(a)); { const red = G.dialogOpen && G.dialogWith === a.e.id; if (red && !a.sprach && !a.sitzt && !a.liegt) geste(h, 'ja', 1.6); a.sprach = red; } if (a.liegt) st.blickX = 0; st.sitzt = !!a.sitzt || !!a.liegt; st.schlaf = !!a.liegt; st.rede = f.state === 'idle' && !st.kampf && (G.dialogOpen && G.dialogWith === a.e.id ? G.redeRest > 0 : st.routine === 'reden' || st.routine === 'sitzreden');
    bewege(h, f, st, dt, Math.hypot(c.x - f.x, c.z + f.y));
  }
  /** Verfolgung in Haeuser hinein, hinaus und ueber Treppen; Menschen stossen geschlossene Tueren auf */
  durchsHaus(a, t, go) {
    const w = this.g.world, H = w.stadt.wohnungen; if (!a.haus && (!w.raum || !w.raum.haus)) return false; const p = H.weg(a.f, w.fuss(a.f), t.x, t.y, w.fuss(t)); if (!p) return false;
    if (!p.h.offen && Math.hypot(p.x - a.f.x, p.y - a.f.y) < 2.6) { a.tuerZeit = (a.tuerZeit || 0) + (this.g._dt || 0.016); if (a.tuerZeit < 1.1) { a.moving = false; return true; } a.tuerZeit = 0; H.tuer(p.h, true); this.g.klang.spiel('tuer', p, 1); }
    go(p.x, p.y, a.run, 0.12); return true;
  }
  /** Niemand steht stundenlang gleich: die Haltung wechselt alle paar Sekunden im Rahmen der Taetigkeit */
  laune(a, p) {
    const L = LAUNE[p], t = this.g.now; if (!L) return p; if (a.launeP !== p || !(t < a.launeBis)) { a.launeBis = t + 5 + Math.random() * 11; a.laune = a.launeP !== p || Math.random() < 0.55 ? p : L[Math.floor(Math.random() * L.length)]; a.launeP = p; } return a.laune;
  }
  // Ruhehaltung je Rolle, fest je Person
  pose(a) {
    if (a.pose !== undefined) return a.pose;
    const r = a.e.role, n = [...a.e.id].reduce((x, c) => (x * 31 + c.charCodeAt(0)) % 997, 7) % 10;
    return (a.pose = /Bauer|Hirte|Fischer/.test(r) ? (n < 5 ? 'ernten' : 'stehen') : /Schmied|Zimmermann|Barrikaden|Mechanik/.test(r) ? (n < 6 ? 'hacken' : 'stehen') : /Händler|Hehler|prediger|erzähler/i.test(r) ? (n < 6 ? 'reden' : 'arme') : /Nacht|Fackel/.test(r) ? 'fackel' : a.p.ai_role === 'civilian' ? ['stehen', 'arme', 'reden', 'stehen', 'arme', 'trinken', 'stehen', 'nein', 'stehen', 'arme'][n] : n < 2 ? 'arme' : 'stehen');
  }

  act(a, dt, now, slotFree) {
    const f = a.f, G = this.g; a.taetig = false;
    a.moving = false;
    const mf = { block: 0.45, reload: 0.45, cast: 0.35, stagger: 0, downed: 0, windup: 0.6, active: 0.4, recovery: 0.2 }[f.state] ?? 1;
    const go = (tx, ty, speed, stop) => {
      const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy);
      if (d <= stop) return d;
      const s = Math.min(d - stop, speed * mf * (f.effects.bind ? 0.35 : 1) * dt);
      // Hindernisse umgehen: wer nicht vorankommt, tastet seitlich nach einem freien Weg und bleibt eine Weile dabei
      const x0 = f.x, y0 = f.y, um = a.umBis > now ? a.um : 0, w = Math.atan2(dx, dy) + um, ux = Math.sin(w), uy = Math.cos(w), pos = this._go || (this._go = {}), fu = G.world.fuss(f); pos.x = x0 + ux * s; pos.y = y0 + uy * s;
      G.world.collide(pos, 0.35, fu, a.haus || true); f.yaw = w;
      if (s > 1e-4 && d > 0.8 && (pos.x - x0) * ux + (pos.y - y0) * uy < s * 0.5 && !(a.tastBis > now)) {
        a.tastBis = now + 0.25; const g0 = Math.atan2(dx, dy), se = a.umSeite || (a.umSeite = Math.random() < 0.5 ? -1 : 1); let frei = false;
        for (const k of TASTEN) { const q = g0 + k * se, p = this._ta || (this._ta = {}), px = x0 + Math.sin(q) * 0.9, py = y0 + Math.cos(q) * 0.9; p.x = px; p.y = py; G.world.collide(p, 0.35, fu, a.haus || true); if (Math.hypot(p.x - px, p.y - py) < 0.12) { a.um = k * se; if (k < 0) a.umSeite = -se; a.umBis = now + 0.6 + Math.abs(k) * 0.5; frei = true; break; } } if (!frei || d < 1.4) a.stockt = true;
      }
      f.x = pos.x; f.y = pos.y; a.moving = true;
      if (!(now - a.wegT < 1.6)) { if (now - a.wegT < 2 && Math.hypot(f.x - a.wegX, f.y - a.wegY) < Math.min(0.6, speed * 0.6)) a.stockt = true; a.wegT = now; a.wegX = f.x; a.wegY = f.y; if (a.stockt) a.umSeite = -(a.umSeite || 1); }
      return d;
    };
    const ord = this.W.player.retinueOrder || 'follow';
    if (a.e.following && ord === 'hold' && a.e.retainer && !(a.intent === 'engage' && a.target && Math.hypot(a.target.f.x - f.x, a.target.f.y - f.y) < 4)) { a.moving = false; return; }
    if (a.e.following && a.intent !== 'flee') {
      const pf = G.player.f, d = Math.hypot(pf.x - f.x, pf.y - f.y);
      if (d > 30) { f.x = pf.x - Math.sin(pf.yaw) * 3; f.y = pf.y - Math.cos(pf.yaw) * 3; } // Geleit bleibt zusammen (Abstraktion)
      if (a.intent !== 'engage' || !a.target || a.target.isPlayer) { go(pf.x, pf.y, d > 6 ? a.run : a.speed, 2.5); return; }
    }
    if ((a.intent === 'engage' || a.intent === 'flee') && a.sitzt) { a.sitzt = null; a.los = now; }
    if (a.intent === 'engage' && a.target) { a.stockt = false;
      const t = a.target.f;
      const w = weaponOf(this.D, f);
      const range = w.kind === 'ranged' ? 18 : w.range_m;
      const d = Math.hypot(t.x - f.x, t.y - f.y);
      const fern = w.kind === 'ranged', pref = fern ? Math.max(8, a.p.preferred_combat_range_m || 12) : 0, y0 = f.yaw, stufe = a.p.runtime_balance_tier || 1;
      const dumpf = f.undead || f.construct || a.p.body_kind === 'animal', takt = !dumpf && stufe >= 2 && !fern && w.kind !== 'siege'; // Untote und Konstrukte draengen stur vor
      const pause = 0.9 + a.reaction + (a.pause || 0), wartet = a.lastAttack && now - a.lastAttack < pause;
      if (takt) this.reagiere(a, t, d, now, stufe);
      const imHaus = () => this.durchsHaus(a, t, go), schlag = f.state === 'windup' || f.state === 'active' || f.state === 'recovery';
      if (pref && d < pref * 0.6) { const dx = f.x - t.x, dy = f.y - t.y; go(f.x + dx / d * 6, f.y + dy / d * 6, a.run, 0); } // Fernkaempfer halten Abstand
      else if (a.zurueck > now && d > 0.01) { const dx = (f.x - t.x) / d, dy = (f.y - t.y) / d; go(f.x + dx * 3, f.y + dy * 3, 5, 0); }
      else if (imHaus()) { /* unterwegs durch Tuer oder ueber die Treppe */ }
      else { const platz = !a.target.isPlayer || slotFree();
        if (!platz && d < 4.6) this.umkreise(a, t, 3.3 + (range > 2 ? 0.7 : 0), now, go); // Reihe besetzt: lauern und umkreisen
        else if (takt && wartet && !schlag && d < range + 1.6) this.umkreise(a, t, range * 0.8 + 0.75, now, go);
        else go(t.x, t.y, a.e.role.includes('Zombie') ? a.speed * 0.8 : a.run, pref ? pref : Math.max(0.9, range * 0.8)); }
      // Ghule greifen von der Seite an (06), solange sie nicht in Reichweite sind
      if (/Ghul/.test(a.e.role) && d > 3 && d < 14) { const s = a.flank || (a.flank = Math.random() < 0.5 ? -1 : 1), k = s * a.speed * 0.8 * dt / d; const px = -(t.y - f.y) * k, py = (t.x - f.x) * k, pp = { x: f.x + px, y: f.y + py }; G.world.collide(pp, 0.35, G.world.fuss(f), true); f.x = pp.x; f.y = pp.y; }
      if (!f.construct) this.abstand(a);
      f.yaw = drehe(y0, Math.atan2(t.x - f.x, t.y - f.y), drehrate(f, fern, dumpf, stufe) * dt);
      // Elite (ab Stufe 8) pariert gelegentlich: Entscheidung einmal je gegnerischem Schlag
      if (stufe >= 8 && w.kind === 'melee' && t.state === 'windup' && t.attack && d < 3.2) {
        if (a.parryFor !== t.attack.id) { a.parryFor = t.attack.id; a.willParry = Math.random() < 0.12; }
        if (a.willParry && t.attack.windup - t.t < 0.1) { a.willParry = false; startParry(this.D, f, now); }
      }
      if (fern && !f.loaded && f.state === 'idle') startReload(this.D, f, () => true, now); // abstrakte NPC-Munition
      if (this.tryCast(a, d, now)) return;
      // Ab Stufe 6 werden Luecken bestraft: kuerzere Pause, solange das Ziel sich erholt oder nachlaedt
      const luecke = stufe >= 6 && !dumpf && (t.state === 'recovery' || t.state === 'reload') && now - (a.lastAttack || -9) > 1;
      if (d <= range + 0.2 && f.state === 'idle' && (!wartet || luecke) && !(a.zurueck > now) && Math.abs(winkel(Math.atan2(t.x - f.x, t.y - f.y) - f.yaw)) < 0.5 && (!a.target.isPlayer || fern || darfSchlagen(this.schlagende, now - (this.letzterHieb ?? -9)))) {
        if (startAttack(this.D, f, Math.random() < (t.state === 'block' ? 0.5 : 0.2), now).ok) { a.lastAttack = now; a.pause = Math.random() * 0.7; if (a.target.isPlayer && !fern) { this.letzterHieb = now; this.schlagende++; } }
      }
      if (f.state === 'block' && now > (a.blockUntil || 0)) stopBlock(f);
    } else if (a.intent === 'flee' && a.target) {
      const t = a.target.f; const dx = f.x - t.x, dy = f.y - t.y, d = Math.hypot(dx, dy) || 1; if (a.haus && G.world.stadt.wohnungen.innen(a.haus, f.x, f.y) && d < 14) { const [q, p] = G.world.stadt.wohnungen.fluchtpunkt(a.haus, f); if (this.durchsHaus(a, { x: q, y: p }, go)) return; }
      go(f.x + dx / d * 10, f.y + dy / d * 10, a.run, 0);
    } else if (a.haus) { this.daheim(a, now, go);
    } else if (a.strasse) {
      const s = a.strasse, t = (f.x - s.A.x_m) * s.ux + (f.y - s.A.y_m) * s.uy, z = t + s.ri * 5; if (z < 12 || z > s.l - 12) { s.ri = -s.ri; s.sp = -s.sp; }
      go(s.A.x_m + s.ux * z + s.uy * s.sp, s.A.y_m + s.uy * z - s.ux * s.sp, a.speed * 0.62, 0.3); if (a.stockt) { a.stockt = false; s.ri = -s.ri; s.sp = -s.sp; }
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
        a.werk = this.werkplatz(a, routine, civ); if (a.werk) { a.wander = { x: a.werk.x, y: a.werk.y, until: now + 45 + Math.random() * 60 }; a.wegT = undefined; if (!a.begonnen && Math.hypot(a.werk.x - G.player.f.x, a.werk.y - G.player.f.y) > 32 && Math.hypot(f.x - G.player.f.x, f.y - G.player.f.y) > 32) { f.x = a.werk.x; f.y = a.werk.y; } } else { a.wander = { x: cx, y: cy, until: now + stay }; for (let i = 0; i < 4; i++) { const p = { x: cx + (Math.random() - 0.5) * r * 2, y: cy + (Math.random() - 0.5) * r * 2 }, x = p.x, y = p.y; G.world.collide(p, 0.45, G.world.T.height(x, y), true); if (Math.hypot(p.x - x, p.y - y) < 0.02) { a.wander.x = x; a.wander.y = y; break; } } a.wegT = undefined; }
      }
      a.routine = routine; a.begonnen = true; // nur beim Erscheinen in der Ferne darf jemand schon am Platz stehen
      if (a.werk && Math.hypot(f.x - a.werk.x, f.y - a.werk.y) < 0.6) { f.yaw = a.werk.yaw; a.taetig = true; return; }
      if (a.e.location === 'schinder' && G.world.underground) { const r = G.world.underground.room, w = a.wander; w.x = Math.max(r.minX + 1, Math.min(r.maxX - 1, w.x)); w.y = Math.max(r.minY + 1, Math.min(r.maxY - 1, w.y)); }
      go(a.wander.x, a.wander.y, a.speed * 0.6, 0.5);
      if (a.stockt) { a.stockt = false; a.werk = null; a.wander = { x: f.x, y: f.y, until: now + 3 + Math.random() * 6 }; } // kein Durchkommen: hier verweilen, dann ein neues Ziel
    }
  }

  /** Freier Platz an einer Szene des Ortes (Beet, Uebungspuppe, Feuer ...), zu dem vom Heim aus kein Hindernis den Weg versperrt; sonst null */
  werkplatz(a, routine, civ) {
    const w = this.g.world, P = (w.arbeit || {})[a.e.location], e = a.e; if (!P || e.mandatory || e.following || e.hostile || UNDEAD.test(e.role) || /Golem|Maschine/.test(e.role) || Math.random() < 0.2) return null; const abend = routine === 'social', arbeit = routine === 'work' || routine === 'patrol' || routine === 'duty'; if (!abend && !arbeit) return null;
    const h = w.T.height(a.f.x, a.f.y) + 1;
    for (let i = 0, k = Math.floor(Math.random() * P.length), v = 0; i < P.length && v < 6; i++, k = (k + 7) % P.length) { // hoechstens sechs Sichtpruefungen je Entscheidung
      const s = P[k]; if (s.raum && !(a.f.x > s.raum.minX && a.f.x < s.raum.maxX && a.f.y > s.raum.minY && a.f.y < s.raum.maxY)) continue; if (abend ? s.wer !== 'm' : s.wer !== (civ ? 'z' : 'k') && s.wer !== 'a' && !(s.wer === 'm' && !civ)) continue; const o = s.von && this.live.get(s.von); if ((o && o !== a && o.werk === s) || Math.hypot(s.x - a.home.x, s.y - a.home.y) > 48) continue;
      v++; if (!w.segmentBlocked(a.f.x, a.f.y, h, s.x, s.y, w.T.height(s.x, s.y) + 1)) { s.von = e.id; return s; }
    }
    return null;
  }

  /** Seitlich um das Ziel gehen, Blick bleibt auf dem Ziel */
  umkreise(a, t, R, now, go) {
    if (!(a.seiteBis > now)) { a.seite = Math.random() < 0.5 ? -1 : 1; a.seiteBis = now + 1.2 + Math.random() * 1.8; }
    const w = Math.atan2(a.f.x - t.x, a.f.y - t.y) + a.seite * 0.6; go(t.x + Math.sin(w) * R, t.y + Math.cos(w) * R, a.speed * 0.8, 0.05);
  }
  /** Erkennt einen Hieb des Ziels, entscheidet einmal und handelt erst nach der eigenen Reaktionszeit */
  reagiere(a, t, d, now, stufe) {
    const f = a.f, A = t.attack; if (!A || t.state !== 'windup') return; if (d > (weaponOf(this.D, t) || {}).range_m + 0.9) return;
    if (a.abwehrFuer !== A.id) { a.abwehrFuer = A.id; a.abwehr = abwehr(stufe, Math.random()); a.abwehrAb = now + a.reaction * 0.5; }
    if (!a.abwehr || now < a.abwehrAb || f.state !== 'idle') return;
    if (a.abwehr === 'block') { startBlock(this.D, f, now); a.blockUntil = now + Math.max(0, A.windup - t.t) + A.active + 0.12; a.lastAttack = Math.min(a.lastAttack || 0, now - 0.8); /* danach zuegiger Gegenhieb */ } else a.zurueck = now + 0.3;
    a.abwehr = null;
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
    const los = (c, tt) => !G.world.segmentBlocked(c.x, c.y, G.world.fuss(c) + 1.5, tt.x, tt.y, G.world.fuss(tt) + 1.2);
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
    if (w.kind !== 'ranged' && w.kind !== 'siege' && !imHieb(f, w.id, tf.x, tf.y)) return; // danebengetreten
    if (G.world.segmentBlocked(f.x, f.y, G.world.fuss(f) + 1.4, tf.x, tf.y, G.world.fuss(tf) + 1.2)) return;
    const hit = meleeHit(this.D, f);
    if (t.isPlayer) G.player.receive(hit, a, now);
    else { const r = receiveHit(this.D, tf, hit, now, f); G.fx.hit(tf, r, false, f.weaponId); }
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
    if (UNDEAD.test(e.role)) { e.alive = false; e.status = 'dead'; if (a.lastHitByPlayer) this.g.onNpcKilled(a); return; }
    // Besiegte Menschen liegen am Boden: der Spieler entscheidet (verschonen, ausrauben, festnehmen, toeten)
    a.downAt = this.g.now; a.byPlayer = !!a.lastHitByPlayer;
    if (a.byPlayer) this.g.onNpcDowned(a);
  }
  // Nach 40 s kommen Liegengelassene wieder auf die Beine und fliehen
  recover(a) {
    resolveDowned(this.D, this.W, a.e.id, 'left'); a.f.hp = a.e.hp; a.f.state = 'idle'; a.f.t = 0; a.lastHitByPlayer = false; a.target = null; a.intent = 'routine';
  }
  // Rettung: der getroffene Gegner bedrohte gerade eine andere Person (06: +20 Beziehung, +10 Loyalitaet)
  creditRescue(a) {
    if (a.f.state !== 'downed' || !a.target || a.target.isPlayer || !a.target.e || UNDEAD.test(a.target.e.role)) return;
    remember(this.W, a.target.e.id, { rel: 20, loyalty: 10, what: 'vom Spieler gerettet' });
  }

  // Treffer des Spielers verarbeiten
  // Im Uebungskampf und kurz danach treffen eigene Hiebe weder Umstehende noch den Partner, der die Waffe gesenkt hat
  geschont(a, now) { const G = this.g; return (!!G.sparring || now < (G.sparEnde || 0)) && !a.e.spar && !this.hostileToPlayer(a); }
  playerHits(hit, now) {
    const G = this.g, out = [];
    for (const a of this.live.values()) {
      const f = a.f;
      if (f.state === 'downed' || this.geschont(a, now)) continue;
      const d = Math.hypot(f.x - hit.fromX, f.y - hit.fromY);
      if (d > (hit.range || 1.5) + 0.35 + (a.p.body_kind === 'cyclops' ? 0.35 : 0)) continue;
      const ang = Math.abs(((Math.atan2(f.x - hit.fromX, f.y - hit.fromY) - G.player.f.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (ang > 0.9) continue;
      if (G.world.segmentBlocked(hit.fromX, hit.fromY, G.player.feet() + 1.4, f.x, f.y, G.world.fuss(f) + 1.2)) continue;
      a.lastHitByPlayer = true;
      const r = receiveHit(this.D, f, hit, now, G.player.f);
      this.creditRescue(a);
      out.push({ a, r });
      G.fx.hit(f, r, false, G.player.f.weaponId);
      G.onPlayerHitNpc(a, r);
    }
    return out;
  }

  // Naechste ansprechbare Person; wer in Blickrichtung steht, geht vor (yaw optional)
  nearestTalkable(px, py, maxD = 3, yaw = null) {
    let best = null, bd = Infinity;
    for (const a of this.live.values()) {
      if (a.f.state === 'downed' || UNDEAD.test(a.e.role) || a.intent === 'engage' || !a.h.group.visible || a.liegt || (a.haus && this.g.world.segmentBlocked(px, py, this.g.player.z + 1.5, a.f.x, a.f.y, this.g.world.fuss(a.f) + 1.4))) continue;
      const d = Math.hypot(a.f.x - px, a.f.y - py);
      if (d >= maxD) continue;
      const w = yaw === null ? d : d + 1.2 * (1 - Math.cos(Math.atan2(a.f.x - px, a.f.y - py) - yaw));
      if (w < bd) { bd = w; best = a; }
    }
    return best;
  }
}
