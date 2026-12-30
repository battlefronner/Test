// Hafen, Bogenbruecke, Zelte, Haende und Fuesse auf Treppen: echte Spielbewegung statt nur Datenpruefung.
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8765/index.html';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 480, height: 270 } }), fehler = []; p.on('pageerror', (e) => fehler.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.__sdv);
  await p.evaluate(() => { const g = __sdv, e = g.frame.bind(g); g.zeichne = () => {}; g.frame = () => {}; window.F = (n) => { for (let i = 0; i < n; i++) e(1 / 30); }; g.newGame(); });
  await p.waitForFunction(() => __sdv.bereit, null, { timeout: 90000 });
  const R = await p.evaluate(async () => {
    const g = __sdv, T = g.terrain, W = g.world, pl = g.player, f = pl.f, o = [], ok = (n, w, d = '') => o.push([!!w, n, String(d)]), H = g.D.locationById.get('harbor'), { FIG, geometry } = await import(new URL('src/game/figuren.js', location.href).href);
    g.ui.close(); g.setPaused(false); g.hintQueue = []; g.settings.quality = 'low'; g.applySettings(); f.hpMax = f.hp = 9999;
    const hin = (x, y, yaw) => { f.x = x; f.y = y; pl.yaw = yaw; pl.z = -1e9; pl.gx = pl.gy = 0; pl.z = pl.groundAt(x, y); F(3); };
    const lauf = (s) => { const K = g.input || g.keys; for (let i = 0; i < s * 30; i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' })); F(1); } window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' })); F(10); };
    ok('Ortsmitte des Hafens liegt im Freien', !W.raeume.some((r) => H.x_m > r.minX && H.x_m < r.maxX && H.y_m > r.minY && H.y_m < r.maxY));
    hin(H.x_m + 58, H.y_m - 35, Math.PI / 2); const z0 = pl.z; lauf(7); ok('Kai und Steg sind begehbar', f.x > H.x_m + 72 && Math.abs(pl.z - 2.4) < 0.05, `x+${(f.x - H.x_m).toFixed(1)} Hoehe ${z0.toFixed(2)} -> ${pl.z.toFixed(2)}`);
    lauf(9); ok('Am Stegende geht es nicht ins Wasser', f.x < H.x_m + 97 && pl.z > 2.3, `x+${(f.x - H.x_m).toFixed(1)}`);
    hin(H.x_m + 58, H.y_m - 15, Math.PI / 2); lauf(4); ok('Die Kaikante haelt', f.x < H.x_m + 63 && pl.z > 4, `x+${(f.x - H.x_m).toFixed(1)}`);
    let gras = 0; for (let x = 53; x < 62; x++) for (let y = -60; y < 60; y += 3) if (W.grasOrt(H.x_m + x, H.y_m + y)) gras++; ok('Kein Gras auf dem Kaipflaster', gras === 0, gras);
    const B = T.bruecke; ok('Fahrrinne unter der Bruecke ist offen', T.F.at(B.x, B.y) < -2, T.F.at(B.x, B.y).toFixed(1));
    hin(B.x - B.dx * 60, B.y - B.dy * 60, Math.atan2(B.dx, B.dy)); let tief = 9, hoch = 0; for (let i = 0; i < 34; i++) { lauf(1); const u = (f.x - B.x) * B.dx + (f.y - B.y) * B.dy; if (Math.abs(u) < 60) { tief = Math.min(tief, pl.z); hoch = Math.max(hoch, pl.z); } if (u > 60) break; }
    const u = (f.x - B.x) * B.dx + (f.y - B.y) * B.dy; ok('Bruecke fuehrt trocken ueber die Bucht', u > 55 && tief > 1 && hoch > 5.5, `u ${u.toFixed(0)} Hoehe ${tief.toFixed(1)}-${hoch.toFixed(1)}`);
    let sprung = 0; for (let v = -70; v < 70; v += 0.5) sprung = Math.max(sprung, Math.abs(T.height(B.x + B.dx * v, B.y + B.dy * v) - T.height(B.x + B.dx * (v + 0.5), B.y + B.dy * (v + 0.5)))); ok('Keine Stufe am Brueckenkopf', sprung < 0.45, sprung.toFixed(2));
    hin(B.x, B.y, Math.atan2(-B.dy, B.dx)); lauf(3); ok('Brustwehr haelt', Math.abs((f.x - B.x) * B.dy - (f.y - B.y) * B.dx) < B.breit + 0.1 && pl.z > 5);
    for (const k of ['m_bauer', 'f_jaeger']) { const t = FIG.teile[k], G = geometry([k], false), fern = geometry([k], true); ok('Haende gerundet, Fernnetz unveraendert: ' + k, G.index.count > t.idx.length + 900 && fern.index.count === t.fern.length, `${t.idx.length / 3} -> ${G.index.count / 3}`); let summe = 1e9, s2 = 0; const w = G.attributes.skinWeight; for (let i = 0; i < w.count; i++) { const s = w.array[i * 4] + w.array[i * 4 + 1] + w.array[i * 4 + 2] + w.array[i * 4 + 3]; summe = Math.min(summe, s); s2 = Math.max(s2, s); } ok('Knochengewichte ergeben 1: ' + k, summe > 250 && s2 < 260, `${summe}-${s2}`); }
    // Treppe in einem Wohnhaus: beide Fuesse finden verschiedene Stufenhoehen
    hin(g.D.locationById.get('market').x_m + 60, g.D.locationById.get('market').y_m + 30, 0); F(30); let st = null; for (const A of W.stadt.wohnungen.aktiv.values()) for (const c of A.koerper) if (c.rampe && c.top - c.bottom > 2 && !st) st = c;
    if (!st) ok('Treppe gefunden', false); else { const a = st.ob, h = pl.h; f.x = a.x; f.y = a.y; pl.z = (st.top + st.bottom) / 2 + 0.05; pl.z = pl.groundAt(f.x, f.y); pl.yaw = 0.6; F(40); const m = h.fussH || [0, 0]; ok('Fuesse stellen sich auf Treppenhoehe ein', Math.abs(pl.z - T.height(f.x, f.y)) > 0.5 && Math.abs(m[0] - m[1]) > 0.02, `Hoehe ${(pl.z - T.height(f.x, f.y)).toFixed(2)} Fuesse ${m.map((q) => q.toFixed(3))} ${JSON.stringify({ weit: h.weit, fussK: h.fussK, z: h.zFuss, tr: FIG.tritt(f.x, f.y, pl.z) - pl.z, gy: h.group.position.y - pl.z, vis: h.group.visible, ort: [f.x - a.x, f.y - a.y] })}`); }
    // Der Schinder bleibt in seinem Keller (Waende greifen auf Kellerhoehe)
    { const k = g.D.locationById.get('sewer'); hin(k.x_m, k.y_m, 0); g.W.knownLocations.schinder = true; g.useStairs('schinder'); F(20); g.actors.scan(g.now); const u = W.underground, a = [...g.actors.live.values()].find((q) => q.e.role === 'Der Schinder'); let raus = 0; if (a) for (let i = 0; i < 300; i++) { F(30); if (g.ui.panel) { g.ui.close(); g.setPaused(false); } if (Math.abs(a.f.x - u.x) > 7.5 || Math.abs(a.f.y - u.y) > 5.5) raus++; } ok('Der Schinder bleibt in seinem Keller', a && !raus, raus + ' von 300 s ausserhalb'); }
    return o;
  });
  let aus = 0; for (const [w, n, d] of R) { if (!w) aus++; console.log(w ? 'PASS' : 'FAIL', n, d); } if (fehler.length) { aus++; console.log('FAIL Seitenfehler', fehler.slice(0, 3)); } await b.close(); console.log(aus ? aus + ' FAIL' : 'ALLE PASS'); process.exit(aus ? 1 : 0);
})();
