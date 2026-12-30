// Startbildschirm mit Name und Vorgeschichte: Anzeige, Wirkung, Speichern. Aufruf: node tests/browser/herkunft.cjs [url] [bild]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; let schlecht = 0;
  const ok = (c, t) => { console.log((c === true ? 'PASS ' : 'FAIL ') + t + (c === true ? '' : ' → ' + JSON.stringify(c))); if (c !== true) schlecht++; };
  p.on('pageerror', (e) => errs.push(e.message)); const ev = (f, a) => p.evaluate(f, a);
  await p.goto(process.argv[2] || 'http://127.0.0.1:8765/'); await p.waitForFunction(() => window.__sdv && document.querySelector('[data-a=new]'), null, { timeout: 60000 });
  await ev(() => { __sdv.zeichne = () => {}; }); await p.locator('[data-a=new]').click();
  ok(await ev(() => document.querySelectorAll('.herkunft [data-a^="w:"]').length === 9), 'Neun Vorgeschichten zur Wahl');
  await p.locator('#heldname').fill('Weda <b>'); await p.keyboard.press('KeyE'); await p.keyboard.press('Space');
  await p.locator('[data-a="w:jaeger"]').click();
  ok(await ev(() => /Wilderer/.test(document.querySelector('.blatt').textContent) && /Bogen/.test(document.querySelector('.blatt').textContent) && /Königreich Draevenmark/.test(document.querySelector('.blatt').textContent)), 'Blatt zeigt Fertigkeit, Gegenstand und Ruf');
  ok(await ev(() => document.querySelector('#heldname').value.startsWith('Weda')), 'Name bleibt beim Umwählen stehen');
  ok(await ev(() => { const r = document.querySelector('[data-a=los]').getBoundingClientRect(); return (r.bottom <= innerHeight && r.top >= 0) || [r.top, r.bottom]; }), 'Beginnen ohne Rollen erreichbar');
  if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
  await p.locator('[data-a=los]').click(); await p.waitForFunction(() => __sdv.bereit, null, { timeout: 90000 });
  const o = await ev(() => { const g = __sdv, P = g.W.player; return { n: P.name, b: P.skills.bow, w: P.weapon, a: P.staminaMax, f: g.player.f.staminaMax, pfeile: P.inventory.arrow, ruf: P.rep[1], geld: P.cash }; });
  ok((o.n.startsWith('Weda') && !/[<>]/.test(o.n) && o.b === 20 && o.w === 'bow' && o.a === 115 && o.f === 115 && o.pfeile === 15 && o.ruf === -10 && o.geld === 0) || o, 'Wahl wirkt im Spiel');
  ok(await ev(() => { const g = __sdv; g.save('slot1'); g.W.player.name = 'x'; g.load('slot1'); return g.W.player.herkunft === 'jaeger' && g.W.player.name.startsWith('Weda'); }), 'Vorgeschichte übersteht Speichern und Laden');
  ok(await ev(() => { __sdv.ui.journal('skills'); return /Weda/.test(__sdv.ui.panel.textContent) && /Wilderer/.test(__sdv.ui.panel.textContent) || __sdv.ui.panel.textContent.slice(0, 300); }), 'Charakterblatt nennt Name und Vorgeschichte');
  ok(!errs.length || errs.slice(0, 3), 'Keine Fehler'); console.log(schlecht ? schlecht + ' FAIL' : 'ALLE PASS'); await b.close(); process.exit(schlecht ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
