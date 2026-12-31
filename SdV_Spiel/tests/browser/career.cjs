const { chromium } = require('playwright'); const fs = require('fs'); const SP = process.argv[2];
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ body: fs.readFileSync(SP + '/npm3/node_modules/three/build/three.min.js'), contentType: 'application/javascript' }));
  await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForFunction(() => window.__sdv);
  // Software-Renderer: hoechstens alle 3 s ein Bild zeichnen, die Spiellogik laeuft voll (window.__voll schaltet das ab)
  await p.evaluate(() => { const g = window.__sdv, z = g.zeichne.bind(g); let t = -1e9; g.zeichne = () => { if (window.__voll) z(); else if (performance.now() - t > 3000) { z(); const gl = g.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); t = performance.now(); } /* erst weiterzaehlen, wenn das Bild fertig ist */ }; });
  await p.click('text=Neues Spiel'); await p.click('[data-a=weiter]'); await p.click('[data-a=ohne]'); await p.click('#vorspann button'); await p.waitForTimeout(300);
  const ev = (fn, a) => p.evaluate(fn, a);
  await ev(() => { const g = window.__sdv, W = g.W, D = g.D; g.ui.close(); g.setPaused(false); g.hintQueue = []; W.time = 12 * 3600;
    window.F = (n) => { const r = g.renderer.render; g.renderer.render = () => {}; for (let i = 0; i < n; i++) g.frame(0.05); g.renderer.render = r; };
    window.talk = (role) => { g.ui.close(); g.actors.scan(g.now); const a = [...g.actors.live.values()].find((x) => x.e.role === role); if (!a) return 'kein ' + role + ': ' + [...new Set([...g.actors.live.values()].map((x) => x.e.role))].join(','); g.ui.dialogue(a); return 'ok'; };
    window.pick = (t) => { const bt = [...document.querySelectorAll('.panel button')].find((x) => x.textContent.includes(t) && !x.disabled); if (!bt) return false; bt.click(); return true; };
    const l = D.locationById.get('miliz_hq'); g.player.f.x = l.x_m; g.player.f.y = l.y_m - 20; g.player.z = g.terrain.height(g.player.f.x, g.player.f.y); F(15);
    W.player.rep[17] = 30; W.player.skills.onehand = 40; W.quests.F17.status = 'Completed'; });
  console.log(await ev(() => talk('Miliz-Hauptmann')));
  ok(await ev(() => pick('Beitritt zu')), 'Beitrittsoption beim Hauptmann');
  await p.screenshot({ path: SP + '/v17test/c01_beitritt.png' });
  ok(await ev(() => pick('Beitreten')) && await ev(() => window.__sdv.W.player.faction === 17), 'beigetreten');
  ok(await ev(() => pick('Beförderung erbitten')) && await ev(() => window.__sdv.W.player.rank === 2), 'befoerdert auf Rang 2');
  // Handwerk beim Feldscher (Heilstube)
  await ev(() => { window.__sdv.W.player.inventory.cloth = 2; window.__sdv.W.player.inventory.herbs = 2; });
  const who = await ev(() => { const g = window.__sdv; g.ui.close(); g.actors.scan(g.now); const a = [...g.actors.live.values()].find((x) => /Feldscher|Lichtpriester/.test(x.e.role)); if (!a) return null; g.ui.dialogue(a); return a.e.role; });
  console.log('Heiler:', who);
  ok(!!who && await ev(() => pick('Werkstatt nutzen')), 'Werkstatt-Option');
  ok(await ev(() => pick('Herstellen')) && await ev(() => (window.__sdv.W.player.inventory.bandage || 0) >= 2), 'Verband hergestellt');
  await p.screenshot({ path: SP + '/v17test/c02_werkstatt.png' });
  // Schleich-Anzeige
  await ev(() => { const g = window.__sdv; g.ui.close(); g.input.KeyC = true; F(40); });
  ok(await ev(() => typeof window.__sdv.detect === 'number' && /Entdeck/.test(document.querySelector('#info').textContent)), 'Entdeckungsanzeige beim Ducken (' + await ev(() => Math.round(window.__sdv.detect)) + ' %)');
  ok(errs.length === 0, 'keine Browserfehler ' + errs.slice(0, 3).join(' | '));
  console.log(fails ? fails + ' FEHLER' : 'ALLE PASS'); await b.close(); process.exit(fails ? 1 : 0);
})();
