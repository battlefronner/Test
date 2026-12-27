// Sichtbare Tiere: Bestand, Flucht, Jagd im Nah- und Fernkampf, Ausnehmen, Reviertiere ohne Pflicht-Aggro. Aufruf: node tiere.cjs <url> <three.min.js>
const { chromium } = require('playwright'); const fs = require('fs');
const [url, three] = process.argv.slice(2);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ body: fs.readFileSync(three), contentType: 'application/javascript' }));
  await p.goto(url); await p.waitForFunction(() => window.__sdv); await p.evaluate(() => { __sdv.zeichne = () => {}; __sdv.newGame(); }); const ev = (f, a) => p.evaluate(f, a);
  const n = await ev(async () => { const g = __sdv, D = g.D, W = g.W; g.ui.close(); g.setPaused(false); W.time = 12 * 3600; window.F = (k) => { for (let i = 0; i < k; i++) g.frame(0.05); };
    window.geh = (id, dx = 0, dy = 0) => { const l = D.locationById.get(id), f = g.player.f; g.tiere.leeren(); f.x = l.x_m + dx; f.y = l.y_m + dy; g.player.z = g.terrain.height(f.x, f.y); F(3); g.actors.clear(); for (let i = 0; i < 12; i++) g.tiere.nachschub(); return g.tiere.l.length; };
    const out = {}; for (const id of Object.keys(W.ecology.animals)) { out[id] = geh(id); for (const a of g.tiere.l) { if (g.world.innenstadt(a.x, a.y) || !(W.ecology.animals[a.loc][a.id] > 0)) out.falsch = a.S.name; } } return out; });
  console.log(JSON.stringify(n)); const werte = Object.entries(n).filter(([k]) => k !== 'falsch').map(([, v]) => v);
  ok(!n.falsch && werte.filter((v) => v > 0).length >= werte.length * 0.6, 'Tiere erscheinen nach Ortsbestand, nie in der Innenstadt'); ok(Math.max(...werte) <= 14, 'höchstens 14 zugleich');
  const orte = Object.entries(n).filter(([k, v]) => k !== 'falsch' && v > 0).map(([k]) => k);
  // Testtier gezielt neben den Spieler setzen
  await ev((orte) => { const g = __sdv, D = g.D, W = g.W; window.hol = (name) => { const S = D.raw.ecology.animals.find((x) => x.name === name); const loc = Object.keys(W.ecology.animals).find((l) => W.ecology.animals[l][S.id] > 0); for (let i = 0; i < 25; i++) { geh(loc, (i % 5) * 12, 0); const a = g.tiere.l.find((x) => x.S.name === name); if (a) { g.tiere.l.filter((x) => x !== a).forEach((x) => g.world.scene.remove(x.h.group)); g.tiere.l = [a]; g.tiere.t = 1e9; return a; } } return null; }; void orte; }, orte);
  ok(await ev(() => { const a = hol('Gämse') || hol('Steinbock'); if (!a) return false; const g = __sdv, f = g.player.f; a.x = f.x + 5; a.y = f.y; const d0 = 5; F(40); return Math.hypot(a.x - f.x, a.y - f.y) > d0 + 5; }), 'Fluchttier flieht vor dem Spieler');
  ok(await ev(() => { const a = hol('Dachs') || hol('Biber'); if (!a) return false; const g = __sdv, f = g.player.f, hp = f.hp; a.x = f.x + 8; a.y = f.y; a.ruhe = 99; F(60); return f.hp === hp && !a.wut; }), 'Reviertier greift auf Abstand nicht an');
  ok(await ev(() => { const a = hol('Dachs') || hol('Biber'), g = __sdv, f = g.player.f; f.hp = f.hpMax; const hp = f.hp; a.x = f.x + 1; a.y = f.y; g.tiere.treffe(a, 5); F(60); return f.hp < hp && f.hp > hp - 60; }), 'verletztes Reviertier wehrt sich');
  const beute = await ev(() => { const g = __sdv, W = g.W, a = hol('Gämse') || hol('Steinbock'), f = g.player.f; f.hp = f.hpMax; const v = W.player.inventory[a.S.loot] || 0, pop = W.ecology.animals[a.loc][a.id]; g.player.setWeapon('sword'); g.player.yaw = f.yaw = 0; let hiebe = 0; while (!a.tot && hiebe < 20) { a.x = f.x; a.y = f.y + 1; f.stamina = f.staminaMax; g.tiere.hieb({ fromX: f.x, fromY: f.y, range: 1.5, base: 22 }); hiebe++; } a.x = f.x; a.y = f.y + 1; F(2); const c = g.candidates(); if (!c || c.kind !== 'tier') return { c: c && c.kind }; g.interact(c); return { hiebe, plus: (W.player.inventory[a.S.loot] || 0) - v, pop: pop - W.ecology.animals[a.loc][a.id], weg: !g.tiere.l.includes(a) }; });
  ok(beute.plus === 1 && beute.pop === 1 && beute.weg, 'Nahkampf-Jagd und Ausnehmen ' + JSON.stringify(beute));
  ok(await ev(() => { const g = __sdv, a = hol('Gämse') || hol('Steinbock'), f = g.player.f, hp = a.hp; for (const [dx, dy] of [[0, 8], [8, 0], [0, -8], [-8, 0]]) { a.x = f.x + dx; a.y = f.y + dy; const h = g.terrain.height(a.x, a.y) + a.r * 0.6; g.fireProjectile(f, { base: 20, range: 60 }, { x: a.x, y: a.y, h }); if (a.hp < hp) return true; } return false; }), 'Schuss trifft Tier');
  ok(await ev(() => { const g = __sdv, W = g.W, a = hol('Igel') || hol('Grasfrosch') || hol('Biber') || hol('Erdkröte'); if (!a) return false; g.tiere.treffe(a, 999); const t = g.tiere.ausnehmen(a); return /nichts Verwertbares/.test(t) && !('null' in W.player.inventory); }), 'Tier ohne Beute hinterlässt keinen leeren Gegenstand');
  ok(errs.length === 0, 'keine Browserfehler ' + errs.slice(0, 3).join(' | ')); console.log(fails ? fails + ' FEHLER' : 'ALLE PASS'); await b.close(); process.exit(fails ? 1 : 0);
})();
