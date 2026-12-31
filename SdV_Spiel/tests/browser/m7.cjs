// Browser-Test M5-M7: Gefolge/Taktik, Sammeln, Ritual in beiden Kameras, Arena, Tastenbelegung, Leistung, Release-Pruefung.
// Aufruf: node m7.cjs <url> <three.min.js> <ausgabeordner> <bericht.md>
const { chromium } = require('playwright'); const fs = require('fs');
const [url, threePath, out, report] = process.argv.slice(2);
let fails = 0; const res = []; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); res.push([c, m]); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [], missing = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('response', (r) => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url()); });
  await p.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ body: fs.readFileSync(threePath), contentType: 'application/javascript' }));
  await p.goto(url); await p.waitForFunction(() => window.__sdv, null, { timeout: 30000 });
  // Software-Renderer: hoechstens alle 3 s ein Bild zeichnen, die Spiellogik laeuft voll (window.__voll schaltet das ab)
  await p.evaluate(() => { const g = window.__sdv, z = g.zeichne.bind(g); let t = -1e9; g.zeichne = () => { if (window.__voll) z(); else if (performance.now() - t > 3000) { z(); const gl = g.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); t = performance.now(); } /* erst weiterzaehlen, wenn das Bild fertig ist */ }; });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  // Release-Pfad: Hauptmenue -> Einstellungen -> Tastenbelegung -> zurueck -> Neues Spiel
  await p.click('text=Einstellungen');
  ok(await ev(() => !!document.querySelector('[data-a="key:KeyJ"]')), 'Einstellungen mit Tastenbelegung');
  await p.click('[data-a="key:KeyJ"]'); await p.keyboard.press('KeyO');
  ok(await ev(() => window.__sdv.settings.keys.KeyJ === 'KeyO' && JSON.parse(localStorage.getItem('sdv17:settings')).keys.KeyJ === 'KeyO'), 'Journal auf O umbelegt und gespeichert');
  await p.screenshot({ path: out + '/m01_tasten.png' });
  await p.click('text=Zurück'); await p.click('text=Neues Spiel'); await p.click('[data-a=weiter]'); await p.click('[data-a=ohne]'); await p.click('#vorspann button'); await p.waitForTimeout(500);
  await ev(() => { const g = window.__sdv; g.setPaused(false); window.F = (n) => { const r = g.renderer.render; g.renderer.render = () => {}; for (let i = 0; i < n; i++) g.frame(0.05); g.renderer.render = r; }; });
  await p.keyboard.press('KeyO'); await ev(() => F(1));
  ok(await ev(() => window.__sdv.ui.kind === 'journal' && !!window.__sdv.ui.panel), 'umbelegte Taste oeffnet Journal');
  await p.keyboard.press('KeyO');
  await p.keyboard.press('KeyJ');
  ok(await ev(() => !window.__sdv.ui.panel), 'alte Taste J ist frei');
  // Gefolge anwerben + Taktik
  const rec = await ev(() => { const g = window.__sdv, W = g.W, D = g.D; const l = D.locationById.get('miliz_hq');
    g.player.f.x = l.x_m; g.player.f.y = l.y_m - 20; g.player.z = g.terrain.height(g.player.f.x, g.player.f.y); W.player.rep[17] = 30; W.player.cash = 500; F(12); g.actors.scan(g.now);
    const a = [...g.actors.live.values()].find((x) => !x.e.unique && !x.e.mandatory && !['civilian', 'merchant', 'worker'].includes(x.p.ai_role) && x.e.faction === 17);
    if (!a) return 'kein Kandidat'; g.ui.dialogue(a); const btn = [...document.querySelectorAll('.panel .opts button')].find((x) => x.textContent.includes('Anwerben')); if (!btn) return 'keine Option'; btn.click(); g.ui.close(); return (W.player.retinue || []).length; });
  ok(rec === 1, 'Kaempfer angeworben (' + rec + ')');
  await p.keyboard.press('Tab');
  ok(await ev(() => window.__sdv.ui.kind === 'tactical' && window.__sdv.paused), 'Tab oeffnet taktische Pause');
  await p.screenshot({ path: out + '/m02_taktik.png' });
  await ev(() => document.querySelector('[data-a="hold"]').click());
  const t0 = await ev(() => window.__sdv.now);
  await ev(() => F(5));
  ok(await ev(() => (window.__sdv.W.player.retinueOrder || 'follow') === 'follow'), 'waehrend Pause nicht ausgefuehrt');
  await p.keyboard.press('Tab');
  await ev(() => F(70));
  ok(await ev(() => window.__sdv.W.player.retinueOrder === 'hold'), 'nach Fortsetzen mit Verzoegerung ausgefuehrt');
  void t0;
  // Sammeln
  const g1 = await ev(() => { const g = window.__sdv, W = g.W; const loc = Object.keys(W.ecology.plants)[0]; const l = g.D.locationById.get(loc); g.ui.close(); g.player.f.x = l.x_m; g.player.f.y = l.y_m; g.player.z = g.terrain.height(l.x_m, l.y_m); F(12); g.W.player.location = loc; g.ui.gather(); const btn = document.querySelector('[data-a^="h:"]:not([disabled])'); if (!btn) return 'nichts'; const inv0 = JSON.stringify(W.player.inventory); btn.click(); return inv0 !== JSON.stringify(W.player.inventory); });
  ok(g1 === true, 'Ernte ins Inventar (' + g1 + ')');
  await p.screenshot({ path: out + '/m03_sammeln.png' });
  // Ritual (Voraussetzungen gesetzt) und beide Kameras
  const rit = await ev(() => { const g = window.__sdv, W = g.W, D = g.D; g.ui.close(); W.player.rep[9] = 85; W.flags.shadow_ritual_access = true; W.player.skills.twohand = 92; W.quests.F09_3.status = 'Completed'; W.quests.Q06.status = 'Completed';
    const sp = D.profiles.find((x) => x.faction_id === 9 && x.unique_cap !== 1 && x.enabled !== false); W.population.shadow = W.population.shadow || {}; W.population.shadow[sp.id] = Math.max(5, W.population.shadow[sp.id] || 0);
    const l = D.locationById.get('shadow'); g.player.f.x = l.x_m; g.player.f.y = l.y_m - 6; g.player.z = g.terrain.height(g.player.f.x, g.player.f.y); W.knownLocations.shadow = true; F(15);
    const e = Object.values(W.entities).find((x) => x.role === 'Blutmagier') || null; if (!e) { const { ensureRole } = window; }
    return !!e; });
  if (!rit) await ev(() => { const g = window.__sdv; import('./src/core/world.js').then((m) => m.ensureRole(g.D, g.W, 'Blutmagier', 'shadow')); });
  await ev(() => F(15));
  const r2 = await ev(() => { const g = window.__sdv; g.actors.scan(g.now); const a = [...g.actors.live.values()].find((x) => x.e.role === 'Blutmagier'); if (!a) return 'kein Blutmagier in Reichweite'; g.ui.dialogue(a);
    const b1 = [...document.querySelectorAll('.panel .opts button')].find((x) => x.textContent.includes('Blutbecken')); if (!b1) return 'keine Ritualoption'; b1.click();
    const b2 = document.querySelector('[data-a="try"]'); if (!b2 || b2.disabled) return 'gesperrt: ' + [...document.querySelectorAll('.panel .bad')].length; b2.click(); document.querySelector('[data-a="yes"]').click(); return g.W.player.transformed; });
  ok(r2 === 'blood_berserker', 'Ritual vollzogen (' + r2 + ')');
  await ev(() => { window.__sdv.W.player.fp = false; F(10); }); await p.screenshot({ path: out + '/m04_berserker_tp.png' });
  ok(await ev(() => window.__sdv.player.h.group.scale.x > 1.2 && window.__sdv.player.f.hpMax === 320), 'Sonderform sichtbar (Verfolgerkamera), Leben 320');
  await ev(() => { window.__sdv.W.player.fp = true; F(10); }); await p.screenshot({ path: out + '/m05_berserker_fp.png' });
  const fpst = await ev(() => JSON.stringify({ vis: ((q) => q.h.real ? q.h.ich === true && q.h.group.visible && q.h.body.geometry === q.h.ohneKopf : q.fpArms.visible)(window.__sdv.player), blend: window.__sdv.player.camBlend, paused: window.__sdv.paused, panel: window.__sdv.ui.kind, hasPanel: !!window.__sdv.ui.panel }));
  ok(JSON.parse(fpst).vis, 'Egoperspektive funktioniert in Sonderform ' + fpst);
  await ev(() => { window.__sdv.W.player.fp = false; });
  // Arena (Tag 3, 14 Uhr, wenn nicht abgesagt)
  const arena = await ev(() => { const g = window.__sdv, W = g.W; return import('./src/core/living.js').then((L) => { W.time = 2 * 86400 + 14 * 3600 + 60; W.eventState = W.eventState || {}; W.eventState['arena:aetherdom:3'] = 'held'; return L.eventToday(W, 'arena', 'aetherdom'); }); });
  ok(arena === 'held', 'Arena-Termin aktiv');
  // Leistung (T037): Bildzeiten mit Darstellung, KI-Last 80/160, Speichern
  const perf = await ev(async () => {
    const g = window.__sdv, W = g.W, D = g.D; g.ui.close(); g.setPaused(false);
    const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
    const l = D.locationById.get('miliz_hq'); g.player.f.x = l.x_m; g.player.f.y = l.y_m - 20; g.player.z = g.terrain.height(g.player.f.x, g.player.f.y); F(20);
    const glc = g.renderer.getContext(); window.__voll = true; for (let i = 0; i < 4; i++) g.frame(1 / 60); const px = new Uint8Array(4), frames = []; for (let i = 0; i < 15; i++) { const t = performance.now(); g.frame(1 / 60); glc.readPixels(0, 0, 1, 1, glc.RGBA, glc.UNSIGNED_BYTE, px); frames.push(performance.now() - t); }
    window.__voll = false; const ai = {};
    const { materialize } = await import('./src/core/world.js');
    for (const n of [80, 160]) {
      D.sim.lod.near_actor_budget = n; materialize(D, W, 'miliz_hq', n); materialize(D, W, 'market', n / 2);
      for (const e of Object.values(W.entities)) if (e.location === 'miliz_hq' && !g.actors.live.has(e.id) && g.actors.live.size < n && e.alive) g.actors.spawn(e);
      const ts = []; for (let i = 0; i < 40; i++) { const t = performance.now(); g.actors.update(1 / 60, g.now + i / 60); ts.push(performance.now() - t); }
      ai[n] = { actors: g.actors.live.size, p50: pct(ts, 0.5), p95: pct(ts, 0.95) };
    }
    const sv = []; for (let i = 0; i < 5; i++) { const t = performance.now(); g.save('slot9'); sv.push(performance.now() - t); }
    const bytes = (localStorage.getItem('sdv17:slot9') || '').length;
    return { frame: { p50: pct(frames, 0.5), p95: pct(frames, 0.95), p99: pct(frames, 0.99) }, ai, save: { p50: pct(sv, 0.5), max: Math.max(...sv), bytes }, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, ua: navigator.userAgent, gl: (() => { const c = g.renderer.getContext(); const d = c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unbekannt'; })() };
  });
  console.log(JSON.stringify(perf));
  ok(perf.ai[160].actors >= 80, 'KI-Last mit ' + perf.ai[80].actors + '/' + perf.ai[160].actors + ' Akteuren gemessen');
  // Release-Pruefung (T038)
  const crash = await ev(() => localStorage.getItem('sdv17:crashlog'));
  ok(missing.length === 0, 'keine fehlenden Dateien' + (missing.length ? ': ' + missing.slice(0, 3).join(', ') : ''));
  ok(errs.length === 0, 'keine Browserfehler' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  ok(!crash || crash === '[]', 'Absturzprotokoll leer');
  await ev(() => window.__sdv.ui.pause()); await p.screenshot({ path: out + '/m06_pause.png' });
  ok(await ev(() => ['Weiter', 'Speichern', 'Laden', 'Einstellungen', 'Hauptmenü'].every((t) => [...document.querySelectorAll('.panel button')].some((x) => x.textContent === t))), 'alle Menuepfade vorhanden');
  const f2 = (n) => n.toFixed(1);
  const md = ['# Leistungs- und Release-Messung (Browser)', '', 'Gemessen im Testcontainer: Chromium headless mit **Software-Rendering (SwiftShader)**, keine echte Grafikkarte. Die Zahlen sind deshalb kein Zielwert und sagen nichts über die Leistung auf einem Spiele-PC aus.', '',
    '- Renderer: ' + perf.gl, '- Draw Calls: ' + perf.calls + ', Dreiecke: ' + perf.tris,
    '- Bildzeit (Simulation + Darstellung inkl. erzwungenem Abschluss per readPixels, 15 Bilder, Qualität Mittel, Miliz-HQ): p50 ' + f2(perf.frame.p50) + ' ms, p95 ' + f2(perf.frame.p95) + ' ms, p99 ' + f2(perf.frame.p99) + ' ms',
    '- Hinweis: Frühere Fassungen maßen mit gl.finish, das hier nicht wartet; die dort genannten Bildzeiten unter 10 ms waren falsch.',
    '- KI-Aktualisierung ' + perf.ai[80].actors + ' Akteure: p50 ' + f2(perf.ai[80].p50) + ' ms, p95 ' + f2(perf.ai[80].p95) + ' ms',
    '- KI-Aktualisierung ' + perf.ai[160].actors + ' Akteure: p50 ' + f2(perf.ai[160].p50) + ' ms, p95 ' + f2(perf.ai[160].p95) + ' ms',
    '- Speichern: p50 ' + f2(perf.save.p50) + ' ms, max ' + f2(perf.save.max) + ' ms, Größe ' + Math.round(perf.save.bytes / 1024) + ' KB', '',
    '## Prüfschritte', ...res.map(([c, m]) => '- ' + (c ? 'PASS' : 'FAIL') + ' ' + m), ''];
  fs.writeFileSync(report, md.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'ALLE PASS');
  await b.close(); process.exit(fails ? 1 : 0);
})();
