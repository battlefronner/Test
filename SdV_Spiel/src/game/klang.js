// Ton: aufgenommene Geraeusche (assets/snd, CC0) raeumlich abgespielt, Umgebungsschleifen und eigene Musik.
// Startet nach der ersten Nutzereingabe; ohne Audio (Test, gesperrt) laeuft das Spiel stumm weiter.
import { UNDEAD } from '../core/sim.js';
const BASE = new URL('../../assets/snd/', import.meta.url).href;
const SCHLEIFEN = ['wind', 'regen', 'grillen', 'voegel', 'feuer', 'menge', 'tropfen', 'wellen', 'trab'], MUSIK = ['reise', 'nacht', 'kampf'];

const tag0 = (h) => h % 24 >= 6 && h % 24 <= 20;
export class Klang {
  constructor(game) { this.g = game; this.tab = null; this.fx = null; this.l = {}; this.m = {}; this.kampf = 0; this.zuletzt = {}; this.z = new WeakMap(); this.gespielt = 0; }
  start() {
    if (this.a) { if (this.a.state === 'suspended') this.a.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { this.a = new AC(); } catch (e) { return; }
    const a = this.a, G = () => a.createGain(); this.haupt = G(); const k = a.createDynamicsCompressor(); this.haupt.connect(k).connect(a.destination); this.bFx = G(); this.bAmb = G(); this.bMus = G(); for (const b of [this.bFx, this.bAmb, this.bMus]) b.connect(this.haupt);
    const lade = (n) => fetch(BASE + n).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((b) => a.decodeAudioData(b));
    Promise.all([fetch(BASE + 'fx.json').then((r) => r.json()), lade('fx.mp3')]).then(([t, b]) => { this.tab = t; this.fx = b; }).catch((e) => console.warn('Ton:', e.message));
    const dreh = (b) => { const s = a.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.03; s.loopEnd = b.duration - 0.03; return s; };
    for (const n of SCHLEIFEN) lade('l_' + n + '.mp3').then((b) => { const s = dreh(b), g = G(); g.gain.value = 0; s.connect(g).connect(n === 'trab' ? this.bFx : this.bAmb); s.start(0, Math.random() * b.duration); this.l[n] = { g: g.gain, w: 0 }; }).catch(() => {});
    for (const n of MUSIK) lade('m_' + n + '.mp3').then((b) => { const s = dreh(b), g = G(); g.gain.value = 0; s.connect(g).connect(this.bMus); s.start(); this.m[n] = { g: g.gain, w: 0 }; }).catch(() => {});
  }
  /** Geraeusch; ort = {x, y} in Weltkoordinaten oder null (am Hoerer) */
  spiel(name, ort = null, laut = 1, hoehe = 1) {
    if (!this.fx || !this.tab[name]) return; const g = this.g, a = this.a; let pan = 0, v = laut;
    if (ort) { const f = g.player.f, dx = ort.x - f.x, dy = ort.y - f.y, d = Math.hypot(dx, dy); if (d > 70) return; v *= 1 / (1 + Math.max(0, d - 1.5) * 0.22); const yaw = g.player.yaw; pan = d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * Math.cos(yaw) - dy * Math.sin(yaw)) / Math.max(3, d))); }
    if (v < 0.012) return; const L = this.tab[name]; let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === this.zuletzt[name]) i = (i + 1) % L.length; this.zuletzt[name] = i;
    const s = a.createBufferSource(), q = a.createGain(); s.buffer = this.fx; s.playbackRate.value = hoehe * (0.92 + Math.random() * 0.16); q.gain.value = v; s.connect(q); if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = pan; q.connect(p).connect(this.bFx); } else q.connect(this.bFx);
    s.start(0, L[i][0], L[i][1]); this.gespielt++;
  }
  zauber(id, ort) { this.spiel({ flame: 'feuerzauber', heal: 'heilung', banish: 'blitz', bind: 'erdzauber', blood_weaken: 'erdzauber', blood_boost: 'heilung' }[id] || 'erdzauber', ort, 0.9, { ward: 1.25, defense: 0.8, blood_boost: 0.7 }[id] || 1); }
  treffer(f, r, spieler, e) {
    const o = spieler ? null : f; if (r.result === 'blocked' || r.result === 'guardbreak') this.spiel(f.shieldId && f.shieldId !== 'none' ? 'metall' : 'klinge', o, 0.8); else if (r.result === 'parried') this.spiel('klinge', o, 1); else if (r.damage > 0) { this.spiel('treffer', o, 0.9); this.spiel('fleisch', o, 0.6); this.spiel(e && UNDEAD.test(e.role) ? 'zombie' : e && /f_|female/.test(e.koerper || '') ? 'schmerz_f' : 'schmerz_m', o, 0.55); }
  }
  grund(x, y) {
    const w = this.g.world, r = w.raum; if (this.g.player.underground) return 's_stein'; if (r && x > r.minX && x < r.maxX && y > r.minY && y < r.maxY) return 's_holz';
    if (w.innenstadt(x, y)) return 's_stein'; const n = this.g.W.weather.state === 'rain' ? 's_matsch' : 's_laub'; return w.grasOrt(x, y) ? n : 's_kies';
  }
  /** Schritte und Schwuenge aus dem Zustand der Figuren ableiten */
  figur(id, f, v, dt, spieler, schwer, leise, untot) {
    let q = this.z.get(f); if (!q) this.z.set(f, q = { w: 0, st: f.state, r: Math.random() * 9 }); q.w += v * dt; const L = v > 4 ? 1.55 : 0.78;
    if (v > 0.4 && q.w > L) { q.w = 0; this.spiel(this.grund(f.x, f.y), spieler ? null : f, (leise ? 0.12 : v > 4 ? 0.6 : 0.38) * (spieler ? 0.8 : 0.7)); if (schwer && !leise) this.spiel('s_metall', spieler ? null : f, 0.22); }
    if (f.state !== q.st) { if (f.state === 'active') { const k = (this.g.D.weaponById.get(f.weaponId) || {}).kind; if (k === 'ranged') this.spiel(/bow|bogen|crossbow|armbrust/.test(f.weaponId) ? 'bogen' : 'schuss', spieler ? null : f, 0.9); else this.spiel('schwung', spieler ? null : f, 0.55); } if (f.state === 'dodge') this.spiel('s_laub', spieler ? null : f, 0.5, 0.7); q.st = f.state; }
    if (untot && (q.r -= dt) < 0) { q.r = 4 + Math.random() * 9; this.spiel('zombie', f, 0.45, 0.85); }
  }
  tick(dt, el, wetter) {
    if (!this.a) return; const g = this.g, s = g.settings, t = this.a.currentTime, W = g.W, f = g.player && g.player.f, aus = g.started && g.paused ? 0.35 : 1;
    this.haupt.gain.setTargetAtTime(s.volume * aus, t, 0.1); this.bFx.gain.value = s.volFx ?? 1; this.bAmb.gain.value = s.volAmb ?? 1; this.bMus.gain.value = s.volMus ?? 0.7;
    let kampf = false; const ug = g.started && g.player.underground, innen = !!(g.started && g.world.raum), Z = {};
    if (g.started && !g.paused) {
      const pl = g.player; this.figur('player', f, pl.mounted ? 0 : pl.v || 0, dt, true, /heavy|chain|plate|medium/.test(f.armorId), pl.crouch, false);
      for (const a of g.actors.live.values()) { const d = Math.hypot(a.f.x - f.x, a.f.y - f.y); if (d < 26) this.figur(a.e.id, a.f, a.v || 0, dt, false, /heavy|plate/.test(a.f.armorId), false, UNDEAD.test(a.e.role) && a.f.state !== 'downed'); if (a.engagedPlayer && a.intent === 'engage' && d < 30) kampf = true; }
      // Zufallsrufe
      if ((this.ruf = (this.ruf ?? 9) - dt) < 0) { this.ruf = 14 + Math.random() * 26; if (!ug && !innen) { const o = { x: f.x + (Math.random() - 0.5) * 40, y: f.y + (Math.random() - 0.5) * 40 }; if (wetter === 'rain') this.spiel('donner', null, 0.35, 0.8); else if (el < -0.1 && !g.world.innenstadt(f.x, f.y)) this.spiel('heulen', o, 0.8, 0.8); else if (el > 0) this.spiel(g.world.innenstadt(f.x, f.y) && Math.random() < 0.3 ? 'amboss' : 'kraehe', o, 0.9); } }
      let feuer = 0; for (const q of g.world.flammen) if (!q[4] && Math.abs(q[0] - f.x) < 14 && Math.abs(q[2] - f.y) < 14) feuer = Math.max(feuer, 1 - Math.hypot(q[0] - f.x, q[2] - f.y) / 14); Z.feuer = feuer * 0.6;
    }
    // Haustuer beim Betreten und Verlassen, Stundenglocke in der Stadt (nur tagsueber)
    if (g.started && !g.paused) { const r = g.world.raum || null; if (this.tuer !== undefined && r !== this.tuer) this.spiel('tuer', null, 0.6); this.tuer = r; const h = Math.floor(W.time / 3600); if (this.std !== undefined && h !== this.std && tag0(h) && !ug && g.world.innenstadt(f.x, f.y)) this.spiel('glocke', null, innen ? 0.15 : 0.35); this.std = h; }
    this.kampf = kampf ? 8 : Math.max(0, this.kampf - dt); const dr = innen ? 0.3 : 1, st = g.started && g.world.innenstadt(f.x, f.y), tag = el > 0;
    Z.wind = ug ? 0 : (wetter === 'clear' ? 0.28 : 0.5) * dr; Z.regen = wetter === 'rain' && !ug ? 0.8 * dr : 0; Z.grillen = !tag && !ug && wetter !== 'rain' ? 0.22 * dr : 0; Z.voegel = tag && !st && !ug && wetter !== 'rain' ? 0.3 * dr : 0; Z.tropfen = ug ? 0.7 : 0;
    const ort = g.started && W.player.location; Z.menge = tag && /market|harbor|durnach/.test(ort || '') ? 0.22 * dr : 0; const hf = g.started && g.D.locationById.get('harbor'); Z.wellen = hf && !ug ? Math.max(0, 1 - Math.hypot(hf.x_m + 60 - f.x, hf.y_m - f.y) / 160) * 0.6 : 0; Z.trab = g.started && g.player.mounted && g.player.moving && !g.paused ? 0.6 : 0;
    for (const n of SCHLEIFEN) if (this.l[n] && Math.abs(this.l[n].w - (Z[n] || 0)) > 0.01) { this.l[n].w = Z[n] || 0; this.l[n].g.setTargetAtTime(this.l[n].w, t, n === 'trab' ? 0.1 : 0.9); }
    const mus = this.kampf > 0 ? 'kampf' : ug || !tag || (ort === 'crypt' || ort === 'shadow') ? 'nacht' : 'reise'; for (const n of MUSIK) if (this.m[n]) { const w = n === mus ? (n === 'kampf' ? 0.55 : 0.42) : 0; if (this.m[n].w !== w) { this.m[n].w = w; this.m[n].g.setTargetAtTime(w, t, n === 'kampf' && w ? 0.4 : 2.2); } } this.stueck = mus;
  }
}
