// Gesprochene Zeilen (assets/snd/stimmen.*, gebaut mit tools/assets/stimmen): Gespraeche, Zurufe im Vorbeigehen und Vorspann.
// Ohne Aufnahme oder ohne Ton bleibt es beim Text.
import { UNDEAD } from '../core/sim.js';
const BASE = new URL('../../assets/snd/', import.meta.url).href;
const KRIEGER = ['philipp', 'marlowe', 'fox', 'marek'], VOLK = ['nils', 'marlowe', 'friedrich', 'philipp', 'leon', 'frederick'];
export const nackt = (t) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '').replace(/[„“]/g, '').trim();
/** Welche Stimme gehoert zu dieser Person? Bleibt fuer sie immer gleich; null = spricht nicht */
export function stimmeFuer(rollen, e, p, weiblich) {
  if (UNDEAD.test(e.role) || ['construct', 'flora', 'fauna', 'undead'].includes(p.body_kind)) return null;
  let h = 7; for (const c of String(e.id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  if (weiblich) return p.tier >= 4 ? 'lola' : 'emily';
  if (p.body_kind === 'cyclops') return 'helmut';
  if (rollen[e.role]) return rollen[e.role];
  const L = ['civilian', 'merchant', 'worker'].includes(p.ai_role) ? VOLK : KRIEGER; return L[h % L.length];
}
export class Stimme {
  constructor(game) { this.g = game; this.tab = null; this.bin = null; this.warm = new Map(); this.ruhe = 0; this.gesprochen = 0; }
  laden() { return this._l || (this._l = Promise.all([fetch(BASE + 'stimmen.json').then((r) => r.json()), fetch(BASE + 'stimmen.bin').then((r) => { if (!r.ok) throw new Error('stimmen'); return r.arrayBuffer(); })]).then(([t, b]) => { this.tab = t; this.bin = b; }).catch(() => {})); }
  /** Eintrag der Aufnahme; hat die eigene Stimme den Satz nicht, springt nur eine gleichen Geschlechts ein */
  eintrag(text, v) { const z = this.tab && this.tab.z[text]; if (!z || !v) return null; if (z[v]) return z[v]; const f = (x) => x === 'emily' || x === 'lola'; for (const k in z) if (f(k) === f(v)) return z[k]; return null; }
  /** Spricht text als Person a (Actor) oder als Erzaehler (a = null); Rueckgabe: Dauer in Sekunden, 0 = stumm */
  sag(a, text, laut = 1) {
    const K = this.g.klang, t = nackt(text), E = this.eintrag(t, a ? stimmeFuer(this.tab ? this.tab.rollen : {}, a.e, a.p, a.h.form === 'f') : 'leo'); if (!E || !K.a) return 0;
    const n = this.nr = (this.nr || 0) + 1; this.still(); this.spricht = a;
    const los = (b) => {
      if (n !== this.nr) return; const c = K.a, s = c.createBufferSource(), q = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.connect(q).connect(p).connect(K.bStimme); q.gain.value = laut; this.jetzt = { s, q, p, a, laut }; this.raum(); s.onended = () => { if (this.jetzt && this.jetzt.s === s) this.jetzt = this.spricht = null; }; s.start(); this.gesprochen++;
    };
    const w = this.warm.get(E); if (w) los(w); else K.a.decodeAudioData(this.bin.slice(E[0], E[0] + E[1])).then((b) => { if (this.warm.size > 24) this.warm.clear(); this.warm.set(E, b); los(b); }).catch(() => {});
    return E[2];
  }
  still() { const j = this.jetzt; this.jetzt = this.spricht = null; if (j) { const t = this.g.klang.a.currentTime; j.q.gain.setTargetAtTime(0, t, 0.04); try { j.s.stop(t + 0.25); } catch (e) { /* lief schon aus */ } } }
  /** Entfernung und Richtung waehrend des Sprechens */
  raum() { const j = this.jetzt; if (!j || !j.a || !this.g.player) return; const f = this.g.player.f, dx = j.a.f.x - f.x, dy = j.a.f.y - f.y, d = Math.hypot(dx, dy), y = this.g.player.yaw; j.q.gain.value = j.laut / (1 + Math.max(0, d - 2) * 0.22); j.p.pan.value = d < 0.5 ? 0 : Math.max(-0.7, Math.min(0.7, (dx * Math.cos(y) - dy * Math.sin(y)) / d * 0.7)); if (j.a.f.state === 'downed') this.still(); }
  /** Zuruf ausserhalb von Gespraechen: nie durcheinander, nie zu oft */
  zuruf(a, text, pause) { if (this.g.dialogOpen || this.jetzt || this.g.now < this.ruhe) return; if (this.sag(a, text, 0.9)) this.ruhe = this.g.now + pause; }
}
