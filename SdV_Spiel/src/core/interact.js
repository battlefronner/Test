// Spieler-Interaktion mit Quests, Dialogen, Fakten und Questobjekten (05_STORY, 09_WELTJOURNAL).
// Reiner Kern ohne Darstellung, damit alle 70 Auftraege headless pruefbar sind (Decision Log D-040).
import { ST, acceptQuest, questEvent, currentStep, CHOICES, refreshOffers, complete } from './quests.js';
import { learn, knows, ensureRole, makeEntity, addEvent, changeRep, DAY, hourOf } from './world.js';
import { advanceTime } from './sim.js';
import { trainingCost } from './rules.js';
import { offerSystemic, acceptSystemic, reportable, finishSystemic, systemicEvent } from './systemic.js';
import { openLoan, loanDue, takeLoan, repayLoan, damagedGear, tavernOpen, hearRumor, rentMount, MOUNT_PRICE } from './services.js';
import { bribe, supportCheck, makeSupport, activeOfferLocation, bounty, payFine, propertiesFor } from './politics.js';
import { recruit } from './military.js';
import { RANK_NAMES, stationOf, healerOffer, healerTreat } from './career.js';
import { eventToday } from './living.js';

// ------------------------------------------------------------ Rollenbedarf
// Rollen, die fuer angebotene/aktive Auftraege und Wissensquellen an Orten verfuegbar sein muessen.
// Aufloesung nach resolve_rule: bestehende Rolle am Ort, sonst voruebergehende Zuweisung aus vorhandenem Bestand;
// einzigartige Figuren werden nie dupliziert (ensureRole).
export function factQuests(D) {
  if (D._factQuests) return D._factQuests;
  const m = new Map();
  for (const q of D.quests) for (const s of q.steps) {
    for (const f of s.args.facts || []) (m.get(f) || m.set(f, []).get(f)).push(q.id);
    if (s.args.fact) (m.get(s.args.fact) || m.set(s.args.fact, []).get(s.args.fact)).push(q.id);
  }
  D._factQuests = m;
  return m;
}

export function questRoleNeeds(D, W) {
  const out = [];
  for (const q of D.quests) {
    const s = W.quests[q.id];
    if (s.status === ST.OFFERED) out.push([q.giver_role, hqOr(D, W, q)]);
    const step = currentStep(D, W, q.id);
    if (s.status === ST.READY) out.push([q.giver_role, hqOr(D, W, q)]);
    if (step && ['training_complete', 'escort_complete', 'choice_resolved'].includes(step.event)) out.push([q.giver_role, step.args.origin || step.args.location || hqOr(D, W, q)]);
    if (step && step.event === 'dialogue_complete') {
      const loc = step.args.location || hqOr(D, W, q);
      if (step.args.role) out.push([step.args.role, loc]);
      else if (step.args.role_any) out.push([step.args.role_any[0], loc]);
    }
  }
  for (const f of D.raw.dialogue_facts.facts) {
    const qs = factQuests(D).get(f.id) || [];
    if (qs.some((qid) => W.quests[qid] && W.quests[qid].status === ST.ACTIVE)) out.push([f.role, f.location]);
  }
  return out;
}
function hqOr(D, W, q) { return activeOfferLocation(D, W, q); }

export function ensureQuestRoles(D, W) {
  let n = 0; const needs = questRoleNeeds(D, W);
  for (const [role, loc] of needs) {
    const before = Object.keys(W.entities).length;
    const r = ensureRole(D, W, role, loc);
    if (r && !r.alive) appointDeputy(D, W, role, loc);
    else if (r && r.location !== loc && !r.following && !r.battle && !['captured', 'downed'].includes(r.status) && W.player.location !== r.location && !needs.some(([x, l]) => x === role && l === r.location)) returnTo(D, r, loc);
    if (Object.keys(W.entities).length > before) n++;
  }
  return n;
}

// Einzigartige Figur, die anderswo steht (z. B. nach einem Geleit), kehrt an den Ort zurueck, an dem ein Auftrag sie braucht - nie vor den Augen des Spielers
function returnTo(D, e, loc) {
  const L = D.locationById.get(loc);
  e.location = e.home = loc; e.versetzt = true; e.pos = { x: L.x_m + 5, y: L.y_m - 9 };
}
// resolve_rule 'authorized replacement': ist eine einzigartige Figur tot, vertritt sie eine vorhandene Rolle ihrer Fraktion (kein Duplikat)
function appointDeputy(D, W, role, loc) {
  if (Object.values(W.entities).some((e) => e.actsFor === role && e.location === loc && e.alive)) return;
  const u = D.profileByRole.get(role), p = D.profiles.filter((x) => x.enabled !== false && x.faction_id === u.faction_id && x.unique_cap !== 1 && x.id !== u.id && x.body_kind !== 'animal' && x.body_kind !== 'construct')
    .sort((a, b) => (b.runtime_balance_tier || 0) - (a.runtime_balance_tier || 0) || a.id - b.id)[0] || D.profileByRole.get('Milizsoldat');
  const id = 'deputy:' + loc + ':' + u.id + ':' + Object.keys(W.entities).filter((k) => k.startsWith('deputy:')).length;
  W.entities[id] = Object.assign(makeEntity(D, W, id, p, loc, false), { mandatory: true, actsFor: role });
}
const speakAs = (W, npc) => { const e = W.entities[npc.entityId]; return e && e.actsFor ? { ...npc, role: e.actsFor } : npc; };
// 05: Totalverlust der Begleitung -> Suspended, Ersatz nach 6 Spielstunden
// Leihzauber einer Uebung: nur am Uebungsort, nur bis zum Abschluss, nie dauerhaft gelernt
export function loanedSpell(D, W) {
  for (const id in W.quests) { const s = W.quests[id]; if (s.status !== ST.ACTIVE || !s.data.loan) continue; const st = currentStep(D, W, id); if (st && st.args.loaned_spell && st.args.location === W.player.location) return st.args.spell; }
  return null;
}
export function escortTick(D, W) {
  const x = W.player.escort, e = x && W.entities[x.entity];
  if (x && x.quest && (!e || !e.alive)) { const s = W.quests[x.quest]; s.status = ST.SUSP; s.resumeAt = W.time + 6 * 3600; W.player.escort = null; learn(W, 'escortlost:' + x.quest + ':' + W.time, { source: 'Auftrag', text: D.questById.get(x.quest).title + ': Die Begleitung ist tot. In sechs Stunden steht Ersatz bereit.' }); }
  for (const [id, s] of Object.entries(W.quests)) if (s.status === ST.SUSP && s.resumeAt && s.resumeAt <= W.time) { s.status = ST.ACTIVE; delete s.resumeAt; learn(W, 'escortnew:' + id + ':' + W.time, { source: 'Auftrag', text: D.questById.get(id).title + ': Neue Begleitung wartet am Ausgangsort.' }); }
}

// ------------------------------------------------------------ Dialog
// npc: { role, faction, entityId }, ctx: { location }
export function dialogueOptions(D, W, npc, ctx) {
  npc = speakAs(W, npc);
  const opts = [];
  const loc = ctx.location;
  const fq = factQuests(D);
  // 1) Auftraege anbieten
  for (const q of D.quests) {
    const s = W.quests[q.id];
    if (s.status === ST.OFFERED && q.giver_role === npc.role && (loc === q.offer_location || loc === activeOfferLocation(D, W, q) || (q.faction_id && W.factions[q.faction_id] && W.factions[q.faction_id].hq === loc))) {
      opts.push({ kind: 'offer', quest: q.id, label: 'Auftrag: ' + q.title, text: q.offer_dialogue });
    }
  }
  // 1b) Fertige Auftraege beim Questgeber abgeben (Status Ready)
  for (const q of D.quests) {
    if (W.quests[q.id].status === ST.READY && q.giver_role === npc.role) opts.push({ kind: 'turnin', quest: q.id, label: 'Abgeben: ' + q.title });
  }
  for (const o of reportable(W, npc, loc)) opts.push({ kind: 'sysreport', order: o.id, label: 'Berichten: ' + o.title });
  const sys = offerSystemic(D, W, npc, loc);
  // 2) Aktive Schritte: Abgabedialoge und Entscheidungen
  for (const q of D.quests) {
    const step = currentStep(D, W, q.id);
    if (!step) continue;
    const a = step.args;
    if (step.event === 'dialogue_complete' && (a.role === npc.role || (a.role_any || []).includes(npc.role)) && (!a.location || a.location === loc)) {
      opts.push({ kind: 'report', quest: q.id, node: a.node, label: q.title + ': ' + step.objective });
    }
    if (step.event === 'choice_resolved' && choiceSpeaker(D, W, q, npc)) {
      const def = (q.choices || []).find((c) => c.id === a.choice);
      for (const o of def ? def.options : a.allowed.map((id) => ({ id, condition: '', effect: '' }))) {
        if (!a.allowed.includes(o.id)) continue;
        const h = CHOICES[a.choice];
        const ok = h ? h.can(D, W, o.id, W.quests[q.id]) : true;
        opts.push({ kind: 'choice', quest: q.id, choice: a.choice, option: o.id, label: q.title + ' – ' + choiceLabel(a.choice, o), disabled: !ok, reason: ok ? '' : conditionText(a.choice, o) });
      }
    }
    if (step.event === 'contact_count' && isFactionVoice(D, W, npc) && !(a.exclude || []).includes(npc.faction)) {
      const done = (W.quests[q.id].data.contacts || {})[npc.faction];
      if (!done) opts.push({ kind: 'contact', quest: q.id, label: q.title + ': Um Unterstützung bitten' });
    }
    if (step.event === 'training_complete' && a.location === loc && (npc.role === q.giver_role)) {
      if (!a.loaned_spell) opts.push({ kind: 'spar', quest: q.id, label: q.title + ': Übungskampf beginnen (nicht tödlich)' });
      else if (!W.quests[q.id].data.loan) opts.push({ kind: 'spellloan', quest: q.id, label: q.title + ': ' + D.spellById.get(a.spell).name + ' für die Übung leihen' });
    }
    if (step.event === 'escort_complete' && a.origin === loc && !W.player.escort && npc.role === q.giver_role) {
      opts.push({ kind: 'escort', quest: q.id, label: q.title + ': Geleit nach ' + locName(D, a.destination) + ' beginnen' });
    }
  }
  // Q01 Sonderfall: Bergungstrupp anfordern (Voraussetzung fuer "assist"; keine Questaufloesung)
  if (W.quests.Q01 && W.quests.Q01.status === ST.ACTIVE && (W.quests.Q01.data.crateInspected) && !W.flags.q01_recovery_requested && ['Milizsoldat', 'Miliz-Hauptmann'].includes(npc.role)) {
    opts.push({ kind: 'q01_recovery', label: 'Vor den Toren: Bergungstrupp zum Westhof anfordern' });
  }
  if (sys) opts.push({ kind: 'sysoffer', order: sys.id, title: sys.title, label: 'Arbeit: ' + sys.title + ' (' + sys.copper + ' Kupfer)', text: sys.text });
  // 3) Wissen (Fakten nur, wenn ein zugehoeriger Auftrag aktiv ist; Quelle/Ort/Zeit werden festgehalten)
  for (const f of D.raw.dialogue_facts.facts) {
    if (f.role !== npc.role || f.location !== loc || knows(W, f.id)) continue;
    const qs = fq.get(f.id) || [];
    if (qs.length && !qs.some((qid) => W.quests[qid] && W.quests[qid].status === ST.ACTIVE)) continue;
    opts.push({ kind: 'fact', fact: f.id, label: 'Nach Neuigkeiten fragen' });
  }
  // 4) Dienste
  const L = W.locations[loc];
  if (L && L.marketOpen && /Händler|Schwarzhändler|Krämer|Dorf-Schmied|Basarwache/.test(npc.role)) opts.push({ kind: 'trade', label: 'Handeln' });
  if (npc.role === 'Miliz-Hauptmann' && W.flags.unlocks.miliz_trade && L && L.marketOpen) opts.push({ kind: 'trade', label: 'Handeln (Milizlager)' });
  const tr = trainable(D, W, npc);
  if (tr.length) opts.push({ kind: 'train', label: 'Unterrichten (' + (tr.length > 2 ? 'Kampf' : 'Fertigkeiten') + ')' });
  if (npc.role === 'Lichtpriester' ? (W.flags.unlocks.visiting_light_priest_teacher || loc === 'order') : Object.values(TEACHERS).flat().includes(npc.role)) opts.push({ kind: 'teach', label: npc.role === 'Lichtpriester' ? 'Unterrichten (Magie des Ordens)' : 'Unterrichten (Magie)' });
  if (npc.faction === 14 && /Kreditwächter|Münzherr|Zinswächter|Schuldbuchführer/.test(npc.role)) {
    const l = openLoan(W);
    if (l) opts.push({ kind: 'repay', label: 'Kredit zurückzahlen (' + loanDue(W, l) + ' Kupfer)', disabled: W.player.cash < loanDue(W, l), reason: 'Zu wenig Kupfer' });
    else opts.push({ kind: 'loan', label: 'Kredit aufnehmen (1 % je Tag, 10 Tage)' });
  }
  if (stationOf(npc.role) === 'smith' && damagedGear(D, W).length) opts.push({ kind: 'repair', label: 'Ausrüstung reparieren' });
  if (tavernOpen(D, W, loc)) { opts.push({ kind: 'rumor', label: 'Eine Runde ausgeben und zuhören (2 Kupfer)' }); opts.push({ kind: 'meal', label: 'Warm essen und trinken (4 Kupfer)', disabled: W.player.cash < 4, reason: 'Zu wenig Kupfer' }); }
  if (/Dorf-Hirte|Dorfveteran|Fahrender Händler|Reiterkundschafter|Karawanen/.test(npc.role)) opts.push({ kind: 'mount', label: 'Reittier leihen (' + MOUNT_PRICE + ' Kupfer je Tag)', disabled: W.player.cash < MOUNT_PRICE, reason: 'Zu wenig Kupfer' });
  if (W.quests.Q07 && W.quests.Q07.status === ST.DONE && W.flags.active_plague && isFactionVoice(D, W, npc) && npc.faction !== 19 && W.factions[npc.faction]) { const why = supportCheck(D, W, npc.faction); opts.push({ kind: 'support', label: 'Unterstützung gegen die Plage erneuern (7 Tage)', disabled: !!why, reason: why || '' }); }
  if (npc.role === 'Kanallotse') opts.push({ kind: 'guide', label: 'Weg zum Schinder erfragen' });
  // Recht: offene Bussgelder bei Vertretern der zustaendigen Fraktion begleichen
  const b = bounty(W, npc.faction);
  if (b > 0 && isFactionVoice(D, W, npc) || (b > 0 && /Wache|Milizsoldat|Gardist|Basarwache|Gerichtswache/.test(npc.role))) opts.push({ kind: 'fine', label: 'Bußgeld begleichen (' + b + ' Kupfer)', disabled: W.player.cash < b, reason: 'Zu wenig Kupfer' });
  if (b > 0 && [12, 13].includes(npc.faction)) opts.push({ kind: 'bribe', label: 'Die Sache anders regeln (' + Math.ceil(b * 0.6) + ' Kupfer)', disabled: W.player.cash < Math.ceil(b * 0.6), reason: 'Zu wenig Kupfer' });
  // Besitz: Immobilien am Ort (Haendler, Hauptleute, Dorfvorsteher als vorhandene Ansprechrollen)
  if (propertiesFor(D, W, loc).length && /Händler|Hauptmann|Dorfveteran|Quartiermeister|Schuldbuchführer|Kreditwächter/.test(npc.role)) opts.push({ kind: 'property', label: 'Immobilien und Betriebe' });
  // Laufbahn, Handwerk, Heiler
  if (isFactionVoice(D, W, npc) && npc.faction && npc.faction !== 19) {
    if (!W.player.faction) opts.push({ kind: 'join', label: 'Beitritt zu ' + (D.factionById.get(npc.faction) || {}).name });
    else if (W.player.faction === npc.faction) opts.push({ kind: 'rank', label: 'Rang und Beförderung (' + RANK_NAMES[W.player.rank || 0] + ')' });
  }
  if (stationOf(npc.role)) opts.push({ kind: 'craft', label: 'Werkstatt nutzen (' + { smith: 'Schmiede', healer: 'Heilstube', machine: 'Maschinenwerkstatt' }[stationOf(npc.role)] + ')' });
  if (stationOf(npc.role) === 'healer' && healerOffer(W)) { const o = healerOffer(W); opts.push({ kind: 'treat', label: 'Wunden behandeln lassen (' + o.copper + ' Kupfer, ' + o.hours + ' h)', disabled: W.player.cash < o.copper, reason: 'Zu wenig Kupfer' }); }
  const ent = W.entities[npc.entityId], prof = ent && D.profileById.get(ent.profile);
  if (ent && prof && !ent.unique && !ent.mandatory && !ent.following && !['civilian', 'merchant', 'worker', 'animal'].includes(prof.ai_role) && !/Zombie|Skelett|Ghul|Nekromant/.test(npc.role)) {
    opts.push({ kind: 'recruit', label: 'Anwerben (Gefolge, Lohn ' + Math.max(5, Math.min(30, Math.round(5 + (prof.runtime_balance_tier || 1) * 2.5))) + ' K/Tag)' });
  }
  if (ent && ent.retainer) opts.push({ kind: 'dismiss', label: 'Aus dem Dienst entlassen' });
  if (npc.role === 'Duellaufseher' && loc === 'aetherdom') opts.push({ kind: 'arena', label: 'Arenaduell (nicht tödlich, 30–80 Kupfer)', disabled: eventToday(W, 'arena', 'aetherdom') !== 'held' || hourOf(W.time) < 14 || hourOf(W.time) > 18, reason: 'Arena nur an Tag 3/6/9 … ab 14 Uhr, wenn sie nicht abgesagt ist' });
  if (npc.role === 'Blutmagier' && loc === 'shadow') opts.push({ kind: 'ritual', label: 'Das Ritual des Blutbeckens' });
  opts.push({ kind: 'leave', label: 'Verlassen' });
  return opts;
}

function choiceSpeaker(D, W, q, npc) {
  if (npc.role === q.giver_role) return true;
  const s = W.quests[q.id];
  const next = q.steps[s.step + 1];
  return !!(next && next.event === 'dialogue_complete' && (next.args.role === npc.role || (next.args.role_any || []).includes(npc.role)));
}
function isFactionVoice(D, W, npc) {
  const f = W.factions[npc.faction];
  if (!f) return false;
  const p = D.profileByRole.get(npc.role);
  return npc.entityId === f.leader || (p && (p.runtime_balance_tier || 0) >= 5) || /Hauptmann|Kommandant|Präfekt|Archon|Lord|Anführer|Oberhaupt|König|Graf/.test(npc.role);
}
const locName = (D, id) => (D.locationById.get(id) || {}).name || id;

const CHOICE_LABELS = {
  q01_supply: { return: 'Lieferung zurückbringen', report: 'Fund melden', assist: 'Mit dem Bergungstrupp sichern' },
  q02_help: { medicine: 'Im Lazarett helfen', supplies: 'Vorräte ins Lager tragen', watch: 'Wache am Tor halten' },
  q03_report: { full: 'Alles melden', limited: 'Nur die Plage-Hinweise melden', neutral: 'Allgemeinen Sicherheitsbericht geben' },
  q04_position: { royal: 'Für das Königreich sprechen', graf: 'Für den Grafen sprechen', neutral: 'Unabhängig bleiben' },
  q06_access: { study: 'Archiv studieren', scout: 'Zugang erkunden', negotiate: 'Zugang verhandeln' },
  q07_cooperation: { coalition: 'Koalition bilden', limited: 'Begrenzte Zusammenarbeit', independent: 'Unabhängig vorgehen' },
  q10_end: { defeat: 'Den Nekromanten bezwingen', deal: 'Eine Abmachung erzwingen', coalition: 'Mit der Koalition beenden' },
  e01_pay: { pay: 'Neue Invasion bezahlen (100 000 Kupfer)', decline: 'Ablehnen' },
  F08_arena: { duel: 'Arenaduell', mediation: 'Vermittlung' },
};
const COND_TEXT = {
  q01_supply: { return: 'Die Lieferung muss bei dir sein.', report: 'Du musst die Lieferung erst untersuchen.', assist: 'Der Bergungstrupp muss am Westhof eingetroffen sein.' },
  q02_help: { medicine: 'Ein Verband oder 60 s Hilfe im Lazarett.', supplies: 'Zwei Nahrung aus der zugeteilten Kiste ins Lager tragen.', watch: '60 s am markierten Torposten Wache halten.' },
  q03_report: { full: 'Zwei unabhängige Aussagen nötig.', limited: 'Zwei unabhängige Aussagen nötig.', neutral: 'Zwei unabhängige Aussagen nötig.' },
  q04_position: { royal: 'Beide Positionen müssen bekannt sein.', graf: 'Beide Positionen müssen bekannt sein.', neutral: 'Beide Positionen müssen bekannt sein.' },
  q07_cooperation: { coalition: 'Mindestens zwei Fraktionen müssen Unterstützung zugesagt haben.', limited: 'Mindestens eine Fraktion muss Unterstützung zugesagt haben.' },
  q10_end: { defeat: 'Der Meister-Nekromant muss bezwungen sein.', deal: 'Ursprung der Plage bekannt und Werkstatt stillgelegt.', coalition: 'Zwei Unterstützungsverträge und stillgelegte Werkstatt.' },
  e01_pay: { pay: '100 000 Kupfer, keine aktive Plage, 7 Tage nach dem Finale.' },
};
function choiceLabel(cid, o) { return (CHOICE_LABELS[cid] || {})[o.id] || o.id; }
function conditionText(cid, o) { return (COND_TEXT[cid] || {})[o.id] || o.condition || 'Voraussetzung fehlt'; }

/** Antwort auf einen Gespraechsschritt: der Auftragstext selbst, wenn das Gespraech ihn erst eroeffnet (Q01 ist von Anfang an aktiv) */
const antwort = (D, W, q, vor) => (vor && /_offer$/.test(vor.args.node || '') && q.offer_dialogue) || 'Verstanden.';
const naechster = (D, W, q) => { const s = currentStep(D, W, q.id); return s ? s.objective : null; };
// Fuehrt eine Dialogoption aus. Gibt { text, close, open } zurueck.
export function chooseDialogue(D, W, npc, opt, ctx) {
  npc = speakAs(W, npc);
  const loc = ctx.location;
  switch (opt.kind) {
    case 'offer': {
      const ok = acceptQuest(D, W, opt.quest, { role: npc.role, location: loc });
      if (ok) questEvent(D, W, { type: 'recheck' });
      return { text: ok ? 'Auftrag angenommen: ' + D.questById.get(opt.quest).title : 'Nicht möglich.' };
    }
    case 'turnin': {
      const q = D.questById.get(opt.quest);
      const ok = complete(D, W, q.id);
      return { text: ok ? (q.completion_dialogue || 'Gut gemacht.') : 'Schon erledigt.' };
    }
    case 'report': {
      const vor = currentStep(D, W, opt.quest);
      const ok = questEvent(D, W, { type: 'dialogue_complete', role: npc.role, node: opt.node, location: loc, id: 'dlg:' + opt.node + ':' + (W.flags.invasion_count || 0) });
      const q = D.questById.get(opt.quest);
      return { text: ok ? (W.quests[q.id].status === ST.DONE && q.completion_dialogue ? q.completion_dialogue : antwort(D, W, q, vor)) : 'Dazu gibt es nichts zu berichten.', weiter: ok ? naechster(D, W, q) : null };
    }
    case 'choice': {
      if (opt.disabled) return { text: opt.reason };
      const ok = questEvent(D, W, { type: 'choice', choice: opt.choice, option: opt.option, location: loc, id: 'choice:' + opt.choice });
      const q = D.questById.get(opt.quest);
      return { text: ok ? (W.quests[q.id].status === ST.DONE && q.completion_dialogue ? q.completion_dialogue : 'Entschieden.') : 'Das geht jetzt nicht.', weiter: ok ? naechster(D, W, q) : null };
    }
    case 'fact': {
      const f = D.factById.get(opt.fact);
      learn(W, f.id, { source: npc.role + ' (' + locName(D, loc) + ')', text: f.line, confidence: f.confidence, location: loc });
      questEvent(D, W, { type: 'recheck' });
      return { text: f.line };
    }
    case 'contact': {
      const no = supportCheck(D, W, npc.faction), support = !no;
      questEvent(D, W, { type: 'contact', faction: npc.faction, support, location: loc, id: 'contact:' + npc.faction });
      if (support) {
        makeSupport(D, W, npc.faction);
        addEvent(W, { type: 'support_contract', faction: npc.faction, key: 'support:' + npc.faction + ':' + (W.flags.invasion_count || 0) });
      }
      return { text: support ? '„Wir stehen zu unserem Wort. Rechnet mit unserer Hilfe.“ (7 Tage)' : '„Nicht jetzt.“ (' + no + ')' };
    }
    case 'q01_recovery': {
      W.flags.q01_recovery_requested = true;
      W.flags.q01_recovery_eta = W.time + 3600;
      addEvent(W, { type: 'recovery_dispatched', key: 'q01rec' });
      return { text: '„Gut. Ich schicke zwei Leute zum Westhof. In etwa einer Stunde sind sie dort.“' };
    }
    case 'spar': return { text: '„Zeig, was du kannst. Wir hören auf, bevor jemand ernsthaft verletzt wird.“', spar: true, close: true };
    case 'spellloan': {
      const st = currentStep(D, W, opt.quest); W.quests[opt.quest].data.loan = true;
      return { text: '„' + D.spellById.get(st.args.spell).name + ' gehört dir, solange du in unserem Hof übst. Wirke ihn mit X.“', close: true };
    }
    case 'escort': {
      const q = D.questById.get(opt.quest), step = currentStep(D, W, q.id);
      W.player.escort = { quest: q.id, entity: npc.entityId, destination: step.args.destination };
      const e = W.entities[npc.entityId]; if (e) e.following = true;
      return { text: '„Ich folge dir. Bring mich sicher nach ' + locName(D, step.args.destination) + '.“', close: true };
    }
    case 'guide': {
      learn(W, 'loc:schinder', { source: 'Kanallotse', text: 'Der Weg zum Schinder führt über die Treppe im Kanaleingang hinab.', location: loc });
      W.knownLocations.schinder = true;
      return { text: '„Die Treppe dort hinten. Unten links halten, dem Wasser nach. Und fass nichts an, was sich bewegt.“' };
    }
    case 'trade': return { open: 'trade' };
    case 'property': return { open: 'property' };
    case 'recruit': { const r = recruit(D, W, npc.entityId); return { text: r.ok ? '„Für ' + r.wage + ' Kupfer am Tag gehe ich mit dir. Sag, was zu tun ist.“' : r.why }; }
    case 'dismiss': { const e = W.entities[npc.entityId]; e.following = false; e.retainer = null; W.player.retinue = (W.player.retinue || []).filter((x) => x !== npc.entityId); e.home = loc; return { text: '„Wie du willst.“' }; }
    case 'arena': return opt.disabled ? { text: opt.reason } : { text: '„In den Ring. Bis einer am Boden liegt – nicht länger.“', spar: true, arena: true, close: true };
    case 'ritual': return { open: 'ritual' };
    case 'join': return { open: 'join' };
    case 'rank': return { open: 'join' };
    case 'craft': return { open: 'craft' };
    case 'treat': { const r = healerTreat(D, W, loc); return { text: r.ok ? '„Halt still.“ (' + r.hours + ' Stunden später sind die Wunden versorgt.)' : r.why, reload: r.ok }; }
    case 'fine': { const r = payFine(D, W, npc.faction); return { text: r.ok ? '„Bezahlt. Die Sache ist erledigt – fürs Erste.“ (' + r.paid + ' Kupfer)' : r.why }; }
    case 'sysoffer': { const r = acceptSystemic(D, W, opt.order); return { text: r.ok ? 'Auftrag angenommen: ' + r.order.title + '. Frist: 3 Tage.' : r.why, close: r.ok && r.order.kind === 'escort', spar: r.ok && r.order.kind === 'duel' }; }
    case 'sysreport': { const o = W.systemic.list.find((x) => x.id === opt.order); return { text: finishSystemic(D, W, o) || 'Schon erledigt.' }; }
    case 'repay': { const r = repayLoan(D, W); return { text: r.ok ? '„Der Vertrag ist erfüllt.“ (' + r.sum + ' Kupfer)' : r.why }; }
    case 'loan': return { open: 'loan' };
    case 'repair': return { open: 'repair' };
    case 'rumor': return { text: hearRumor(D, W).text };
    case 'meal': W.player.cash -= 4; return { text: 'Du isst und trinkst. Das tut gut.', meal: true };
    case 'mount': { const r = rentMount(W); return { text: r.ok ? '„Bring es heil zurück.“ (Aufsitzen und Absteigen mit G)' : r.why }; }
    case 'support': makeSupport(D, W, npc.faction); return { text: '„Fünf unserer Leute stehen sieben Tage bereit.“' };
    case 'bribe': { const r = bribe(D, W, npc.faction); return { text: r.ok ? '„Welche Sache?“ (' + r.paid + ' Kupfer)' : r.why }; }
    case 'train': return { open: 'train' };
    case 'teach': return { open: 'teach' };
    default: return { close: true };
  }
}

// ------------------------------------------------------------ Questobjekte
// Sichtbar, wenn ein gebundener Schritt aktiv ist (oder bei Containern, solange die Ware noch nicht aufgenommen wurde).
export function activeFixtures(D, W) {
  const out = [];
  for (const fx of D.raw.quests.required_fixtures) {
    if (W.flags['fx_used:' + fx.id]) continue;
    for (const b of fx.bindings) {
      const step = currentStep(D, W, b.quest_id);
      const s = W.quests[b.quest_id];
      const L = D.locationById.get(fx.location);
      if (!L) continue;
      // Q01: Kiste bleibt nach Untersuchung aufnehmbar, bis die Wahl getroffen ist
      const pickup = b.quest_id === 'Q01' && s.status === ST.ACTIVE && s.step === 3 && !W.player.questItems.q01_supply_crate;
      if ((step && step.id === b.step_id) || pickup) {
        out.push({ id: fx.id, quest: b.quest_id, step: step ? step.id : null, location: fx.location, kind: fx.kind,
          x: L.x_m + fx.position_offset_m[0], y: L.y_m + fx.position_offset_m[1], event: pickup ? 'pickup' : step.event, duration: step ? step.args.duration_s || 0 : 0 });
        break;
      }
    }
  }
  return out;
}

export function useFixture(D, W, fx, { held = 0, location } = {}) {
  if (fx.event === 'pickup') {
    W.player.questItems[fx.id] = 1;
    return { text: 'Du nimmst die Lieferung auf (Questgegenstand, kein Gewicht).' };
  }
  if (fx.event === 'delivery_complete') { // Ware fuer Lieferauftrag aufnehmen (D-044)
    W.player.questItems[fx.id] = 1; W.flags['fx_used:' + fx.id] = true;
    return { text: 'Ware aufgenommen. Bring sie zum Zielort.' };
  }
  const ev = { type: fx.event, object: fx.id, location: location || fx.location, held, id: fx.event + ':' + fx.id + ':' + (W.flags.invasion_count || 0) };
  if (fx.event === 'interact' && held < fx.duration) return { text: 'Halte E gedrückt (' + fx.duration + ' s).', need: fx.duration };
  if (fx.id === 'q01_supply_crate') {
    W.quests.Q01.data.crateInspected = true;
    learn(W, 'loc:q01_crate', { source: 'eigene Beobachtung', text: 'Die Lieferung liegt umgestürzt am Westhof. Spuren von Untoten in der Nähe.', location: 'west_farm' });
  }
  const ok = questEvent(D, W, ev);
  if (ok && fx.kind === 'quest_container' && fx.event === 'retrieve') W.player.questItems[fx.id] = 1;
  if (ok && fx.kind === 'quest_container' && fx.event !== 'inspect') W.flags['fx_used:' + fx.id] = true;
  // Auslieferungsauftraege: Container am Ursprung wird zur Ware
  if (ok && fx.kind === 'quest_container' && fx.id !== 'q01_supply_crate') { W.player.questItems[fx.id] = 1; W.flags['fx_used:' + fx.id] = true; }
  return { text: ok ? (fx.event === 'inspect' ? 'Untersucht.' : 'Erledigt.') : 'Nichts Neues.' };
}

// ------------------------------------------------------------ Orte
// Teilzonen (D-050): "entry" = Ortsradius betreten, "workshop" = innerer Bereich (<= 15 m um den Ortsmittelpunkt).
export const WORKSHOP_RADIUS_M = 15;
export function enterSubzone(D, W, loc, subzone) {
  const key = 'sub:' + loc + ':' + subzone;
  return questEvent(D, W, { type: 'enter_location', location: loc, subzone, id: key + ':' + (W.flags.invasion_count || 0) });
}
export function onEnterLocation(D, W, loc) {
  const first = !W.knownLocations[loc];
  W.sysNotes = (W.sysNotes || []).concat(systemicEvent(D, W, { type: 'enter', location: loc }));
  W.knownLocations[loc] = true;
  questEvent(D, W, { type: 'enter_location', location: loc, id: 'enter:' + loc });
  enterSubzone(D, W, loc, 'entry');
  // Auslieferung
  for (const q of D.quests) {
    const step = currentStep(D, W, q.id);
    if (!step) continue;
    if (step.event === 'delivery_complete' && step.args.destination === loc && W.player.questItems[step.args.quest_item]) {
      if (questEvent(D, W, { type: 'deliver', item: step.args.quest_item, location: loc, qty: 1, id: 'deliver:' + step.args.quest_item })) delete W.player.questItems[step.args.quest_item];
    }
    if (step.event === 'time_and_location') questEvent(D, W, { type: 'arrive', location: loc });
  }
  // Geleit
  escortTick(D, W);
  const esc = W.player.escort;
  if (esc && esc.destination === loc) {
    const e = W.entities[esc.entity];
    const alive = e && e.alive && e.status !== 'dead';
    questEvent(D, W, { type: 'escort_arrived', destination: loc, survivors: alive ? 1 : 0, id: 'escort:' + esc.quest });
    if (e) { e.following = false; e.location = loc; e.home = loc; }
    W.player.escort = null;
  }
  // Q01: Bergungstrupp eingetroffen
  if (loc === 'west_farm' && W.flags.q01_recovery_requested && W.time >= W.flags.q01_recovery_eta) W.flags.militia_recovery_arrived = true;
  return first;
}

// Laufende Ortsziele (Q02-Stationen, Wache) mit realen Sekunden
export function stationTick(D, W, station, realSeconds) {
  const s = W.quests.Q02;
  if (!s || s.status !== ST.ACTIVE) return;
  if (s.step === 0 && station) questEvent(D, W, { type: 'station', location: station.location, station: station.id, id: 'station:' + station.id });
  if (s.step === 1 && station) {
    if (station.id === 'infirmary') s.data.infirmary = (s.data.infirmary || 0) + realSeconds;
    if (station.id === 'gate_post') s.data.watch = (s.data.watch || 0) + realSeconds;
    if (station.id === 'storage' && s.data.carrying) { s.data.carrying = false; s.data.foodMoved = (s.data.foodMoved || 0) + 1; return 'Nahrung ins Lager gebracht (' + s.data.foodMoved + '/2).'; }
  }
  return null;
}
export function takeQ02Food(D, W) {
  const s = W.quests.Q02;
  if (!s || s.status !== ST.ACTIVE || s.step !== 1) return 'Die Kiste ist für die Hilfsaufgabe im Lager bestimmt.';
  if (s.data.carrying) return 'Du trägst bereits eine Ration.';
  if ((s.data.foodMoved || 0) >= 2) return 'Du hast genug getragen. Berichte dem Hauptmann.';
  s.data.carrying = true;
  return 'Du nimmst eine Ration aus der Kiste. Bring sie ins Lager.';
}

// Ausruhen: Zeit vergeht, Werte erholen sich (Verletzungen heilen nach Ablauf)
export function rest(D, W, hours, { location } = {}) {
  advanceTime(D, W, hours * 3600, { playerLocation: location });
  const P = W.player;
  P.hp = Math.min(P.hpMax, P.hp + Math.round(P.hpMax * 0.12 * hours));
  P.stamina = P.staminaMax; P.mana = Math.min(P.manaMax, P.mana + 10 * hours);
  P.injuries = P.injuries.filter((i) => i.until > W.time);
  return 'Du ruhst ' + hours + ' Stunden. Es ist jetzt ' + String(hourOf(W.time)).padStart(2, '0') + ':00 Uhr.';
}

// Zauber lernen (Lehrer gemaess spells.json teacher), Kosten aus Lernpunkten und Kupfer
export const TEACHERS = { order_teacher: ['Lichtpriester'], arcaneum_or_court_teacher: ['Runenmagier', 'Hofmagier', 'Erzmagier / Runenmeister'], archon_teacher: ['Archon-Lord', 'Protektor'], shadow_teacher: ['Blutmagier'] };
// npc: { role, faction, location }. Heilung laut 04: 1 LP, 30 Kupfer; uebrige Zauber D-048. Lehrer ab Ruf 15,
// ausser dem Besuchs-Lichtpriester im Miliz-HQ (nach Q02), der Heilung ohne Ordensruf lehrt.
export function teachable(D, W, npc) {
  const P = W.player, rep = P.rep[npc.faction] || 0, visiting = npc.role === 'Lichtpriester' && npc.location === 'miliz_hq';
  return D.spells.filter((s) => (TEACHERS[s.teacher] || []).includes(npc.role)).map((s) => {
    const min = s.min_magic_skill || 0, heal = s.id === 'heal';
    const why = P.skills.magic < min ? 'Magie ' + min + ' nötig' : rep < 15 && !(heal && visiting) ? 'Ruf 15 nötig' : '';
    return { id: s.id, name: s.name, known: P.spells.includes(s.id), cost: heal ? 1 : 2, copper: heal ? 30 : 40 + 4 * min, min, why };
  });
}
export function learnSpell(D, W, npc, id) {
  const t = teachable(D, W, npc).find((x) => x.id === id);
  const P = W.player, no = (text) => ({ ok: false, text });
  if (!t || t.known) return no('Nicht möglich.');
  if (t.why) return no(t.why + '.');
  if (P.learnPoints < t.cost) return no('Zu wenig Lernpunkte (' + t.cost + ' nötig).');
  if (P.cash < t.copper) return no('Zu wenig Kupfer (' + t.copper + ' nötig).');
  P.learnPoints -= t.cost; P.cash -= t.copper; P.spells.push(id);
  return { ok: true, text: 'Gelernt: ' + t.name };
}
// 03: +5 Skill je Lernpunkt fuer 15 + 2*Skill Kupfer, 2 Spielstunden
// Schwellen 25/50/75/90 brauchen einen Lehrer, der sie selbst beherrscht (combat_skill des Profils)
const COMBAT = ['onehand', 'twohand', 'polearm', 'shield', 'bow', 'crossbow', 'firearm'];
export function trainable(D, W, npc) {
  const p = D.profileByRole.get(npc.role) || {}, rep = W.player.rep[npc.faction] || 0, militia = npc.role === 'Miliz-Hauptmann' && W.flags.unlocks.miliz_combat_training, out = [];
  if (stationOf(npc.role) === 'smith') out.push('craft');
  if (/Händler/.test(npc.role)) out.push('trade');
  if (/Schatten|Assassin|Späher/.test(npc.role) && rep >= 15) out.push('stealth');
  if (militia || (rep >= 15 && !['civilian', 'merchant', 'worker', 'caster'].includes(p.ai_role) && (p.combat_skill || 0) >= 50 && npc.faction !== 19)) out.push(...COMBAT, 'command');
  return out;
}
export const teacherSkill = (D, npc) => (D.profileByRole.get(npc.role) || {}).combat_skill || 0;
export function trainSkill(D, W, skill, location, teacher = 100) {
  const P = W.player, v = P.skills[skill], copper = trainingCost(v);
  const th = [25, 50, 75, 90].find((x) => v < x && v + 5 >= x);
  if (th && ['craft', 'trade'].includes(skill) ? th >= 75 && teacher < th : th && teacher < th) return 'Ab ' + th + ' brauchst du einen besseren Lehrer.';
  if (v >= D.combat.max_player_skill) return 'Maximum erreicht.';
  if (P.learnPoints < 1) return 'Zu wenig Lernpunkte (1).';
  if (P.cash < copper) return 'Zu wenig Kupfer (' + copper + ').';
  P.learnPoints -= 1; P.cash -= copper; P.skills[skill] = Math.min(D.combat.max_player_skill, v + 5);
  advanceTime(D, W, 2 * 3600, { playerLocation: location });
  return 'Fertigkeit auf ' + P.skills[skill] + ' verbessert (2 Stunden vergangen).';
}
export { refreshOffers, changeRep };
