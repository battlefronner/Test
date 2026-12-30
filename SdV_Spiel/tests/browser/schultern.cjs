// Kragen, Schultern und Aermel: gerundet und dicht, keine weissen Flecken auf der leichten Schulterplatte, kein heller Streifen am Mieder, Arme stecken im Aermel.
// Aufruf: node schultern.cjs <url> [bild.png]
const { chromium } = require('playwright');
const [url = 'http://127.0.0.1:8765/index.html', bild] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 480 } }), fehler = []; p.on('pageerror', (e) => fehler.push(e.message)); p.on('console', (m) => m.type() === 'error' && fehler.push(m.text().slice(0, 300)));
  await p.goto(url); await p.waitForFunction(() => window.__sdv);
  await p.evaluate(() => { const g = __sdv; g._z = Object.getPrototypeOf(g).zeichne.bind(g); g.zeichne = () => {}; const e = g.frame.bind(g); g.frame = () => {}; window.F = (n) => { for (let i = 0; i < n; i++) e(1 / 30); }; g.newGame(); });
  await p.waitForFunction(() => __sdv.bereit, null, { timeout: 90000 });
  const R = await p.evaluate(async () => {
    const g = __sdv, { FIG, makeFigure, geometry } = await import(new URL('src/game/figuren.js', location.href).href), o = { bilder: [] }; g.ui.close(); g.setPaused(false); g.hintQueue = []; document.querySelector('#hud').hidden = true; g.W.weather.state = 'clear'; g.W.time = 10.5 * 3600;
    const l = g.D.locationById.get('market'), f = g.player.f; f.x = l.x_m; f.y = l.y_m - 20; g.player.z = g.terrain.height(f.x, f.y); F(25); const pg = g.player.h.group; pg.visible = false; for (const a of g.actors.live.values()) a.h.group.visible = false;
    const da = (r) => Object.keys(FIG.teile).filter((n) => r.test(n) && !/\*/.test(n)), cv = document.createElement('canvas'); cv.width = 640; cv.height = 480; const cx = cv.getContext('2d', { willReadFrequently: true });
    const wand = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0x8a8a8a })); g.world.scene.add(wand); // glatter Hintergrund: gemessen wird nur die Figur
    const foto = async (teile, helm, w, ab, hoch, blick, fov) => { const h = makeFigure({ form: teile[0][0], teile, helm, stoff: 0x5a5048, zweit: 0x6a4a34, haut: o.gruen ? 0x00ff00 : 0xf2dccb, haar: 0x2a1e16, scale: 1 }); h.group.position.copy(pg.position); g.world.scene.add(h.group); h.group.updateMatrixWorld(true); const k = new THREE.Vector3(); h.bones.head.getWorldPosition(k); const c = g.camera; c.position.set(k.x + Math.sin(w) * ab, k.y + hoch, k.z + Math.cos(w) * ab); c.lookAt(k.x, k.y + blick, k.z); c.fov = fov; c.near = 0.05; c.updateProjectionMatrix(); c.updateMatrixWorld(true); wand.visible = !helm; wand.position.copy(k).addScaledVector(c.getWorldDirection(new THREE.Vector3()), 0.9); wand.quaternion.copy(c.quaternion);
      g._z(); const u = g.renderer.domElement.toDataURL(); g.world.scene.remove(h.group); o.bilder.push(u); const im = new Image(); im.src = u; await im.decode(); cx.drawImage(im, 0, 0, 640, 480); const d = cx.getImageData(0, 0, 640, 480).data, L = new Float32Array(640 * 480); for (let i = 0; i < L.length; i++) L[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; return L; };
    // Dichtheit: offene Kanten nach dem Verschweissen gleicher Punkte; die Rundung darf keine hinzufuegen
    const offen = (G) => { const P = G.attributes.position, I = G.index.array, id = new Map(), W = new Int32Array(P.count), E = new Map(); for (let v = 0; v < P.count; v++) { const k = [P.getX(v), P.getY(v), P.getZ(v)].map((q) => Math.round(q * 2e4)).join(); if (!id.has(k)) id.set(k, v); W[v] = id.get(k); }
      for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = W[I[i + k]], b = W[I[i + (k + 1) % 3]], q = Math.min(a, b) + ',' + Math.max(a, b); if (a !== b) E.set(q, (E.get(q) || 0) + 1); } let l = 0; for (const [q, n] of E) if (n === 1) { const [a, b] = q.split(',').map(Number); l += Math.hypot(P.getX(a) - P.getX(b), P.getY(a) - P.getY(b), P.getZ(a) - P.getZ(b)); } return l; };
    o.dicht = {}; for (const t of ['m_bauer', 'm_jaeger', 'f_bauer', 'f_jaeger', 'm_schulter', 'm_kapuze']) { const a = geometry([t], false, true), b = geometry([t]); o.dicht[t] = [offen(a), offen(b), b.index.count / a.index.count]; }
    // Der Arm ist im Aermel duenner als der Aermel
    { const t = FIG.teile.m_bauer, r = [[], []]; for (let v = 0; v < t.n; v++) { const x = Math.abs(t.pos[v * 3]), y = t.pos[v * 3 + 1], z = t.pos[v * 3 + 2]; if (y > 1.3 && x > 0.44 && x < 0.475) r[t.z[v] === 1 ? 0 : 1].push(Math.hypot(y - 1.455, z + 0.06)); } const m = (a) => a.reduce((x, y) => x + y, 0) / a.length; o.arm = m(r[0]) / m(r[1]); }
    const hell = (x0, y0, w, h, g) => { const d = cx.getImageData(x0, y0, w, h).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.min(d[i], d[i + 1], d[i + 2]) > g) n++; return n; };
    const plus = (r) => ['m_kopf', 'm_kurz', ...r]; await foto(plus(['m_bauer', 'm_schulter']), null, 1.1, 0.8, 0, -0.22, 30); o.weiss = (() => { const d = cx.getImageData(420, 190, 160, 130).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 185 && d[i + 2] > d[i] * 0.8) n++; return n; })();
    await foto(['f_kopf', 'f_kurz', 'f_bauer'], null, 2.9, 0.8, -0.3, -0.36, 26); o.streif = hell(180, 60, 280, 200, 95);
    return o;
  });
  let aus = 0; const ok = (n, w, d) => { if (!w) aus++; console.log(w ? 'PASS' : 'FAIL', n, d); };
  for (const [t, [a, b, f]] of Object.entries(R.dicht)) ok('Rundung dicht: ' + t, b <= a * 1.02 + 0.001 && f > 1.5, 'offene Kanten ' + a.toFixed(2) + ' -> ' + b.toFixed(2) + ' m, Dreiecke x' + f.toFixed(1));
  ok('Arm steckt im Aermel', R.arm < 0.88, 'Dicke Arm zu Aermel ' + R.arm.toFixed(2)); ok('Leichte Schulterplatte ohne weisse Flecken', R.weiss <= 150, R.weiss + ' helle Bildpunkte'); ok('Kein heller Streifen am Mieder', R.streif <= 20, R.streif + ' helle Bildpunkte'); if (fehler.length) ok('Keine Fehler', false, fehler.slice(0, 2).join(' | '));
  if (bild) { await p.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(3,640px)">' + R.bilder.map((u) => '<img width=640 src="' + u + '">').join('')); await p.setViewportSize({ width: 1920, height: 1440 }); await p.screenshot({ path: bild }); }
  await b.close(); console.log(aus ? aus + ' FAIL' : 'ALLE PASS'); process.exit(aus ? 1 : 0);
})();
