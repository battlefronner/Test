// Persoenliche Beziehungen und Rivalen (06 "Career, memories, relationships"). Kein Teleport, 48 h Kontaktpause.
import { addEvent, learn, DAY } from './world.js';
import { shortestPath } from './data.js';
const cl = (x, a, b) => Math.max(a, Math.min(b, x));
export function remember(W, id, { rel = 0, loyalty = 0, fame = 0, fear = 0, what, consequential = true, betrayal = false }) {
  const e = W.entities[id]; if (!e) return null;
  e.rel = cl((e.rel || 0) + rel, -100, 100); e.loyalty = cl((e.loyalty || 0) + loyalty, 0, 100);
  e.fame = cl((e.fame || 0) + fame, 0, 100); e.fear = cl((e.fear || 0) + fear, 0, 100);
  if (consequential) e.consequential = (e.consequential || 0) + 1;
  e.history.push({ time: W.time, what }); if (e.history.length > 256) e.history.shift();
  e.met = true;
  const was = e.rival;
  if (e.alive && !e.unique && (betrayal || (e.rel <= -40 && e.consequential >= 2))) {
    e.rival = true; e.named = true;
    if (!was) { e.nextContact = W.time + 2 * DAY; learn(W, 'rival:' + id, { source: 'eigene Erfahrung', text: e.role + ' hat dir den Vorfall nicht verziehen und gilt als Rivale.', location: e.location }); }
  }
  return e;
}
export const rivals = (W) => Object.values(W.entities).filter((e) => e.rival && e.alive);
// Taeglich: Rivalen reisen hoechstens zwei Wegstuecke Richtung letztem bekannten Aufenthaltsort des Spielers.
export function rivalDay(D, W) {
  const loc = W.player.location;
  for (const e of rivals(W)) {
    if (e.status === 'captured' || e.battle || (e.nextContact || 0) > W.time || !loc || !D.locationById.get(loc)) continue;
    if (e.location !== loc) {
      if (!e.location) continue; const p = D.locationById.get(e.location) && shortestPath(D, e.location, loc);
      if (!p) continue;
      let at = e.location;
      for (const x of p.edges.slice(0, 2)) at = x.a === at ? x.b : x.a;
      const L = D.locationById.get(at); e.location = at; e.pos = { x: L.x_m + 14, y: L.y_m - 22 };
    }
    if (e.location === loc) {
      e.status = 'active'; e.hp = D.profileById.get(e.profile).hp; e.hostile = true; e.nextContact = W.time + 2 * DAY; e.hunting = true;
      addEvent(W, { type: 'rival_arrived', entity: e.id, role: e.role, location: loc, key: 'rival:' + e.id + ':' + W.time });
    }
  }
}
// Umgang mit Besiegten: spare | rob | arrest | kill (Toetung verbucht der Aufrufer)
export function resolveDowned(D, W, id, how) {
  const e = W.entities[id], P = W.player; if (!e || !e.alive) return { ok: false };
  const up = () => { e.status = 'active'; e.hp = Math.round(D.profileById.get(e.profile).hp * 0.35); e.hostile = false; e.hunting = false; };
  if (how === 'spare') { up(); remember(W, id, { rel: 8, fear: 10, what: 'vom Spieler verschont' }); return { ok: true, text: e.role + ' wird das nicht vergessen.' }; }
  if (how === 'rob') {
    const c = e.cash || 0; P.cash += c; e.cash = 0; up();
    const got = [c + ' Kupfer']; if (e.weapon && !['fists', 'claws', 'golem_fist'].includes(e.weapon)) { P.inventory[e.weapon] = (P.inventory[e.weapon] || 0) + 1; got.push(D.itemName(e.weapon)); e.weapon = 'fists'; }
    remember(W, id, { rel: -30, fear: 15, what: 'vom Spieler ausgeraubt' }); return { ok: true, text: 'Genommen: ' + got.join(', ') };
  }
  if (how === 'arrest') { e.status = 'captured'; e.capturedAt = W.time; e.heldAt = e.location || W.player.location; remember(W, id, { rel: -15, what: 'vom Spieler festgenommen', betrayal: true }); return { ok: true, text: e.role + ' wird den Wachen übergeben.' }; }
  if (how === 'left') { up(); remember(W, id, { rel: -25, what: 'vom Spieler niedergestreckt' }); return { ok: true }; }
  return { ok: false };
}
export function captivesDay(D, W) { for (const e of Object.values(W.entities)) if (e.status === 'captured' && e.capturedAt !== undefined && W.time - e.capturedAt > 5 * DAY) { e.status = 'active'; e.hp = D.profileById.get(e.profile).hp; e.capturedAt = undefined; e.heldAt = undefined; e.hostile = false; } }
