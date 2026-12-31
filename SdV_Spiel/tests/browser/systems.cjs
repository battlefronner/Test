// Neue Systeme im echten Spiel. Aufruf: node systems.cjs <url> <three.min.js> <ausgabeordner>
const { chromium } = require('playwright'); const fs = require('fs');
const [url, three, out] = process.argv.slice(2);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ body: fs.readFileSync(three), contentType: 'application/javascript' }));
  await p.goto(url); await p.waitForFunction(() => window.__sdv);
  // Software-Renderer: hoechstens alle 3 s ein Bild zeichnen, die Spiellogik laeuft voll (window.__voll schaltet das ab)
  await p.evaluate(() => { const g = window.__sdv, z = g.zeichne.bind(g); let t = -1e9; g.zeichne = () => { if (window.__voll) z(); else if (performance.now() - t > 3000) { z(); const gl = g.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); t = performance.now(); } /* erst weiterzaehlen, wenn das Bild fertig ist */ }; });
  await p.click('text=Neues Spiel'); await p.click('[data-a=weiter]'); await p.click('[data-a=ohne]'); await p.click('#vorspann button'); await p.waitForTimeout(300);
  const ev = (fn, a) => p.evaluate(fn, a), shot = (n) => p.screenshot({ path: out + '/' + n + '.png' });
  await ev(async () => { const g = window.__sdv, W = g.W, D = g.D; g.ui.close(); g.hintQueue = []; g.setPaused(false);
    window.F = (n) => { const r = g.renderer.render; g.renderer.render = () => {}; for (let i = 0; i < n; i++) g.frame(0.05); g.renderer.render = r; };
    window.pick = (t) => { const x = [...document.querySelectorAll('.panel button')].find((q) => q.textContent.includes(t) && !q.disabled); if (!x) return false; x.click(); return true; };
    window.go = (id, dx = 0, dy = -20) => { const l = D.locationById.get(id); g.ui.close(); g.actors.flushAll(); g.actors.clear(); g.player.f.x = l.x_m + dx; g.player.f.y = l.y_m + dy; g.player.z = g.terrain.height(g.player.f.x, g.player.f.y); F(14); };
    window.act = (f) => [...g.actors.live.values()].find(f);
    window.M = { sys: await import('./src/core/systemic.js'), war: await import('./src/core/war.js'), w: await import('./src/core/world.js'), s: await import('./src/core/services.js'), soc: await import('./src/core/social.js') };
    W.time = 12 * 3600; W.player.cash = 5000; });
  // Prolog
  ok(await ev(() => { go('west_farm', -5, 0); return [...__sdv.actors.live.values()].filter((a) => a.e.id.startsWith('prolog:')).length; }) === 2, 'zwei Zombies am Westhof (Spec 05)');
  await shot('s1_westhof');
  // Systemischer Auftrag
  ok(await ev(() => { const g = __sdv, W = g.W; __sdv.player.f.hp = 100; go('miliz_hq'); for (const a of g.actors.live.values()) { const o = M.sys.offerSystemic(g.D, W, { entityId: a.e.id, role: a.e.role, faction: a.e.faction }, 'miliz_hq'); if (o && o.kind === 'delivery') { g.ui.dialogue(a); window.O = o; return pick('Arbeit: Lieferung') && pick('Annehmen'); } } return 'keine Lieferung angeboten'; }) === true, 'Lieferauftrag im Gespräch angenommen');
  ok(await ev(() => { const g = __sdv, W = g.W; if (!window.O) return false; const c = W.player.cash, x = W.player.xp + W.player.level * 1e4; go(O.dest); return O.status === 'done' && W.player.cash === c + O.copper && W.player.xp + W.player.level * 1e4 > x; }), 'Lieferung bezahlt, Erfahrung gutgeschrieben');
  // Besiegter: verschonen, rivalisieren
  ok(await ev(() => { const g = __sdv; go('merc_hq'); window.V = act((a) => a.p.ai_role === 'melee' && !a.e.unique && !a.e.mandatory); if (!V) return false; V.lastHitByPlayer = true; V.f.hp = 0; V.f.state = 'downed'; F(2); g.player.f.x = V.f.x + 1; g.player.f.y = V.f.y; const c = g.candidates(); if (!c || c.kind !== 'downed') return false; g.interact(c); return true; }), 'Besiegter liegt am Boden, Auswahl erscheint');
  await shot('s2_besiegt');
  ok(await ev(() => pick('Ausrauben') && V.e.alive && V.e.rel < 0 && V.f.state === 'idle'), 'Ausrauben: Person lebt, Beziehung sinkt');
  ok(await ev(() => { M.soc.remember(__sdv.W, V.e.id, { rel: -30, what: 'Test' }); return V.e.rival === true; }), 'wird zum Rivalen');
  // Reiten
  ok(await ev(() => { const g = __sdv; M.s.rentMount(g.W); go('west_farm', -40, -30); g.W.player.protectedUntil = 1e12; const run = () => { const x = g.player.f.x, y = g.player.f.y; g.input.KeyW = true; F(45); g.input.KeyW = false; return Math.hypot(g.player.f.x - x, g.player.f.y - y); }; const a = run(); g.player.toggleMount(); const c = run(); window.MT = g.player.mounted; return MT && c > a * 1.6; }), 'Reiten ist deutlich schneller');
  await ev(() => { __sdv.frame(0.05); }); await shot('s3_reiten'); await ev(() => __sdv.player.toggleMount());
  // Waffensatz, Fixierung
  ok(await ev(() => { const g = __sdv, P = g.W.player; P.inventory.sword = 1; P.inventory.bow = 1; P.weapon = 'sword'; P.drawn = true; P.weaponSet2 = { weapon: 'bow', shield: 'none' }; g.player.f.state = 'idle'; g.player.setWeapon('sword'); g.player.swapWeapons(); return P.weapon === 'bow' && g.player.f.weaponId === 'bow'; }), 'Waffensatz gewechselt');
  // Verband ueber Zeit
  ok(await ev(() => { const g = __sdv; g.player.f.hp = 40; g.W.player.inventory.bandage = 1; g.useItem('bandage'); const h = g.player.f.hp; F(40); const m = g.player.f.hp; F(60); return h === 40 && m > 45 && m < 56 && g.player.f.hp > 58; }), 'Verband heilt über 4 Sekunden');
  // Schlacht mit sichtbaren Truppen
  const bt = await ev(() => { const g = __sdv, W = g.W, D = g.D; W.war = W.war || { campaigns: [], seq: 0, since: {}, lastHorde: W.time }; for (const q of ['Q01', 'Q02', 'Q03']) W.quests[q].status = 'Completed'; const k = M.w.relKey(3, 1); W.relations[k].war = true; const c = M.war.startCampaign(D, W, k); if (!c) return null; c.arrive = W.time; M.war.campaignTick(D, W); window.C = c; window.N0 = c.att.initial + c.b.initial; go(c.loc, 0, -45); F(30); return { loc: c.loc, phase: c.phase, a: c.att.initial, b: c.b.initial, live: [...g.actors.live.values()].filter((a) => a.e.battle).length }; });
  console.log(JSON.stringify(bt)); ok(bt && bt.live >= 12, 'Schlacht: Truppen stehen sich sichtbar gegenüber');
  await ev(() => { F(60); __sdv.player.yaw = 0; __sdv.frame(0.05); }); await shot('s4_schlacht');
  const cnt = await ev(() => { const c = C, s = (S) => Object.values(S.roster).reduce((x, y) => x + y, 0) + Object.values(S.back || {}).reduce((x, y) => x + y, 0) + S.dead; F(200); go('start'); F(40); const d = c.done ? 'entschieden' : 'läuft', left = Object.keys(__sdv.W.entities).filter((i) => i.startsWith('bat:') && !__sdv.W.entities[i].met).length; return { d, sum: c.done ? null : s(c.att) + s(c.b), n0: N0, left, dead: c.att.dead + c.b.dead }; });
  console.log(JSON.stringify(cnt)); ok(cnt.left === 0 && (cnt.sum === null || cnt.sum === cnt.n0), 'nach dem Verlassen sind alle Köpfe verbucht, keine Figur bleibt übrig');
  // Kredit, Journal, Suche, Schrift
  ok(await ev(() => { const g = __sdv; g.ui.loan(act(() => true) || { e: { role: 'Zinswächter' } }); return true; }), 'Kreditdialog öffnet'); await ev(() => __sdv.ui.close());
  for (const t of ['quests', 'people', 'rep', 'places', 'world', 'rumor', 'recipes', 'char']) await ev((x) => __sdv.ui.journal(x), t);
  await ev(() => __sdv.ui.journal('places')); await p.fill('#jsearch', 'westtor'); ok(await ev(() => [...document.querySelectorAll('.jrow')].every((r) => r.hidden === !r.textContent.toLowerCase().includes('westtor')) && !!__sdv.ui.panel), 'Journal: Suche filtert, Tippen löst keine Spieltasten aus');
  await shot('s5_journal');
  await ev(() => { __sdv.ui.close(); const s = __sdv.settings; s.fontScale = 140; s.colorBlind = true; __sdv.applySettings(); F(2); __sdv.frame(0.05); }); await shot('s6_barrierefrei');
  ok(await ev(() => parseFloat(getComputedStyle(document.body).fontSize) > 19 && document.body.classList.contains('cb')), 'Schriftgröße 140 % und Farbblind-Modus');
  // Speichern und Laden mit neuen Daten
  ok(await ev(() => { const g = __sdv; g.save('slot3'); const raw = localStorage.getItem('sdv17:slot3'); const n = Object.keys(g.W.entities).length, c = g.W.player.cash; g.W.player.cash = 0; g.load('slot3'); return raw.startsWith('LZ1') && raw.length < 80000 && g.W.player.cash === c && Object.keys(g.W.entities).length === n; }), 'komprimierter Spielstand lädt vollständig (' + await ev(() => Math.round(localStorage.getItem('sdv17:slot3').length / 1024)) + ' KB)');
  ok(errs.length === 0, 'keine Browserfehler ' + errs.slice(0, 4).join(' | '));
  console.log(fails ? fails + ' FEHLER' : 'ALLE PASS'); await b.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('ABBRUCH', e.message.slice(0, 600)); process.exit(1); });
