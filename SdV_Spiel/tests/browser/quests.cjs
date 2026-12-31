// Alle Auftraege im laufenden Browserspiel: Gespraeche ueber die echten Schaltflaechen, Objekte ueber Halten von E, Uebungskaempfe mit Maus-Aktionen,
// Reisen ueber das Reisesystem (unbekannte Orte: Ortswechsel, wird gezaehlt). Aufruf: node quests.cjs <url> [haupt|1|2|3]  (Teile laufen unabhaengig, zusammen 70 Auftraege)
const { chromium } = require('playwright');
const [url, teil = 'haupt'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Pointer Lock/.test(m.text())) errs.push(m.text()); if (m.text().startsWith('~')) console.log(m.text()); });
  await p.goto(url); await p.waitForFunction(() => window.__sdv);
  const r = await p.evaluate(async (teil) => {
    const g = __sdv, D = g.D; g.zeichne = () => {}; const echt = g.frame.bind(g); g.frame = () => {}; // der Test taktet selbst
    [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Neues Spiel')).click(); document.querySelector('[data-a=weiter]').click(); document.querySelector('[data-a=ohne]').click(); document.querySelector('#vorspann button').click(); while (!g.bereit) await new Promise((r) => setTimeout(r, 50));
    const W = g.W, Z = { reisen: 0, spruenge: 0, ueberfaelle: 0, kaempfe: 0, niederlagen: 0 }, F = (n = 1) => { for (let i = 0; i < n; i++) echt(0.05); };
    const taste = (code, n = 1) => { dispatchEvent(new KeyboardEvent('keydown', { code })); F(n); dispatchEvent(new KeyboardEvent('keyup', { code })); F(1); };
    const klick = (t) => { const x = [...document.querySelectorAll('.panel button')].find((q) => q.textContent.includes(t) && !q.querySelector('.dim')); if (!x) return false; x.click(); return true; };
    const zu = () => { if (g.ui.panel) g.ui.close(); g.setPaused(false); };
    const setze = (x, y) => { g.player.f.x = x; g.player.f.y = y; g.player.z = g.player.groundAt(x, y); g.player.vz = 0; };
    const heil = () => { g.player.f.hp = g.player.f.hpMax; g.player.f.stamina = g.player.f.staminaMax; };
    const geh = (id) => {
      zu(); const ort = W.player.location; if (g.player.underground) { if (id === 'schinder') return; g.useStairs('sewer'); F(2); }
      if (id === 'schinder') { geh('sewer'); const l = D.locationById.get('sewer'); setze(l.x_m, l.y_m); taste('KeyE'); F(3); return; }
      if (W.player.location !== id || !g.lastLoc) { let da = false; if (ort !== id && W.knownLocations[id] && W.player.location) { g.fastTravel(id); da = W.player.location === id; if (da) Z.reisen++; else Z.ueberfaelle++; } if (!da) { Z.spruenge++; const l = D.locationById.get(id); setze(l.x_m + 6, l.y_m - 14); } }
      g.lastLoc = null; F(12); heil();
    };
    const sprich = (rolle, ort) => { zu(); g.afterQuestChange(); geh(ort); const e = Object.values(W.entities).filter((x) => x.role === rolle && x.alive && x.location === ort && x.status !== 'downed'); if (!e.length) return 'keine Rolle ' + rolle + '@' + ort;
      for (const x of e) { if (x.pos) { setze(x.pos.x, x.pos.y - 1.2); F(12); g.actors.scan(g.now); } const a = g.actors.live.get(x.id); if (!a || a.f.state === 'downed') continue; for (const w of [0, 1, 2, 3]) { const u = w * Math.PI / 2; setze(a.f.x - Math.sin(u) * 1.1, a.f.y - Math.cos(u) * 1.1); g.player.yaw = g.player.f.yaw = u; F(1); const c = g.candidates(); if (c && c.kind === 'npc' && c.a.e.role === rolle) { taste('KeyE'); if (g.ui.panel) return null; } } } return 'nicht ansprechbar: ' + rolle + '@' + ort + ' ' + JSON.stringify(e.slice(0, 3).map((x) => { const a = g.actors.live.get(x.id); return a ? [a.intent, a.f.state, a.h.group.visible, !!a.e.hostile, Math.round(Math.hypot(a.f.x - g.player.f.x, a.f.y - g.player.f.y)), (g.candidates() || {}).label] : ['nicht da', x.status, x.location, !!x.following, x.unavailableUntil]; })); };
    const objekt = (id, ort) => { geh(ort); const fx = D.raw.quests.required_fixtures.find((f) => f.id === id), l = D.locationById.get(fx.location); setze(l.x_m + fx.position_offset_m[0] + 0.6, l.y_m + fx.position_offset_m[1]); g.player.yaw = g.player.f.yaw = -Math.PI / 2; /* hinsehen */ F(2); const c = g.candidates(); if (!c || c.kind !== 'fixture') return 'Objekt nicht erreichbar: ' + id + ' (' + (c ? c.label : 'nichts') + ')'; heil(); taste('KeyE', Math.ceil((c.hold || 0) / 0.05) + 3); return null; };
    const HIT = {}; { const o = g.onPlayerHit.bind(g); g.onPlayerHit = (r, x) => { HIT[r.result + (x && x.e && x.e.spar ? '' : '*')] = (HIT[r.result + (x && x.e && x.e.spar ? '' : '*')] || 0) + 1; if (x && x.e && !x.e.spar) HIT['von ' + x.e.role + (x.e.hostile ? ' feindlich' : '') + ' ruf ' + W.player.rep[x.e.faction] + ' ' + x.intent] = 1; HIT.dmg = Math.max(HIT.dmg || 0, r.damage || 0); return o(r, x); }; }
    const kampf = (q, st) => { // liest den Gegner wie ein Spieler: Block, Antippen im letzten Moment, Gegenangriff
      const s = W.quests[q.id], ziel = st.args; Z.kaempfe++; for (const k in HIT) delete HIT[k]; W.player.weapon = W.player.weapon && W.player.weapon !== 'fists' ? W.player.weapon : 'sword'; W.player.inventory.sword = W.player.inventory.sword || 1; if (!W.player.drawn) taste('KeyF');
      for (let i = 0; i < 6000 && s.status === 'Active' && q.steps[s.step] === st; i++) { const a = g.sparring; if (!a) { F(2); const r = sprich(q.giver_role, st.args.location); if (r) return r; if (!klick('Übungskampf')) return 'kein Übungskampf'; Z.kaempfe++; continue; }
        const f = g.player.f, t = s.data.tr || {}, d = Math.hypot(a.f.x - f.x, a.f.y - f.y); g.player.yaw = f.yaw = Math.atan2(a.f.x - f.x, a.f.y - f.y); if (f.hp < f.hpMax * 0.3) heil(); g.input.KeyW = d > 1.2; if (!W.player.drawn && f.state === 'idle') taste('KeyF');
        const will = (t.parry || 0) < (ziel.parry || 0) ? 'parry' : (t.block || 0) < (ziel.block || 0) ? 'block' : 'hit';
        if (will === 'parry' && a.f.state === 'windup') { if (f.state === 'block') { g.player.rmb(false, g.now); } else if ((f.cooldowns.parry || 0) <= g.now && a.f.attack.windup - a.f.t < 0.12) { g.player.rmb(true, g.now); g.player.rmb(false, g.now); } } else if (will === 'block') { if (f.state === 'idle') g.player.rmb(true, g.now); } else if (will === 'hit') { if (f.state === 'block') g.player.rmb(false, g.now); if (d < 2 && f.state === 'idle') { g.player.lmb(true, g.now); g.player.lmb(false, g.now); } }
        F(1); }
      if (s.status === 'Active' && q.steps[s.step] === st) console.log('~ Kampf unfertig ' + JSON.stringify([s.data.tr, HIT, g.sparring && [g.sparring.intent, g.sparring.f.state, Math.hypot(g.sparring.f.x - g.player.f.x, g.sparring.f.y - g.player.f.y)], g.player.f.state, g.player.f.weaponId])); g.input.KeyW = false; if (g.player.f.state === 'block') g.player.rmb(false, g.now + 1); F(20); return null; };
    const schritt = (q) => { const s = W.quests[q.id], st = q.steps[s.step], a = st.args, sitz = q.offer_location; let r;
      switch (st.event) {
        case 'enter_location': case 'time_and_location': if (a.days_since_main) while ((W.time - W.flags.main_completed_time) / 86400 < a.days_since_main) warte(8); if (W.player.location === a.location) geh('sewer'); geh(a.location); if (a.subzone) { const l = D.locationById.get(a.location); setze(l.x_m + 3, l.y_m + 3); g.lastSub = null; F(3); } return null;
        case 'dialogue_complete': for (const rolle of a.role ? [a.role] : a.role_any) { r = sprich(rolle, a.location || sitz); if (!r) { if (klick(st.objective)) return null; r = 'Berichtoption fehlt bei ' + rolle; } } return r;
        case 'inspect': case 'retrieve': case 'interact': return objekt(a.object, a.location);
        case 'choice_resolved': { if (a.choice === 'q01_supply') objekt('q01_supply_crate', 'west_farm'); if (a.choice === 'q02_help') { geh('miliz_hq'); const x = g.world.stations.find((o) => o.id === 'infirmary'); setze(x.x, x.y); F(1230); }
          const n = q.steps[s.step + 1], sp = [[q.giver_role, sitz]]; if (n) for (const x of n.args.role ? [n.args.role] : n.args.role_any || []) sp.push([x, n.args.location || sitz]); for (const [x, o] of sp) { r = sprich(x, o); if (r) continue; if (klick(q.title + ' – ')) return null; r = 'keine Wahl bei ' + x; } return r; }
        case 'visit_all': for (const id of a.stations) { geh(a.locations[0]); const x = g.world.stations.find((o) => o.id === id); setze(x.x, x.y); F(3); } return null;
        case 'known_facts_count': case 'known_fact': for (const f of D.raw.dialogue_facts.facts.filter((f) => (a.facts || [a.fact]).includes(f.id) && !W.knowledge[f.id])) { if (f.location === 'schinder' && !W.knownLocations.schinder) { sprich('Kanallotse', 'sewer'); klick('Weg zum Schinder'); } r = sprich(f.role, f.location); if (!r) klick('Nach Neuigkeiten'); if (s.step !== q.steps.indexOf(st) || s.status !== 'Active') break; } return null;
        case 'contact_count': for (const f of D.factions) { if ((a.exclude || []).includes(f.id) || q.steps[s.step] !== st) continue; for (const e of Object.values(W.entities).filter((x) => x.faction === f.id && x.alive && x.location && x.id === W.factions[f.id].leader)) if (!sprich(e.role, e.location) && klick('Um Unterstützung bitten')) break; } return null;
        case 'route_stabilized_count': for (const x of a.routes) if (W.edges[x]) W.edges[x].safety = Math.max(W.edges[x].safety, a.safety_min); g.afterQuestChange(); geh('miliz_hq'); return 'Abk';
        case 'delivery_complete': r = W.player.questItems[a.quest_item] ? null : objekt(a.quest_item, a.origin); if (r) return r; geh(a.destination); return null;
        case 'escort_complete': r = sprich(q.giver_role, a.origin); if (r) return r; if (!klick('Geleit nach')) return 'kein Geleit'; for (let i = 0; i < 4 && W.player.escort; i++) geh(a.destination); return null;
        case 'training_complete': if (!a.spell) return kampf(q, st); r = sprich(q.giver_role, a.location); if (r) return r; if (!klick('leihen')) return 'kein Leihzauber'; F(25); for (let i = 0; i < 12 && q.steps[s.step] === st; i++) { taste('KeyX'); F(260); } return W.player.spells.includes(a.spell) ? 'dauerhaft gelernt!' : null;
        case 'guard_duration': geh(a.location); for (let i = 0; i < (a.seconds + 3) * 20 && q.steps[s.step] === st; i++) { if (i % 100 === 0) heil(); F(1); if (W.player.location !== a.location) geh(a.location); } return null;
        case 'stealth_observe': { geh(a.location); const l = D.locationById.get(a.location); for (const [dx, dy] of [[0, -28], [28, 0], [-28, 0], [0, 28], [20, -20], [-20, 20]]) { setze(l.x_m + dx, l.y_m + dy); g.detect = 0; g.input.KeyC = true; for (let i = 0; i < (a.seconds + 3) * 20 && q.steps[s.step] === st; i++) F(1); g.input.KeyC = false; F(1); if (q.steps[s.step] !== st) break; } return null; }
      } return 'unbekannt: ' + st.event; };
    const warte = (h) => { zu(); g.actors.flushAll(); g.player.syncToWorld(); __rest(D, W, h, { location: W.player.location }); g.actors.clear(); g.player.loadFromWorld(); F(2); };
    window.__rest = (await import('./src/core/interact.js')).rest;
    const fertig = (q) => W.quests[q.id].status === 'Completed' || (W.quests[q.id].completions || 0) >= 1, offen = {};
    const meine = D.quests.filter((q) => { const n = /^F(\d\d)/.exec(q.id); if (teil === 'haupt') return !n || n[1] === '19'; return q.id === 'Q01' || (n && n[1] !== '19' && Math.floor((+n[1] - 1) / 6) + 1 === +teil); });
    const vor = Object.getPrototypeOf(g).handleDefeat; g.handleDefeat = function () { Z.niederlagen++; return vor.call(this); };
    for (let runde = 0; runde < 60 && meine.some((q) => !fertig(q) && !offen[q.id]); runde++) { let was = false;
      for (const q of meine) { if (fertig(q) || offen[q.id]) continue; const s = W.quests[q.id]; let v = 0;
        for (let i = 0; i < 24 && !fertig(q); i++) { const vorher = s.status + s.step; if (s.status === 'Locked') break; let r = null; try { if (W.player.captive) { warte(8); W.player.captive = null; }
            if (s.status === 'Offered') { r = sprich(q.giver_role, q.offer_location); if (!r && !(klick('Auftrag: ' + q.title) && klick('Annehmen'))) r = 'kein Angebot'; } else if (s.status === 'Ready') { r = sprich(q.giver_role, q.offer_location); if (!r && !klick('Abgeben: ' + q.title)) r = 'keine Abgabe'; } else if (s.status === 'Active') r = schritt(q); else { warte(7); r = 'Ersatz abgewartet'; } } catch (e) { r = 'Ausnahme ' + e.message + ' ' + (e.stack || '').split('\n')[1]; }
          if (vorher === s.status + s.step && !fertig(q)) { if (++v >= 3) { offen[q.id] = s.status + ' ' + (q.steps[s.step] || {}).event + ': ' + (r || 'kein Fortschritt') + ' [' + W.player.location + ']'; break; } if (r) warte(3); } else { v = 0; was = true; } }
        console.log('~ ' + q.id + ' ' + s.status + ' ' + (offen[q.id] || '') + ' ' + Math.round(performance.now() / 1000) + 's'); await new Promise((r) => setTimeout(r)); }
      if (!was) break; }
    return { zahl: meine.length, fertig: meine.filter(fertig).length, offen, Z, rest: meine.filter((q) => !fertig(q)).map((q) => q.id) };
  }, teil);
  const gut = r.fertig === r.zahl && !errs.length;
  console.log((gut ? 'PASS ' : 'FAIL ') + 'Teil ' + teil + ': ' + r.fertig + '/' + r.zahl + ' Aufträge im Browser abgeschlossen ' + JSON.stringify(r.Z)); for (const id of r.rest) console.log('OFFEN ' + id + ' ' + (r.offen[id] || 'nicht freigeschaltet'));
  if (errs.length) console.log('Fehler: ' + errs.slice(0, 5).join(' | ')); console.log(gut ? 'ALLE PASS' : 'FEHLER'); await b.close(); process.exit(gut ? 0 : 1);
})();
