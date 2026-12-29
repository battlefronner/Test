// Karte und Inventar mit echten Mausklicks. Aufruf: node tests/browser/menue.cjs [url]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1280, height: 900 } }), fehler = []; let schlecht = 0;
  const ok = (v, t) => { console.log((v ? 'PASS ' : 'FAIL ') + t); if (!v) schlecht++; }, ev = (f, a) => p.evaluate(f, a), klick = (a) => p.locator('[data-a="' + a + '"]').first().click();
  p.on('pageerror', (e) => fehler.push(e.message)); p.on('console', (m) => { if (/Figurbild/.test(m.text())) fehler.push(m.text()); });
  await p.goto(process.argv[2] || 'http://127.0.0.1:8765/'); await p.waitForFunction(() => window.__sdv, null, { timeout: 60000 });
  await ev(() => { const g = window.__sdv, e = g.frame.bind(g); window.Z = g.zeichne.bind(g); g.zeichne = () => {}; g.frame = () => {}; window.F = (n) => { for (let i = 0; i < n; i++) e(1 / 30); }; g.newGame(); }); await p.waitForFunction(() => window.__sdv.bereit, null, { timeout: 90000 });
  await ev(() => { const g = window.__sdv, P = g.W.player, f = g.player.f, L = g.D.locationById.get('market'); for (const i of ['start', 'west_gate', 'market', 'miliz_hq']) g.W.knownLocations[i] = true; f.x = L.x_m; f.y = L.y_m - 10; F(20); Z(); /* erst nach einem echten Weltbild zeigt sich, ob das Skelett fuer das Figurbild neu berechnet wird */ Object.assign(P.inventory, { sword: 1, axe: 1, shield: 1, gambeson: 1, bandage: 3, iron: 4 }); g.ui.inventory(); });
  // Inventar
  ok(await ev(() => { const c = document.querySelector('#figur'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n > 5000 && n < c.width * c.height * 0.8; }), 'Figur ist gezeichnet und freigestellt');
  ok(await ev(() => { const g = window.__sdv, h = g.player.h.group; return h.parent === g.world.scene && Math.hypot(h.position.x - g.player.f.x, h.position.z + g.player.f.y) < 1; }), 'Figur steht danach wieder in der Welt');
  ok(await ev(() => { const P = window.__sdv.W.player.inventory; return Object.keys(P).filter((k) => P[k] > 0).every((k) => document.querySelector('[data-a="sel:' + k + '"] svg')); }), 'Jeder Gegenstand hat ein Feld mit Bild');
  await klick('tab:waffen'); ok(await ev(() => !document.querySelector('[data-a="sel:iron"]') && !!document.querySelector('[data-a="sel:axe"]')), 'Reiter filtert');
  await klick('sel:axe'); await klick('eqw:axe'); ok(await ev(() => window.__sdv.W.player.weapon) === 'axe', 'Waffe ausrüsten');
  await klick('sel:sword'); ok(await ev(() => { const D = window.__sdv.D, d = D.weaponById.get('sword').damage - D.weaponById.get('axe').damage; return document.querySelector('.detail').textContent.includes((d > 0 ? '+' : '−') + Math.abs(d)); }), 'Vergleich zur getragenen Waffe stimmt');
  await klick('eqw:fists'); ok(await ev(() => window.__sdv.W.player.weapon) === 'fists', 'Waffe ablegen');
  await klick('tab:schutz'); await klick('sel:gambeson'); await klick('eqa:gambeson'); ok(await ev(() => window.__sdv.W.player.armor) === 'gambeson', 'Rüstung anziehen');
  await klick('sel:shield'); await klick('eqs:shield'); ok(await ev(() => window.__sdv.W.player.shield) === 'shield', 'Schild anlegen');
  await klick('tab:material'); await klick('sel:iron'); await klick('drop:iron'); ok(await ev(() => window.__sdv.W.player.inventory.iron) === 3, 'Ein Stück ablegen'); await klick('dropall:iron'); ok(!(await ev(() => window.__sdv.W.player.inventory.iron)), 'Alle ablegen');
  await klick('close');
  // Karte
  await ev(() => window.__sdv.ui.map()); const box = await p.locator('#karte').boundingBox(), v = () => ev(() => ({ ...window.__sdv.ui.karte.v }));
  ok(await ev(() => { const g = window.__sdv; return g.ui.karte.orte.every((l) => g.W.knownLocations[l.id]) && g.ui.karte.orte.length === 4; }), 'Nur entdeckte Orte eingezeichnet');
  ok(await ev(() => { const g = window.__sdv, K = g.ui.karte, a = K.n.getContext('2d'), f = K.n.width / 8000, al = (l) => a.getImageData(Math.floor(l.x_m * f), Math.floor(K.n.height - l.y_m * f), 1, 1).data[3]; return al(g.D.locationById.get('market')) < 10 && al(g.D.locationById.get('crypt')) > 245; }), 'Unentdecktes ist verdeckt, Entdecktes frei');
  const a = await v(); await p.mouse.move(box.x + 400, box.y + 200); await p.mouse.down(); await p.mouse.move(box.x + 300, box.y + 240, { steps: 4 }); await p.mouse.up(); const c = await v(); ok(Math.abs(c.x - a.x - 100 / a.s) < 5 && Math.abs(c.y - a.y - 40 / a.s) < 5, 'Ziehen verschiebt');
  await p.mouse.wheel(0, -100); await p.waitForTimeout(100); ok((await v()).s > c.s, 'Mausrad vergrößert'); await klick('zm:0.71'); await klick('zm:0.71'); await klick('ich'); const q = await v(), f = await ev(() => ({ x: window.__sdv.player.f.x, y: window.__sdv.player.f.y })); ok(Math.hypot(q.x - f.x, q.y - f.y) < 1, 'Zu mir');
  const t = await ev(() => { const g = window.__sdv, K = g.ui.karte, l = g.D.locationById.get('miliz_hq'); return [K.px(l.x_m), K.py(l.y_m)]; }); await p.locator('.panel').evaluate((e) => { e.scrollTop = 0; }); const bx = await p.locator('#karte').boundingBox(); await p.mouse.click(bx.x + 1 + t[0], bx.y + 1 + t[1]); ok(await ev(() => document.querySelector('.row.an')?.dataset.ort) === 'miliz_hq', 'Ort antippen markiert das Reiseziel');
  ok(!fehler.length, 'Keine Fehler ' + fehler.slice(0, 2).join(' | ')); console.log(schlecht ? schlecht + ' FAIL' : 'ALLE PASS'); await b.close(); process.exit(schlecht ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
