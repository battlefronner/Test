// Steuerung und Kamera im laufenden Spiel. Aufruf: node steuerung.cjs <url>
const { chromium } = require('playwright');
const [url] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } });
  let fehler = 0; const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const ok = (c, t, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + t + ' ' + (typeof x === 'string' ? x : JSON.stringify(x))); if (!c) fehler++; };
  await p.goto(url); await p.waitForFunction(() => window.__sdv);
  await p.evaluate(() => { const g = __sdv, e = g.frame.bind(g); g.zeichne = () => {}; g.frame = () => {}; window.F = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) e(dt); }; g.newGame(); });
  await p.waitForFunction(() => __sdv.bereit, null, { timeout: 60000 });
  await p.evaluate(() => { const g = __sdv, P = g.W.player, L = g.D.locationById.get('market'); g.ui.close(); g.setPaused(false); g.hintQueue = []; g.settings.zeitlupe = false; g.W.time = 14 * 3600;
    P.inventory.sword = 1; P.inventory.bow = 1; P.inventory.arrow = 50; g.player.f.x = L.x_m; g.player.f.y = L.y_m - 14; g.player.z = -1e9; F(60, 1 / 30);
    g.actors.act = (a) => { a.moving = false; a.target = null; a.intent = 'routine'; }; g.actors.scan = () => {}; g.crime = () => {};
    window.O = { x: L.x_m, y: L.y_m - 14 };
    window.neu = (waffe = 'sword') => { const q = g.player, f = q.f; F(2); P.weapon = waffe; P.drawn = true; q.setWeapon(waffe); f.x = O.x; f.y = O.y; q.z = -1e9; f.hp = f.hpMax; f.stamina = f.staminaMax; f.state = 'idle'; f.t = 0; f.attack = null; f.cooldowns = {}; f.kx = f.ky = 0; f.loaded = true; f.inCombat = false; q.lock = null; q.yaw = q.pitch = 0; q.lmbDown = 0; q.rmbHalt = false; g.input = {}; q.vz = 0; q.gx = q.gy = 0; g.hitstop = 0; P.fp = false; for (const a of g.actors.live.values()) { a.f.x = O.x + 45; a.f.y = O.y + 45; a.e.hostile = false; } F(30); };
    window.POOL = [...g.actors.live.values()].filter((a) => a.h.real && !a.haus && !a.e.passant && !a.e.mandatory);
    window.feind = (i, dx, dy) => { const a = POOL[i]; a.f.x = O.x + dx; a.f.y = O.y + dy; a.f.state = 'idle'; a.f.hp = a.f.hpMax = 300; a.f.poise = a.f.poiseMax = 500; a.e.hostile = true; a.e.alive = true; a.h.group.visible = true; return a; };
    window.taste = (c, an) => dispatchEvent(new KeyboardEvent(an ? 'keydown' : 'keyup', { code: c })); });
  const ev = (f, a) => p.evaluate(f, a); let r;

  // ---- Reaktionszeit: Klick von 100 ms Dauer bis zum Beginn des Hiebs und bis zum Treffer
  r = await ev(() => { const g = __sdv, q = g.player; neu(); const t0 = g.now; let an = 0, treff = 0; q.lmb(true, g.now); for (let i = 1; i < 90 && !treff; i++) { if (i === 7) q.lmb(false, g.now); if (!an && q.f.state === 'windup') an = i; F(1); if (q.f.state === 'active') treff = i; } return { beginn_ms: Math.round((an - 1) * 1000 / 60), treffer_ms: Math.round(treff * 1000 / 60) }; });
  ok(r.beginn_ms === 0, 'Leichter Hieb beginnt mit dem Druecken', r);
  r = await ev(() => { const g = __sdv, q = g.player; neu(); const s0 = q.f.stamina; q.lmb(true, g.now); let n = 0; while (q.f.state !== 'active' && n < 200) { F(1); n++; } const w = g.D.weaponById.get('sword'), h = q.f.attack.heavy, k = s0 - q.f.stamina; q.lmb(false, g.now); return { h, ms: Math.round(n * 1000 / 60), soll: Math.round((0.36 + w.windup_s * w.heavy_windup_multiplier) * 1000), kosten: +k.toFixed(1), sollK: +(w.stamina * w.heavy_stamina_multiplier).toFixed(1) }; });
  ok(r.h && r.ms <= r.soll + 40 && r.ms > r.soll * 0.8 /* D-224: Ausholen des Spielers 0,85 */ && Math.abs(r.kosten - r.sollK) < 0.3, 'Gehalten wird es ein schwerer Hieb, Dauer und Kosten wie in den Daten', r);
  // ---- Eingabepuffer
  r = await ev(() => { const g = __sdv, q = g.player, f = q.f; neu(); q.attack(false, g.now); while (f.state !== 'recovery') F(1); while (f.attack.recovery * 0.6 - f.t > 0.12) F(1); q.dodge(g.now); const sofort = f.state; let n = 0; while (f.state !== 'dodge' && n < 40) { F(1); n++; } return { sofort, n, s: f.state }; });
  ok(r.s === 'dodge' && r.n <= 14, 'Zu frueh gedruecktes Ausweichen wird nachgeholt', r);
  r = await ev(() => { const g = __sdv, q = g.player; neu(); taste('Space', 1); taste('Space', 0); F(4); let n = 0; while (q.vz > -1.5 && n < 60) { F(1); n++; } while (q.z - q.groundAt(q.f.x, q.f.y) > 0.28) F(1); taste('Space', 1); taste('Space', 0); F(12); return +(q.z - q.groundAt(q.f.x, q.f.y)).toFixed(2); });
  ok(r > 0.1, 'Sprung kurz vor der Landung zaehlt', r + ' m');
  // ---- Laufen
  r = await ev(() => { const g = __sdv, q = g.player, o = {}; for (const [n, k] of [['vor', ['KeyW']], ['schraeg', ['KeyW', 'KeyD']], ['seite', ['KeyD']], ['zurueck', ['KeyS']]]) { neu(); g.input.ShiftLeft = true; for (const c of k) g.input[c] = true; F(50); o[n] = +Math.hypot(q.gx, q.gy).toFixed(1); } return o; });
  ok(Object.values(r).every((v) => v > 6), 'Sprint in jede Richtung (Verfolgerkamera)', r);
  r = await ev(() => { const g = __sdv, q = g.player; neu(); g.input.KeyW = true; let n = 0; while (Math.hypot(q.gx, q.gy) < 3.8 && n < 60) { F(1); n++; } g.input.KeyW = false; let m = 0; while (Math.hypot(q.gx, q.gy) > 0.4 && m < 60) { F(1); m++; } return { an_ms: Math.round(n * 16.7), aus_ms: Math.round(m * 16.7) }; });
  ok(r.an_ms > 120 && r.an_ms < 300 && r.aus_ms < 260, 'Anlaufen und Anhalten: zuegig, aber nicht ruckartig (D-219)', r);
  // ---- Zielfixierung, Hiebrichtung
  r = await ev(() => { const g = __sdv, q = g.player; neu(); const a = feind(0, 0, 5), c = feind(1, 4, 4), d = feind(2, -4, 4); F(2); q.toggleLock(); const o = [q.lock === a]; q.onMouse(200, 0); F(2); o.push(q.lock === c); F(40); q.onMouse(-200, 0); F(2); o.push(q.lock === a); F(40); q.onMouse(-200, 0); F(2); o.push(q.lock === d); return o; });
  ok(r.every(Boolean), 'Mauswisch wechselt das fixierte Ziel', r);
  r = await ev(() => { const g = __sdv, q = g.player, o = {}; for (const an of [true, false]) { neu(); g.settings.zielhilfe = an; const a = feind(0, 1.5, 0); F(2); g.input.KeyD = true; F(1); const hp = a.f.hp; q.attack(false, g.now); g.input = {}; F(50); o[an ? 'mit' : 'ohne'] = hp - a.f.hp; } g.settings.zielhilfe = true; return o; });
  ok(r.mit > 0 && !r.ohne, 'Hieb geht in Laufrichtung zum Gegner', r);
  // ---- Fernkampf
  r = await ev(() => { const g = __sdv, q = g.player; neu('bow'); const v = q.fov, x0 = q.yaw; q.onMouse(100, 0); const frei = q.yaw - x0; q.lmb(true, g.now); F(40); const st = q.f.state, z = q.fov, x1 = q.yaw; q.onMouse(100, 0); const fein = q.yaw - x1; q.lmb(false, g.now); F(1); const los = q.f.state; F(120); return { v: Math.round(v), z: Math.round(z), st, los, k: +(fein / frei).toFixed(2), nach: Math.round(q.fov) }; });
  ok(r.v - r.z > 18 && r.st === 'idle' && r.los === 'windup' && r.k < 0.6 && Math.abs(r.nach - r.v) < 2, 'Zielen: Bild rueckt heran, Maus ruhiger, Loslassen schiesst', r);
  r = await ev(() => { const g = __sdv, q = g.player, o = []; for (const w of [4, 8, 15]) { neu('bow'); const a = feind(0, 0, w); F(2); g.camera.updateMatrixWorld(); const c = g.camera.position, wx = Math.atan2(a.f.x - c.x, a.f.y + c.z); /* Fadenkreuz auf die Figur legen */ for (let i = 0; i < 30; i++) { const d = new THREE.Vector3(); g.camera.getWorldDirection(d); const s = Math.atan2(a.f.x - g.camera.position.x, a.f.y + g.camera.position.z) - Math.atan2(d.x, -d.z), t = Math.atan2(q.z + 1.1 - g.camera.position.y, w + 3) - Math.asin(d.y); q.yaw += s * 0.7; q.pitch += t * 0.7; F(1); g.camera.updateMatrixWorld(); } const m = q.aimPoint(); o.push(+Math.hypot(m.x - a.f.x, m.y - a.f.y).toFixed(2)); } return o; });
  ok(r.every((d) => d < 0.7), 'Schuss geht dorthin, wo das Fadenkreuz steht (4, 8, 15 m)', r);
  // ---- Kamera
  r = await ev(() => { const g = __sdv, q = g.player; neu(); let mx = 0, y = g.camera.position.y; q.z += 0.3; const boden = q.groundAt; q.groundAt = () => q.z; /* Stufe von 0,3 m */ for (let i = 0; i < 40; i++) { F(1); mx = Math.max(mx, Math.abs(g.camera.position.y - y)); y = g.camera.position.y; } q.groundAt = boden; return +mx.toFixed(3); });
  ok(r < 0.12, 'Stufe von 0,3 m: Kamera steigt weich', 'groesster Sprung je Bild ' + r + ' m');
  r = await ev(() => { const g = __sdv, q = g.player, w = g.world; neu(); let drin = 0, n = 0, eng = 0; const H = w.stadt.haeuser.filter((h) => Math.hypot(h.x - O.x, h.y - O.y) < 160).slice(0, 14);
    for (const h of H) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r0 = Math.hypot(h.w, h.d) / 2 + 0.9; q.f.x = h.x + Math.sin(a) * r0; q.f.y = h.y + Math.cos(a) * r0; q.z = -1e9; q.yaw = a + Math.PI * (k % 2 ? 0.6 : 1) + 2.4; F(12); const c = g.camera.position; n++; for (const m of w.cells(c.x, c.x, -c.z, -c.z)) { if (m.nurAndere || m.rampe || m.ob || m.tritt) continue; if (c.x > m.minX && c.x < m.maxX && -c.z > m.minY && -c.z < m.maxY && c.y > m.bottom && c.y < m.top) { drin++; break; } } if (q.arm < 0.75) eng++; } return { proben: n, in_der_wand: drin, sehr_nah: eng }; });
  ok(r.in_der_wand === 0, 'Kamera steckt nie in einer Hauswand', r);
  // ---- Ueberspringen
  r = await ev(() => { const g = __sdv, q = g.player, o = {}; for (const [n, h, t] of [['0,9 m', 0.9, 0.3], ['1,8 m', 1.8, 0.3]]) { neu(); const z = q.z, c = { minX: O.x - 3, maxX: O.x + 3, minY: O.y + 1.2, maxY: O.y + 1.2 + t, bottom: z - 1, top: z + h }, alt = g.world.cells; g.world.cells = function (...a) { const l = [...alt.apply(this, a)]; if (a[1] >= c.minX && a[0] <= c.maxX && a[3] >= c.minY && a[2] <= c.maxY) l.push(c); return l; }; g.input.KeyW = true; F(30); taste('Space', 1); taste('Space', 0); F(50); o[n] = q.f.y > c.maxY; delete g.world.cells; g.input = {}; } return o; });
  ok(r['0,9 m'] === true && r['1,8 m'] === false, 'Huefthohes Hindernis wird uebersprungen, hohes nicht', r);
  // ---- Benutzen
  r = await ev(() => { const g = __sdv, q = g.player; neu(); const a = feind(0, 0, 1.4), c = feind(1, 1.1, 0); a.e.hostile = c.e.hostile = false; F(3); const l = [g.candidates()]; q.yaw = Math.PI / 2; F(3); l.push(g.candidates()); const wahl = [l[0] && l[0].a === a, l[1] && l[1].a === c]; taste('KeyE', 1); const auf = !!g.ui.panel; taste('KeyE', 0); g.ui.close(); g.setPaused(false); return { wahl, auf }; });
  ok(r.wahl.every(Boolean) && r.auf, 'Benutzen: was man ansieht, sofort beim Druecken', r);
  ok(!errs.length, 'keine Browserfehler', errs.join(' | '));
  console.log(fehler ? fehler + ' FEHLER' : 'ALLE PASS'); await b.close(); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
