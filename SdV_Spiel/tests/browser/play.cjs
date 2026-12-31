// Browser-Integrationstest: echter Spielaufbau (three.js, DOM, Eingabe) mit Teleport-Abkuerzungen.
// Aufruf: node play.cjs <url> <three.min.js> <ausgabeordner>
const { chromium } = require('playwright'); const fs = require('fs');
const [url, threePath, out] = process.argv.slice(2);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ body: fs.readFileSync(threePath), contentType: 'application/javascript' }));
  await p.goto(url); await p.waitForFunction(() => window.__sdv, null, { timeout: 30000 });
  // Software-Renderer: hoechstens alle 3 s ein Bild zeichnen, die Spiellogik laeuft voll (window.__voll schaltet das ab)
  await p.evaluate(() => { const g = window.__sdv, z = g.zeichne.bind(g); let t = -1e9; g.zeichne = () => { if (window.__voll) z(); else if (performance.now() - t > 3000) { z(); const gl = g.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); t = performance.now(); } /* erst weiterzaehlen, wenn das Bild fertig ist */ }; });
  await p.click('text=Neues Spiel'); await p.click('[data-a=weiter]'); await p.click('[data-a=ohne]'); await p.click('#vorspann button');
  const ev = (fn, arg) => p.evaluate(fn, arg);
  // Hilfen im Seitenkontext
  await ev(() => {
    const g = window.__sdv;
    window.T = {
      tp(x, y) { g.ui.close(); g.player.underground = false; g.player.f.x = x; g.player.f.y = y; g.player.z = g.terrain.height(x, y); g.player.vz = 0; this.frames(11); g.frame(0.05); },
      tpLoc(id, dx = 0, dy = 0) { const l = g.D.locationById.get(id); this.tp(l.x_m + dx, l.y_m + dy); },
      frames(n) { const r = g.renderer.render; g.renderer.render = () => {}; try { for (let i = 0; i < n; i++) g.frame(0.05); } finally { g.renderer.render = r; } },
      talk(role) {
        g.ui.close(); g.actors.scan(g.now);
        const a = [...g.actors.live.values()].find((x) => x.e.role === role && x.f.state !== 'downed');
        if (!a) return 'kein ' + role + ' (live: ' + [...g.actors.live.values()].map((x) => x.e.role).join(',') + ')';
        g.player.f.x = a.f.x + 1.2; g.player.f.y = a.f.y; g.player.z = g.terrain.height(g.player.f.x, g.player.f.y);
        a.intent = 'routine'; g.player.yaw = -Math.PI / 2; /* ihn ansehen */ g.frame(0.02);
        const c = g.candidates(); if (!c || c.kind !== 'npc') return 'kein Gespraechspartner in Reichweite';
        g.interact(c); return 'ok:' + c.a.e.role;
      },
      opts() { return [...document.querySelectorAll('.panel .opts button')].map((b) => b.textContent); },
      pick(sub) { const bt = [...document.querySelectorAll('.panel .opts button')].find((b) => b.textContent.includes(sub)); if (!bt) return false; bt.click(); return true; },
      useNearest() { g.frame(0.02); const c = g.candidates(); if (!c) return null; g.interact(c, 99); return c.label; },
      q(id) { const s = g.W.quests[id]; return s.status + ':' + s.step; },
    };
  });
  ok(await ev(() => T.q('Q01')) === 'Active:0', 'Q01 aktiv bei Start');
  await p.screenshot({ path: out + '/b01_start.png' });
  await ev(() => T.tpLoc('west_gate', -20, 0));
  ok(await ev(() => T.q('Q01')) === 'Active:1', 'Westtor erreicht');
  await p.screenshot({ path: out + '/b02_westtor.png' });
  console.log(await ev(() => T.talk('Milizsoldat')));
  await p.screenshot({ path: out + '/b03_dialog.png' });
  ok(await ev(() => T.pick('Sprich mit der Wache')), 'Abgabeoption Wache');
  ok(await ev(() => T.q('Q01')) === 'Active:2', 'Q01 S02');
  // Kiste am Westhof
  const fx = await ev(() => { const f = window.__sdv.D.raw.quests.required_fixtures[0]; const l = window.__sdv.D.locationById.get('west_farm'); return { x: l.x_m + f.position_offset_m[0], y: l.y_m + f.position_offset_m[1] }; });
  await ev((f) => T.tp(f.x + 1, f.y), fx);
  console.log('nutze:', await ev(() => T.useNearest()));
  ok(await ev(() => T.q('Q01')) === 'Active:3', 'Kiste untersucht');
  await p.screenshot({ path: out + '/b04_kiste.png' });
  console.log('nutze:', await ev(() => T.useNearest()));
  ok(await ev(() => !!window.__sdv.W.player.questItems.q01_supply_crate), 'Lieferung aufgenommen');
  await ev(() => T.tpLoc('miliz_hq', 0, -30));
  console.log(await ev(() => T.talk('Miliz-Hauptmann')));
  console.log(JSON.stringify(await ev(() => T.opts())));
  ok(await ev(() => T.pick('Lieferung zurückbringen')), 'Wahl return');
  ok(await ev(() => T.pick('Melde dich im Miliz')), 'Abgabe Hauptmann');
  ok(await ev(() => T.q('Q01')) === 'Completed:0' || (await ev(() => window.__sdv.W.quests.Q01.status)) === 'Completed', 'Q01 abgeschlossen');
  await p.screenshot({ path: out + '/b05_hq_dialog.png' });
  ok(await ev(() => T.pick('Ein Platz am Feuer')), 'Q02 Angebot');
  ok(await ev(() => T.pick('Annehmen')), 'Q02 angenommen');
  // Stationen ablaufen
  await ev(() => { const g = window.__sdv; for (const s of g.world.stations.filter((x) => x.location === 'miliz_hq')) { T.tp(s.x, s.y); } });
  ok(await ev(() => T.q('Q02')) === 'Active:1', 'Q02 Stationen besucht');
  await p.screenshot({ path: out + '/b06_hq.png' });
  // Wache im Lazarett 60 s (reale Sekunden ueber Frames)
  await ev(() => { const g = window.__sdv; const s = g.world.stations.find((x) => x.id === 'infirmary'); T.tp(s.x, s.y); T.frames(1230); });
  console.log(await ev(() => T.talk('Miliz-Hauptmann')));
  ok(await ev(() => T.pick('Im Lazarett helfen')), 'Wahl Lazarett');
  ok(await ev(() => T.pick('Berichte dem Hauptmann')), 'Q02 Bericht');
  ok(await ev(() => window.__sdv.W.quests.Q02.status) === 'Completed', 'Q02 abgeschlossen');
  // Journal & Karte & Inventar
  await ev(() => { window.__sdv.ui.close(); window.__sdv.ui.journal(); }); await p.screenshot({ path: out + '/b07_journal.png' });
  await ev(() => { window.__sdv.ui.close(); window.__sdv.ui.map(); }); await p.waitForTimeout(500); await p.screenshot({ path: out + '/b08_karte.png' });
  await ev(() => { window.__sdv.ui.close(); window.__sdv.ui.inventory(); }); await p.screenshot({ path: out + '/b09_inventar.png' });
  // Speichern / Laden
  await ev(() => { window.__sdv.ui.close(); window.__sdv.save('slot1'); });
  const before = await ev(() => window.__sdv.W.player.cash);
  await ev(() => { window.__sdv.W.player.cash = 1; window.__sdv.load('slot1'); });
  ok(await ev(() => window.__sdv.W.player.cash) === before, 'Speichern/Laden stellt Zustand her (' + before + ' K)');
  // Kampf: Spieler wird von Feind niedergestreckt -> Wasted ohne Neuladen
  await ev(() => { const g = window.__sdv; g.ui.close(); g.player.f.hp = 0; g.player.f.state = 'downed'; T.frames(2); });
  ok(await ev(() => window.__sdv.W.player.hp > 0 && window.__sdv.player.f.state !== 'downed'), 'Niederlage -> Erholung ohne Neuladen');
  // Kanal/Schinder
  await ev(() => T.tpLoc('sewer', 0.5, 0));
  console.log(await ev(() => T.talk('Kanallotse')));
  ok(await ev(() => T.pick('Weg zum Schinder')), 'Lotse erklaert Weg');
  await ev(() => { const g = window.__sdv; g.ui.close(); const l = g.D.locationById.get('sewer'); T.tp(l.x_m, l.y_m); });
  console.log('nutze:', await ev(() => T.useNearest()));
  ok(await ev(() => window.__sdv.W.player.location) === 'schinder', 'Treppe in den Schinderraum');
  await ev(() => T.frames(20)); await p.screenshot({ path: out + '/b10_schinder.png' });
  // Schnellreise ueber die Karte
  await ev(() => { const g = window.__sdv; g.ui.close(); g.useStairs('sewer'); g.W.knownLocations.market = true; T.frames(3); });
  await ev(() => { window.__sdv.ui.map(); });
  await p.screenshot({ path: out + '/b11_reisen.png' });
  const t0 = await ev(() => window.__sdv.W.time);
  ok(await ev(() => { const b = [...document.querySelectorAll('.panel button')].find((x) => x.dataset.a === 'go:market'); if (!b || b.disabled) return false; b.click(); return true; }), 'Reise-Knopf Markt');
  await ev(() => T.frames(5));
  ok(await ev((t) => window.__sdv.W.time > t, t0), 'Reisezeit vergangen');
  console.log('nach Reise:', await ev(() => window.__sdv.W.player.location + ' ' + JSON.stringify(window.__sdv.W.player.pos)));
  // Recht: bezeugter Angriff auf Friedliche
  const crime = await ev(() => { const g = window.__sdv; T.tpLoc('market', 3, 3); g.actors.scan(g.now); const v = [...g.actors.live.values()].find((a) => !g.actors.hostileToPlayer(a) && a.e.role !== 'Fahrender Händler'); if (!v) return 'kein Opfer';
    g.onPlayerHitNpc(v, { result: 'hit', damage: 5 }); return g.W.crimes.length + ':' + g.W.crimes.at(-1).reported; });
  console.log('Delikt:', crime);
  ok(/^1:/.test(crime), 'Delikt erfasst');
  // Besitz
  await ev(() => { window.__sdv.W.player.cash = 5000; });
  console.log(await ev(() => T.talk('Fahrender Händler')));
  ok(await ev(() => T.pick('Immobilien')), 'Immobilien-Option');
  await p.screenshot({ path: out + '/b12_besitz.png' });
  ok(await ev(() => { const b = [...document.querySelectorAll('.panel button')].find((x) => (x.dataset.a || '').startsWith('buy:prop:market:dwelling')); if (!b) return false; b.click(); return !!window.__sdv.W.properties['prop:market:dwelling']; }), 'Wohnung gekauft');
  console.log('Fehler im Browser:', errs.length ? errs.slice(0, 10).join(' | ') : 'keine');
  ok(errs.length === 0, 'keine Browserfehler');
  console.log(fails ? fails + ' FEHLER' : 'ALLE PASS');
  await b.close(); process.exit(fails ? 1 : 0);
})();
