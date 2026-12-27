// Uebersetzt Profile (Fraktion, Rolle, Ruestung, Waffe, Koerperart) in Figuren und Kampfzustaende in Bewegungen.
// Farben/Silhouetten sind Umsetzungsentscheidungen (10_ART), keine Canon-Aussagen; keine Wappen, keine neuen Wesen.
import { starr, kriegsmaschine } from './gebein.js';
import { FIG, makeFigure, geometry, play, setBlut, setNaehe, tick } from './figuren.js';
const THREE = window.THREE;
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const SKIN = [0xffffff, 0xf2dccb, 0xe0c0a8, 0xc79a7c, 0xa87c60], HAIR = [0x1c1512, 0x3a2a1c, 0x5c4028, 0x7a5a36, 0x8a8078, 0x2a2220];
const FEM = /(frau|königin|schwester|priesterin|magierin|händlerin|heilerin|wirtin|bäuerin)/i;
// Zivile Rollen kommen in beiden Koerperformen vor, damit Strassen nicht nur Maenner zeigen
const GEMISCHT = /^(Bürger|Bürger des Reiches|Bauer|Landstreicher|Glückssucher|Gelehrter|Lehrling|Fahrender Händler|Dorf-(Hirte|Fischer|Vorratsmeister|Feldscher)|Schwarzmarkt-(Bote|Träger)|Miliz-(Feldscher|Quartiermeister|Bogenschütze)|Freier (Bote|Feldscher)|Kanallotse|Mechanik-Lehrling|Schuldbuchführer|Zombie.*)$/;

export function optionen(e, p, look) {
  const id = e.id, r = (k) => hash(id + k), role = e.role || p.name || '', armor = e.armor || p.armor_id || 'cloth', undead = /Zombie|Ghul|Skelett|mutant/i.test(role), construct = p.body_kind === 'construct', mythic = p.body_kind === 'mythic', cyc = p.body_kind === 'cyclops';
  const form = FEM.test(role) || (GEMISCHT.test(role) && r('form') < 0.45) ? 'f' : 'm', T = (n) => form + '_' + n, teile = [];
  const caster = p.ai_role === 'caster', schwer = ['heavy', 'elite', 'shieldheavy'].includes(armor), mittel = armor === 'medium' || schwer;
  teile.push(T(armor === 'cloth' && !caster ? 'bauer' : 'jaeger'));
  if (construct) teile.push('m_kopf', 'm_brust', 'm_platte', 'm_schulter');
  else {
    let helm = null;
    if (schwer) helm = p.faction_id === 5 || armor === 'elite' ? 'topf' : 'nasal'; else if (/wache|Soldat|Pikenier|Armbrust|Schildträger|Legion|Lanzen|Milizsoldat/i.test(role) && armor !== 'cloth') helm = 'huthelm';
    if (p.faction_id === 10 || p.faction_id === 9 || cyc || mythic || undead) helm = null;
    if (/König$|Abt|Graf$/.test(role)) helm = null;
    const kap = !helm && (caster || p.faction_id === 9 || p.faction_id === 15 || /Assassin|Schatten|Bogen|jäger|Kundschafter|Späher|Bote|Hehler|Schwarz/i.test(role));
    teile.push(T('kopf')); if (mittel) teile.push(T('brust'), T('schulter')); if (schwer) teile.push(T('platte'));
    if (kap) teile.push(T('kapuze')); else if (!helm && !undead) { const h = r('haar'); teile.push(T(form === 'f' ? (h < 0.45 ? 'lang' : h < 0.8 ? 'knoten' : 'kurz') : h < 0.45 ? 'kurz' : h < 0.9 ? 'scheitel' : 'kurz')); }
    if (form === 'm' && !undead && r('bart') < (p.faction_id === 10 || cyc ? 0.95 : 0.45) && helm !== 'topf') teile.push('m_bart');
    var kopfhelm = helm;
  }
  const vary = (c, k) => { const q = new THREE.Color(c), hsl = {}; q.getHSL(hsl); q.setHSL(hsl.h + (r(k) - 0.5) * 0.03, hsl.s * (0.75 + r(k + 's') * 0.4), Math.max(0.05, Math.min(0.82, hsl.l * (0.8 + r(k + 'l') * 0.45)))); return q.getHex(); };
  if (/Blut-Berserker/.test(role)) look = { ...look, cloth: 0x2a0c0a, accent: 0x200503 };
  const zivil = armor === 'cloth' && !caster, S = zivil ? vary([look.cloth, 0x7a6a50, 0x5a5a4a, 0x6a4a3a, 0x4a5058][Math.floor(r('stoff') * 5)], 'a') : vary(look.cloth, 'a');
  return { form, teile, stoff: S, zweit: look.accent, haut: undead ? [0x8e9a74, 0x9a9a8a, 0x7c8a70][Math.floor(r('u') * 3)] : SKIN[Math.floor(r('haut') * SKIN.length)], haar: HAIR[Math.floor(r('hf') * HAIR.length)], helm: kopfhelm || null, helmFarbe: look.helmet ? look.accent : null,
    stahl: p.faction_id === 9 ? 0x2c2426 : p.faction_id === 5 ? 0x8e939c : p.faction_id === 14 ? 0x8a7040 : p.faction_id === 4 ? 0x4e5156 : null, weapon: e.weapon || p.weapon_id, shield: e.shield || p.shield_id, scale: (p.height_m || 1.8) / 1.8 * (0.96 + r('gr') * 0.07), eisen: construct, dreck: undead ? 1 : zivil ? 0.7 : 0.45,
    hunch: /Zombie|Ghul|mutant/i.test(role), glut: construct ? (p.faction_id === 7 ? 0x6aa0ff : 0xff8a30) : /Skelett/.test(role) ? 0x9ad0a0 : null, auge: cyc, fluegel: role === 'Engel', blut: undead ? 0.35 + r('bl') * 0.4 : 0 };
}

// Kriegsmaschinen ohne Menschengestalt (Balliste, Skorpion, Ramme): Rahmen, Laeufe, Waffe
export function maschine(p) {
  const art = p.weapon_id === 'ram' ? 'ramme' : /Skorpion/.test(p.name) ? 'skorpion' : 'kaenguru'; // Eigenhoehe der Netze: Kaenguru 1.75, Skorpion 1.75, Ramme 1.7
  return kriegsmaschine(art, (p.height_m || 1.8) / 1.75);
}
/** Koerper aus starren Teilen statt Menschennetz */
export function starrArt(e, p) { const r = e.role || p.name || ''; if (/Skelett/.test(r)) return 'knochen'; if (p.body_kind !== 'construct') return null; if (/Inkasso-Golem/.test(r)) return 'inkasso'; if (/Golem/.test(r)) return /Torwächter/.test(r) ? 'tor' : 'stein'; return /Titan|Mech/.test(r) ? 'titan' : 'blech'; }
export function makePerson(e, p, look) {
  if (['ballista', 'ram'].includes(p.weapon_id)) return maschine(p, look);
  const o = optionen(e, p, look), art = starrArt(e, p), h = makeFigure(art ? { ...o, glut: null, hunch: false } : o); if (art) { starr(h, art, art === 'knochen' ? 0x9ad0a0 : o.glut); h.grundblut = 0; return h; } h.grundblut = o.blut; setBlut(h, o.blut); return h;
}

const FERN = new Set(['bow', 'crossbow', 'arquebus', 'musket', 'shieldmusket', 'sling', 'ballista']), STANGE = new Set(['spear', 'pike', 'halberd', 'glaive', 'staff']), ZWEI = new Set(['greatsword', 'flamberge', 'hammer']);
/** s: {v: Tempo m/s, crouch, sprint, luft, mounted, kampf, routine} */
export function bewege(h, f, s, dt, dist) {
  if (h.maschine) { h.uhr = (h.uhr || 0) + dt; if (f.state !== 'downed') h.bewegeM(dt, s.v, f.state === 'active', h.uhr); h.root.rotation.z = f.state === 'downed' ? Math.min(1.2, (h.root.rotation.z || 0) + dt * 2) : 0; return; }
  if (h.fluegel) { h.uhr = (h.uhr || 0) + dt; const a = Math.sin(h.uhr * 1.6) * 0.07 + (s.kampf || s.luft ? 0.12 : -0.28); for (const q of h.fluegel) q.rotation.y = q.userData.k * a; }
  if (dist !== undefined) setNaehe(h, dist);
  const w = h.weaponId || 'fists', st = f.state, neu = h.st !== st || (st === 'windup' && f.t < h.stT); h.stT = f.t; h.st = st;
  if (f.hpMax) { const b = Math.max(h.grundblut || 0, Math.min(1, (1 - f.hp / f.hpMax) * 1.05)); if (Math.abs(b - (h.blut || 0)) > 0.03) { h.blut = b; setBlut(h, b); } }
  if (st === 'downed') { if (neu) { play(h, 'tod', { once: true, dauer: 1.5, fade: 0.12 }); h.lag = true; } tick(h, dt); return; }
  if (h.lag) { h.lag = false; h.auf = 1.2; play(h, 'aufstehen', { once: true, dauer: 1.2, fade: 0.2 }); }
  if (h.auf > 0) { h.auf -= dt; tick(h, dt); return; }
  if (st === 'dodge') { if (neu) play(h, 'rolle', { once: true, dauer: 0.62, fade: 0.06 }); tick(h, dt); return; }
  // Beine
  const v = s.v, geht = v > 0.25, k = h.scale; let bein;
  if (s.mounted) bein = ['reiten', 1]; else if (s.luft) bein = ['sprung', 1]; else if (h.hunch) bein = geht ? ['ztgehen', Math.min(2.6, v / (0.9 * k))] : ['ztstehen', 1];
  else if (s.crouch) bein = geht ? ['schleichen', v / 1.4] : ['ducken', 1];
  else bein = !geht ? [s.kampf ? 'kampf' : s.routine || 'stehen', 1] : v < 2.7 ? ['gehen', v / (1.55 * k)] : v < 5.3 ? ['laufen', v / (3.7 * k)] : ['rennen', v / (6.2 * k)];
  const ober = (n, o) => play(h, n, { lage: 'o', ...o });
  play(h, bein[0], { lage: 'u', rate: bein[1], fade: 0.2 });
  // Oberkoerper
  const voll = !geht; let akt = true;
  const beide = (n, o) => { ober(n, o); if (voll) play(h, n, { lage: 'u', ...o }); };
  if (st === 'windup' || st === 'active' || st === 'recovery') {
    if (neu && st === 'windup' && f.attack) {
      const A = f.attack, bis = A.windup + A.active * 0.5, ges = A.windup + A.active + A.recovery * 0.7; h.kombo = ((h.kombo || 0) + 1) % 2;
      // Trefferbild des Ablaufs (treff) faellt mit der aktiven Phase zusammen
      let n, treff; if (h.hunch) [n, treff] = ['zthieb', 0.62]; else if (FERN.has(w)) [n, treff] = ['schuss', 0.12]; else if (w === 'fists' || w === 'claws' || w === 'golem_fist') [n, treff] = h.kombo ? ['faust', 0.4] : ['faust2', 0.32]; else if (A.heavy) [n, treff] = ['schwer', 0.62]; else if (STANGE.has(w)) [n, treff] = ['hieb2', 0.3]; else [n, treff] = h.kombo && !ZWEI.has(w) ? ['hieb2', 0.3] : ['hieb', 0.24];
      const a = [ober(n, { once: true, neu: true, fade: 0.09 }), voll && play(h, n, { lage: 'u', once: true, neu: true, fade: 0.09 })]; for (const x of a) if (x) x.timeScale = treff / Math.max(0.08, bis); void ges;
      h.schlag = a; h.angriff = n;
    }
    if (st === 'active' && h.schlag && neu) for (const x of h.schlag) if (x) x.timeScale = Math.max(x.timeScale, 1);
  } else if (st === 'block') { if (h.schild) beide('schild', { fade: 0.1 }); else if (neu) { const a = [ober('block', { once: true, neu: true, fade: 0.08, t: 0.35 }), voll && play(h, 'block', { lage: 'u', once: true, neu: true, fade: 0.08, t: 0.35 })]; for (const x of a) if (x) x.timeScale = 0.02; } }
  else if (st === 'parry' || st === 'parry_recovery') { if (h.st0 !== 'parry' && st === 'parry') ober(h.schild ? 'schildstoss' : 'block', { once: true, neu: true, fade: 0.05, dauer: 0.55 }); }
  else if (st === 'stagger') { if (neu) beide(f.staggerFor > 0.8 ? 'umgeworfen' : h.kombo ? 'treffer' : 'treffer2', { once: true, neu: true, fade: 0.05, dauer: Math.max(0.35, f.staggerFor || 0.4) }); }
  else if (st === 'reload') { if (neu) ober('laden', { once: false, neu: true, fade: 0.15, rate: 0.9 }); }
  else if (st === 'cast') { if (neu) ober('zauber', { once: true, neu: true, fade: 0.1, dauer: Math.max(0.4, (f.cast && f.cast.spell.cast_s) || 0.6) }); }
  else { akt = false; if (FERN.has(w) && s.kampf && !h.hunch) ober('zielen', { fade: 0.2 }); else if (s.kampf && !geht && !h.hunch) ober(w === 'fists' ? 'kampf' : h.schild ? 'schild' : 'kampf', { fade: 0.2 }); else if (s.kampf && h.schild) ober('schild', { fade: 0.25 }); else ober(bein[0], { rate: bein[1], fade: 0.2 }); }
  h.st0 = st;
  // Bein-Ablauf beim Stehen waehrend einer Aktion nicht ueberschreiben
  if (akt && voll && h.schlag && (st === 'windup' || st === 'active' || st === 'recovery') && h.angriff) play(h, h.angriff, { lage: 'u', once: true });
  // Schusswaffen im Anschlag nach vorn, sonst getragen
  if (h.weapon && FERN.has(w) && w !== 'bow' && w !== 'sling') { const z = s.kampf && st !== 'reload' ? 1 : 0; h.ziel = (h.ziel || 0) + (z - (h.ziel || 0)) * Math.min(1, dt * 8); if (!h.q0) h.q0 = h.weapon.quaternion.clone(); h.weapon.quaternion.copy(h.q0).multiply(Q.setFromAxisAngle(Z, -h.ziel * Math.PI / 2)); }
  tick(h, dt);
  if (h.schild) trage(h, s.kampf || st === 'block' || st === 'parry' || st === 'windup' || st === 'active' || st === 'recovery' ? 0 : 1, dt);
}
const TQ = new THREE.Quaternion(), TG = new THREE.Quaternion(), TS = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 - 0.25, 0)), TV = new THREE.Vector3();
/** Getragener Schild: senkrecht aussen am Unterarm statt mit der Hand pendelnd; im Kampf wieder im Griff */
function trage(h, ziel, dt) {
  const S = h.schild; if (!S.userData.q) { S.userData.q = S.quaternion.clone(); S.userData.p = S.position.clone(); h.trag = ziel; } h.trag += (ziel - h.trag) * Math.min(1, dt * 7);
  if (h.trag < 0.01) { S.quaternion.copy(S.userData.q); S.position.copy(S.userData.p); return; }
  h.bones.hl.getWorldQuaternion(TQ).invert(); h.group.getWorldQuaternion(TG); TQ.multiply(TG); TV.set(0.09, 0.13, 0.02).applyQuaternion(TQ); S.position.copy(S.userData.p).lerp(TV, h.trag); S.quaternion.copy(S.userData.q).slerp(TQ.multiply(TS), h.trag);
}
const Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
export const fertig = () => FIG.ready;

// Spielerfigur: Teile nach getragener Ruestung; ohneKopf fuer die Ich-Ansicht
export function spielerTeile(armor, ohneKopf) {
  const t = [armor === 'cloth' ? 'm_bauer' : 'm_jaeger']; if (!ohneKopf) t.push('m_kopf', 'm_scheitel', 'm_bart');
  if (['light', 'medium', 'heavy', 'elite', 'shieldheavy', 'berserker_form'].includes(armor)) t.push('m_schulter'); if (['medium', 'heavy', 'elite', 'shieldheavy'].includes(armor)) t.push('m_brust'); if (['heavy', 'elite', 'shieldheavy'].includes(armor)) t.push('m_platte'); return t;
}
export function makeSpieler({ armor = 'cloth', weapon, shield, berserk }) {
  const h = makeFigure({ form: 'm', teile: spielerTeile(armor), stoff: berserk ? 0x3a0a0a : 0x5a5048, zweit: berserk ? 0x6a0a0a : 0x6a4a34, haut: berserk ? 0xc08a78 : 0xf2dccb, haar: 0x2a1e16, weapon, shield, scale: berserk ? 1.3 : 1, dreck: 0.55, helm: berserk ? null : ['heavy', 'elite', 'shieldheavy'].includes(armor) ? 'huthelm' : null, glut: berserk ? 0xff3a20 : null });
  h.ohneKopf = geometry(spielerTeile(armor, true), false); h.grundblut = berserk ? 0.5 : 0; return h;
}
/** Ich-Ansicht: eigener Koerper bleibt sichtbar, nur Kopf und Helm entfallen */
export function ichAnsicht(h, an) {
  if (h.ich === an) return; h.ich = an; h.nahG = h.nahG || h.nah; h.nah = an ? h.ohneKopf : h.nahG; h.body.geometry = h.nah; h.isFern = false; for (const c of h.bones.head.children) c.visible = !an;
}
