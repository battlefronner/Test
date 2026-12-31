// Ton: aufgenommene Geraeusche (assets/snd, CC0) raeumlich abgespielt, Umgebungsschleifen, Raumhall und Musik nach Ort.
// Startet nach der ersten Nutzereingabe; ohne Audio (Test, gesperrt) laeuft das Spiel stumm weiter.
import { UNDEAD } from '../core/sim.js';
const BASE = new URL('../../assets/snd/', import.meta.url).href;
const SCHLEIFEN = ['wind', 'regen', 'grillen', 'voegel', 'feuer', 'menge', 'tropfen', 'wellen', 'trab'], MUSIK = ['reise', 'stadt', 'schenke', 'nacht', 'gruft', 'kampf'];
const SCHWER = /greatsword|flamberge|hammer|axe|halberd|glaive|pike|spear|staff|club/, HOLZ = /spear|pike|staff|club|halberd|glaive/, ARMBRUST = /crossbow|ballista/, BOGEN = /bow|bogen|sling/;

const tag0 = (h) => h % 24 >= 6 && h % 24 <= 20;
export class Klang {
  constructor(game) { this.g = game; this.tab = null; this.fx = null; this.l = {}; this.m = {}; this.kampf = 0; this.zuletzt = {}; this.z = new WeakMap(); this.gespielt = 0; }
  start() {
    if (this.a) { if (this.a.state === 'suspended') this.a.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { this.a = new AC(); } catch (e) { return; }
    const a = this.a, G = () => a.createGain(); this.haupt = G(); const k = a.createDynamicsCompressor(); this.haupt.connect(k).connect(a.destination); this.bFx = G(); this.bAmb = G(); this.bMus = G(); this.bStimme = G(); for (const b of [this.bFx, this.bAmb, this.bMus, this.bStimme]) b.connect(this.haupt);
    const lade = (n) => fetch(BASE + n).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((b) => a.decodeAudioData(b));
    // Zwei Geraeuschbaender; gleichnamige Eintraege des zweiten ersetzen die des ersten. Eintrag: [start, dauer, band]
    this.fx = []; const band = (n, i) => Promise.all([fetch(BASE + n + '.json').then((r) => r.json()), lade(n + '.mp3')]).then(([t, b]) => { this.fx[i] = b; const alt = this.tab || {}, neu = {}; for (const k in t) neu[k] = t[k].map((x) => [x[0], x[1], i]); this.tab = i ? { ...alt, ...neu } : { ...neu, ...alt }; }).catch((e) => console.warn('Ton:', e.message));
    band('fx', 0); band('fx2', 1);
    // Raumhall: errechnete Raumantworten (Stube, Gewoelbe, Gasse/Freiland), Anteil je Ort in tick()
    this.hall = {}; for (const [n, T, vor, dumpf] of [['stube', 0.55, 0.004, 0.45], ['gewoelbe', 2.6, 0.018, 0.3], ['gasse', 1.1, 0.045, 0.22]]) { const c = a.createConvolver(), L = Math.floor(a.sampleRate * T), b = a.createBuffer(2, L, a.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let y = 0; for (let i = 0; i < L; i++) { const t = i / a.sampleRate; if (t < vor) continue; const q = dumpf * (1 - 0.75 * t / T) + 0.03; y += ((Math.random() * 2 - 1) - y) * q; d[i] = y * Math.pow(10, -3 * t / T); } } c.buffer = b; const g = G(); g.gain.value = 0; this.bFx.connect(g).connect(c).connect(this.haupt); this.hall[n] = g.gain; }
    const dreh = (b) => { const s = a.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.03; s.loopEnd = b.duration - 0.03; return s; };
    for (const n of SCHLEIFEN) lade('l_' + n + '.mp3').then((b) => { const s = dreh(b), g = G(); g.gain.value = 0; s.connect(g).connect(n === 'trab' ? this.bFx : this.bAmb); s.start(0, Math.random() * b.duration); this.l[n] = { g: g.gain, w: 0 }; }).catch(() => {});
    this.lade = lade; this.stimmen = 0; this.g.stimme.laden();
  }
  /** Musik: Stuecke erst bei Bedarf laden (Arbeitsspeicher), nach dem Ende eine Pause nur mit Umgebung; Kampfmusik laeuft durch */
  musik(soll, t, dt) {
    if (this.stueck !== soll) { const kampf = soll === 'kampf' || this.stueck === 'kampf'; this.stueck = soll; if (this.jetzt && this.jetzt.n !== soll) { const j = this.jetzt; j.g.gain.setTargetAtTime(0, t, kampf ? 0.7 : 2.4); try { j.s.stop(t + (kampf ? 4 : 12)); } catch (e) { /* schon beendet */ } this.jetzt = null; } this.pause = kampf ? 0 : 3; }
    if (this.jetzt || (this.pause = (this.pause || 0) - dt) > 0) return; const b = this.m[soll];
    if (!b) { if (b === undefined) { this.m[soll] = null; this.lade('m_' + soll + '.mp3').then((x) => { for (const k of Object.keys(this.m)) if (k !== 'kampf' && k !== soll) delete this.m[k]; this.m[soll] = x; }).catch(() => { this.pause = 30; delete this.m[soll]; }); } return; }
    const s = this.a.createBufferSource(), g = this.a.createGain(), j = { n: soll, s, g }; s.buffer = b; s.loop = soll === 'kampf' || soll === 'gruft'; g.gain.value = 0; g.gain.setTargetAtTime(soll === 'kampf' ? 0.6 : 0.5, t, soll === 'kampf' ? 0.35 : 1.8); s.connect(g).connect(this.bMus); s.start(); s.onended = () => { if (this.jetzt === j) { this.jetzt = null; this.pause = 35 + Math.random() * 45; } }; this.jetzt = j;
  }
  /** Geraeusch; ort = {x, y} in Weltkoordinaten oder null (am Hoerer) */
  spiel(name, ort = null, laut = 1, hoehe = 1) {
    if (!this.a || !this.tab || !this.tab[name] || this.stimmen > 30) return; const g = this.g, a = this.a; let pan = 0, v = laut, d = 0;
    if (ort) { const f = g.player.f, dx = ort.x - f.x, dy = ort.y - f.y; d = Math.hypot(dx, dy); if (d > 70) return; v *= 1 / (1 + Math.max(0, d - 1.5) * 0.2); const yaw = g.player.yaw; pan = d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * Math.cos(yaw) - dy * Math.sin(yaw)) / Math.max(3, d))); }
    if (v < 0.012) return; const L = this.tab[name]; let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === this.zuletzt[name]) i = (i + 1) % L.length; this.zuletzt[name] = i; const buf = this.fx[L[i][2]]; if (!buf) return;
    const s = a.createBufferSource(), q = a.createGain(); s.buffer = buf; s.playbackRate.value = hoehe * (0.93 + Math.random() * 0.14); q.gain.value = v * (0.88 + Math.random() * 0.24); let k = s;
    if (d > 5) { const h = 1.4, w = g.world.segmentBlocked(g.player.f.x, g.player.f.y, g.player.z + 1.6, ort.x, ort.y, g.terrain.height(ort.x, ort.y) + h), b = a.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = w ? 700 : Math.max(1400, 17000 / (1 + d * 0.13)); if (w) q.gain.value *= 0.6; k.connect(b); k = b; }
    k.connect(q); if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = pan; q.connect(p).connect(this.bFx); } else q.connect(this.bFx);
    this.stimmen++; s.onended = () => { this.stimmen--; }; s.start(0, L[i][0], L[i][1]); this.gespielt++;
  }
  zauber(id, ort) { this.spiel({ flame: 'feuerzauber', heal: 'heilung', banish: 'blitz', bind: 'erdzauber', blood_weaken: 'erdzauber', blood_boost: 'heilung' }[id] || 'erdzauber', ort, 0.9, { ward: 1.25, defense: 0.8, blood_boost: 0.7 }[id] || 1); }
  treffer(f, r, spieler, e, w = '') {
    const o = spieler ? null : f, schild = f.shieldId && f.shieldId !== 'none', hart = /heavy|elite|shieldheavy|chain|plate/.test(f.armorId || ''), P = SCHWER.test(w), id = e || {};
    if (r.result === 'blocked' || r.result === 'guardbreak') { this.spiel(schild ? 'schild' : HOLZ.test(w) ? 'schaft' : P ? 'klinge_schwer' : 'klinge', o, 0.95); if (schild) this.spiel('metall', o, 0.35); if (r.result === 'guardbreak') this.spiel('ruf_m', o, 0.5, 0.9); }
    else if (r.result === 'parried') { this.spiel('klinge', o, 1.05); this.spiel('klinge_schwer', o, 0.6, 1.1); }
    else if (r.damage > 0) { this.spiel('treffer', o, 0.95, P ? 0.82 : 1); this.spiel('fleisch', o, Math.min(0.85, 0.35 + r.damage / 60)); if (hart) this.spiel('klinge_schwer', o, 0.55, 0.9);
      const tot = r.downed || f.state === 'downed'; if (e && UNDEAD.test(e.role)) this.spiel('zombie', o, 0.7, tot ? 0.75 : 1); else if (!/Golem|Mech|Titan|Skelett/.test(id.role || '')) this.spiel(id.weiblich ? 'schmerz_f' : tot ? 'tod_m' : 'schmerz_m', o, tot ? 0.9 : 0.6, id.weiblich && tot ? 0.85 : 1);
      if (tot) setTimeout(() => { this.spiel('ruestung', o, 0.8, 0.7); this.spiel('treffer', o, 0.45, 0.6); }, 650); }
  }
  grund(x, y) {
    const w = this.g.world, r = w.raum, nass = this.g.W.weather.state === 'rain'; if (this.g.player.underground) return 's_stein'; if (r && x > r.minX && x < r.maxX && y > r.minY && y < r.maxY) return 's_holz';
    if (w.innenstadt(x, y)) return 's_stein'; return nass ? 's_matsch' : w.grasOrt(x, y) ? 's_gras' : 's_weg';
  }
  /** Schritte (Fersenaufsatz des Ablaufs), Schwuenge und Rufe aus dem Zustand der Figuren ableiten */
  figur(id, f, v, dt, spieler, schwer, leise, untot, h) {
    let q = this.z.get(f); if (!q) this.z.set(f, q = { w: 0, st: f.state, r: Math.random() * 9, tr: h ? h.tritte : 0, n: 0, wa: f.weaponId }); const o = spieler ? null : f; let tritt;
    if (h && h.real && !h.maschine && !h.isFern) { tritt = (h.tritte || 0) !== (q.tr || 0); q.tr = h.tritte; } else { q.w += v * dt; tritt = q.w > (v > 4 ? 1.55 : 0.78); if (tritt) q.w = 0; }
    if (tritt && v > 0.4) { const l = (leise ? 0.13 : v > 5.4 ? 0.72 : v > 2.2 ? 0.56 : 0.36) * (spieler ? 0.8 : 0.75); q.n++; this.spiel(this.grund(f.x, f.y), o, l, spieler ? 1 : 0.94); if (schwer && !leise) this.spiel('ruestung', o, v > 2.2 ? 0.42 : 0.26); else if (spieler && !leise && q.n % 3 === 0) this.spiel('leder', o, 0.12); }
    if (f.weaponId !== q.wa) { if (spieler) { if (f.weaponId === 'fists') this.spiel('stecken', o, 0.5); else this.spiel(BOGEN.test(f.weaponId) ? 'leder' : 'ziehen', o, 0.6); } q.wa = f.weaponId; } if (h && h.platz && !spieler && h.gezogen !== undefined) { if (q.gez === false && h.gezogen) this.spiel('ziehen', o, 0.5); q.gez = h.gezogen; }
    if (f.state !== q.st) {
      const wa = f.weaponId || '', fern = ((this.g.D.weaponById.get(wa) || {}).kind) === 'ranged', P = SCHWER.test(wa), mensch = !untot && !(h && h.eisen) && !(h && h.form === 'f');
      if (f.state === 'windup' && !fern && mensch && f.attack && Math.random() < (f.attack.heavy ? 0.9 : 0.3)) this.spiel('ruf_m', o, f.attack.heavy ? 0.55 : 0.32, spieler ? 1 : 0.86 + ((f.x * 7) % 1) * 0.2);
      if (f.state === 'active') { if (fern) { this.spiel(ARMBRUST.test(wa) ? 'armbrust' : BOGEN.test(wa) ? 'bogen' : 'schuss', o, 0.95); if (BOGEN.test(wa)) this.spiel('pfeil', o, 0.4); } else this.spiel(P || (f.attack && f.attack.heavy) ? 'schwung_schwer' : 'schwung', o, 0.7, P ? 0.9 : 1); }
      if (f.state === 'reload') this.spiel('spannen', o, 0.5); if (f.state === 'dodge') { this.spiel('leder', o, 0.5); this.spiel(this.grund(f.x, f.y), o, 0.5, 0.75); }
      q.st = f.state;
    }
    if (untot && (q.r -= dt) < 0) { q.r = 4 + Math.random() * 9; this.spiel('zombie', f, 0.45, 0.85); }
  }
  tick(dt, el, wetter) {
    if (!this.a) return; const g = this.g, s = g.settings, t = this.a.currentTime, W = g.W, f = g.player && g.player.f, aus = g.started && g.paused ? 0.35 : 1;
    this.haupt.gain.setTargetAtTime(s.volume * aus * 1.8, t, 0.1); this.bFx.gain.value = s.volFx ?? 1; this.bAmb.gain.value = s.volAmb ?? 1; this.bStimme.gain.value = (s.volStimme ?? 1) * 1.3; g.stimme.raum();
    let kampf = false; const ug = g.started && g.player.underground, innen = !!(g.started && g.world.raum), Z = {};
    if (g.started && !g.paused) {
      const pl = g.player; this.figur('player', f, pl.mounted ? 0 : pl.v || 0, dt, true, /heavy|chain|plate|medium/.test(f.armorId), pl.crouch, false, pl.h); { const luft = pl.z > pl.groundAt(f.x, f.y) + 0.25; if (this.flog && !luft) { this.spiel(this.grund(f.x, f.y), null, 0.75, 0.85); this.spiel('leder', null, 0.3); } this.flog = luft; }
      for (const a of g.actors.live.values()) { const d = Math.hypot(a.f.x - f.x, a.f.y - f.y); if (d < 26) this.figur(a.e.id, a.f, a.v || 0, dt, false, /heavy|plate/.test(a.f.armorId), false, UNDEAD.test(a.e.role) && a.f.state !== 'downed', a.h); if (a.engagedPlayer && a.intent === 'engage' && d < 30) kampf = true; }
      // Zufallsrufe
      if ((this.ruf = (this.ruf ?? 9) - dt) < 0) { this.ruf = 14 + Math.random() * 26; if (!ug && !innen) { const o = { x: f.x + (Math.random() - 0.5) * 40, y: f.y + (Math.random() - 0.5) * 40 }; if (wetter === 'rain') this.spiel('donner', null, 0.35, 0.8); else if (el < -0.1 && !g.world.innenstadt(f.x, f.y)) this.spiel(Math.random() < 0.5 ? 'eule' : 'heulen', o, 0.7, 0.85); else if (el > 0) this.spiel(g.world.innenstadt(f.x, f.y) && Math.random() < 0.3 ? 'amboss' : g.world.innenstadt(f.x, f.y) && Math.random() < 0.4 ? 'hund' : 'kraehe', o, 0.9); } }
      let feuer = 0; for (const q of g.world.flammen) if (!q[4] && Math.abs(q[0] - f.x) < 14 && Math.abs(q[2] - f.y) < 14) feuer = Math.max(feuer, 1 - Math.hypot(q[0] - f.x, q[2] - f.y) / 14); Z.feuer = feuer * 0.6;
    }
    // Haustuer beim Betreten und Verlassen, Stundenglocke in der Stadt (nur tagsueber)
    if (g.started && !g.paused) { const r = g.world.raum || null; if (this.tuer !== undefined && r !== this.tuer) this.spiel('tuer', null, 0.6); this.tuer = r; const h = Math.floor(W.time / 3600); if (this.std !== undefined && h !== this.std && tag0(h) && !ug && g.world.innenstadt(f.x, f.y)) this.spiel('glocke', null, innen ? 0.15 : 0.35); this.std = h; }
    this.kampf = kampf ? 8 : Math.max(0, this.kampf - dt); const dr = innen ? 0.3 : 1, st = g.started && g.world.innenstadt(f.x, f.y), tag = el > 0;
    Z.wind = ug ? 0 : (wetter === 'clear' ? 0.28 : 0.5) * dr; Z.regen = wetter === 'rain' && !ug ? 0.8 * dr : 0; Z.grillen = !tag && !ug && wetter !== 'rain' ? 0.22 * dr : 0; Z.voegel = tag && !st && !ug && wetter !== 'rain' ? 0.3 * dr : 0; Z.tropfen = ug ? 0.7 : 0;
    const ort = g.started && W.player.location; Z.menge = tag && /market|harbor|durnach/.test(ort || '') ? 0.22 * dr : 0; const hf = g.started && g.D.locationById.get('harbor'); Z.wellen = hf && !ug ? Math.max(0, 1 - Math.hypot(hf.x_m + 60 - f.x, hf.y_m - f.y) / 160) * 0.6 : 0; Z.trab = g.started && g.player.mounted && g.player.moving && !g.paused ? 0.6 : 0;
    for (const n of SCHLEIFEN) if (this.l[n] && Math.abs(this.l[n].w - (Z[n] || 0)) > 0.01) { this.l[n].w = Z[n] || 0; this.l[n].g.setTargetAtTime(this.l[n].w, t, n === 'trab' ? 0.1 : 0.9); }
    // Hallanteile nach Raum; Uebergang weich
    const H = this.hall, gross = innen && (g.world.raum.maxX - g.world.raum.minX) * (g.world.raum.maxY - g.world.raum.minY) > 180; H.gewoelbe.setTargetAtTime(ug ? 0.5 : gross ? 0.22 : 0, t, 0.4); H.stube.setTargetAtTime(innen && !ug ? 0.4 : 0, t, 0.3); H.gasse.setTargetAtTime(!innen && !ug ? (st ? 0.2 : 0.05) : 0, t, 0.5);
    // Musik tritt zurueck, solange gesprochen oder pausiert wird
    this.musik(this.kampf > 0 ? 'kampf' : ug || ort === 'crypt' ? 'gruft' : innen ? 'schenke' : !g.started || !tag || ort === 'shadow' ? 'nacht' : st ? 'stadt' : 'reise', t, dt); this.bMus.gain.setTargetAtTime((s.volMus ?? 0.7) * (g.dialogOpen ? 0.55 : 1), t, 0.5);
  }
}
