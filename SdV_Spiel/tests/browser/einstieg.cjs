// Erste Spielstunde: Auftragstext, Gespraechsbild, Westhof, Wegrand, Meldungen und Hinweise. Aufruf: node tests/browser/einstieg.cjs [url]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 400 } }), errs = []; let schlecht = 0;
  const ok = (c, t) => { console.log((c === true ? 'PASS ' : 'FAIL ') + t + (c === true ? '' : ' → ' + JSON.stringify(c))); if (c !== true) schlecht++; };
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(process.argv[2] || 'http://127.0.0.1:8765/'); await p.waitForFunction(() => window.__sdv, null, { timeout: 60000 });
  await p.evaluate(() => { const g = __sdv, e = g.frame.bind(g); g.zeichne = () => {}; g.frame = () => {}; window.F = (n) => { for (let i = 0; i < n; i++) e(1 / 30); }; const n = g.ui.notify.bind(g.ui); window.LOG = []; g.ui.notify = (m) => { LOG.push(m); n(m); }; g.newGame(); });
  await p.waitForFunction(() => __sdv.bereit, null, { timeout: 90000 });
  await p.evaluate(() => {
    const g = __sdv, f = g.player.f; g.ui.close(); g.setPaused(false);
    window.geh = (x, y) => { g.ui.close(); f.x = x; f.y = y; f.hp = f.hpMax; g.player.z = -1e9; for (let i = 0; i < 12; i++) g.world.updateChunks(x, y); F(20); };
    window.rede = (rolle) => { const a = [...g.actors.live.values()].filter((o) => o.e.role === rolle && o.f.state !== 'downed').sort((o, q) => Math.hypot(o.f.x - f.x, o.f.y - f.y) - Math.hypot(q.f.x - f.x, q.f.y - f.y))[0]; window.A = a; g.ui.dialogue(a); F(10); return a; };
    window.waehl = (t) => { const k = [...document.querySelectorAll('.panel button')].find((o) => o.textContent.includes(t)); if (!k) return false; k.click(); F(3); return document.querySelector('.panel') ? document.querySelector('.panel').textContent : ''; };
    window.q = (id) => g.W.quests[id];
  });
  const ev = (f, a) => p.evaluate(f, a);
  ok(await ev(() => { F(60); return !/Entdeck/.test(document.querySelector('#info').textContent) || document.querySelector('#info').textContent; }), 'Auf offener Straße keine Entdeckungsanzeige');
  let o = await ev(() => { const g = __sdv, S = g.world.wegstellen, wege = g.D.edges.filter((e) => e.type !== 'tunnel').map((e) => [g.D.locationById.get(e.a), g.D.locationById.get(e.b)]); let eng = 99; for (const [x, y] of S) for (const [a, c] of wege) { const dx = c.x_m - a.x_m, dy = c.y_m - a.y_m, t = Math.max(0, Math.min(1, ((x - a.x_m) * dx + (y - a.y_m) * dy) / (dx * dx + dy * dy))); eng = Math.min(eng, Math.hypot(x - a.x_m - dx * t, y - a.y_m - dy * t)); } return { n: S.length, start: S.filter((s) => s[1] > 3480 && s[1] < 3520 && s[0] > 1250 && s[0] < 2250).length, eng }; });
  ok((o.n >= 60 && o.start >= 4 && o.eng > 6.5) || o, 'Wegrand: ' + o.n + ' Halte an den Landstraßen, ' + o.start + ' bis zum Westtor, kein Weg verstellt');
  o = await ev(() => { geh(1250, 3500); const g = __sdv, f = g.player.f; let zeit = 0; for (; zeit < 200 && f.x < 2235; zeit++) { g.player.yaw = Math.atan2(2240 - f.x, 3500 - f.y); g.input.KeyW = g.input.ShiftLeft = true; f.stamina = f.staminaMax; f.hp = f.hpMax; F(30); } g.input.KeyW = g.input.ShiftLeft = false; return { x: Math.round(f.x), zeit }; }); ok(o.x >= 2235 || o, 'Weg vom Start zum Westtor geradeaus begehbar (' + o.zeit + ' s im Lauf)');
  o = await ev(() => { geh(2215, 3500); const a = rede('Milizsoldat'), t = waehl('Sprich mit der Wache'); return { t, waffe: a.h.weapon ? a.h.weapon.visible : false, schild: a.h.schild ? a.h.schild.visible : false }; });
  ok((/Auf dem Westweg liegt eine umgestürzte Lieferung/.test(o.t) && /◆ Untersuche die Lieferung/.test(o.t)) || o, 'Torwache spricht ihren Auftragstext und nennt den nächsten Schritt'); ok((!o.waffe && !o.schild) || o, 'Waffe und Schild verdecken das Gesicht nicht');
  ok(await ev(() => { __sdv.ui.close(); F(5); return (!A.h.schild || A.h.schild.visible) && (!A.h.weapon || A.h.weapon.visible); }), 'Nach dem Gespräch sind Waffe und Schild wieder da');
  o = await ev(() => { geh(1749, 3242.6); F(40); const g = __sdv, m = g.fixtureMeshes.get('q01_supply_crate'), c = g.candidates(); return { teile: m ? m.children.length : 0, text: c && c.label }; }); ok((o.teile >= 3 && o.text === 'Untersuchen: Vorratslieferung') || o, 'Lieferung liegt als Kiste am Westhof und ist zu untersuchen');
  o = await ev(() => { const g = __sdv; g.interact(g.candidates()); F(5); const c = g.candidates(); g.interact(c); F(45); return { traegt: !!g.W.player.questItems.q01_supply_crate, da: g.fixtureMeshes.has('q01_supply_crate') }; }); ok((o.traegt && !o.da) || o, 'Aufgenommene Lieferung ist vom Hof verschwunden');
  o = await ev(() => { geh(2520, 3640); rede('Miliz-Hauptmann'); const erste = document.querySelector('.panel button').textContent; waehl('Lieferung zurückbringen'); LOG.length = 0; const t = waehl('Melde dich'); return { erste, t, n: LOG.filter((m) => /verfügbar/.test(m)), st: q('Q01').status }; });
  ok(/Vor den Toren/.test(o.erste) || o.erste, 'Antworten zum laufenden Auftrag stehen vor neuer Arbeit'); ok((o.n.length <= 4 && /weitere Aufträge/.test(o.n.join())) || o, 'Freigeschaltete Aufträge gebündelt gemeldet (' + o.n.length + ' Meldungen)');
  ok(await ev(() => { __sdv.ui.close(); LOG.length = 0; F(600); return LOG.some((m) => /Du trägst eine Waffe bei dir/.test(m)) || LOG; }), 'Hinweis auf die erhaltene Waffe');
  ok(!errs.length || errs.slice(0, 3), 'Keine Fehler'); console.log(schlecht ? schlecht + ' FAIL' : 'ALLE PASS'); await b.close(); process.exit(schlecht ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
