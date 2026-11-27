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

// Liefert Absicht: 'flee' | 'engage' | 'idle' | 'routine:<name>'
export function decide(profile, ctx) {
  const role = profile.ai_role;
  if (ctx.threat && ctx.threatVisible) {
    if (['civilian', 'merchant', 'worker'].includes(role)) return ctx.threatDist <= 15 ? 'flee' : 'watch';
    if (profile.body_kind === 'animal') return ctx.threatDist <= 12 ? 'flee' : 'idle';
    return 'engage';
  }
  if (ctx.hostileToPlayer && ctx.playerVisible) return ['civilian', 'merchant', 'worker'].includes(role) ? 'flee' : 'engage';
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
