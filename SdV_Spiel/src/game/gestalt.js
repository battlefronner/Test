// Uebersetzt Profile (Fraktion, Rolle, Ruestung, Waffe, Koerperart) in Figuren und Kampfzustaende in Bewegungen.
// Farben/Silhouetten sind Umsetzungsentscheidungen (10_ART), keine Canon-Aussagen; keine Wappen, keine neuen Wesen.
import { sauber, HAUT, HAARFARBE, KLEIDUNG } from '../core/aussehen.js';
import { starr, kriegsmaschine } from './gebein.js';
import { kleide, wehe } from './tracht.js';
import { GEWAND } from './gewand.js';
import { FIG, netzeBereit, makeFigure, geometry, play, setBlut, setNaehe, tick, tragePlatz, ziehe, SCHAFT } from './figuren.js';
const THREE = window.THREE;
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const SKIN = [0xffffff, 0xf2dccb, 0xe0c0a8, 0xc79a7c, 0xa87c60], HAIR = [0x1c1512, 0x3a2a1c, 0x5c4028, 0x7a5a36, 0x8a8078, 0x2a2220];
const FEM = /(frau|königin|schwester|priesterin|magierin|händlerin|heilerin|wirtin|bäuerin)/i;
// Zivile Rollen kommen in beiden Koerperformen vor, damit Strassen nicht nur Maenner zeigen
const GEMISCHT = /^(Bürger|Bürger des Reiches|Bauer|Landstreicher|Glückssucher|Gelehrter|Lehrling|Fahrender Händler|Dorf-(Hirte|Fischer|Vorratsmeister|Feldscher)|Schwarzmarkt-(Bote|Träger)|Miliz-(Feldscher|Quartiermeister|Bogenschütze)|Freier (Bote|Feldscher)|Kanallotse|Zombie.*)$/;

export function optionen(e, p, look) {
  const id = e.id, r = (k) => hash(id + k), role = e.role || p.name || '', armor = e.armor || p.armor_id || 'cloth', undead = /Zombie|Ghul|Skelett|mutant/i.test(role), construct = p.body_kind === 'construct', mythic = p.body_kind === 'mythic', cyc = p.body_kind === 'cyclops';
  const form = FEM.test(role) || (GEMISCHT.test(role) && r('form') < 0.45) ? 'f' : 'm', T = (n) => form + '_' + n, teile = [];
  const caster = p.ai_role === 'caster', schwer = ['heavy', 'elite', 'shieldheavy'].includes(armor), mittel = armor === 'medium' || schwer;
  teile.push(T(armor === 'cloth' && (!caster || form === 'm') ? 'bauer' : 'jaeger')); /* Magier und Priester ohne Ruestung tragen Robe statt Kampfweste */
  if (construct) teile.push('m_kopf', 'm_brust', 'm_platte', 'm_schulter');
  else {
    let helm = null;
    if (schwer) helm = p.faction_id === 5 || armor === 'elite' ? 'topf' : 'nasal'; else if (/wache|Soldat|Pikenier|Armbrust|Schildträger|Legion|Lanzen|Milizsoldat/i.test(role) && armor !== 'cloth') helm = 'huthelm';
    if (p.faction_id === 10 || p.faction_id === 9 || cyc || mythic || undead) helm = null;
    if (/König$|Abt|Graf$/.test(role)) helm = null;
    const kap = !helm && (caster || p.faction_id === 9 || p.faction_id === 15 || /Assassin|Schatten|Bogen|jäger|Kundschafter|Späher|Bote|Hehler|Schwarz/i.test(role));
    teile.push(T('kopf')); if (mittel) teile.push(T('brust'), T('schulter')); if (schwer) teile.push(T('platte'));
    const hut = !helm && armor === 'cloth' && !undead && !cyc && !mythic ? gewand(role, form, caster, r, teile, T) : null;
    if (cyc) { teile.splice(0, teile.length, 'm_riesenhose', 'm_kopf', 'm_riese', 'm_riesenschurz', ...(schwer || mittel ? ['m_riesenpanzer'] : [])); } /* Schmiede: Schurz ueber blosser Brust, geruestet mit geschmiedeter Platte */
    if (kap) teile.push(T('kapuze')); else if (hut) teile.push(T('kurz'), T(hut)); else if (!helm && !undead) { const h = r('haar'); teile.push(T(form === 'f' ? (h < 0.45 ? 'lang' : h < 0.8 ? 'knoten' : 'kurz') : h < 0.45 ? 'kurz' : h < 0.9 ? 'scheitel' : 'kurz')); }
    if (form === 'm' && !undead && r('bart') < (p.faction_id === 10 || cyc ? 1 : 0.45) && helm !== 'topf') teile.push('m_bart');
    var kopfhelm = helm;
  }
  const vary = (c, k) => { const q = new THREE.Color(c), hsl = {}; q.getHSL(hsl); q.setHSL(hsl.h + (r(k) - 0.5) * 0.03, hsl.s * (0.75 + r(k + 's') * 0.4), Math.max(0.05, Math.min(0.82, hsl.l * (0.8 + r(k + 'l') * 0.45)))); return q.getHex(); };
  if (/Blut-Berserker/.test(role)) look = { ...look, cloth: 0x2a0c0a, accent: 0x200503 };
  const zivil = armor === 'cloth' && !caster, S = zivil ? vary([look.cloth, 0x7a6a50, 0x5a5a4a, 0x6a4a3a, 0x4a5058][Math.floor(r('stoff') * 5)], 'a') : vary(look.cloth, 'a');
  // Kopfform und Bauch je Person fest aus der Kennung; Untote hohlwangig, Kaempfer selten beleibt
  const w = (k) => r(k) * 2 - 1, kopf = construct ? null : [w('kb') * (kopfhelm ? 0.3 : 1), w('kk'), w('kn'), undead ? -1.6 : w('kw'), w('kr') * 0.5 + 0.5, w('ki'), undead ? -0.5 : Math.max(-0.4, r('kd') * (zivil ? 1.5 : 0.7) - 0.45), r('ns') < (zivil ? 0.08 : 0.28) ? (r('nl') < 0.5 ? 1 : 2) : 0];
  const haar = HAIR[Math.floor(r('hf') * HAIR.length)], q = new THREE.Color(haar), grau = Math.max(q.r, q.g, q.b) - Math.min(q.r, q.g, q.b) < 0.12 && q.r > 0.3, alter = (undead ? 1 : grau ? 0.85 : r('alt') * 0.55) * (form === 'f' ? 0.6 : 1);
  const robe = teile.some((k) => /_robe$/.test(k)), buerger = !!(zivil || robe) && !/[Kk]önig$/.test(role) && teile.some((k) => GEWAND.test(k)), a = r('oben'), oben = !buerger ? null : [robe || form === 'f' ? 0 : a < 0.32 ? 1 : a < 0.55 ? 2 : 0, form === 'f' ? 0 : robe ? 2 : r('arm') < 0.55 ? 1 : 0, form === 'f' && r('kleid') < 0.55 ? 1 : 0];
  return { form, oben, kopf, alter, saat: r('saat'), teile, stoff: S, zweit: zivil ? vary([look.accent, 0x5a3a2a, 0x465040, 0x3c4854, 0x6e5c40][Math.floor(r('zweit') * 5)], 'z') : look.accent, haut: undead ? [0x8e9a74, 0x9a9a8a, 0x7c8a70][Math.floor(r('u') * 3)] : SKIN[Math.floor(r('haut') * SKIN.length)], haar, helm: kopfhelm || null, helmFarbe: look.helmet ? look.accent : null,
    stahl: p.faction_id === 9 ? 0x2c2426 : p.faction_id === 5 ? 0x8e939c : p.faction_id === 14 ? 0x8a7040 : p.faction_id === 4 ? 0x4e5156 : null, weapon: e.weapon || p.weapon_id, shield: e.shield || p.shield_id, scale: (p.height_m || 1.8) / 1.8 * (0.96 + r('gr') * 0.07), eisen: construct, dreck: undead ? 1 : zivil ? 0.7 : 0.45,
    hunch: /Zombie|Ghul|mutant/i.test(role), glut: construct ? (p.faction_id === 7 ? 0x6aa0ff : 0xff8a30) : /Skelett/.test(role) ? 0x9ad0a0 : null, auge: cyc, fluegel: role === 'Engel', blut: undead ? 0.35 + r('bl') * 0.4 : 0 };
}

/** Tracht der einfachen Leute nach Beruf: legt Rock, Kittel, Schuerze ab und nennt die Kopfbedeckung (oder null) */
function gewand(role, form, caster, r, teile, T) {
  const feld = /Bauer|Bäuerin|Hirte|Fischer|Landstreicher/.test(role), werk = /Schmied|Zimmermann|Mechanik|Ingenieur|Handwerk/.test(role), kueche = /Koch|Wirt|Vorratsmeister|Feldscher|Heiler/.test(role), handel = /[Hh]ändler|Quartiermeister|Münzherr|Schlichter|Meister/.test(role), geist = /Mönch|Novize|Litanei|prediger|Priester|Abt|Gelehrter|Schuldbuch/.test(role), k = r('schnitt'), kampf = /[Ww]ache|Bande|Räuber|Kämpfer|Veteran|Deserteur|Berserker|Krieger|Schütze|schütze|Assassin|Leibwächter|Söldner|Schleuderer|schläger/.test(role);
  if (caster || geist) teile.push(T('robe')); else if (kampf) return null; else if (form === 'f') teile.push('f_rock'); else if (handel) teile.push(k < 0.7 ? 'm_schoss' : 'm_robe'); else if (werk || k < 0.62) teile.push('m_kittel');
  if (werk) teile.push(T('lederschurz')); else if (kueche || (form === 'f' && !geist && k < 0.45)) teile.push(T('schuerze'));
  const h = r('hut'); return caster || geist ? null : form === 'f' ? (h < (feld || kueche ? 0.6 : 0.35) ? 'haube' : h > 0.88 && feld ? 'strohhut' : null) : feld ? (h < 0.5 ? 'strohhut' : h < 0.7 ? 'kappe' : null) : h < 0.28 ? 'kappe' : null;
}
// Kriegsmaschinen ohne Menschengestalt (Balliste, Skorpion, Ramme): Rahmen, Laeufe, Waffe
export function maschine(p) {
  const art = p.weapon_id === 'ram' ? 'ramme' : /Skorpion/.test(p.name) ? 'skorpion' : 'kaenguru'; // Eigenhoehe der Netze: Kaenguru 1.75, Skorpion 1.75, Ramme 1.7
  return kriegsmaschine(art, (p.height_m || 1.8) / 1.75);
}
/** Koerper aus starren Teilen statt Menschennetz */
export function starrArt(e, p) { const r = e.role || p.name || ''; if (/Skelett/.test(r)) return 'knochen'; if (p.body_kind !== 'construct') return null; if (/Inkasso-Golem/.test(r)) return 'inkasso'; if (/Golem/.test(r)) return /Torwächter/.test(r) ? 'tor' : 'stein'; return /Titan|Mech/.test(r) ? 'titan' : 'blech'; }
/** Netze einer Person stueckweise vorbereiten; true, wenn makePerson nichts mehr bauen muss */
export const personBereit = (e, p, look) => !FIG.ready || ['ballista', 'ram'].includes(p.weapon_id) || !!starrArt(e, p) || netzeBereit(optionen(e, p, look));
/** Beim Laden alle Zusammenstellungen der Rollen vorbereiten (rund 100, etwa eine Sekunde), damit im Spiel niemand beim Auftauchen das Bild anhaelt */
export async function vorrat(D) {
  const look = { cloth: 0x5a4a3a, accent: 0x6a3a2a }; let t = performance.now();
  for (let i = 0; i < 8; i++) for (const p of D.profiles) { const e = { id: p.name + i, role: p.name }; while (!personBereit(e, p, look)); if (performance.now() - t > 30) { await new Promise((r) => setTimeout(r)); t = performance.now(); } }
}
export function makePerson(e, p, look) {
  if (['ballista', 'ram'].includes(p.weapon_id)) return maschine(p, look);
  const o = optionen(e, p, look), art = starrArt(e, p), h = makeFigure(art ? { ...o, glut: null, hunch: false } : o); if (art) { starr(h, art, art === 'knochen' ? 0x9ad0a0 : o.glut); h.grundblut = 0; return h; } h.grundblut = o.blut; setBlut(h, o.blut); if (!o.hunch) tragePlatz(h); kleide(h, e.role || p.name); h.wuerde = !o.hunch && WUERDE.test(e.role || p.name || ''); h.links = h.group.id % 2 === 1; h.gebeugt = p.ai_role === 'civilian' && o.alter > 0.5 ? 0.16 * o.alter : 0; /* Alte gehen gebeugt */ return h;
}

const FERN = new Set(['bow', 'crossbow', 'arquebus', 'musket', 'shieldmusket', 'sling', 'ballista']), STANGE = new Set(['spear', 'pike', 'halberd', 'glaive', 'staff']), ZWEI = new Set(['greatsword', 'flamberge', 'hammer']);
/** Einmalige Handlung am Koerper (greifen, trinken, zustimmen). Im Gehen nur mit dem Oberkoerper; Kampf und Sprung brechen sie ab */
export function geste(h, name, dauer = 0) { if (h && h.lay && FIG.clips[name]) h.gst = { n: name, d: dauer || FIG.clips[name].dauer, t: 0, neu: true }; }
const WUERDE = /Graf|Gräfin|Präfekt|Kommandant|Ritter|König|Hof|Adel|Adlig|Richter|Kanzler|Meister|Magier|Priester|Mönch|Prälat|Garde/, AUS = { hieb: 'hieb_aus', hieb2: 'hieb2_aus', haken: 'haken_aus' };
/** s: {v: Tempo m/s, crouch, sprint, luft, mounted, kampf, routine} */
const schlaegt0 = (st) => st === 'windup' || st === 'active' || st === 'recovery';
// Gangstufen: [Ablauf, Bodentempo bei Takt 1 (an den Fuessen gemessen), bis zu diesem Tempo]. So bleiben es rund 55 bis 85 Doppelschritte je Minute statt Zeitlupe oder Trippeln
const STUFEN = [['gehen', 1.05, 1.65], ['gang1', 1.75, 2.8], ['gang2', 2.7, 4.5], ['gang3', 3.8, 5.5], ['gang4', 5.0, 6.3], ['gang6', 7.1, 7.0], ['rennen', 8.1, 99]];
function stufe(h, v, vz, kampf) {
  let i = h.stufe || 0; while (v > STUFEN[i][2] + 0.12) i++; while (i && v < STUFEN[i - 1][2] - 0.12) i--; h.stufe = i; const S = STUFEN[i], b = h.beinP || (h.beinP = ['', 1]);
  b[0] = !i && h.wuerde && !kampf ? 'schreiten' : S[0]; b[1] = v / S[1] * vz; return b;
}
export function bewege(h, f, s, dt, dist) {
  if (h.maschine) { h.uhr = (h.uhr || 0) + dt; if (f.state !== 'downed') h.bewegeM(dt, s.v, f.state === 'active', h.uhr); h.root.rotation.z = f.state === 'downed' ? Math.min(1.2, (h.root.rotation.z || 0) + dt * 2) : 0; return; }
  if (h.fluegel) { h.uhr = (h.uhr || 0) + dt; const a = Math.sin(h.uhr * 1.6) * 0.07 + (s.kampf || s.luft ? 0.12 : -0.28); for (const q of h.fluegel) q.rotation.y = q.userData.k * a; }
  if (dist !== undefined) setNaehe(h, dist); h.uhrS = (h.uhrS || 0) + dt;
  if (h.hpA !== undefined && f.hp < h.hpA - 0.5 && f.state !== 'downed') { const x = Math.min(1, (h.hpA - f.hp) / 22); const w = f.hitFrom === undefined ? 0 : f.hitFrom - f.yaw, m = (8 + 10 * x) * (f.hitHeavy ? 1.35 : 1); h.stXv = (h.stXv || 0) - Math.cos(w) * m; h.stZv = (h.stZv || 0) - Math.sin(w) * m * 0.9 + (Math.random() - 0.5) * 4; } h.hpA = f.hp; if (h.blA !== undefined && f.blocksDone > h.blA) h.stXv = (h.stXv || 0) - (f.hitHeavy ? 8 : 5); h.blA = f.blocksDone; // jeder Treffer ist am Koerper zu sehen
  if (f.hp < (h.hpM ?? f.hp) - 0.5) h.zSchmerz = true; h.hpM = f.hp; h.zWut = !!s.kampf; h.zRede = !!s.rede; h.zTot = f.state === 'downed'; h.zSchlaf = !!s.schlaf; h.zAuf = f.state === 'active' ? 0.75 : f.state === 'stagger' ? 0.6 : f.state === 'windup' ? 0.25 : s.v > 5.3 ? 0.22 : 0;
  h.zFuss = !s.mounted && !s.luft && !s.sitzt && !h.hunch && f.state !== 'dodge' && f.state !== 'downed' && !(h.auf > 0); if (h.luft0 && !s.luft && !s.mounted) { h.feder = Math.min(1, 0.5 + (s.fall || 0) * 0.1); h.fussK = 0.8; } h.luft0 = s.luft;
  if (h.umhang) wehe(h, f.state === 'downed' ? 0 : s.v, dt, f.state === 'downed');
  const w = h.weaponId || 'fists', st = f.state, neu = h.st !== st || (st === 'windup' && f.t < h.stT); h.stT = f.t; h.st = st;
  if (f.hpMax) { const b = Math.max(h.grundblut || 0, Math.min(0.72, (1 - f.hp / f.hpMax) * 0.8)); if (Math.abs(b - (h.blut || 0)) > 0.03) { h.blut = b; setBlut(h, b); } }
  if (st === 'downed') { if (neu) { play(h, Math.sin(f.hitFrom === undefined ? h.group.id : f.hitFrom - f.yaw) > 0 ? 'tod_s' : 'tod', { once: true, dauer: 1.5, fade: 0.12 }); h.gst = null; h.lag = true; } tick(h, dt); return; }
  if (h.lag) { h.lag = false; h.auf = 1.2; play(h, 'aufstehen', { once: true, dauer: 1.2, fade: 0.2 }); }
  if (h.auf > 0) { h.auf -= dt; tick(h, dt); return; }
  if (st === 'dodge') { if (neu) play(h, 'rolle', { once: true, dauer: 0.62, fade: 0.06 }); tick(h, dt); return; }
  if (h.sitz0 !== undefined && s.sitzt && !h.sitz0 && !s.schlaf) geste(h, 'hinsetzen', 1.1); h.sitz0 = !!s.sitzt;
  h.luftT = s.luft ? (h.luftT || 0) + dt : 0; if (s.luft) h.fallH = s.fall || 0; else { if (h.fallH > 4.2 && s.v < 1.5 && !s.mounted) geste(h, 'landen', 0.95); h.fallH = 0; }
  if (h.gst && ((h.gst.t += dt) > h.gst.d - 0.12 || st !== 'idle' || s.luft || s.mounted)) h.gst = null;
  const ruhe = h.links && FIG.clips[(s.routine || 'stehen') + '_s'] ? (s.routine || 'stehen') + '_s' : s.routine || 'stehen';
  // Beine
  const v = s.v, geht = v > (h.ging ? 0.18 : 0.32), k = h.scale; h.ging = geht; let bein;
  // Laufrichtung gegen Blickrichtung: Huefte dreht mit, ab rund 100 Grad laufen die Beine rueckwaerts
  const rel = geht && !s.mounted && !s.luft ? s.rel || 0 : 0; h.rw = Math.abs(rel) > (h.rw ? 1.65 : 1.8); const hz = h.rw ? rel - Math.sign(rel) * Math.PI : rel, vz = h.rw ? -1 : 1; h.zHueft = Math.max(-1.25, Math.min(1.25, hz));
  // Neigung aus Beschleunigung und Kurve
  { const bes = dt > 0 ? (v - (h.v0 ?? v)) / dt : 0; h.v0 = v; h.zNeigX = s.mounted ? 0 : Math.max(-0.2, Math.min(0.24, bes * 0.022 + (v > 5.3 ? 0.07 : 0))) * vz; h.zNeigZ = Math.max(-0.2, Math.min(0.2, (s.kurve || 0) * v * 0.012)); }
  h.zBlickX = Math.max(-1, Math.min(1, s.blickX || 0)); h.zBlickY = Math.max(-0.5, Math.min(0.5, s.blickY || 0));
  const g = h.gang = !geht ? 0 : h.gang === 2 ? (v < 1.8 ? 1 : v > 5.5 ? 3 : 2) : h.gang === 3 ? (v < 4.9 ? 2 : 3) : v > 5.5 ? 3 : v > 2.15 ? 2 : 1;
  if (s.mounted) bein = ['reiten', 1]; else if (s.luft) bein = s.satz ? ['klettern', 0, s.satz] : h.luftT < 0.5 && !(s.fall > 0.5) ? ['absprung', 0, 0.75] : ['sprung', 1]; else if (h.hunch) bein = geht ? ['ztgehen', Math.min(2.6, v / (1.05 * k)) * vz] : ['ztstehen', 1];
  else if (s.crouch) bein = geht ? ['schleichen', Math.min(2.2, v / (0.78 * k)) * vz] : ['ducken', 1];
  else if (!geht && Math.abs(s.kurve || 0) > 1.1 && !schlaegt0(st)) { bein = ['gehen', Math.min(1.5, 0.55 + Math.abs(s.kurve) * 0.2)]; h.dreht = 0.25; } /* auf der Stelle drehen: Schritte statt Rutschen */
  else if (!geht && (h.dreht = (h.dreht || 0) - dt) > 0) bein = ['gehen', 0.7];
  else bein = !geht ? [s.kampf ? 'kampf' : ruhe, 1] : stufe(h, v / k, vz, s.kampf);
  const G = h.gst; if (G && !geht) bein = [G.n, 0, G.d];
  const ober = (n, o) => play(h, n, { lage: 'o', ...o }), einmal = { once: true, neu: !!(G && G.neu), dauer: bein[2] || (G ? G.d : 0), fade: s.luft ? 0.08 : 0.2, t: bein[0] === 'absprung' ? 0.16 : 0 };
  const schlaegt = (st === 'windup' || st === 'active' || st === 'recovery') && !geht && h.st0 !== undefined && !(neu && st === 'windup'); // im Stand fuehrt der Hieb auch die Beine
  if (!schlaegt && bein[2]) play(h, bein[0], { lage: 'u', ...einmal }); else if (!schlaegt) play(h, bein[0], { lage: 'u', rate: bein[1], fade: bein[0] === 'kampf' || bein[0] === 'stehen' ? 0.28 : 0.2 });
  // Oberkoerper
  const voll = !geht; let akt = true;
  const beide = (n, o) => { ober(n, o); if (voll) play(h, n, { lage: 'u', ...o }); };
  if (st !== 'windup' && st !== 'active' && st !== 'recovery') { h.zDreh = h.zBeug = 0; h.aus = false; }
  if (st === 'windup' || st === 'active' || st === 'recovery') {
    const A = f.attack; if (A && (neu && st === 'windup' || !h.schlag || !h.angriff && !h.aus)) {
      h.kombo = ((h.kombo ?? -1) + 1) % 3; if (f.t < 0.05 && h.letzter && h.uhrS - h.letzter > 1.6) h.kombo = 0; h.aus = false;
      // [Ablauf, Zeitpunkt der hoechsten Handgeschwindigkeit, Rumpfdrehung beim Ausholen, Beugung]: an den Handbahnen gemessen
      const X = h.hunch ? ['zthieb', 0.56, 0.35, 0.2] : FERN.has(w) ? ['schuss', 0.1, 0, 0] : w === 'fists' || w === 'claws' || w === 'golem_fist' ? (h.kombo === 2 && w === 'fists' ? ['haken', 0.27, 0.3, 0.1] : h.kombo % 2 ? ['faust', 0.19, 0.4, 0.06] : ['faust2', 0.16, -0.4, 0.06]) : A.heavy ? ['schwer', 0.42, -0.6, 0.24] : STANGE.has(w) ? ['hieb2', 0.27, 0.45, 0.08] : h.kombo === 2 ? ['hieb3', 0.62, -0.45, 0.2] : h.kombo === 1 && !ZWEI.has(w) ? ['hieb2', 0.27, 0.5, 0.08] : ['hieb', 0.23, -0.5, 0.1];
      h.angriff = X[0]; h.treff = X[1]; h.holt = X[2]; h.beugt = X[3];
      h.schlag = [ober(X[0], { once: true, neu: true, fade: 0.08 }), voll && play(h, X[0], { lage: 'u', once: true, neu: true, fade: 0.08 })]; for (const x of h.schlag) if (x) x.timeScale = 0; h.at = 0;
    }
    h.letzter = h.uhrS; if (h.aus) { h.zDreh *= 0.8; h.zBeug *= 0.8; }
    if (A && h.schlag && !h.aus) {
      const T = h.treff, vor = T * 0.88;
      if (st === 'windup') { // zuegig ausholen, spannen, dann in den Hieb beschleunigen: Trefferbild liegt auf der aktiven Phase
        const q = Math.min(1, f.t / Math.max(0.05, A.windup)); h.at = q < 0.45 ? vor * 0.52 * Math.sin(q / 0.45 * Math.PI / 2) : vor * (0.52 + 0.12 * (q - 0.45) / 0.55 + 0.36 * Math.pow((q - 0.45) / 0.55, 3)); const z = Math.sin(Math.min(1, q * 1.25) * Math.PI / 2) * (q > 0.86 ? (1 - q) / 0.14 : 1); h.zDreh = h.holt * z; h.zBeug = -h.beugt * 0.5 * z;
      } else { h.at = Math.max(h.at, vor) + dt * (st === 'active' ? 1.15 : 1); const z = st === 'active' ? 1 : Math.max(0, 1 - f.t / Math.max(0.1, A.recovery * 0.75)); h.zDreh = -h.holt * 0.85 * z; h.zBeug = h.beugt * z; }
      for (const x of h.schlag) if (x) x.time = Math.min(h.at, x.getClip().duration - 0.001);
      // Ausschwingen: in die Kampfhaltung uebergehen statt im letzten Bild stehen zu bleiben
      const D = h.schlag[0].getClip().duration; if (st === 'recovery' && (h.at > D - 0.06 || f.t > A.recovery * 0.6)) { const aus = h.at > D - 0.12 && AUS[h.angriff]; h.aus = true; h.angriff = null; const n = h.hunch ? 'ztstehen' : FERN.has(w) ? 'zielen' : 'kampf'; if (aus) beide(aus, { once: true, neu: true, fade: 0.12 }); else { ober(n, { fade: 0.3 }); if (voll) play(h, h.hunch ? 'ztstehen' : 'kampf', { lage: 'u', fade: 0.3 }); } }
    }
  } else if (st === 'block') { if (h.schild) beide('schild', { fade: 0.1 }); else if (neu) { const a = [ober('block', { once: true, neu: true, fade: 0.08, t: 0.35 }), voll && play(h, 'block', { lage: 'u', once: true, neu: true, fade: 0.08, t: 0.35 })]; for (const x of a) if (x) x.timeScale = 0.02; } }
  else if (st === 'parry' || st === 'parry_recovery') { if (h.st0 !== 'parry' && st === 'parry') ober(h.schild ? 'schildstoss' : 'block', { once: true, neu: true, fade: 0.05, dauer: 0.55 }); }
  else if (st === 'stagger') { if (neu) beide((h.schild && h.st0 === 'block' ? 'schildbruch' : f.staggerFor > 0.8 ? 'umgeworfen' : h.kombo ? 'treffer' : 'treffer2') + (!(h.schild && h.st0 === 'block') && Math.sin((f.hitFrom ?? f.yaw) - f.yaw) > 0 ? '_s' : ''), { once: true, neu: true, fade: 0.05, dauer: Math.max(0.35, f.staggerFor || 0.4) }); }
  else if (st === 'reload') { if (neu) ober('laden', { once: false, neu: true, fade: 0.15, rate: 0.9 }); }
  else if (st === 'cast') { // Kraft sammeln, halten, entladen
    const D = Math.max(0.4, (f.cast && f.cast.spell.cast_s) || 0.6), n = D < 1 ? 'zauber' : f.t < 0.5 ? 'zauber_an' : f.t < D - 0.3 ? 'zauber_halt' : 'zauber'; if (neu || h.zn !== n) ober(n, { once: n !== 'zauber_halt', neu: true, fade: 0.1, dauer: n !== 'zauber' ? 0 : D < 1 ? D : 0.45 }); h.zn = n; }
  else if (G) { ober(G.n, einmal); G.neu = false; }
  else if (bein[2]) ober(bein[0], einmal);
  else { akt = false; if (FERN.has(w) && s.kampf && !h.hunch) ober('zielen', { fade: 0.2 }); else if (s.kampf && !geht && !h.hunch) ober(w === 'fists' ? 'kampf' : h.schild ? 'schild' : 'kampf', { fade: 0.28 }); else if (s.kampf && h.schild) ober('schild', { fade: 0.25 }); else if (!geht && bein[0] === 'gehen') ober(s.kampf ? 'kampf' : ruhe, { fade: 0.25 }); else ober(bein[0], { rate: bein[1], fade: 0.2 }); }
  h.st0 = st;
  // Klingen stecken im Frieden an Huefte oder Ruecken, Stangenwaffen stehen aufrecht
  { const blank = s.kampf || (st !== 'idle' && st !== 'stagger') || s.routine === 'hacken'; h.blank = blank ? 2.5 : Math.max(0, (h.blank || 0) - dt); if (h.platz && !h.steckt) ziehe(h, h.blank > 0); h.schildArm = h.blank > 0; }
  // Schusswaffen im Anschlag nach vorn, sonst getragen
  if (h.weapon && FERN.has(w) && w !== 'bow' && w !== 'sling') { const z = s.kampf && st !== 'reload' ? 1 : 0; h.ziel = (h.ziel || 0) + (z - (h.ziel || 0)) * Math.min(1, dt * 8); if (!h.q0) h.q0 = h.weapon.quaternion.clone(); h.weapon.quaternion.copy(h.q0).multiply(Q.setFromAxisAngle(Z, -h.ziel * Math.PI / 2)); }
  tick(h, dt);
  if (h.weapon && !h.steckt && !h.isFern && SCHAFT[w] && !h.hunch) schaft(h, h.blank > 0 ? 0 : 1, dt, SCHAFT[w]);
}
const TQ = new THREE.Quaternion(), TG = new THREE.Quaternion(), TV = new THREE.Vector3();
/** Stangenwaffe im Frieden: senkrecht neben dem Koerper, unteres Ende ueber dem Boden */
function schaft(h, ziel, dt, L) {
  const W = h.weapon; if (!W.userData.q) { W.userData.q = W.quaternion.clone(); W.userData.p = W.position.clone(); h.auf1 = ziel; } h.auf1 += (ziel - h.auf1) * Math.min(1, dt * 7);
  if (h.auf1 < 0.01) { W.quaternion.copy(W.userData.q); W.position.copy(W.userData.p); return; }
  h.bones.hr.getWorldQuaternion(TQ).invert(); h.group.getWorldQuaternion(TG); TQ.multiply(TG); TV.set(-0.03, Math.max(0, L * 0.32 - 0.72), 0.02).applyQuaternion(TQ).add(W.userData.p); W.position.copy(W.userData.p).lerp(TV, h.auf1); W.quaternion.copy(W.userData.q).slerp(TQ, h.auf1);
}
const Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
export const fertig = () => FIG.ready;

// Spielerfigur: Teile nach getragener Ruestung; ohneKopf fuer die Ich-Ansicht
export function spielerTeile(armor, ohneKopf, A = sauber(null)) {
  const T = (n) => A.form + '_' + n, t = [T(armor === 'cloth' ? 'bauer' : 'jaeger')]; if (!ohneKopf) { t.push(T('kopf')); if (A.frisur) t.push(T(A.frisur)); if (A.bart) t.push('m_bart'); }
  if (['light', 'medium', 'heavy', 'elite', 'shieldheavy', 'berserker_form'].includes(armor)) t.push(T('schulter')); if (['medium', 'heavy', 'elite', 'shieldheavy'].includes(armor)) t.push(T('brust')); if (['heavy', 'elite', 'shieldheavy'].includes(armor)) t.push(T('platte')); return t;
}
export function makeSpieler({ armor = 'cloth', weapon, shield, berserk, steckt, farbe, aussehen, helm = true }) {
  const A = sauber(aussehen), h = makeFigure({ form: A.form, teile: spielerTeile(armor, false, A), kopf: aussehen ? A.kopf : null, alter: A.alter, saat: 0.37, stoff: berserk ? 0x3a0a0a : KLEIDUNG[A.stoff] || farbe || 0x5a5048, zweit: berserk ? 0x6a0a0a : 0x6a4a34, haut: berserk ? 0xc08a78 : HAUT[A.haut], haar: HAARFARBE[A.haar], weapon, shield, scale: berserk ? 1.3 : 1, dreck: 0.55, helm: berserk || !helm ? null : ['heavy', 'elite', 'shieldheavy'].includes(armor) ? 'huthelm' : null, glut: berserk ? 0xff3a20 : null });
  h.ohneKopf = geometry(spielerTeile(armor, true, A), false); h.grundblut = berserk ? 0.5 : 0; if (steckt && tragePlatz(h, true)) { h.steckt = true; h.weaponId = 'fists'; ziehe(h, false); } return h;
}
/** Ich-Ansicht: eigener Koerper bleibt sichtbar, nur Kopf und Helm entfallen */
export function ichAnsicht(h, an) {
  if (h.ich === an) return; h.ich = an; h.nahG = h.nahG || h.nah; h.nah = an ? h.ohneKopf : h.nahG; h.body.geometry = h.nah; h.isFern = false; for (const c of h.bones.head.children) c.visible = !an;
}
