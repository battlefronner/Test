// Startbildschirm: Vorgeschichte in Etappen, Blatt, Wirkung, Speichern. Aufruf: node tests/browser/herkunft.cjs [url] [bildordner]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; let schlecht = 0;
  const ok = (c, t) => { console.log((c === true ? 'PASS ' : 'FAIL ') + t + (c === true ? '' : ' → ' + JSON.stringify(c))); if (c !== true) schlecht++; };
  p.on('pageerror', (e) => errs.push(e.message)); const ev = (f, a) => p.evaluate(f, a), k = (a) => p.locator('[data-a="' + a + '"]').click(), blatt = () => ev(() => document.querySelector('#blatt').textContent), bild = async (n) => { if (process.argv[3]) await p.screenshot({ path: process.argv[3] + '/' + n + '.png' }); };
  await p.goto(process.argv[2] || 'http://127.0.0.1:8765/'); await p.waitForFunction(() => window.__sdv && document.querySelector('[data-a=new]'), null, { timeout: 60000 });
  await ev(() => { __sdv.zeichne = () => {}; }); await k('new');
  ok(await ev(() => document.querySelector('[data-a=weiter]').disabled && document.querySelectorAll('.etappen li').length === 7), 'Sieben Schritte, ohne Wahl kein Weiter');
  const weg = ['jaeger', 'auge', 'treiber', 'wilderer', 'erbe', 'leise']; let sichtbar = true;
  for (let i = 0; i < weg.length; i++) { await k('w:' + weg[i]); await bild('h' + i); sichtbar = sichtbar && await ev(() => { const r = document.querySelector('[data-a=weiter]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }); if (i === 3) { const t = await blatt(); ok((/Bogen/.test(t) && /Pfeil ×25/.test(t) && /Gambeson/.test(t) && /Königreich Draevenmark/.test(t)) || t, 'Blatt zeigt Waffe, Munition, Rüstung und Ruf'); } await k('weiter'); }
  ok(sichtbar, 'Weiter in jeder Etappe ohne Rollen erreichbar');
  await k('zurueck'); ok(await ev(() => document.querySelector('[data-a="w:leise"]').getAttribute('aria-pressed') === 'true'), 'Zurück behält die Wahl'); await k('weiter');
  await p.locator('#heldname').fill('Weda <b>'); await p.keyboard.press('KeyE'); await p.keyboard.press('Space'); await bild('h6');
  ok(await ev(() => /Leise Sohlen/.test(document.querySelector('#blatt').textContent) && /Jäger/.test(document.querySelector('.herkunft').textContent)), 'Abschlussblatt fasst alles zusammen');
  await k('los'); await p.waitForFunction(() => __sdv.bereit, null, { timeout: 90000 });
  const o = await ev(() => { const g = __sdv, P = g.W.player; return { n: P.name, b: P.skills.bow, w: P.weapon, r: P.armor, a: P.staminaMax, f: g.player.f.staminaMax, i: P.inventory, ruf: P.rep[1], geld: P.cash, t: P.talent }; });
  ok((o.n.startsWith('Weda') && !/[<>]/.test(o.n) && o.b === 25 && o.w === 'bow' && o.r === 'gambeson' && o.a === 125 && o.f === 125 && o.i.arrow === 25 && o.i.sling === 1 && o.ruf === -6 && o.geld === 65 && o.t === 'leise') || o, 'Wahl wirkt im Spiel');
  ok(await ev(() => { const g = __sdv, k0 = g.tragkraft(); g.W.player.talent = 'packesel'; const k1 = g.tragkraft(); g.W.player.talent = 'zaeh'; g.player.regen = []; g.player.addRegen('bandage', 20, 4); const r = g.player.regen[0].rate; g.W.player.talent = 'leise'; g.player.regen = []; return (k1 - k0 === 10 && Math.abs(r - 6.25) < 1e-9) || [k0, k1, r]; }), 'Talente Breiter Rücken und Zähes Fleisch wirken');
  ok(await ev(() => { const g = __sdv; g.save('slot1'); g.W.player.name = 'x'; g.W.player.herkunft = null; g.load('slot1'); return g.W.player.herkunft.join() === 'jaeger,auge,treiber,wilderer,erbe,leise' && g.W.player.name.startsWith('Weda'); }), 'Vorgeschichte übersteht Speichern und Laden');
  ok(await ev(() => { __sdv.ui.journal('skills'); const t = __sdv.ui.panel.textContent; return (/Weda/.test(t) && /Wilderer/.test(t) && /Leise Sohlen/.test(t)) || t.slice(0, 300); }), 'Charakterblatt nennt Name, Weg und Talent');
  await ev(() => { __sdv.ui.mainMenu(); }); await k('new'); await k('zufall'); ok(await ev(() => !!document.querySelector('[data-a=los]')), 'Auswürfeln führt zum fertigen Blatt');
  ok(!errs.length || errs.slice(0, 3), 'Keine Fehler'); console.log(schlecht ? schlecht + ' FAIL' : 'ALLE PASS'); await b.close(); process.exit(schlecht ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
