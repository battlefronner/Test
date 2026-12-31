// Kleidung der einfachen Leute: Teile sind heil, Leute unterscheiden sich, Bewaffnete bleiben wie sie sind, Stoff folgt den Beinen, lockere Arme laufen nicht weg.
// Aufruf: node gewand.cjs <url>
const { chromium } = require('playwright');
const [url = 'http://127.0.0.1:8765/index.html'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(), fehler = []; p.on('pageerror', (e) => fehler.push(e.message)); p.on('console', (m) => m.type() === 'error' && fehler.push(m.text().slice(0, 300)));
  await p.goto(url); await p.waitForFunction(() => window.__sdv); await p.evaluate(() => { __sdv.zeichne = () => {}; });
  const R = await p.evaluate(async () => {
    const lade = (n) => import(new URL('src/game/' + n, location.href).href), F = await lade('figuren.js'), W = await lade('gewand.js'), G = await lade('gestalt.js'), o = { kaputt: [], schnitte: 0, kampf: [], drift: 0, faust: 0 }; while (!F.FIG.ready) await new Promise((r) => setTimeout(r, 100));
    for (const k of W.ZIVIL) { const t = F.FIG.teile[k]; let gut = !!t; if (t) { for (const x of t.pos) if (!Number.isFinite(x) || Math.abs(x) > 2.2) gut = false; for (let v = 0; v < t.n; v++) { const s = t.w[v * 4] + t.w[v * 4 + 1] + t.w[v * 4 + 2] + t.w[v * 4 + 3], n = Math.hypot(t.nor[v * 3], t.nor[v * 3 + 1], t.nor[v * 3 + 2]); if (s !== 255 || n < 100) gut = false; } for (const I of [t.idx, t.fern]) for (const i of I) if (i >= t.n) gut = false; } if (!gut) o.kaputt.push(k); }
    const look = { cloth: 0x5a4a3a, accent: 0x6a3a2a }, wer = (role, armor, weapon, i) => [{ id: role + i, role, armor, weapon }, { name: role, faction_id: 17, armor_id: armor, weapon_id: weapon, ai_role: armor === 'cloth' ? 'civilian' : 'melee' }, look], S = new Set();
    for (let i = 0; i < 60; i++) for (const r of ['Bürger', 'Bauer', 'Fahrender Händler', 'Dorf-Schmied']) S.add(G.optionen(...wer(r, 'cloth', 'fists', i)).teile.filter((k) => W.GEWAND.test(k)).join()); o.schnitte = S.size;
    for (let i = 0; i < 20; i++) for (const [r, a] of [['Gardist', 'heavy'], ['Stadtwache', 'medium'], ['Söldner', 'light'], ['Räuber', 'cloth']]) if (G.optionen(...wer(r, a, 'sword', i)).teile.some((k) => W.GEWAND.test(k))) o.kampf.push(r);
    const h = G.makePerson(...wer('Wirtin', 'cloth', 'fists', 1)); F.setNaehe(h, 3); const s = { v: 1.2, kampf: false }, f = { state: 'idle', hp: 10, hpMax: 10, yaw: 0 }, u = h.mat.userData.u, knie = []; let endlich = true;
    for (let i = 0; i < 60; i++) { G.bewege(h, f, s, 1 / 30, 3); knie.push(u.uBein.value[1].z); for (const x of u.uBein.value) if (!Number.isFinite(x.x + x.y + x.z)) endlich = false; } o.schritt = Math.max(...knie) - Math.min(...knie); o.endlich = endlich;
    s.v = 0; for (let i = 0; i < 120; i++) G.bewege(h, f, s, 1 / 30, 3); const arm = h.body.skeleton.bones[F.FIG.names.indexOf('upperarm_l')], fi = h.body.skeleton.bones[F.FIG.names.indexOf('middle_02_r')], a0 = arm.quaternion.clone(), f0 = fi.quaternion.clone(); for (let i = 0; i < 600; i++) G.bewege(h, f, s, 1 / 30, 3); o.drift = arm.quaternion.angleTo(a0);
    s.kampf = true; for (let i = 0; i < 60; i++) G.bewege(h, f, s, 1 / 30, 3); o.faust = fi.quaternion.angleTo(f0); return o;
  });
  const T = [['Alle Kleidungsteile sind heil', !R.kaputt.length, R.kaputt], ['Zivilisten tragen mindestens zwölf verschiedene Zusammenstellungen', R.schnitte >= 12, R.schnitte], ['Bewaffnete tragen keine Zivilkleidung', !R.kampf.length, R.kampf], ['Rock folgt den Knien beim Gehen', R.endlich && R.schritt > 0.15, R.schritt], ['Lockere Arme laufen nicht weg', R.drift < 0.35, R.drift], ['Hände schließen sich im Kampf', R.faust > 0.2, R.faust], ['Keine Fehler', !fehler.length, fehler]];
  for (const [n, ok, w] of T) console.log(ok ? 'PASS' : 'FAIL', n, JSON.stringify(w)); const gut = T.every((t) => t[1]); console.log(gut ? 'ALLE PASS' : 'FEHLER'); await b.close(); process.exit(gut ? 0 : 1);
})();
