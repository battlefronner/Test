// Eigenstaendiges Programm: node desktop.cjs <programmdatei>   (ohne Bildschirm: xvfb-run -a node desktop.cjs ...)
// Start, neues Spiel, Speichern, Beenden ueber das Menue, Neustart mit vorhandenem Spielstand, Abschottung.
const { _electron } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const exe = path.resolve(process.argv[2]), heim = fs.mkdtempSync(path.join(os.tmpdir(), 'sdv-')); let schlecht = 0; const ok = (c, t) => { console.log((c ? 'PASS ' : 'FAIL ') + t); if (!c) schlecht++; };
  const start = async () => { const a = await _electron.launch({ executablePath: exe, args: ['--pruefen', '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--user-data-dir=' + heim, '--log-net-log=' + path.join(heim, 'netz.json')], timeout: 40000 }), p = await a.firstWindow(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.waitForFunction(() => window.__sdv, null, { timeout: 60000 }); return { a, p, errs }; };
  let { a, p, errs } = await start();
  ok(p.url().startsWith('spiel://'), 'Programm startet und lädt das Spiel aus dem eigenen Ordner'); ok(await p.locator('button[data-a=ende]').count() === 1, 'Hauptmenü bietet „Spiel beenden“');
  await p.evaluate(() => { const g = __sdv, z = g.zeichne.bind(g); window.Z = z; g.zeichne = () => {}; }); await p.locator('button[data-a=new]').click(); await p.locator('button[data-a=ohne]').click();
  await p.waitForFunction(() => __sdv.bereit, null, { timeout: 60000 });
  ok(true, 'Neues Spiel läuft, alle Modelle geladen');
  const tor = await p.evaluate(async () => { const o = {}; o.netz = await fetch('https://example.com/').then(() => 'offen', () => 'gesperrt'); o.flucht = (await fetch('spiel://welt/..%2f..%2fpackage.json')).status; o.node = typeof require; const e = document.createElement('canvas').getContext('webgl2'); o.gl = !!e; o.ton = await __sdv.klang.start && 'ja'; return o; });
  ok(tor.netz === 'gesperrt', 'Kein Netzverkehr möglich'); ok(tor.flucht === 403 || tor.flucht === 404, 'Dateien ausserhalb des Spielordners gesperrt (' + tor.flucht + ')'); ok(tor.node === 'undefined' && tor.gl, 'Spielfenster ohne Systemzugriff, WebGL2 vorhanden');
  await p.evaluate(() => { __sdv.W.player.cash = 4321; __sdv.save('slot1'); window.STAND = Object.keys(localStorage); __sdv.ui.mainMenu(); }); console.log('Gespeichert: ' + await p.evaluate(() => STAND.join(', ')) + ' nach ' + await a.evaluate(({ app }) => app.getPath('userData'))); await p.waitForTimeout(1500);
  if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
  const zu = a.waitForEvent('close', { timeout: 20000 }).then(() => true, () => false); await p.locator('button[data-a=ende]').click().catch(() => {}); ok(await zu, 'Spiel beendet sich über das Menü'); ok(errs.length === 0, 'keine Fehler im ersten Lauf ' + errs.slice(0, 2).join(' | '));
  ({ a, p, errs } = await start()); console.log('Vorhanden: ' + await p.evaluate(() => Object.keys(localStorage).join(', ')) + ' in ' + await a.evaluate(({ app }) => app.getPath('userData'))); ok(await p.locator('button[data-a=continue]').count() === 1, 'Nach Neustart ist der Spielstand da');
  await p.evaluate(() => { __sdv.zeichne = () => {}; }); { const t = Date.now(); await p.locator('button[data-a=continue]').click(); console.log('Klick auf Fortsetzen nach ' + (Date.now() - t) + ' ms (Softwarezeichnung)'); } await p.waitForTimeout(3000); ok(await p.evaluate(() => __sdv.W.player.cash) === 4321, 'Spielstand unverändert geladen'); ok(errs.length === 0, 'keine Fehler im zweiten Lauf ' + errs.slice(0, 2).join(' | '));
  await a.close();
  { const n = fs.readFileSync(path.join(heim, 'netz.json'), 'utf8'), u = [...new Set(n.match(/"(?:https?|wss?):\/\/[^" ]+/g) || [])].filter((x) => !/example\.com|127\.0\.0\.1|localhost/.test(x)); ok(n.length > 1000 && !u.length, 'Auch die Laufzeit selbst ruft keine Adresse im Netz auf ' + u.slice(0, 3).join(' ')); }
  const pf = path.join(heim, 'protokoll.txt'); console.log('Protokoll: ' + (fs.existsSync(pf) ? fs.readFileSync(pf, 'utf8').split('\n').slice(0, 6).join(' / ') : 'keins')); fs.rmSync(heim, { recursive: true, force: true });
  console.log(schlecht ? 'FEHLER: ' + schlecht : 'ALLE PASS'); process.exit(schlecht ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
