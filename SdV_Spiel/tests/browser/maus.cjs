// Ein Klick muss immer zu einem Hieb mit der gezogenen Waffe fuehren: normal, im Rahmen ohne Mausfang, auf PCs mit Touchbildschirm.
const { chromium } = require('playwright'), http = require('http'), U = process.argv[2] || 'http://127.0.0.1:8765/';
(async () => {
  const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" style="border:0;width:100vw;height:100vh" src="' + U + 'index.html"></iframe>'); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let schlecht = 0;
  await Promise.all([['normal', {}, U + 'index.html'], ['Rahmen ohne Mausfang', {}, 'http://127.0.0.1:' + srv.address().port + '/'], ['Touchbildschirm', { hasTouch: true }, U + 'index.html']].map(async ([name, o, url]) => {
    const c = await b.newContext({ viewport: { width: 480, height: 270 }, ...o }), p = await c.newPage(); await p.goto(url); let f;
    for (let i = 0; i < 80 && !(f = p.frames().find((x) => x.url().includes('index.html'))); i++) await p.waitForTimeout(100);
    await f.waitForFunction(() => window.__sdv, null, { timeout: 60000 });
    await f.evaluate(() => { const g = __sdv; g.zeichne = () => {}; const e = g.frame.bind(g); g.frame = () => {}; window.E = e; g.newGame(); });
    await f.waitForFunction(() => __sdv.bereit, null, { timeout: 80000 });
    await f.evaluate(() => { const g = __sdv, P = g.W.player; g.hintQueue = []; for (let i = 0; i < 20; i++) { E(1 / 60); if (g.ui.panel) { g.ui.close(); g.setPaused(false); } } P.inventory.sword = 1; P.weapon = 'sword'; P.drawn = false; g.player.setWeapon('fists'); });
    await p.mouse.move(200, 135); await p.mouse.click(200, 135);
    await f.waitForFunction(() => document.pointerLockElement || __sdv.fangLos, null, { timeout: 20000 });
    await f.evaluate(() => { const g = __sdv; for (let i = 0; i < 90; i++) { if (g.ui.panel) { g.hintQueue = []; g.ui.close(); g.setPaused(false); } E(1 / 60); } });
    if (await f.evaluate(() => !document.pointerLockElement && !__sdv.fangLos)) { await p.mouse.click(200, 135); await p.waitForTimeout(1500); await f.evaluate(() => { for (let i = 0; i < 90; i++) E(1 / 60); }); }
    await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(60);
    const s = await f.evaluate(() => __sdv.player.f.state + '/' + __sdv.player.f.weaponId), ok = s === 'windup/sword'; if (!ok) schlecht++;
    console.log((ok ? 'OK   ' : 'FEHLT ') + name + ': ' + s);
  }));
  await b.close(); srv.close(); process.exit(schlecht ? 1 : 0);
})();
