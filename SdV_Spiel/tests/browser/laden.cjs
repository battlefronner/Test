// Nach dem Laden muss man zuschlagen koennen: nach einer Uebung, nach Gefangenschaft; Eingeschuechterte bleiben eingeschuechtert.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } });
  const fehler = []; p.on('pageerror', (e) => fehler.push(e.message));
  await p.goto((process.argv[2] || 'http://127.0.0.1:8765/') + 'index.html'); await p.waitForFunction(() => window.__sdv, null, { timeout: 60000 });
  await p.evaluate(() => { const g = __sdv; g.zeichne = () => {}; window.E = g.frame.bind(g); g.frame = () => {}; g.newGame(); }); await p.waitForFunction(() => __sdv.bereit, null, { timeout: 80000 });
  const L = await p.evaluate(() => {
    const g = __sdv, out = [], ok = (b, t) => out.push([!!b, t]), zu = () => { g.hintQueue = []; if (g.ui.panel && g.ui.kind !== 'captive') { g.ui.close(); g.setPaused(false); } }, lauf = (n) => { for (let i = 0; i < n; i++) { E(1 / 30); zu(); g.player.f.hp = 100; } };
    zu(); const l = g.D.locationById.get('miliz_hq'); g.player.f.x = l.x_m; g.player.f.y = l.y_m; g.player.z = -1e9; const wach = (a) => a.f.state === 'idle' && !a.haus && !a.e.unique; for (let i = 0; i < 20 && [...g.actors.live.values()].filter(wach).length < 12; i++) lauf(30);
    const buerger = () => [...g.actors.live.values()].find((a) => a.p.ai_role === 'civilian' && a.f.state === 'idle' && a.f.hp > 60 && !a.haus && !a.e.spar && !a.e.passant);
    const hau = (a) => { const P = g.W.player; P.inventory.sword = 1; P.weapon = 'sword'; const h0 = a.f.hp; for (let v = 0; v < 4 && a.f.hp === h0; v++) { a.f.x = g.player.f.x; a.f.y = g.player.f.y + 1; g.player.yaw = 0; g.player.f.stamina = 100; g.player.lmb(true, g.now); g.player.lmb(false, g.now); for (let i = 0; i < 30; i++) { a.f.x = g.player.f.x; a.f.y = g.player.f.y + 1; E(1 / 30); zu(); } } return h0 - a.f.hp; };
    const spar = [...g.actors.live.values()].find((a) => wach(a) && !['civilian', 'merchant', 'worker'].includes(a.p.ai_role)); if (!spar) return [[false, 'niemand zum Ueben: ' + g.paused + ' ' + [...g.actors.live.values()].map((a) => a.e.role + '/' + a.p.ai_role + '/' + a.f.state)]]; g.startSpar(spar, null); g.save('probe'); g.load('probe'); lauf(45);
    let a = buerger(); ok(a && hau(a) > 0, 'nach Laden waehrend einer Uebung: Schaden an Umstehenden');
    ok(![...Object.values(g.W.entities)].some((e) => e.spar), 'keine alte Uebung im Spielstand');
    a = [...g.actors.live.values()].find((x) => x.f.state === 'idle' && (x.p.runtime_balance_tier || 1) < 7 && x.p.body_kind === 'human' && !x.e.unique && !x.e.passant && x.f.hp > 0); a.f.hp = a.f.hpMax * 0.3 + 1; g.onPlayerHitNpc(a, { damage: 5 }); a.f.hp = a.f.hpMax * 0.3; g.onPlayerHitNpc(a, { damage: 5 });
    const id = a.e.id; g.save('probe'); g.load('probe'); lauf(30); a = g.actors.live.get(id); if (a) { a.f.x = g.player.f.x; a.f.y = g.player.f.y + 4; a.nextThink = 0; lauf(1); a.nextThink = 0; lauf(1); } ok(a && a.intent === 'flee', 'Eingeschuechterte fliehen auch nach dem Laden (' + (a && a.intent) + ')');
    g.W.player.captive = { by: 17, location: 'miliz_hq', since: g.W.time, until: g.W.time + 172800, ransom: 50 }; for (const e of Object.values(g.W.entities)) if (e.faction === 17) e.hostile = true; g.W.player.rep[17] = -70;
    g.save('probe'); g.load('probe'); lauf(45); ok(g.ui.kind === 'captive' && g.ui.panel, 'Gefangenschaft: Auswahl nach dem Laden');
    if (g.ui.panel) g.ui.panel.querySelector('[data-a="work"]').click(); lauf(30); ok(!g.W.player.captive, 'frei nach Arbeitsauflage'); ok(![...g.actors.live.values()].some((x) => x.e.faction === 17 && g.actors.hostileToPlayer(x)), 'Miliz greift danach nicht an');
    a = buerger(); ok(a && hau(a) > 0, 'danach wieder Schaden');
    const P = g.W.player; P.shield = 'none'; P.inventory.shield = 1; g.W.player.drawn = false; g.ui.inventory(); const n = P.inventory.shield; const kn = [...g.ui.panel.querySelectorAll('[data-a="pick:shield"],[data-a="sel:shield"]')][0]; if (kn) kn.click(); const dr = g.ui.panel.querySelector('[data-a="drop:shield"]'); if (dr) dr.click(); g.ui.close(); g.setPaused(false); ok(dr && (g.W.boden || []).some((x) => x.id === 'shield'), 'Schild liegt auf dem Boden'); lauf(3);
    const c = g.W.boden && g.W.boden[0]; if (c) { g.interact({ kind: 'boden', b: c }, 0); ok((P.inventory.shield || 0) === n, 'und laesst sich aufheben'); }
    return out;
  });
  for (const [k, t] of L) console.log((k ? 'OK    ' : 'FEHLT ') + t); for (const f of fehler) console.log('FEHLER ' + f);
  await b.close(); process.exit(fehler.length || L.some(([k]) => !k) ? 1 : 0);
})();
