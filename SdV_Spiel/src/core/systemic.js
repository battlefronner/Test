// Systemische Auftraege (05 "Erzaehlgestaltung", 07 "Spielerberufe"): aus vorhandenen Rollen und Orten erzeugt,
// provenance 'systemic'. Grenzen: 12 aktiv, 1 Angebot je NPC je 24 h, 3 gleichartige je Region.
import { addEvent, changeRep, grantXp, learn, DAY } from './world.js';
import { rand, randInt } from './rng.js';
import { shortestPath } from './data.js';

export const KINDS = { delivery: 'Lieferung', escort: 'Eskorte', security: 'Sicherung', observe: 'Beobachtung', bounty: 'Untotenjagd', duel: 'Übungsduell',
  trade: 'Handel', repair: 'Reparatur', evidence: 'Suche nach Beleg', prisoner: 'Gefangenenhilfe', teach: 'Lehre' };
const COMBAT = ['onehand', 'twohand', 'polearm', 'ranged', 'shield', 'magic'], best = (W) => Math.max(...COMBAT.map((k) => W.player.skills[k] || 0));
const STUFE_LEHRE = 40, TEILE = 2;
export const heldBy = (W, faction) => Object.values(W.entities).filter((x) => x.alive && x.status === 'captured' && x.capturedAt !== undefined && x.faction === faction && x.heldAt).sort((a, b) => a.id.localeCompare(b.id));
const GOODS = ['food', 'wood', 'cloth', 'iron', 'herbs', 'bandage'];
const name = (D, id) => (D.locationById.get(id) || {}).name || id;
const S = (W) => (W.systemic = W.systemic || { seq: 0, list: [], lastOffer: {} });
export const activeSystemic = (W) => S(W).list.filter((o) => ['active', 'ready'].includes(o.status));

export function offerSystemic(D, W, npc, loc) {
  const s = S(W), e = W.entities[npc.entityId];
  if (!e || !loc || !D.locationById.get(loc) || npc.faction === 19) return null;
  const open = s.list.find((o) => o.status === 'offered' && o.giver === e.id && o.offerUntil > W.time);
  if (open) return open;
  if ((s.lastOffer[e.id] ?? -1e9) + DAY > W.time || activeSystemic(W).length >= 12) return null;
  s.lastOffer[e.id] = W.time;
  if (rand(W, 'sys') > 0.55) return null; // nicht jede Person hat Arbeit
  const region = D.locationById.get(loc).region, P = D.profileById.get(e.profile) || {};
  const near = D.locations.filter((l) => l.id !== loc && !['interior', 'entrance', 'road'].includes(l.type) && l.id !== 'crypt')
    .map((l) => ({ l, p: shortestPath(D, loc, l.id) })).filter((x) => x.p && x.p.length <= 3500).sort((a, b) => a.p.length - b.p.length || a.l.id.localeCompare(b.l.id));
  let kinds = ['delivery', 'escort', 'security', 'observe', 'trade', 'repair', 'evidence'];
  const held = heldBy(W, e.faction).find((x) => D.locationById.has(x.heldAt) && x.id !== e.id && !s.list.some((o) => o.captive === x.id && ['offered', 'active'].includes(o.status)));
  if (held) kinds.push('prisoner');
  if (best(W) >= STUFE_LEHRE && e.weapon && e.weapon !== 'fists') kinds.push('teach');
  if (W.flags.active_plague) kinds.push('bounty');
  if (!['civilian', 'merchant', 'worker'].includes(P.ai_role)) kinds.push('duel');
  kinds = kinds.filter((k) => s.list.filter((o) => ['active', 'ready', 'offered'].includes(o.status) && o.kind === k && o.region === region).length < 3);
  if (!kinds.length || !near.length) return null;
  const kind = kinds[randInt(W, 'sys', 0, kinds.length - 1)];
  let dest = near[randInt(W, 'sys', 0, Math.min(5, near.length - 1))];
  if (kind === 'prisoner') { const p = shortestPath(D, loc, held.heldAt); dest = { l: D.locationById.get(held.heldAt), p: p || { length: 0, edges: [] } }; }
  if (['security', 'duel', 'repair', 'teach'].includes(kind)) dest = { l: D.locationById.get(loc), p: { length: 0, edges: [] } };
  if (kind === 'bounty') { const r = near.filter((x) => ['ruin', 'wild'].includes(x.l.type) || x.l.id === 'ruin_gate'); if (!r.length) return null; dest = r[0]; }
  const risk = dest.p.edges.length ? 1 - dest.p.edges.reduce((m, x) => Math.min(m, W.edges[x.id].safety), 100) / 100 : (kind === 'duel' ? 0.2 : 0.3);
  const w = Math.min(1, dest.p.length / 3500 * 0.6 + risk * 0.5 + (kind === 'bounty' ? 0.3 : 0));
  const item = GOODS[randInt(W, 'sys', 0, GOODS.length - 1)], count = kind === 'bounty' ? 2 + randInt(W, 'sys', 0, 2) : kind === 'trade' ? 3 + randInt(W, 'sys', 0, 3) : kind === 'repair' ? TEILE : 1;
  const D2 = name(D, dest.l.id), copper = Math.round(20 + 80 * w), xp = Math.round(50 + 130 * w);
  const text = {
    delivery: `Bei ${D2} fehlt ${D.itemName(item)}. Hilf uns, die Kiste sicher hinzubringen.`,
    escort: `Jemand muss sicher nach ${D2}. Hilf uns, dort anzukommen.`,
    security: `Hier fehlt eine Wache. Hilf uns, den Platz eine Weile zu sichern.`,
    observe: `Bei ${D2} fehlt uns ein klares Bild der Lage. Hilf uns, sie unbemerkt zu beobachten.`,
    bounty: `Bei ${D2} streifen Untote umher. Hilf uns, ${count} davon auszuschalten.`,
    duel: 'Hier fehlt ein Übungspartner. Hilf uns bei einem Duell, das nicht tödlich endet.',
    trade: `Bei ${D2} fehlt ${D.itemName(item)}. Hilf uns, ${count} Stück davon aus eigenem Bestand dorthin zu verkaufen; die Ware wird dort zusätzlich zum Marktwert bezahlt.`,
    repair: `Hier fehlen ${count} ${D.itemName('parts')}. Hilf uns, den Schaden am Platz zu beheben, und bring sie mit.`,
    evidence: `Bei ${D2} fehlt uns ein Beleg für das, was dort geschieht. Hilf uns, ihn zu finden und herzubringen.`,
    prisoner: held ? `Bei ${D2} fehlt uns ${held.role}, dort in Gewahrsam. Hilf uns, die Auslösung zu überbringen.` : '',
    teach: 'Hier fehlt ein erfahrener Lehrer. Hilf uns bei einer Übungsstunde.',
  }[kind] + ` Lohn: ${copper} Kupfer.`;
  const o = { id: 'sys:' + (++s.seq), provenance: 'systemic', kind, title: KINDS[kind] + (dest.l.id === loc ? '' : ' nach ' + D2), giver: e.id, giverRole: e.role, faction: e.faction, origin: loc, dest: dest.l.id, region,
    item, count, progress: 0, copper, xp, edges: dest.p.edges.map((x) => x.id), status: 'offered', captive: kind === 'prisoner' ? held.id : undefined, text, offerUntil: W.time + DAY, due: 0 };
  s.list.push(o);
  if (s.list.length > 80) s.list = s.list.filter((x) => !['done', 'failed', 'offered'].includes(x.status) || x.offerUntil > W.time - 7 * DAY).slice(-80);
  return o;
}
export function acceptSystemic(D, W, id) {
  const o = S(W).list.find((x) => x.id === id);
  if (!o || o.status !== 'offered') return { ok: false, why: 'Nicht mehr verfügbar' };
  if (activeSystemic(W).length >= 12) return { ok: false, why: 'Zu viele laufende Aufträge (12)' };
  if (o.kind === 'escort' && W.player.escort) return { ok: false, why: 'Du geleitest bereits jemanden' };
  o.status = 'active'; o.due = W.time + 3 * DAY;
  if (o.kind === 'prisoner' && (W.entities[o.captive] || {}).status !== 'captured') { o.status = 'failed'; return { ok: false, why: 'Hat sich erledigt: ' + ((W.entities[o.captive] || {}).role || 'Die Person') + ' ist nicht mehr in Gewahrsam' }; }
  if (o.kind === 'delivery' || o.kind === 'prisoner') W.player.questItems[o.id] = 1;
  W.knownLocations[o.dest] = true;
  if (o.kind === 'escort') { W.player.escort = { sys: o.id, entity: o.giver, destination: o.dest }; W.entities[o.giver].following = true; }
  return { ok: true, order: o };
}
function safety(W, ids, n) { for (const k of ids) W.edges[k].safety = Math.min(100, W.edges[k].safety + n); }
export function finishSystemic(D, W, o) {
  if (o.status !== 'active' && o.status !== 'ready') return null;
  o.status = 'done'; delete W.player.questItems[o.id];
  W.player.cash += o.copper; grantXp(W, D, o.xp); changeRep(W, o.faction, 3);
  // 05 (Q08): Eskorte +15, zugestellte Hilfsfracht +10, zugesicherte Patrouille +10
  if (o.kind === 'escort') safety(W, o.edges, 15);
  if (o.kind === 'delivery') safety(W, o.edges, 10);
  if (o.kind === 'security') safety(W, D.edges.filter((e) => e.a === o.dest || e.b === o.dest).map((e) => e.id), 10);
  if (o.kind === 'repair') W.locations[o.dest].condition = Math.min(100, W.locations[o.dest].condition + 5);
  if (o.kind === 'bounty') W.locations[o.dest].safety = Math.min(100, W.locations[o.dest].safety + 5);
  const ob = W.player.obligation; if (ob && ob.faction === o.faction) { ob.rest = (ob.rest ?? 2) - 1; if (ob.rest <= 0) { W.player.obligation = null; changeRep(W, o.faction, 5); } } // Arbeitsauflage abgearbeitet
  const g = W.entities[o.giver]; if (g) { g.rel = Math.min(100, (g.rel || 0) + 5); g.consequential = (g.consequential || 0) + 1; }
  if (o.kind === 'delivery') { const L = W.locations[o.dest]; L.stocks[o.item] = (L.stocks[o.item] || 0) + 10; W.economy.ledger.produced += 10; }
  addEvent(W, { type: 'systemic_done', order: o.id, key: 'sysdone:' + o.id });
  return `${o.title} ist erledigt. Hier ist der vereinbarte Lohn.`;
}
export function failSystemic(D, W, o, why) {
  o.status = 'failed'; delete W.player.questItems[o.id];
  if (W.player.escort && W.player.escort.sys === o.id) { const e = W.entities[o.giver]; if (e) e.following = false; W.player.escort = null; }
  learn(W, 'sysfail:' + o.id, { source: 'Auftrag', text: `Die Lage hat sich geändert: ${o.title}. ${why}` });
  return `Die Lage hat sich geändert. ${why}`;
}
// ev: { type: enter|tick|kill|duel, location, seconds, detected, undead, won }. Liefert Meldungen.
export function systemicEvent(D, W, ev) {
  const out = [];
  for (const o of activeSystemic(W)) {
    if (o.status !== 'active') continue;
    const here = ev.location === o.dest;
    if (o.kind === 'delivery' && ev.type === 'enter' && here) out.push(finishSystemic(D, W, o));
    if (o.kind === 'escort' && ev.type === 'enter' && here) {
      const e = W.entities[o.giver]; W.player.escort = null;
      if (e && e.alive && e.status !== 'downed') { e.following = false; e.location = o.dest; e.home = o.dest; out.push(finishSystemic(D, W, o)); } else out.push(failSystemic(D, W, o, 'Die Begleitung hat es nicht geschafft.'));
    }
    const inv = W.player.inventory, nimm = (k, n) => { inv[k] -= n; if (inv[k] <= 0) delete inv[k]; };
    if (o.kind === 'trade' && ev.type === 'enter' && here) {
      if ((inv[o.item] || 0) < o.count) { if (!o.hint) { o.hint = 1; out.push(`${o.title}: Dir fehlen noch ${o.count - (inv[o.item] || 0)} × ${D.itemName(o.item)}.`); } }
      else { nimm(o.item, o.count); const L = W.locations[o.dest]; L.stocks[o.item] = (L.stocks[o.item] || 0) + o.count; W.player.cash += o.count * D.itemPrice(o.item); out.push(finishSystemic(D, W, o)); }
    }
    if (o.kind === 'prisoner' && ev.type === 'enter' && here) {
      const c = W.entities[o.captive];
      if (c && c.alive && c.status === 'captured') { release(D, c); c.rel = Math.min(100, (c.rel || 0) + 20); out.push(finishSystemic(D, W, o), `${c.role} ist frei.`); } else out.push(failSystemic(D, W, o, 'Die Person ist nicht mehr in Gewahrsam.'));
    }
    if (ev.type === 'tick' && here && o.kind === 'repair') {
      if (!o.paid && (inv.parts || 0) >= o.count) { nimm('parts', o.count); o.paid = true; out.push(`${o.title}: Material verbaut, die Arbeit beginnt.`); }
      if (o.paid) { o.progress += ev.seconds; if (o.progress >= 30) out.push(finishSystemic(D, W, o)); }
    }
    if (ev.type === 'tick' && here && o.kind === 'evidence') { o.progress += ev.seconds; if (o.progress >= 25) { o.status = 'ready'; W.player.questItems[o.id] = 1; out.push(`${o.title}: Beleg gefunden. Bring ihn zu ${o.giverRole} (${name(D, o.origin)}).`); } }
    if (ev.type === 'tick' && here && o.kind === 'teach') { const g = W.entities[o.giver]; if (g && g.alive && Math.hypot(g.pos.x - W.player.pos.x, g.pos.y - W.player.pos.y) < 8) { o.progress += ev.seconds; if (o.progress >= 40) out.push(finishSystemic(D, W, o)); } }
    if (ev.type === 'tick' && here && o.kind === 'security') { o.progress += ev.seconds; if (o.progress >= 60) out.push(finishSystemic(D, W, o)); }
    if (ev.type === 'tick' && here && o.kind === 'observe') { o.progress = ev.detected ? 0 : o.progress + ev.seconds; if (o.progress >= 15) { o.status = 'ready'; out.push(`${o.title}: Du hast genug gesehen. Berichte ${o.giverRole} (${name(D, o.origin)}).`); } }
    if (ev.type === 'kill' && ev.undead && o.kind === 'bounty' && here) { o.progress++; if (o.progress >= o.count) { o.status = 'ready'; out.push(`${o.title}: Ziel erreicht. Berichte ${o.giverRole} (${name(D, o.origin)}).`); } }
    if (ev.type === 'duel' && o.kind === 'duel' && ev.entity === o.giver) out.push(finishSystemic(D, W, o));
  }
  return out.filter(Boolean);
}
export function release(D, e) { e.status = 'active'; e.hp = D.profileById.get(e.profile).hp; e.capturedAt = undefined; e.heldAt = undefined; e.hostile = false; }
export function systemicDay(D, W) {
  const ob = W.player.obligation; if (ob && W.time > ob.due) { W.player.obligation = null; changeRep(W, ob.faction, -10); }
  for (const o of activeSystemic(W)) {
    const e = W.entities[o.giver];
    if (W.time > o.due) failSystemic(D, W, o, 'Die Frist ist verstrichen.');
    else if (o.kind === 'bounty' && !W.flags.active_plague && o.status === 'active') failSystemic(D, W, o, 'Die Plage ist beendet.');
    else if (o.kind === 'escort' && (!e || !e.alive)) failSystemic(D, W, o, 'Die Begleitung hat es nicht geschafft.');
  }
}
// Abgabe bei Auftraggeber oder, falls tot, bei jemandem derselben Fraktion am Ursprungsort
export const reportable = (W, npc, loc) => activeSystemic(W).filter((o) => o.status === 'ready' && (o.giver === npc.entityId || (loc === o.origin && npc.faction === o.faction && !(W.entities[o.giver] || {}).alive)));
export function systemicTarget(D, W, o) {
  const id = o.status === 'ready' ? o.origin : o.dest, l = D.locationById.get(id), e = W.entities[o.giver];
  return o.status === 'ready' && e && e.alive ? { x: e.pos.x, y: e.pos.y } : { x: l.x_m, y: l.y_m };
}
export function systemicObjective(D, W, o) {
  if (o.status === 'ready') return 'Berichte ' + o.giverRole + ' in: ' + name(D, o.origin);
  return { delivery: 'Bringe die Kiste nach: ', escort: 'Geleite sicher nach: ', security: 'Sichere den Platz (' + Math.floor(o.progress) + '/60 s): ', observe: 'Beobachte unbemerkt (' + Math.floor(o.progress) + '/15 s): ', bounty: 'Schalte Untote aus (' + o.progress + '/' + o.count + '): ', duel: 'Duell mit ' + o.giverRole + ': ',
    trade: 'Verkaufe ' + o.count + ' × ' + D.itemName(o.item) + ' (' + (W.player.inventory[o.item] || 0) + ' dabei) in: ', repair: o.paid ? 'Reparatur (' + Math.floor(o.progress) + '/30 s): ' : 'Bringe ' + o.count + ' × ' + D.itemName('parts') + ' nach: ',
    evidence: 'Suche den Beleg (' + Math.floor(o.progress) + '/25 s): ', prisoner: 'Überbringe die Auslösung nach: ', teach: 'Übe mit ' + o.giverRole + ' (' + Math.floor(o.progress) + '/40 s): ' }[o.kind] + name(D, o.dest);
}
