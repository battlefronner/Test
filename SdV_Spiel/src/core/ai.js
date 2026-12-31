// NPC-Entscheidungen v17 (06_NPC "Combat AI archetypes", "NPC routine and decision").
// KI handelt nur auf wahrgenommene oder gemeldete Fakten. Sicht: Tag 35 m, Nacht 15 m, Kegel 110 Grad, Sichtlinie noetig.
import { angleTo } from './rules.js';
import { hourOf } from './world.js';

export const REACTION = { novice: 0.6, regular: 0.4, elite: 0.22, legendary: 0.16 };
export function reactionTime(profile) {
  if (profile.reaction_s) return profile.reaction_s;
  const t = profile.runtime_balance_tier || 2;
  return t >= 9 ? REACTION.legendary : t >= 6 ? REACTION.elite : t >= 3 ? REACTION.regular : REACTION.novice;
}

export function sightRange(W, D) {
  const h = hourOf(W.time);
  const night = h >= 21 || h < 5;
  let r = night ? 15 : 35;
  if (W.weather.state === 'rain') r *= D.sim.weather.rain_sight_factor;
  if (W.weather.state === 'fog') r *= D.sim.weather.fog_sight_factor;
  return r;
}

// observer: {x,y,yaw}; target: {x,y}; los(observer,target) -> bool
export function canSee(W, D, observer, target, los) {
  const d = Math.hypot(target.x - observer.x, target.y - observer.y);
  if (d > sightRange(W, D)) return false;
  if (angleTo(observer.yaw, observer.x, observer.y, target.x, target.y) > 55) return false;
  return los ? los(observer, target) : true;
}

// Entdeckung 0..100: +35/s nah unverdeckt, +12 entfernt, -20/s versteckt; Ducken x0,4, Deckung x0,5
export function updateDetection(level, { visible, near, crouch, cover }, dt) {
  if (!visible) return Math.max(0, level - 20 * dt);
  let gain = (near ? 35 : 12) * dt;
  if (crouch) gain *= 0.4;
  if (cover) gain *= 0.5;
  return Math.min(100, level + gain);
}

/** Kaempfer im Dienst der Ausbildung oder Werkstatt: bewaffnet und ab Kampfstufe 4 geuebt. Sie fliehen nicht, auch wenn die Quelle sie als unterstuetzend fuehrt (D-223) */
export const wehrhaft = (p) => (p.runtime_balance_tier || 0) >= 4 && p.weapon_id !== 'fists' && p.weapon_id !== 'none';
// Liefert Absicht: 'flee' | 'engage' | 'idle' | 'routine:<name>'
/** Wer vom Spieler fast totgeschlagen wurde, verliert den Mut (D-226). Elite ab Kampfstufe 7, Untote, Tiere und Maschinen kennen das nicht */
export const verzagt = (p, hp, hpMax) => hp > 0 && hp < hpMax * 0.35 && (p.runtime_balance_tier || 1) < 7 && !['fauna', 'flora', 'construct', 'undead'].includes(p.body_kind);
export function decide(profile, ctx) {
  const scheu = ['civilian', 'merchant', 'worker'].includes(profile.ai_role) && !wehrhaft(profile);
  if (ctx.angst && ctx.playerVisible) return ctx.playerDist <= 18 ? 'flee' : 'watch';
  if (ctx.threat && ctx.threatVisible) {
    if (scheu) return ctx.threatDist <= 15 ? 'flee' : 'watch';
    if (profile.body_kind === 'animal') return ctx.threatDist <= 12 ? 'flee' : 'idle';
    return 'engage';
  }
  if (ctx.hostileToPlayer && ctx.playerVisible) return scheu ? 'flee' : 'engage';
  return 'routine:' + routineAt(ctx.hour ?? 12);
}

export function routineAt(h) {
  if (h < 6) return 'sleep';
  if (h < 8) return 'prepare';
  if (h < 12) return 'work';
  if (h < 13) return 'rest';
  if (h < 18) return 'work';
  if (h < 22) return 'social';
  return 'rest';
}
