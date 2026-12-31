// Training, Zauber lernen/wirken, Ausruhen in eigener Wohnung. Aufruf: node training.cjs <url> <three.min.js>
const { chromium } = require('playwright'); const fs = require('fs');
const [url, three] = process.argv.slice(2);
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
  const ev = (fn, a) => p.evaluate(fn, a);
  await ev(async () => { const g = window.__sdv, W = g.W, D = g.D; g.ui.close(); g.setPaused(false); g.hintQueue = []; W.time = 12 * 3600;
    window.F = (n) => { const r = g.renderer.render; g.renderer.render = () => {}; for (let i = 0; i < n; i++) g.frame(0.05); g.renderer.render = r; };
    window.pick = (t) => { const x = [...document.querySelectorAll('.panel button')].find((q) => q.textContent.includes(t) && !q.disabled); if (!x) return false; x.click(); return true; };
    W.flags.Q02_done = true; W.flags.unlocks.visiting_light_priest_teacher = true; W.player.cash = 2000; W.player.learnPoints = 9; W.player.manaMax = W.player.mana = 60;
    (await import('./src/core/world.js')).ensureRole(D, W, 'Lichtpriester', 'miliz_hq');
    const e = Object.values(W.entities).find((x) => x.role === 'Lichtpriester' && x.location === 'miliz_hq');
    const l = D.locationById.get('miliz_hq'); g.player.f.x = l.x_m; g.player.f.y = l.y_m - 20; g.player.z = g.terrain.height(l.x_m, l.y_m - 20); F(15); g.actors.scan(g.now); window.A = g.actors.live.get(e.id); });
  ok(await ev(() => { window.__sdv.ui.dialogue(A); return pick('Magie des Ordens'); }), 'Lichtpriester unterrichtet');
  ok(await ev(() => !pick('Lernen (1 LP') && /Magie 15 nötig/.test(document.querySelector('.panel').textContent)), 'Heilung mit Magie 5 gesperrt, Grund sichtbar');
  const t0 = await ev(() => window.__sdv.W.time);
  ok(await ev(() => pick('+5') && pick('+5') && window.__sdv.W.player.skills.magic === 15), 'Magie auf 15 trainiert');
  ok(await ev((t) => window.__sdv.W.time - t >= 14399, t0), 'vier Spielstunden vergangen');
  ok(await ev(() => pick('Lernen (1 LP, 30 K)') && window.__sdv.W.player.spells.includes('heal')), 'Heilung gelernt');
  ok(await ev(() => { const g = window.__sdv; g.ui.close(); g.player.f.mana = 60; g.player.f.hp = 40; g.player.cast(g.now); F(40); return g.player.f.hp > 70; }), 'Heilung ohne Neuladen wirkbar');
  ok(await ev(() => { const g = window.__sdv, f = g.player.f, sp = g.D.spellById.get('heal'); // unverletzte Person im Blick: Heilung an sich selbst; verletzte: an sie
    const W = g.world, nah = [...g.actors.live.values()].filter((x) => x.f.state !== 'downed' && !g.actors.hostileToPlayer(x)), frei = nah.filter((x) => !W.segmentBlocked(x.f.x, x.f.y - 1, g.player.z + 1.5, x.f.x, x.f.y, W.fuss(x.f) + 1.2)), a = frei[0]; /* der Zauber braucht freie Sicht: niemanden waehlen, vor dem eine Wand steht */ window.__sicht = [nah.length, frei.length, nah[0] === frei[0]]; if (!a) return false; const alt = { x: f.x, y: f.y, yaw: f.yaw };
    f.x = a.f.x; f.y = a.f.y - 1; f.yaw = 0; const andere = [...g.actors.live.values()].filter((x) => x !== a).map((x) => [x, x.f.state]); andere.forEach(([x]) => { x.f.state = 'downed'; });
    a.f.hp = a.f.hpMax; f.hp = 40; g.castComplete(f, { spell: sp }, g.now); const selbst = f.hp; a.f.hp = 20; f.hp = 40; g.castComplete(f, { spell: sp }, g.now); const er = a.f.hp, ich = f.hp;
    andere.forEach(([x, z]) => { x.f.state = z; }); a.f.hp = a.f.hpMax; Object.assign(f, alt); return selbst > 40 && er > 20 && ich === 40; }), 'Heilung: Unverletzte im Blick -> selbst, Verletzte -> sie');
  console.log('Sicht (Personen, davon frei, erste frei): ' + JSON.stringify(await ev(() => window.__sicht)));
  ok(await ev(() => { const g = window.__sdv, W = g.W; const m = [...g.actors.live.values()].find((x) => x.e.role === 'Miliz-Hauptmann'); if (!m) return false; W.player.location = 'miliz_hq'; g.ui.property(m); const t = W.time; return pick('Kaufen') && pick('Ausruhen') && W.time - t >= 8 * 3600 - 1; }), 'Ausruhen in eigener Wohnung');
  const v = await ev(() => { const g = window.__sdv, out = {}; g.setPaused(false); for (const a of ['cloth', 'heavy']) { g.W.player.armor = a; g.player.setWeapon('fists'); g.input.KeyW = true; F(40); /* erst nach dem Anlaufen messen */ out[a] = Math.hypot(g.player.gx, g.player.gy); } g.input.KeyW = false; return out; });
  ok(v.cloth > 0 && Math.abs(v.heavy / v.cloth - 0.83) < 0.02, 'schwere Rüstung bremst im Spiel (' + (v.heavy / v.cloth).toFixed(2) + ')');
  ok(await ev(() => { const g = window.__sdv, L = [...g.actors.live.values()].filter((x) => x.f.state !== 'downed' && !g.actors.hostileToPlayer(x)); if (L.length < 2) return 'zu wenige'; const [u, partner] = L, f = g.player.f; g.startSpar(partner, 'F05'); f.x = u.f.x; f.y = u.f.y - 1; g.player.yaw = f.yaw = 0; const hp = u.f.hp, n = g.W.crimes.length;
    g.actors.playerHits({ actionId: 'pruef', kind: 'melee', base: 20, penetration: 0, range: 1.6, fromX: f.x, fromY: f.y, skill: 10, durability: 100 }, g.now); const heil = u.f.hp === hp && !u.e.hostile && g.W.crimes.length === n; partner.e.spar = false; partner.intent = 'routine'; g.sparring = null; return heil; }) === true, 'Übungskampf: Umstehende werden nicht getroffen');
  ok(await ev(() => { const g = window.__sdv, W = g.W, e = Object.values(W.entities).find((x) => x.unique && x.alive && !g.actors.live.has(x.id) && !x.hunting); e.hostile = true; e.hostileAt = W.time - 3600; g.actors.scan(g.now); const noch = e.hostile; e.hostileAt = W.time - 90000; g.actors.scan(g.now); return noch && !e.hostile; }), 'Feindschaft einzigartiger Figuren klingt nach einem Tag ab');
  ok(errs.length === 0, 'keine Browserfehler ' + errs.slice(0, 3).join(' | '));
  console.log(fails ? fails + ' FEHLER' : 'ALLE PASS'); await b.close(); process.exit(fails ? 1 : 0);
})();
