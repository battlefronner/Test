// Stadt der Verlorenen - Browser-Kern (JavaScript-Portierung von Unreal/Source/SdVCore).
// Gleiche Regeln wie der getestete C++-Kern. Laeuft im Browser (window.SdV) und in Node (module.exports).
// ALLE Zahlenwerte (Schaden, Erholung, Botenlaufzeit, Beziehungswerte) sind technische PLATZHALTER, kein Canon.
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- CSV
  function parseCsv(text, delim) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const rows = [];
    let row = [], field = '', inQ = false, has = false;
    const endField = () => { row.push(field); field = ''; };
    const endRow = () => { endField(); if (has) rows.push(row); row = []; has = false; };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQ) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
        else field += c;
        continue;
      }
      if (c === '"') { inQ = true; has = true; }
      else if (c === delim) { endField(); has = true; }
      else if (c === '\r') { /* CRLF */ }
      else if (c === '\n') endRow();
      else { field += c; has = true; }
    }
    if (inQ) throw new Error('CSV: offenes Anfuehrungszeichen');
    if (has || field) endRow();
    if (!rows.length) throw new Error('CSV: keine Kopfzeile');
    const header = rows[0];
    rows.slice(1).forEach((r, i) => {
      if (r.length !== header.length) throw new Error('CSV: Zeile ' + (i + 1) + ' hat ' + r.length + ' Felder, erwartet ' + header.length);
    });
    return { header, rows: rows.slice(1), col: (n) => header.indexOf(n) };
  }

  // ---------------------------------------------------------------- Stufen
  const EN = '\u2013', EM = '\u2014';
  function parseStage(raw) {
    const s = raw.trim();
    const out = { raw, domain: 'Unbekannt', form: 'Keine', min: 0, max: 0, approx: false, conditional: false, note: '' };
    if (!s) throw new Error('Stufe ist leer');
    if (s === EM || s === '-') { out.domain = 'NichtAnwendbar'; return out; }
    if (s.startsWith('OFFEN')) { out.note = s; return out; }
    const m = /\d/.exec(s);
    if (!m) throw new Error("Stufe ohne Zahl und ohne bekannte Sonderform: '" + raw + "'");
    const prefix = s.slice(0, m.index).trim();
    const re = /^(\d+(?:[.,]\d+)?)(?:\s*(?:\u2013|-)\s*(\d+(?:[.,]\d+)?))?/;
    const r = re.exec(s.slice(m.index));
    const num = (x) => parseFloat(x.replace(',', '.'));
    const first = num(r[1]);
    const second = r[2] !== undefined ? num(r[2]) : first;
    const suffix = s.slice(m.index + r[0].length).trim();
    out.domain = s.includes('Macht') ? 'SozialeMacht' : 'Kampf';
    out.form = r[2] !== undefined ? 'Spanne' : 'Exakt';
    out.min = first; out.max = second;
    out.approx = /~|ca\.|etwa/.test(prefix);
    out.conditional = s.includes('je nach') || s.includes('wenn n');
    out.note = prefix ? (suffix ? prefix + ' | ' + suffix : prefix) : suffix;
    if (out.min > out.max) throw new Error("Stufen-Spanne absteigend: '" + raw + "'");
    if (out.min < 1 || out.max > 10) throw new Error("Stufe ausserhalb 1..10: '" + raw + "'");
    return out;
  }
  const hasCombatValue = (st) => st.domain === 'Kampf' && st.form !== 'Keine';

  // ---------------------------------------------------------------- Register
  function makeSlug(name) {
    const map = { '\u00e4': 'ae', '\u00f6': 'oe', '\u00fc': 'ue', '\u00c4': 'ae', '\u00d6': 'oe', '\u00dc': 'ue', '\u00df': 'ss', '\u00e9': 'e', '\u00e8': 'e' };
    let out = '';
    const sep = () => { if (out && !out.endsWith('_')) out += '_'; };
    for (const ch of name) {
      if (/[A-Za-z0-9]/.test(ch)) out += ch.toLowerCase();
      else if (map[ch]) out += map[ch];
      else sep();
    }
    return out.replace(/_+$/, '');
  }

  function loadRegistry(inp) {
    const errors = [], notes = [];
    const reg = { factions: [], header: [], entities: [] };
    const fac = parseCsv(inp.factionsCsv, ';');
    const cats = new Set();
    for (const r of fac.rows) {
      const f = { id: r[fac.col('fraktion_id')], nr: r[fac.col('nr')], type: r[fac.col('typ')], name: r[fac.col('name_canon')],
        categories: r[fac.col('register_kategorien')].split('|') };
      if (f.type !== 'FRAKTION' && f.type !== 'GRUPPE_OHNE_FRAKTION') errors.push('fraktionen.csv: unbekannter Typ ' + f.type);
      f.categories.forEach((c) => { if (cats.has(c)) errors.push('Kategorie mehrfach: ' + c); cats.add(c); });
      reg.factions.push(f);
    }
    const byCat = (c) => reg.factions.find((f) => f.categories.includes(c));
    const t = parseCsv(inp.registerCsv, ';');
    reg.header = t.header;
    const ids = new Set();
    t.rows.forEach((r, i) => {
      const name = r[t.col('bezeichnung')];
      const where = 'Register Zeile ' + (i + 1) + ' (' + name + ')';
      const f = byCat(r[t.col('kategorie')]);
      if (!f) { errors.push(where + ': Kategorie keiner Fraktion/Gruppe zugeordnet: ' + r[t.col('kategorie')]); return; }
      const e = { id: f.id + '.' + makeSlug(name), factionId: f.id, row: i + 1, original: r.slice(), name };
      if (ids.has(e.id)) errors.push(where + ': ID nicht eindeutig: ' + e.id);
      ids.add(e.id);
      try { e.stage = parseStage(r[t.col('stufe')]); } catch (err) { errors.push(where + ': ' + err.message); }
      e.original_ = r[t.col('herkunft')].startsWith('Originalbestand');
      e.status = r[t.col('canon_status')];
      e.optional = e.status.includes('OPTIONAL') || name.includes('(optional)');
      e.role = '';
      e.decisions = [];
      reg.entities.push(e);
    });
    const dec = parseCsv(inp.decisionsCsv, ';');
    for (const r of dec.rows) {
      const id = r[dec.col('entscheidung_id')];
      const target = reg.entities.find((e) => e.factionId === r[dec.col('fraktion_id')] && e.name === r[dec.col('bezeichnung')]);
      if (!target) { errors.push(id + ': Zielposition nicht im Register'); continue; }
      const field = r[dec.col('feld')], value = r[dec.col('wert')];
      if (field === 'fraktionsrolle') target.role = value;
      else if (field === 'canon_status_effektiv') target.status = value;
      else { errors.push(id + ": unbekanntes Feld '" + field + "'"); continue; }
      target.decisions.push(id);
      notes.push(id + ' angewendet auf ' + target.id);
    }
    const heads = {};
    reg.entities.forEach((e) => {
      if (e.role !== 'OBERHAUPT') return;
      heads[e.factionId] = (heads[e.factionId] || 0) + 1;
      if (heads[e.factionId] > 1) errors.push('Mehr als ein OBERHAUPT in ' + e.factionId);
    });
    const rej = parseCsv(inp.rejectionsCsv, ';');
    for (const r of rej.rows) {
      const st = r[rej.col('status')];
      const f = byCat(r[rej.col('kategorie')]);
      if (!f) { errors.push('Ablehnungen: Kategorie unbekannt: ' + r[rej.col('kategorie')]); continue; }
      const hit = reg.entities.find((e) => e.factionId === f.id && e.name === r[rej.col('bezeichnung')]);
      if (hit && !hit.original_) errors.push((st.startsWith('ABGELEHNT') ? 'Abgelehnter' : 'Offener') + ' Vorschlag ist als Canon registriert: ' + hit.id);
    }
    reg.faction = (id) => reg.factions.find((f) => f.id === id);
    reg.entity = (id) => reg.entities.find((e) => e.id === id);
    reg.field = (e, col) => e.original[reg.header.indexOf(col)] || '';
    return { reg, errors, notes };
  }

  // ---------------------------------------------------------------- Welt
  const P = { relDefeatedByPlayer: -20, relDefeatedPlayer: -5, relSpared: 10, controlAfterTakeover: 50, healthAfterDefeat: 20,
    maxHealth: 100, bandageHeal: 40, ticksRescued: 6, ticksCaptured: 12, ticksWounded: 8, ticksToRecover: 30, ticksProtected: 5 };
  const BANDAGE = 'item.proto.verband';
  const v3 = (x, y, z) => ({ x, y, z: z === undefined ? 100 : z });

  function npc(id, entity, faction, region, x, y, squad, hostile) {
    return { id, entity, faction, region, rel: 0, rival: false, memories: [], squad: squad || '', hostile: !!hostile,
      down: false, recoverAt: 0, pos: v3(x, y), home: v3(x, y) };
  }

  function createSliceWorld() {
    const W = { version: 1, tick: 0, seq: 1, events: [], messages: [], journal: [], battle: null,
      player: { region: 'proto.stadtzone', health: 100, fp: false, captive: false, captor: '', wounded: false,
        inventory: ['item.proto.waffe', BANDAGE, BANDAGE], quests: { 'quest.proto.1': 'AKTIV' }, pos: v3(-2000, 0, 0), protectedUntil: 0 },
      regions: [
        { id: 'proto.stadtzone', controller: 'f01', control: 100, pressure: '', ppt: 0, newsTo: '', travel: 0, label: 'Stadtzone (Prototyp)', anchor: v3(-3000, 0, 0), holding: v3(-5200, -1800, 0) },
        { id: 'proto.umland', controller: 'f17', control: 100, pressure: '', ppt: 0, newsTo: '', travel: 0, label: 'Umland (Prototyp)', anchor: v3(1500, 350, 0), holding: null },
        { id: 'proto.fern_a', controller: 'f17', control: 60, pressure: 'f19', ppt: 5, newsTo: 'proto.umland', travel: 15, label: 'Ferne Region A (Prototyp)', anchor: v3(0, 0, 0), holding: null },
      ],
      npcs: [
        npc('npc.f01.stadtwache.0001', 'f01.stadtwache', 'f01', 'proto.stadtzone', -2600, 600),
        npc('npc.f01.stadtwache.0002', 'f01.stadtwache', 'f01', 'proto.stadtzone', -3400, -700),
        npc('npc.f01.stadtwache.0003', 'f01.stadtwache', 'f01', 'proto.stadtzone', -4700, -1500),
      ] };
    for (let i = 0; i < 3; i++) W.npcs.push(npc('npc.f17.milizsoldat.000' + (i + 1), 'f17.milizsoldat', 'f17', 'proto.umland', 1600 + 150 * i, -300 + 300 * i, 'trupp.miliz'));
    for (let i = 0; i < 4; i++) W.npcs.push(npc('npc.f19.zombie.000' + (i + 1), 'f19.zombie', 'f19', 'proto.umland', 4600 + 200 * (i % 2), -400 + 270 * i, 'trupp.untote', true));
    return W;
  }

  const findNpc = (W, id) => W.npcs.find((n) => n.id === id);
  const findRegion = (W, id) => W.regions.find((r) => r.id === id);
  const findEvent = (W, id) => W.events.find((e) => e.id === id);
  const findSquad = (W, id) => (W.battle ? W.battle.squads.find((s) => s.id === id) : undefined);
  const nextId = (W, p) => p + '.' + W.seq++;
  const squadActive = (s) => !s.withdrawn && s.members > 0;

  function deliver(W) {
    W.messages = W.messages.filter((m) => {
      if (m.arrival <= W.tick && m.to === W.player.region) { W.journal.push({ event: m.event, tick: W.tick, channel: m.channel }); return false; }
      return true;
    });
  }

  function togglePerspective(W) { W.player.fp = !W.player.fp; }
  function movePlayer(W, region) { W.player.region = region; deliver(W); }

  function useItem(W, item) {
    if (item !== BANDAGE) return false;
    const i = W.player.inventory.indexOf(item);
    if (i < 0) return false;
    W.player.inventory.splice(i, 1);
    W.player.health = Math.min(P.maxHealth, W.player.health + P.bandageHeal);
    W.player.wounded = false;
    return true;
  }

  function recordEncounter(W, id, outcome) {
    const n = findNpc(W, id);
    if (!n) return false;
    const m = { tick: W.tick, kind: '', other: 'player', delta: 0 };
    if (outcome === 'SpielerSiegt') { m.kind = 'BESIEGT_VON_SPIELER'; m.delta = P.relDefeatedByPlayer; n.rival = true; n.hostile = true; }
    else if (outcome === 'SpielerUnterliegt') { m.kind = 'SPIELER_BESIEGT'; m.delta = P.relDefeatedPlayer; }
    else { m.kind = 'VOM_SPIELER_VERSCHONT'; m.delta = P.relSpared; }
    n.rel += m.delta;
    n.memories.push(m);
    return true;
  }

  function reportAggression(W, id) {
    const v = findNpc(W, id);
    if (!v) return false;
    W.npcs.forEach((n) => { if (n.faction === v.faction && n.region === v.region) n.hostile = true; });
    return true;
  }

  function evaluateSkirmish(W) {
    const B = W.battle;
    if (!B) return false;
    let mine = false, other = false;
    B.squads.forEach((s) => { if (squadActive(s)) { if (s.playerCmd) mine = true; else other = true; } });
    if (mine && other) return true;
    const e = { id: nextId(W, 'evt'), tick: W.tick, region: B.region, type: mine ? 'GEFECHT_GEWONNEN' : 'GEFECHT_BEENDET', from: '', to: '', source: 'LOKAL' };
    W.events.push(e);
    W.journal.push({ event: e.id, tick: W.tick, channel: 'BEOBACHTUNG' });
    W.battle = null;
    return false;
  }

  function reportIncapacitated(W, id, byPlayer) {
    const n = findNpc(W, id);
    if (!n || n.down) return false;
    n.down = true;
    n.recoverAt = W.tick + P.ticksToRecover;
    if (byPlayer) recordEncounter(W, id, 'SpielerSiegt');
    const s = n.squad && findSquad(W, n.squad);
    if (s) { if (s.members > 0) s.members--; evaluateSkirmish(W); }
    return true;
  }

  function advanceWorld(W, ticks) {
    for (let k = 0; k < ticks; k++) {
      W.tick++;
      W.npcs.forEach((n) => {
        if (!n.down || W.tick < n.recoverAt) return;
        if (n.squad && findSquad(W, n.squad)) return;
        n.down = false;
      });
      W.regions.forEach((R) => {
        if (R.id === W.player.region || !R.pressure || R.pressure === R.controller) return;
        R.control -= R.ppt;
        if (R.control > 0) return;
        const e = { id: nextId(W, 'evt'), tick: W.tick, region: R.id, type: 'KONTROLLWECHSEL', from: R.controller, to: R.pressure, source: 'FERNSIMULATION' };
        W.events.push(e);
        R.controller = R.pressure; R.pressure = ''; R.control = P.controlAfterTakeover;
        if (R.newsTo) W.messages.push({ id: nextId(W, 'msg'), event: e.id, channel: 'BOTE', to: R.newsTo, arrival: W.tick + R.travel });
      });
      deliver(W);
    }
  }

  function resolveDefeat(W, ctx) {
    const res = { outcome: 'Verletzt', ticks: 0, happened: true };
    if (ctx.victorNpc) recordEncounter(W, ctx.victorNpc, 'SpielerUnterliegt');
    if (W.battle) { W.battle.tactical = false; W.battle.squads.forEach((s) => { if (s.playerCmd) s.withdrawn = true; }); evaluateSkirmish(W); }
    W.player.health = P.healthAfterDefeat;
    W.player.wounded = true;
    const safe = findRegion(W, ctx.safeRegion || '');
    const holding = W.regions.find((r) => r.holding && r.controller === ctx.victorFaction);
    if (ctx.allyFaction && safe) { res.outcome = 'Gerettet'; res.ticks = P.ticksRescued; W.player.pos = { ...safe.anchor }; W.player.region = safe.id; }
    else if (ctx.takesPrisoners && ctx.victorFaction) {
      res.outcome = 'Gefangen'; res.ticks = P.ticksCaptured; W.player.captive = true; W.player.captor = ctx.victorFaction;
      if (holding) { W.player.pos = { ...holding.holding }; W.player.region = holding.id; }
    } else {
      res.ticks = P.ticksWounded;
      const here = findRegion(W, W.player.region);
      if (here) W.player.pos = { ...here.anchor };
    }
    // Verfolger lassen ab und kehren zum Ausgangspunkt zurueck (Platzhalter gegen Endlosschleifen).
    W.npcs.forEach((n) => { if (n.hostile && !n.down) n.pos = { ...n.home }; });
    advanceWorld(W, res.ticks);
    deliver(W);
    W.player.protectedUntil = W.tick + P.ticksProtected;
    return res;
  }

  function applyPlayerDamage(W, amount, ctx) {
    if (amount <= 0 || W.player.captive || W.tick < W.player.protectedUntil) return { happened: false };
    W.player.health -= amount;
    if (W.player.health > 0) return { happened: false };
    return resolveDefeat(W, ctx);
  }

  function releasePlayer(W, region) {
    if (!W.player.captive) return false;
    W.npcs.forEach((n) => { if (n.faction === W.player.captor && !n.rival) n.hostile = false; });
    W.player.captive = false; W.player.captor = '';
    const r = findRegion(W, region);
    if (r) W.player.pos = { ...r.anchor };
    movePlayer(W, region);
    return true;
  }

  function startSkirmishFromNpcs(W, region, mineId, foeId) {
    if (W.battle || W.player.captive) return false;
    const build = (id, playerCmd) => {
      const s = { id, faction: '', entity: '', members: 0, playerCmd, order: 'HALTEN', target: '', withdrawn: false };
      W.npcs.forEach((n) => { if (n.squad === id && !n.down) { if (!s.members) { s.faction = n.faction; s.entity = n.entity; } s.members++; } });
      return s;
    };
    const a = build(mineId, true), b = build(foeId, false);
    if (!a.members || !b.members) return false;
    b.order = 'ANGREIFEN'; b.target = mineId;
    W.battle = { id: nextId(W, 'gefecht'), region, tactical: false, squads: [a, b] };
    return true;
  }

  function openTactical(W) { if (!W.battle || W.player.captive) return false; W.battle.tactical = true; return true; }
  function closeTactical(W) { if (!W.battle || !W.battle.tactical) return false; W.battle.tactical = false; return true; }

  function issueOrder(W, squadId, order, target) {
    if (!W.battle || !W.battle.tactical) return false;
    const s = findSquad(W, squadId);
    if (!s || !s.playerCmd || !squadActive(s)) return false;
    if (order === 'ANGREIFEN') { const t = findSquad(W, target); if (!t || t.playerCmd || !squadActive(t)) return false; }
    s.order = order;
    s.target = order === 'ANGREIFEN' ? target : '';
    if (order === 'RUECKZUG') { s.withdrawn = true; evaluateSkirmish(W); }
    return true;
  }

  function describeJournal(W, reg, j) {
    const e = findEvent(W, j.event);
    if (!e) return 'Unbekannter Eintrag';
    const r = findRegion(W, e.region);
    const where = r ? r.label : e.region;
    const how = j.channel === 'BOTE' ? 'Bote' : j.channel === 'BEOBACHTUNG' ? 'selbst erlebt' : j.channel;
    const fname = (id) => { const f = reg && reg.faction(id); return f ? f.name : id; };
    let t = '[Tick ' + e.tick + ', ' + how + '] ' + where + ': ';
    if (e.type === 'KONTROLLWECHSEL') t += 'Die Kontrolle wechselt von ' + fname(e.from) + ' zu ' + fname(e.to) + '.';
    else if (e.type === 'GEFECHT_GEWONNEN') t += 'Gefecht gewonnen.';
    else if (e.type === 'GEFECHT_BEENDET') t += 'Gefecht ohne Sieg beendet.';
    else t += e.type;
    return t;
  }

  // ---------------------------------------------------------------- Speichern (eigenes JSON-Format des Browsers)
  const SAVE_FORMAT = 'SDV-BROWSER';
  const SAVE_VERSION = 1;
  function saveWorld(W) { return JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, world: W }); }
  function loadWorld(text) {
    const o = JSON.parse(text);
    if (!o || o.format !== SAVE_FORMAT) throw new Error('kein SdV-Browser-Spielstand');
    if (o.version !== SAVE_VERSION) throw new Error('nicht unterstuetzte Version ' + o.version);
    const W = o.world;
    for (const k of ['tick', 'seq', 'player', 'npcs', 'regions', 'events', 'messages', 'journal']) {
      if (!(k in W)) throw new Error('Spielstand unvollstaendig: ' + k);
    }
    W.journal.forEach((j) => { if (!findEvent(W, j.event)) throw new Error('Journal verweist auf unbekanntes Ereignis'); });
    if (W.player.captive === !W.player.captor) throw new Error('Gefangenschaft inkonsistent');
    return W;
  }

  function validateWorld(W, reg) {
    const errs = [];
    const canon = (id) => { const f = reg.faction(id); return f && f.type === 'FRAKTION'; };
    W.npcs.forEach((n) => {
      if (!reg.entity(n.entity)) errs.push(n.id + ': unbekannte Registerposition ' + n.entity);
      if (!reg.faction(n.faction)) errs.push(n.id + ': unbekannte Fraktion ' + n.faction);
    });
    W.regions.forEach((r) => { if (!canon(r.controller)) errs.push(r.id + ': keine Canon-Fraktion ' + r.controller); });
    return errs;
  }

  const api = { parseCsv, parseStage, hasCombatValue, makeSlug, loadRegistry, createSliceWorld, findNpc, findRegion, findSquad, findEvent,
    togglePerspective, movePlayer, useItem, recordEncounter, reportAggression, reportIncapacitated, advanceWorld, resolveDefeat,
    applyPlayerDamage, releasePlayer, startSkirmishFromNpcs, openTactical, closeTactical, issueOrder, evaluateSkirmish, describeJournal,
    saveWorld, loadWorld, validateWorld, PLATZHALTER: P };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SdV = api;
})(typeof window !== 'undefined' ? window : globalThis);
