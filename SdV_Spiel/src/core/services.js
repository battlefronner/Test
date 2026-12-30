// Dienste und Alltag: Kredit, Reparatur, Rezeptfamilien, Taverne, Taschendiebstahl, Verkleidung, Reittier, Spionage (07, 08, 09).
import { addEvent, learn, DAY, hourOf } from './world.js';
import { rand, randInt } from './rng.js';
import { missionRisk } from './rules.js';
import { shortestPath } from './data.js';
import { commitCrime } from './politics.js';
import { repairCost } from './craft.js';

// ------------------------------------------------------------ Kredit der Konklave: 500-10000, 1 %/Tag einfach, 10 Tage
export const openLoan = (W) => W.economy.loans.find((l) => !l.paid) || null;
export const loanDue = (W, l) => Math.round(l.principal * (1 + 0.01 * Math.max(1, Math.ceil((W.time - l.from) / DAY))));
export function takeLoan(D, W, amount) {
  if (openLoan(W)) return { ok: false, why: 'Es läuft bereits ein Vertrag' };
  if (amount < 500 || amount > 10000) return { ok: false, why: 'Nur 500 bis 10 000 Kupfer' };
  if ((W.player.rep[14] || 0) < 0 || W.factions[14].treasury < amount) return { ok: false, why: 'Die Konklave lehnt ab' };
  W.factions[14].treasury -= amount; W.player.cash += amount;
  W.economy.loans.push({ id: 'loan:' + W.time, principal: amount, from: W.time, due: W.time + 10 * DAY, stage: 0, paid: false }); return { ok: true };
}
export function repayLoan(D, W) {
  const l = openLoan(W); if (!l) return { ok: false, why: 'Kein Vertrag offen' };
  const s = loanDue(W, l); if (W.player.cash < s) return { ok: false, why: 'Es fehlen ' + (s - W.player.cash) + ' Kupfer' };
  W.player.cash -= s; W.factions[14].treasury += s; l.paid = true;
  for (const c of W.crimes) if (c.loan === l.id) c.settled = true;
  return { ok: true, sum: s };
}
export function loanDay(D, W) {
  const l = openLoan(W); if (!l || W.time < l.due) return;
  const late = (W.time - l.due) / DAY;
  if (late >= 1 && l.stage === 0) { l.stage = 1; learn(W, l.id + ':mahnung', { source: 'Konklaven-Kurier', text: 'Mahnung der Konklave: ' + loanDue(W, l) + ' Kupfer sind fällig.' }); }
  if (late >= 3 && l.stage === 1) { l.stage = 2; const c = commitCrime(D, W, { type: 'breach', location: 'conclave', witnesses: ['vertrag'] }); c.loan = l.id; learn(W, l.id + ':vollstreckung', { source: 'Konklaven-Kurier', text: 'Die Konklave hat wegen Vertragsbruchs die Vollstreckung eingeleitet.' }); }
}

// ------------------------------------------------------------ Haltbarkeit und Reparatur (Spieler)
export const durabilityOf = (W, id) => (W.player.dur || {})[id] ?? 100;
export function setDurability(W, id, v) { if (!id || id === 'fists' || id === 'none') return; (W.player.dur = W.player.dur || {})[id] = Math.max(0, Math.min(100, Math.round(v))); }
export const damagedGear = (D, W) => Object.entries(W.player.dur || {}).filter(([k, v]) => v < 100 && ((W.player.inventory[k] || 0) > 0 || W.player.weapon === k)).map(([id, dur]) => ({ id, dur, cost: repairCost(D, id, dur) }));
export function repairItem(D, W, id) { const g = damagedGear(D, W).find((x) => x.id === id); if (!g) return { ok: false, why: 'Nichts zu reparieren' }; if (W.player.cash < g.cost) return { ok: false, why: 'Zu wenig Kupfer' }; W.player.cash -= g.cost; setDurability(W, id, 100); return { ok: true, cost: g.cost }; }

// ------------------------------------------------------------ Rezeptfamilien (07): Eisen/0,7 kg, Holz/2 kg, Stoff/1 kg, Kohle max(1, Eisen/2)
const METAL = { knife: 0.7, club: 0.1, sword: 0.9, sabre: 0.9, rapier: 0.9, axe: 0.5, spear: 0.3, pike: 0.25, halberd: 0.5, glaive: 0.5, greatsword: 0.9, flamberge: 0.9, hammer: 0.7, bow: 0, crossbow: 0.3, arquebus: 0.6, musket: 0.6, sling: 0, staff: 0 };
export function addRecipeFamilies(D) {
  const skill = (p) => Math.min(90, 15 + Math.floor(p / 10)), add = (it, inputs) => { const id = 'fam_' + it.id; if (D.recipeById.has(id) || D.recipeById.has(it.id)) return;
    for (const k of Object.keys(inputs)) if (inputs[k] < 1) delete inputs[k];
    const r = { id, output: it.id, quantity: 1, inputs, station: 'smith', skill: skill(it.price_copper), seconds: Math.round(30 + it.mass_kg * 15), family: true }; D.recipeById.set(id, r); D.raw.items.recipes.push(r); };
  const mix = (kg, m, w, c, l) => { const iron = Math.round(kg * m / 0.7); return { iron, wood: Math.round(kg * w / 2), cloth: Math.round(kg * c), leather: Math.round(kg * l), coal: iron ? Math.max(1, Math.floor(iron / 2)) : 0 }; };
  for (const w of D.weaponById.values()) if (w.id in METAL) { const m = METAL[w.id], x = mix(w.mass_kg, m, 1 - m, 0, 0); if (w.id === 'sling') x.leather = 1; else if (m < 1 && w.mass_kg >= 1) x.wood = Math.max(1, x.wood); if (m && !x.iron) { x.iron = 1; x.coal = 1; } add(w, x); }
  for (const a of D.armorById.values()) { if (a.id === 'cloth') add(a, mix(1, 0, 0, 1, 0)); if (a.id === 'light') add(a, mix(a.mass_kg, 0, 0, 0.3, 0.7)); if (['medium', 'heavy', 'elite'].includes(a.id)) add(a, mix(a.mass_kg, 0.75, 0, 0.1, 0.15)); }
  for (const s of D.shieldById.values()) if (['buckler', 'shield', 'tower'].includes(s.id)) add(s, mix(s.mass_kg, 0.3, 0.7, 0, 0));
}

// ------------------------------------------------------------ Taverne (18-23 Uhr): Essen, Trinken, Geruechte (Zuverlaessigkeit 0,4)
export const tavernOpen = (D, W, loc) => ['merc_hq', 'market', 'durnach'].includes(loc) && hourOf(W.time) >= 18 && hourOf(W.time) < 23;
export function hearRumor(D, W) {
  if (W.player.cash < 2) return { ok: false, text: 'Ohne eine Runde erzählt hier niemand etwas (2 Kupfer).' };
  W.player.cash -= 2;
  const m = W.messages.find((x) => !x.delivered && !W.knowledge[x.fact] && x.arrival - 86400 < W.time);
  if (!m) return { ok: true, text: '„Nichts Neues. Und das ist heutzutage eine gute Nachricht.“' };
  learn(W, m.fact, { source: 'Tavernengerücht', text: m.text, confidence: 0.4, location: W.player.location });
  return { ok: true, text: '„Hab gehört … ' + m.text + ' Ob’s stimmt, weiß ich nicht.“' };
}

// ------------------------------------------------------------ Taschendiebstahl
export function pickpocket(D, W, id, detected) {
  const e = W.entities[id]; if (!e || !e.alive) return { ok: false, why: 'Nicht möglich' };
  if (e.pickedAt && W.time - e.pickedAt < DAY) return { ok: false, why: 'Hier ist heute nichts mehr zu holen' };
  e.pickedAt = W.time;
  if (rand(W, 'steal') > Math.max(0.05, Math.min(0.95, 0.35 + W.player.skills.stealth / 160 - detected / 200))) return { ok: false, caught: true, why: 'Ertappt!' };
  const c = Math.min(e.cash || 0, 3 + randInt(W, 'steal', 0, 12)); e.cash = (e.cash || 0) - c; W.player.cash += c;
  return { ok: true, copper: c };
}

/** Truhe in einem Buergerhaus: Ersparnis einer wirklich vorhandenen Person der Umgebung; Geld entsteht nicht neu */
export function hausTruhe(D, W, id, ort) {
  const k = 'truhe:' + id; if (W.flags[k] && W.time - W.flags[k] < 7 * DAY) return { ok: false, why: 'Hier hast du kürzlich schon gesucht' };
  W.flags[k] = W.time; const nah = (l) => { const q = D.locationById.get(l); return q ? Math.hypot(q.x_m - ort.x, q.y_m - ort.y) : 1e9; };
  const eigen = Object.values(W.entities).filter((e) => e.haus === id && e.alive && e.cash > 0); /* zuerst das Geld der Bewohner */
  const c = eigen.length ? eigen.map((e) => [0, e]) : Object.values(W.entities).filter((e) => e.alive && (e.cash || 0) > 0 && (D.profileById.get(e.profile) || {}).ai_role === 'civilian').map((e) => [nah(e.location), e]).sort((a, b) => a[0] - b[0] || (a[1].id < b[1].id ? -1 : 1)).slice(0, 12);
  if (!c.length) return { ok: true, copper: 0 }; const e = c[randInt(W, 'steal', 0, c.length - 1)][1], n = Math.min(e.cash, 4 + randInt(W, 'steal', 0, 14)); e.cash -= n; W.player.cash += n; return { ok: true, copper: n };
}

// ------------------------------------------------------------ Verkleidung: gewoehnliche Kleidung einer bestehenden Fraktion
export function wearDisguise(W, f) { if (f && !((W.player.outfits || {})[f] > 0)) return false; W.player.disguise = f || null; return true; }

// ------------------------------------------------------------ Reittier (Pferd als technische Setzung laut ecology.transport_animal_note)
export const MOUNT_PRICE = 20;
export function rentMount(W) { if (W.player.cash < MOUNT_PRICE) return { ok: false, why: 'Zu wenig Kupfer' }; W.player.cash -= MOUNT_PRICE; W.player.mount = { until: Math.max(W.time, (W.player.mount || {}).until || 0) + DAY }; return { ok: true }; }
export const hasMount = (W) => !!(W.player.mount && W.player.mount.until > W.time);

// ------------------------------------------------------------ Spionage: Gefolge beobachtet bekannten Ort (6-24 h)
export function sendAgent(D, W, id, loc) {
  const e = W.entities[id], P = W.player; W.missions = W.missions || [];
  if (!e || !e.alive || !e.retainer) return { ok: false, why: 'Nur eigenes Gefolge' };
  if (!W.knownLocations[loc] || loc === P.location) return { ok: false, why: 'Ort nicht geeignet' };
  const p = D.locationById.get(P.location) && shortestPath(D, P.location, loc); if (!p) return { ok: false, why: 'Kein Weg' };
  const hours = Math.max(6, Math.min(24, Math.round(6 + p.length / 400)));
  e.following = false; e.status = 'inactive'; P.retinue = P.retinue.filter((x) => x !== id);
  W.missions.push({ id: 'mis:' + W.time + ':' + id, agent: id, loc, ends: W.time + hours * 3600, risk: missionRisk(W.locations[loc].safety, e.skill || 5, P.rep[W.locations[loc].controller] || 0) });
  return { ok: true, hours };
}
export function missionTick(D, W, garrison) {
  for (const m of [...(W.missions || [])]) {
    if (m.ends > W.time) continue;
    W.missions = W.missions.filter((x) => x !== m);
    const e = W.entities[m.agent], L = W.locations[m.loc], n = D.locationById.get(m.loc).name, r = rand(W, 'spy'); if (!e) continue;
    const back = () => { e.status = 'active'; e.following = true; e.pos = { x: W.player.pos.x + 2, y: W.player.pos.y + 2 }; W.player.retinue = [...(W.player.retinue || []), e.id]; };
    const fac = (D.factionById.get(L.controller) || {}).name || 'niemandem';
    if (r > m.risk) { back(); e.successes++; learn(W, 'spy:' + m.id, { source: 'Agent: ' + e.role, text: `${n}: kontrolliert von ${fac}, Besatzung etwa ${garrison(D, W, m.loc, L.controller)}, Sicherheit ${L.safety}, Zustand ${L.condition}.`, confidence: 0.6 + 0.4 * (1 - m.risk), location: m.loc }); }
    else if (r > m.risk * 0.5) { back(); learn(W, 'spy:' + m.id, { source: 'Agent: ' + e.role, text: `${n}: kontrolliert von ${fac}. Mehr war nicht zu erkennen.`, confidence: 0.4, location: m.loc }); }
    else { e.status = 'captured'; e.capturedAt = W.time; e.heldAt = m.loc; e.retainer = null; e.failures++; learn(W, 'spy:' + m.id, { source: 'Ausbleibende Nachricht', text: `${e.role} ist von ${n} nicht zurückgekehrt.`, confidence: 0.4, location: m.loc }); }
    addEvent(W, { type: 'mission_end', key: m.id });
  }
}
