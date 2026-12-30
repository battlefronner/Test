// Nahaufnahmen im echten Spielbild: keine helle Naht am Hals, keine Punkte am Haarrand, Helmspangen liegen auf der Woelbung.
// Aufruf: node raender.cjs <url> [bild.png]
const { chromium } = require('playwright');
const [url = 'http://127.0.0.1:8765/index.html', bild] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 640, height: 480 } }), fehler = []; p.on('pageerror', (e) => fehler.push(e.message)); p.on('console', (m) => m.type() === 'error' && fehler.push(m.text().slice(0, 300)));
  await p.goto(url); await p.waitForFunction(() => window.__sdv);
  await p.evaluate(() => { const g = __sdv; g._z = Object.getPrototypeOf(g).zeichne.bind(g); g.zeichne = () => {}; const e = g.frame.bind(g); g.frame = () => {}; window.F = (n) => { for (let i = 0; i < n; i++) e(1 / 30); }; g.newGame(); });
  await p.waitForFunction(() => __sdv.bereit, null, { timeout: 90000 });
  const R = await p.evaluate(async () => {
    const g = __sdv, { FIG, makeFigure } = await import(new URL('src/game/figuren.js', location.href).href), o = { bilder: [] }; g.ui.close(); g.setPaused(false); g.hintQueue = []; document.querySelector('#hud').hidden = true; g.W.weather.state = 'clear'; g.W.time = 10.5 * 3600;
    const l = g.D.locationById.get('market'), f = g.player.f; f.x = l.x_m; f.y = l.y_m - 20; g.player.z = g.terrain.height(f.x, f.y); F(25); const pg = g.player.h.group; pg.visible = false; for (const a of g.actors.live.values()) a.h.group.visible = false;
    const da = (r) => Object.keys(FIG.teile).filter((n) => r.test(n) && !/\*/.test(n)), cv = document.createElement('canvas'); cv.width = 640; cv.height = 480; const cx = cv.getContext('2d', { willReadFrequently: true });
    const wand = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0x8a8a8a })); g.world.scene.add(wand); // glatter Hintergrund: gemessen wird nur die Figur
    const foto = async (teile, helm, w, ab, hoch, blick, fov) => { const h = makeFigure({ form: teile[0][0], teile, helm, stoff: 0x5a5048, zweit: 0x6a4a34, haut: o.gruen ? 0x00ff00 : 0xf2dccb, haar: 0x2a1e16, scale: 1 }); h.group.position.copy(pg.position); g.world.scene.add(h.group); h.group.updateMatrixWorld(true); const k = new THREE.Vector3(); h.bones.head.getWorldPosition(k); const c = g.camera; c.position.set(k.x + Math.sin(w) * ab, k.y + hoch, k.z + Math.cos(w) * ab); c.lookAt(k.x, k.y + blick, k.z); c.fov = fov; c.near = 0.05; c.updateProjectionMatrix(); c.updateMatrixWorld(true); wand.visible = !helm; wand.position.copy(k).addScaledVector(c.getWorldDirection(new THREE.Vector3()), 0.9); wand.quaternion.copy(c.quaternion);
      g._z(); const u = g.renderer.domElement.toDataURL(); g.world.scene.remove(h.group); o.bilder.push(u); const im = new Image(); im.src = u; await im.decode(); cx.drawImage(im, 0, 0, 640, 480); const d = cx.getImageData(0, 0, 640, 480).data, L = new Float32Array(640 * 480); for (let i = 0; i < L.length; i++) L[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; return L; };
    // Naht: ein Bildpunkt breite helle oder dunkle Linie quer ueber die glatte Haut (beide Seiten dahinter gleich hell)
    const naht = (L, x0, x1, y0, y1) => { let n = 0; for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) { const a = L[(y - 2) * 640 + x], c = L[(y + 2) * 640 + x], m = L[y * 640 + x]; if (Math.abs(a - c) < 14 && Math.min(Math.abs(m - a), Math.abs(m - c)) > 16 && (m - a) * (m - c) > 0) { n++; break; } } return n; };
    // Punkte: einzelne Bildpunkte, die sich von allen acht Nachbarn hart abheben
    const punkte = (L) => { let n = 0; for (let y = 20; y < 460; y++) for (let x = 120; x < 520; x++) { const m = L[y * 640 + x]; let auf = 1, ab = 1; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (i || j) { const q = L[(y + i) * 640 + x + j]; if (m - q < 22) auf = 0; if (q - m < 22) ab = 0; } n += auf + ab; } return n; };
    const kleid = da(/^m_bauer/), kopf = da(/^m_kopf/), H = await foto([...kopf, ...kleid], null, 0.42, 0.6, 0.02, -0.05, 20); o.naht = naht(H, 325, 430, 165, 205);
    o.punkte = {}; for (const s of ['m_kurz', 'm_scheitel', 'm_bart', 'f_lang', 'f_knoten']) if (FIG.teile[s]) o.punkte[s] = punkte(await foto([...da(new RegExp('^' + s[0] + '_kopf')), s, ...da(new RegExp('^' + s[0] + '_bauer'))], null, 0.3, 0.85, 0.12, 0.1, 30));
    // Kragen der Weste: Haut gruen gefaerbt, von hinten darf auf dem Leder keine durchstechen
    o.gruen = 1; await foto([...kopf, ...da(/^m_jaeger/)], null, 2.4, 0.6, 0.15, -0.06, 28); o.gruen = 0; { const d = cx.getImageData(235, 195, 195, 65).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > d[i] * 1.5 && d[i + 1] > d[i + 2] * 1.5) n++; o.kragen = n; }
    for (const helm of ['huthelm', 'nasal', 'topf']) await foto([...kopf, ...kleid], helm, 0.5, 0.8, 0.2, 0.08, 32);
    // Spangen: ihr aeusserster Punkt liegt auf jeder Hoehe ueber der Kuppel
    { const h = makeFigure({ form: 'm', teile: [...kopf, ...kleid], helm: 'huthelm', stoff: 0, zweit: 0, haut: 0xffffff, haar: 0, scale: 1 }); let best = null; h.group.traverse((q) => { if (q.isMesh && q !== h.body && (!best || q.geometry.attributes.position.count > best.geometry.attributes.position.count) && !q.material.alphaTest) best = q; }); const P = best.geometry.attributes.position; let hoehen = new Set(); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (y > 0.03 && y < 0.14 && z > 0 && Math.abs(Math.abs(Math.atan2(x, z)) - 0.075) < 0.002) hoehen.add(y.toFixed(3)); } o.spange = hoehen.size; }
    return o;
  });
  const GRENZE = { m_kurz: 80, m_scheitel: 130, m_bart: 68, f_lang: 300, f_knoten: 185 }; // zwischen altem und neuem Stand gemessen (alt 115, 189, 96, 407, 251)
  let aus = 0; const ok = (n, w, d) => { if (!w) aus++; console.log(w ? 'PASS' : 'FAIL', n, d); };
  ok('Keine Naht am Hals', R.naht <= 20, R.naht + ' von 105 Spalten'); for (const [s, n] of Object.entries(R.punkte)) ok('Haarrand ohne Einzelpunkte: ' + s, n <= GRENZE[s], n + ' (hoechstens ' + GRENZE[s] + ')'); ok('Hals steckt im Westenkragen', R.kragen <= 40, R.kragen + ' von 12675 Bildpunkten'); ok('Alle Frisuren geprueft', Object.keys(R.punkte).length === 5, Object.keys(R.punkte).join()); ok('Helmspangen folgen der Woelbung', R.spange >= 4, R.spange + ' Hoehenstufen'); if (fehler.length) ok('Keine Fehler', false, fehler.slice(0, 2).join(' | '));
  if (bild) { await p.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(3,640px)">' + R.bilder.map((u) => '<img width=640 src="' + u + '">').join('')); await p.setViewportSize({ width: 1920, height: 1440 }); await p.screenshot({ path: bild }); }
  await b.close(); console.log(aus ? aus + ' FAIL' : 'ALLE PASS'); process.exit(aus ? 1 : 0);
})();
