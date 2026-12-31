// Gespraech spricht hoerbar mit der richtigen Stimme, verstummt beim Schliessen, Zuruf im Vorbeigehen
const { chromium } = require('playwright'), U = process.argv[2] || 'http://127.0.0.1:8765/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 480, height: 270 } }); let f = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) f++; }; p.on('pageerror', (e) => ok(false, 'Seitenfehler ' + e.message));
  await p.goto(U + 'index.html'); await p.waitForFunction(() => window.__sdv, null, { timeout: 60000 });
  await p.evaluate(() => { const g = __sdv; g.zeichne = () => {}; window.E = g.frame.bind(g); g.frame = () => {}; g.newGame(); g.klang.start(); });
  await p.waitForFunction(() => __sdv.bereit && __sdv.stimme.tab, null, { timeout: 80000 });
  const d = await p.evaluate(() => { const g = __sdv; g.hintQueue = []; g.ui.close(); g.setPaused(false); const l = g.D.locationById.get('west_gate'); g.player.f.x = l.x_m; g.player.f.y = l.y_m; for (let i = 0; i < 150; i++) E(1 / 30);
    const a = [...g.actors.live.values()].find((x) => x.e.role === 'Milizsoldat'); window.A = a; g.ui.dialogue(a, g.D.questById.get('Q01').offer_dialogue); return g.redeRest; });
  ok(d > 8, 'Sprechdauer steuert den Mund: ' + d + ' s');
  await p.waitForFunction(() => __sdv.stimme.jetzt, null, { timeout: 8000 }).catch(() => {}); ok(await p.evaluate(() => !!__sdv.stimme.jetzt && __sdv.stimme.jetzt.s.buffer.duration > 8), 'Aufnahme laeuft');
  const pegel = await p.evaluate(async () => { const K = __sdv.klang, n = K.a.createAnalyser(); K.bStimme.connect(n); const x = new Float32Array(2048); let m = 0; for (let i = 0; i < 15; i++) { await new Promise((r) => setTimeout(r, 100)); n.getFloatTimeDomainData(x); for (const v of x) m = Math.max(m, Math.abs(v)); } return m; });
  ok(pegel > 0.05, 'hoerbar, Pegel ' + pegel.toFixed(2)); ok(await p.evaluate(() => { __sdv.ui.close(); return !__sdv.stimme.jetzt; }), 'verstummt beim Schliessen');
  ok(await p.evaluate(() => { const g = __sdv, n = g.stimme.gesprochen; g.setPaused(false); g.stimme.ruhe = 0; g.stimme.zuruf(A, 'Pass auf, wo du hintrittst.', 45); return g.stimme.ruhe > g.now + 40; }), 'Zuruf mit Ruhezeit');
  await b.close(); process.exit(f ? 1 : 0);
})();
