// Stadt der Verlorenen - Browser-Slice. Darstellung, Eingabe, NPC-Verhalten.
// Die Regeln (Feindseligkeit, Niederlage, Gefecht, Journal, Fernsimulation) liegen in sdv-core.js.
// Orte sind Prototyp-Geometrie, keine Canon-Orte. Zahlenwerte hier sind Platzhalter.
(function () {
  'use strict';
  const S = window.SdV;
  const SAVE_KEY = 'sdv-browser-schnellspeicher';
  const U = 0.01;                 // Kern-Einheiten (cm) -> Meter
  const TICK_SECONDS = 2;         // Platzhalter: ein Welt-Takt
  const TACTICAL_DILATION = 0.3;  // Platzhalter
  const LEASH = 35;               // m, Platzhalter
  const $ = (id) => document.getElementById(id);

  let REG = null, W = null, started = false;
  const state = { yaw: -Math.PI / 2, pitch: -0.15, keys: {}, help: false, journal: false, vy: 0, grounded: true,
    nextAttack: 0, worldTimer: 0, notices: [], big: '', bigUntil: 0, lastJournal: 0, battleWas: false, fps: 60, focus: null };

  // ------------------------------------------------------------ Daten laden
  async function boot() {
    try {
      const get = async (f) => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f + ': HTTP ' + r.status); return r.text(); };
      const res = S.loadRegistry({ factionsCsv: await get('fraktionen.csv'), registerCsv: await get('01_PRODUKTIONSREGISTER_279_QUELLTREU.csv'),
        decisionsCsv: await get('canon_entscheidungen.csv'), rejectionsCsv: await get('Bestiarium_2_0_ABLEHNUNGEN_UND_OFFENE.csv') });
      REG = res.reg;
      const nF = REG.factions.filter((f) => f.type === 'FRAKTION').length;
      $('reg-info').textContent = 'Canon-Register gepr\u00fcft: ' + REG.entities.length + ' Positionen, ' + nF + ' Fraktionen, ' + res.errors.length + ' Fehler.';
      if (res.errors.length) $('err').textContent = res.errors.join('\n');
      $('btn-new').textContent = 'Neues Spiel';
      $('btn-new').disabled = false;
      $('btn-load').disabled = !readSave();
    } catch (e) {
      $('err').textContent = 'Canon-Daten konnten nicht geladen werden: ' + e.message;
    }
    if (typeof THREE === 'undefined') { $('err').textContent += '\nDie 3D-Bibliothek wurde nicht geladen.'; $('btn-new').disabled = true; }
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => (W ? { save: S.saveWorld(W) } : {}));
    const resume = hot && hot.data && hot.data.save;
    if (resume && REG) { try { begin(S.loadWorld(resume)); } catch (e) { /* frisch starten */ } }
  }

  function readSave() { try { return localStorage.getItem(SAVE_KEY); } catch (e) { return null; } }
  function writeSave(t) { try { localStorage.setItem(SAVE_KEY, t); return true; } catch (e) { return false; } }

  // ------------------------------------------------------------ Szene
  let renderer, scene, camera, playerMesh, playerBody, weapon;
  const colliders = [];   // {minX,maxX,minZ,maxZ} oder {x,z,r}
  const npcs = new Map(); // id -> {group, body, head, hits, maxHits, dmg, speed, aggro, nextAttack, flashUntil, faction, home}
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, metalness: 0.02 });

  function box(x, y, w, d, h, color, yaw, solid) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w * U, h * U, d * U), mat(color));
    m.position.set(x * U, h * U / 2, y * U);
    m.rotation.y = (yaw || 0) * Math.PI / 180;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    if (solid !== false) {
      // Achsparalleler Huellkasten des (ggf. gedrehten) Quaders.
      const c = Math.abs(Math.cos(m.rotation.y)), sn = Math.abs(Math.sin(m.rotation.y));
      const ex = (c * w + sn * d) * U / 2, ez = (sn * w + c * d) * U / 2;
      colliders.push({ minX: x * U - ex, maxX: x * U + ex, minZ: y * U - ez, maxZ: y * U + ez });
    }
    return m;
  }
  function cone(x, y, r, h, z0, color, sides) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r * U, h * U, sides || 4), mat(color));
    m.position.set(x * U, (z0 + h / 2) * U, y * U);
    m.rotation.y = Math.PI / 4;
    m.castShadow = true;
    scene.add(m);
    return m;
  }
  function cyl(x, y, r, h, color, solid) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * U, r * U, h * U, 10), mat(color));
    m.position.set(x * U, h * U / 2, y * U);
    m.castShadow = true;
    scene.add(m);
    if (solid) colliders.push({ x: x * U, z: y * U, r: r * U + 0.05 });
    return m;
  }
  function light(x, y, z, color, intensity, dist) {
    const l = new THREE.PointLight(color, intensity, dist);
    l.position.set(x * U, z * U, y * U);
    scene.add(l);
  }

  function buildWorld() {
    renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2b2522);
    scene.fog = new THREE.FogExp2(0x2b2522, 0.028);
    camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);
    scene.add(new THREE.HemisphereLight(0x8a7a6a, 0x1a1410, 0.55));
    const sun = new THREE.DirectionalLight(0xffa36b, 1.1);
    sun.position.set(-40, 18, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 160 });
    scene.add(sun);

    const C = { mud: 0x2a221b, cobble: 0x3a3836, stone: 0x5a544c, dark: 0x2e2c2c, wood: 0x4a2e1a, roof: 0x4a1d16, leaf: 0x1d2e18, canvas: 0x6a5c44 };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 80), mat(C.mud));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const cob = new THREE.Mesh(new THREE.PlaneGeometry(87, 80), mat(C.cobble));
    cob.rotation.x = -Math.PI / 2; cob.position.set(-46.5, 0.01, 0); cob.receiveShadow = true; scene.add(cob);
    // Weltgrenzen
    box(-9000, 0, 200, 8000, 800, C.dark); box(9000, 0, 200, 8000, 800, C.dark);
    box(0, 4000, 18000, 200, 800, C.dark); box(0, -4000, 18000, 200, 800, C.dark);
    // Stadtmauer mit Tor
    box(-300, -2225, 150, 3550, 700, C.stone); box(-300, 2225, 150, 3550, 700, C.stone);
    box(-300, -550, 320, 320, 900, C.stone); box(-300, 550, 320, 320, 900, C.stone);
    light(-100, -550, 500, 0xff7a2a, 2.2, 16); light(-100, 550, 500, 0xff7a2a, 2.2, 16);
    // Haeuser
    [[-1700, 1700, 900, 900, 600], [-1700, -1750, 900, 900, 700], [-3000, 2200, 1000, 800, 800], [-3100, -2400, 900, 1000, 650],
      [-4300, 2300, 1000, 900, 900], [-6200, 1800, 1200, 1000, 1000], [-6600, -1300, 900, 900, 700], [-7900, 0, 1000, 2600, 1400]]
      .forEach(([x, y, w, d, h]) => { box(x, y, w, d, h, C.stone); cone(x, y, Math.max(w, d) * 0.74, 400, h, C.roof); });
    // Gewahrsam
    const hold = S.findRegion(W, 'proto.stadtzone').holding;
    box(hold.x, hold.y + 260, 600, 80, 440, C.dark); box(hold.x, hold.y - 260, 600, 80, 440, C.dark);
    box(hold.x + 260, hold.y, 80, 440, 440, C.dark); box(hold.x - 260, hold.y, 80, 440, 440, C.dark);
    const roof = box(hold.x, hold.y, 600, 600, 60, C.dark, 0, false); roof.position.y = 4.7;
    light(hold.x, hold.y, 350, 0xff8030, 1.2, 6);
    // Markt
    for (let i = 0; i < 6; i++) box(-2500 - 120 * i, 350 + 60 * (i % 2), 100, 100, 100, C.wood, 15 * i);
    light(-2600, 0, 250, 0xff6a1a, 1.8, 14);
    // Milizlager
    [[1200, 650], [1200, -650], [2050, 750]].forEach(([x, y]) => { cone(x, y, 300, 350, 0, C.canvas, 6); colliders.push({ x: x * U, z: y * U, r: 2.6 }); });
    box(1550, 0, 120, 120, 40, C.wood); light(1550, 0, 120, 0xff6a10, 2.4, 15);
    for (let i = 0; i < 10; i++) cyl(800, -900 + 200 * i, 20, 240, C.wood, true);
    // Ruinen und Graeber
    box(4200, -750, 1200, 90, 300, C.stone, 8); box(5250, 600, 90, 1000, 200, C.stone, -5); box(4700, 1100, 500, 90, 440, C.stone, 30);
    for (let i = 0; i < 9; i++) box(5600 + 180 * (i % 3), -600 + 260 * Math.floor(i / 3), 45, 15, 80, C.dark, 5 * i, false);
    // Wald (gleiche deterministische Verteilung wie in Unreal)
    let seed = 1337, placed = 0;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed >>> 8; };
    for (let a = 0; a < 400 && placed < 45; a++) {
      const x = 600 + (rnd() % 8200), y = -3700 + (rnd() % 7400);
      if (Math.hypot(x - 1500, y) < 1100 || Math.hypot(x - 4800, y) < 1300 || Math.abs(y) < 250) continue;
      cyl(x, y, 30, 500, C.wood, true); cone(x, y, 210, 700, 450, C.leaf, 7); placed++;
    }
    // Spieler
    playerMesh = new THREE.Group();
    playerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.76, 12), mat(0x1f2430));
    playerBody.position.y = 0.88; playerBody.castShadow = true; playerMesh.add(playerBody);
    scene.add(playerMesh);
    weapon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.8), mat(0x8a8a90));
    weapon.position.set(0.25, -0.22, -0.5); weapon.rotation.x = -0.35;
    camera.add(weapon); scene.add(camera);
    window.addEventListener('resize', resize); resize();
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ NPCs
  const FACTION_LOOK = {
    f19: { color: 0x3a5220, hits: 3, dmg: 10, speed: 2.8, aggro: 22 },
    f01: { color: 0x5a0c0c, hits: 4, dmg: 15, speed: 4.8, aggro: 30 },
    f17: { color: 0x4a3418, hits: 4, dmg: 12, speed: 4.6, aggro: 25 },
  };
  function spawnNpcs() {
    npcs.forEach((n) => scene.remove(n.group));
    npcs.clear();
    W.npcs.forEach((rec) => {
      if (rec.region !== 'proto.stadtzone' && rec.region !== 'proto.umland') return;
      const look = FACTION_LOOK[rec.faction] || { color: 0x555555, hits: 3, dmg: 10, speed: 4, aggro: 20 };
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.45, 10), mat(look.color));
      body.position.y = 0.72; body.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), mat(look.color));
      head.position.y = 1.62; head.castShadow = true;
      g.add(body, head);
      g.position.set(rec.pos.x * U, 0, rec.pos.y * U);
      g.userData.npcId = rec.id;
      body.userData.npcId = head.userData.npcId = rec.id;
      scene.add(g);
      npcs.set(rec.id, { group: g, body, head, hits: look.hits, maxHits: look.hits, dmg: look.dmg, speed: look.speed, aggro: look.aggro,
        nextAttack: 0, flashUntil: 0, color: look.color, faction: rec.faction, home: new THREE.Vector3(rec.home.x * U, 0, rec.home.y * U), downShown: false, vel: new THREE.Vector3() });
    });
  }

  function syncToCore() {
    npcs.forEach((n, id) => { const r = S.findNpc(W, id); if (r) r.pos = { x: n.group.position.x / U, y: n.group.position.z / U, z: 100 }; });
    W.player.pos = { x: playerMesh.position.x / U, y: playerMesh.position.z / U, z: 0 };
  }

  function rebuild() {
    spawnNpcs();
    playerMesh.position.set(W.player.pos.x * U, 0, W.player.pos.y * U);
    state.vy = 0;
    state.lastJournal = W.journal.length;
    state.battleWas = !!W.battle;
  }

  function hitNpc(id, dmg, byPlayer, from) {
    const n = npcs.get(id), rec = S.findNpc(W, id);
    if (!n || !rec || rec.down) return;
    if (byPlayer && !rec.hostile) {
      S.reportAggression(W, id);
      notice('Angriff auf ' + entityName(rec.entity) + ' \u2013 die ' + factionName(rec.faction) + ' in der N\u00e4he sind alarmiert.');
    }
    n.hits -= dmg;
    n.flashUntil = performance.now() + 150;
    n.body.material.color.setHex(0xd01a10);
    if (from) { const away = n.group.position.clone().sub(from).setY(0).normalize(); n.vel.addScaledVector(away, 6); }
    if (n.hits > 0) return;
    S.reportIncapacitated(W, id, byPlayer);
    if (byPlayer) notice(entityName(rec.entity) + ' ist kampfunf\u00e4hig \u2013 und wird sich an dich erinnern.');
  }

  // ------------------------------------------------------------ Kollision
  function collide(pos, radius) {
    for (const c of colliders) {
      if (c.r !== undefined) {
        const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + radius;
        if (d < m && d > 1e-6) { pos.x = c.x + dx / d * m; pos.z = c.z + dz / d * m; }
      } else if (pos.x > c.minX - radius && pos.x < c.maxX + radius && pos.z > c.minZ - radius && pos.z < c.maxZ + radius) {
        const px = Math.min(pos.x - (c.minX - radius), (c.maxX + radius) - pos.x);
        const pz = Math.min(pos.z - (c.minZ - radius), (c.maxZ + radius) - pos.z);
        if (px < pz) pos.x = pos.x - (c.minX - radius) < (c.maxX + radius) - pos.x ? c.minX - radius : c.maxX + radius;
        else pos.z = pos.z - (c.minZ - radius) < (c.maxZ + radius) - pos.z ? c.minZ - radius : c.maxZ + radius;
      }
    }
  }

  // ------------------------------------------------------------ Spieler
  function damagePlayer(amount, attackerId) {
    if (W.player.captive) return;
    const rec = S.findNpc(W, attackerId);
    const ctx = { victorNpc: attackerId, victorFaction: rec ? rec.faction : '' };
    ctx.takesPrisoners = ctx.victorFaction !== 'f19'; // Platzhalter
    const own = S.findSquad(W, 'trupp.miliz');
    if (own && own.members > 0 && !own.withdrawn) { ctx.allyFaction = 'f17'; ctx.safeRegion = 'proto.umland'; }
    if (W.player.health - amount <= 0) syncToCore();
    const r = S.applyPlayerDamage(W, amount, ctx);
    if (!r.happened) return;
    big(r.outcome === 'Gerettet' ? 'NIEDERGESTRECKT \u2013 die Miliz hat dich ins Lager geschleppt.'
      : r.outcome === 'Gefangen' ? 'NIEDERGESTRECKT \u2013 gefangen genommen von: ' + factionName(ctx.victorFaction)
      : 'NIEDERGESTRECKT \u2013 schwer verwundet schleppst du dich davon.', 5);
    if (r.outcome === 'Gefangen') notice('Du sitzt im Gewahrsam. [E] Ausbruch versuchen', 10);
    notice('Du bist verwundet. [H] Verband anlegen', 8);
    setTimeout(rebuild, 0); // nicht mitten im NPC-Durchlauf neu aufbauen
  }

  function attack() {
    if (W.player.captive || (W.battle && W.battle.tactical)) return;
    const now = performance.now();
    if (now < state.nextAttack) return;
    state.nextAttack = now + 450;
    weapon.rotation.x = -1.2; setTimeout(() => { weapon.rotation.x = -0.35; }, 120);
    const fwd = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    let best = null, bestD = 2.6;
    npcs.forEach((n, id) => {
      const rec = S.findNpc(W, id);
      if (!rec || rec.down) return;
      const to = n.group.position.clone().sub(playerMesh.position).setY(0);
      const d = to.length();
      if (d < bestD && to.normalize().dot(fwd) > 0.3) { best = id; bestD = d; }
    });
    if (best) hitNpc(best, 1, true, playerMesh.position);
  }

  // ------------------------------------------------------------ NPC-Verhalten (wie in Unreal)
  function chooseTarget(id, n, rec) {
    const free = !W.player.captive;
    const me = n.group.position;
    const playerPos = playerMesh.position;
    let goal = n.home, stop = 1.5, target = null;
    const mine = rec.squad ? S.findSquad(W, rec.squad) : null;
    if (mine && !mine.withdrawn) {
      let bestD = Infinity;
      npcs.forEach((o, oid) => {
        if (oid === id) return;
        const orec = S.findNpc(W, oid);
        if (!orec || orec.down || !orec.squad) return;
        const os = S.findSquad(W, orec.squad);
        if (!os || os.withdrawn || os.playerCmd === mine.playerCmd) return;
        const d = me.distanceTo(o.group.position);
        if (d < bestD) { bestD = d; target = { pos: o.group.position, npc: oid }; }
      });
      if (!mine.playerCmd && free) { const d = me.distanceTo(playerPos); if (d < bestD) { bestD = d; target = { pos: playerPos, player: true }; } }
      if (mine.playerCmd) {
        if (mine.order === 'FOLGEN') { goal = playerPos; stop = 3.2; }
        if (mine.order !== 'ANGREIFEN' && bestD > 7) target = null;
      } else if (bestD > n.aggro * 1.5) target = null;
      return { target, goal, stop };
    }
    if (rec.hostile && free && me.distanceTo(playerPos) < n.aggro && n.home.distanceTo(playerPos) < LEASH) target = { pos: playerPos, player: true };
    return { target, goal, stop };
  }

  function updateNpcs(dt) {
    const now = performance.now();
    npcs.forEach((n, id) => {
      const rec = S.findNpc(W, id);
      if (!rec) return;
      if (rec.down !== n.downShown) {
        n.downShown = rec.down;
        n.group.rotation.z = rec.down ? Math.PI / 2 : 0;
        n.group.position.y = rec.down ? 0.3 : 0;
        if (!rec.down) n.hits = n.maxHits;
      }
      if (rec.down) return;
      if (n.flashUntil && now > n.flashUntil) { n.flashUntil = 0; n.body.material.color.setHex(n.color); }
      const { target, goal, stop } = chooseTarget(id, n, rec);
      const dest = target ? target.pos : goal;
      const to = dest.clone().sub(n.group.position).setY(0);
      const d = to.length();
      if (d > (target ? 1.2 : stop)) { n.group.position.addScaledVector(to.normalize(), n.speed * dt); n.group.rotation.y = Math.atan2(to.x, to.z); }
      n.group.position.addScaledVector(n.vel, dt); n.vel.multiplyScalar(Math.max(0, 1 - 8 * dt));
      collide(n.group.position, 0.35);
      if (target && d < 1.9 && now > n.nextAttack) {
        n.nextAttack = now + 1300 / (W.battle && W.battle.tactical ? TACTICAL_DILATION : 1);
        if (target.player) damagePlayer(n.dmg, id);
        else hitNpc(target.npc, 1, false, n.group.position);
      }
    });
  }

  // ------------------------------------------------------------ Welt-Takt
  function worldTick() {
    S.advanceWorld(W, 1);
    if (!W.battle && !W.player.captive && W.player.region === 'proto.umland') {
      let near = false;
      npcs.forEach((n, id) => { const r = S.findNpc(W, id); if (r && r.squad === 'trupp.untote' && !r.down && n.group.position.distanceTo(playerMesh.position) < 26) near = true; });
      if (near && S.startSkirmishFromNpcs(W, 'proto.umland', 'trupp.miliz', 'trupp.untote')) big('GEFECHT \u2013 [T] taktische \u00dcbersicht', 3);
    }
  }

  function afterRules() {
    if (state.battleWas && !W.battle) {
      const last = W.events[W.events.length - 1];
      big(last && last.type === 'GEFECHT_GEWONNEN' ? 'GEFECHT GEWONNEN' : 'GEFECHT BEENDET', 3);
    }
    state.battleWas = !!W.battle;
    for (let i = state.lastJournal; i < W.journal.length; i++) {
      notice(W.journal[i].channel === 'BOTE' ? 'Ein Bote bringt Nachricht. [J] Journal' : 'Neuer Journaleintrag. [J] Journal', 6);
    }
    state.lastJournal = W.journal.length;
  }

  // ------------------------------------------------------------ Anzeige
  const entityName = (id) => { const e = REG && REG.entity(id); return e ? e.name : id; };
  const entityStage = (id) => { const e = REG && REG.entity(id); return e ? e.stage.raw : '?'; };
  const factionName = (id) => { const f = REG && REG.faction(id); return f ? f.name : id; };
  const regionLabel = (id) => { const r = S.findRegion(W, id); return r ? r.label : id; };
  function notice(text, seconds) {
    const until = performance.now() + (seconds || 5) * 1000;
    const ex = state.notices.find((n) => n.text === text);
    if (ex) ex.until = until; else state.notices.push({ text, until });
    if (state.notices.length > 6) state.notices.shift();
  }
  function big(text, seconds) { state.big = text; state.bigUntil = performance.now() + seconds * 1000; }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

  function drawHud() {
    const now = performance.now(), P = W.player;
    $('hp').style.width = Math.max(0, Math.min(100, P.health)) + '%';
    const line = $('st-line');
    if (P.captive) { line.className = 'danger'; line.textContent = 'GEFANGEN (' + factionName(P.captor) + ') \u2013 [E] Ausbruch'; }
    else { line.className = P.wounded ? 'warn' : 'dim'; line.textContent = P.wounded ? 'Verwundet \u2013 [H] Verband' : 'Unversehrt'; }
    $('st-region').textContent = regionLabel(P.region);
    $('st-meta').textContent = 'Leben ' + P.health + ' \u00b7 Verb\u00e4nde ' + P.inventory.filter((i) => i === 'item.proto.verband').length +
      ' \u00b7 ' + (P.fp ? '1. Person' : '3. Person') + ' \u00b7 Takt ' + W.tick;
    $('st-battle').hidden = !W.battle;
    state.notices = state.notices.filter((n) => n.until > now);
    $('notices').innerHTML = state.notices.map((n) => '<div class="panel">' + esc(n.text) + '</div>').join('');
    $('big').textContent = now < state.bigUntil ? state.big : '';
    const t = $('target');
    const rec = state.focus && S.findNpc(W, state.focus);
    t.hidden = !rec;
    if (rec) {
      t.innerHTML = '<strong class="' + (rec.hostile ? 'danger' : '') + '">' + esc(entityName(rec.entity)) + '</strong>' +
        '<span class="dim">' + esc(factionName(rec.faction)) + ' \u2013 Stufe ' + esc(entityStage(rec.entity)) + '</span>' +
        '<span class="dim">' + (rec.down ? 'kampfunf\u00e4hig' : rec.hostile ? 'feindselig' : 'neutral') + '</span>' +
        (rec.rival || rec.memories.length ? '<span class="warn">' + (rec.rival ? 'RIVALE \u2013 ' : '') + 'Erinnerungen an dich: ' + rec.memories.length + ' \u00b7 Beziehung ' + rec.rel + '</span>' : '');
    }
    const tac = W.battle && W.battle.tactical;
    $('tactical').hidden = !tac;
    if (tac) {
      $('tac-panel').innerHTML = '<h2>Taktische \u00dcbersicht</h2><span class="dim">Zeit verlangsamt</span>' + W.battle.squads.map((s) =>
        '<div class="' + (s.playerCmd ? '' : 'danger') + '">' + (s.playerCmd ? '[EIGEN] ' : '[FEIND] ') + esc(factionName(s.faction)) + ' \u2013 ' +
        esc(entityName(s.entity)) + ': ' + s.members + ' einsatzf\u00e4hig \u2013 ' + s.order + (s.withdrawn ? ' (zur\u00fcckgezogen)' : '') + '</div>').join('') +
        '<div class="dim"><kbd>1</kbd> Halten <kbd>2</kbd> Folgen <kbd>3</kbd> Angreifen <kbd>4</kbd> R\u00fcckzug \u00b7 <kbd>T</kbd> zur\u00fcck in den Kampf</div>';
    }
    const j = $('journal');
    j.hidden = !state.journal;
    if (state.journal) {
      j.innerHTML = '<h2>Journal</h2><span class="dim">Nur, was du erfahren hast.</span>' +
        (W.journal.length ? W.journal.map((e) => '<div>' + esc(S.describeJournal(W, REG, e)) + '</div>').join('') : '<div class="dim">Noch keine Eintr\u00e4ge.</div>');
    }
    $('help').hidden = !state.help;
  }

  // ------------------------------------------------------------ Hauptschleife
  let last = 0, looping = false;
  function frame(t) {
    requestAnimationFrame(frame);
    const realDt = Math.min(0.05, (t - (last || t)) / 1000);
    last = t;
    if (realDt > 0) state.fps = state.fps * 0.95 + (1 / realDt) * 0.05;
    const tactical = W.battle && W.battle.tactical;
    const dt = realDt * (tactical ? TACTICAL_DILATION : 1);

    // Spielerbewegung
    const P = playerMesh.position;
    const speed = W.player.wounded ? 3.8 : 6;
    if (!tactical) {
      const f = (state.keys.KeyW ? 1 : 0) - (state.keys.KeyS ? 1 : 0);
      const s = (state.keys.KeyD ? 1 : 0) - (state.keys.KeyA ? 1 : 0);
      if (f || s) {
        const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
        const mv = new THREE.Vector3(fx * f + -fz * s, 0, fz * f + fx * s).normalize();
        P.addScaledVector(mv, speed * dt);
        if (!W.player.fp) playerMesh.rotation.y = Math.atan2(mv.x, mv.z);
      }
    }
    state.vy -= 20 * dt; P.y += state.vy * dt;
    if (P.y <= 0) { P.y = 0; state.vy = 0; state.grounded = true; }
    collide(P, 0.35);
    if (W.player.fp) playerMesh.rotation.y = state.yaw + Math.PI;

    // Region (Prototyp-Grenze: Stadtmauer bei x = -3 m)
    const region = P.x < -3 ? 'proto.stadtzone' : 'proto.umland';
    if (region !== W.player.region) { S.movePlayer(W, region); notice('Du betrittst: ' + regionLabel(region), 3); }

    updateNpcs(dt);
    state.worldTimer += dt;
    while (state.worldTimer >= TICK_SECONDS) { state.worldTimer -= TICK_SECONDS; worldTick(); }
    afterRules();

    // Kamera
    const eye = new THREE.Vector3(P.x, P.y + 1.62, P.z);
    camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
    if (W.player.fp) camera.position.copy(eye);
    else {
      const back = new THREE.Vector3(Math.sin(state.yaw) * Math.cos(state.pitch), -Math.sin(state.pitch), Math.cos(state.yaw) * Math.cos(state.pitch));
      camera.position.copy(eye).addScaledVector(back, 3.6).add(new THREE.Vector3(Math.cos(state.yaw) * 0.85, 0.45, -Math.sin(state.yaw) * 0.85));
    }
    playerBody.visible = !W.player.fp;
    weapon.visible = W.player.fp;

    // Ziel unter dem Fadenkreuz
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(0, 0), camera); ray.far = 15;
    const meshes = []; npcs.forEach((n) => meshes.push(n.body, n.head));
    const hit = ray.intersectObjects(meshes, false)[0];
    state.focus = hit ? hit.object.userData.npcId : null;

    renderer.render(scene, camera);
    drawHud();
  }

  // ------------------------------------------------------------ Eingabe
  function onKey(e, down) {
    if (!started) return;
    if (['Tab', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) e.preventDefault();
    state.keys[e.code] = down;
    if (!down || e.repeat) return;
    switch (e.code) {
      case 'Space': if (state.grounded && !(W.battle && W.battle.tactical)) { state.vy = 6; state.grounded = false; } break;
      case 'KeyV': S.togglePerspective(W); break;
      case 'KeyT':
        if (!W.battle) notice('Taktische \u00dcbersicht nur w\u00e4hrend eines Gefechts.', 2.5);
        else if (W.battle.tactical) S.closeTactical(W); else S.openTactical(W);
        break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': {
        if (!W.battle || !W.battle.tactical) break;
        const order = { Digit1: 'HALTEN', Digit2: 'FOLGEN', Digit3: 'ANGREIFEN', Digit4: 'RUECKZUG' }[e.code];
        notice(S.issueOrder(W, 'trupp.miliz', order, order === 'ANGREIFEN' ? 'trupp.untote' : '') ? 'Befehl an Miliz: ' + order : 'Befehl nicht m\u00f6glich.', 2.5);
        break;
      }
      case 'KeyH': notice(S.useItem(W, 'item.proto.verband') ? 'Verband angelegt.' : 'Kein Verband im Inventar.', 2.5); break;
      case 'KeyE':
        if (W.player.captive) { syncToCore(); S.releasePlayer(W, 'proto.stadtzone'); state.notices = state.notices.filter((n) => !n.text.includes('Gewahrsam')); big('AUSGEBROCHEN', 2.5); rebuild(); }
        break;
      case 'KeyJ': state.journal = !state.journal; break;
      case 'Tab': state.help = !state.help; break;
      case 'KeyK': syncToCore(); notice(writeSave(S.saveWorld(W)) ? 'Gespeichert (in diesem Browser).' : 'Speichern nicht m\u00f6glich (Browser-Speicher gesperrt).', 3); break;
      case 'KeyL': loadGame(true); break;
    }
  }

  function loadGame(inGame) {
    const t = readSave();
    if (!t) { notice('Kein Spielstand gefunden (K speichert).', 3); return; }
    try {
      const loaded = S.loadWorld(t);
      if (inGame) { W = loaded; rebuild(); notice('Geladen.', 2.5); } else begin(loaded);
    } catch (e) { notice('Spielstand unlesbar: ' + e.message, 5); }
  }

  function begin(world) {
    W = world;
    if (!renderer) buildWorld();
    rebuild();
    $('start').hidden = true;
    $('hud').hidden = false;
    started = true;
    notice('Tab: Steuerung anzeigen', 10);
    big('STADT DER VERLORENEN', 3);
    if (!looping) { looping = true; requestAnimationFrame(frame); }
  }

  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  const canvas = $('view');
  let dragging = false;
  canvas.addEventListener('mousedown', (e) => {
    if (!started) return;
    if (document.pointerLockElement !== canvas) {
      try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* Ziehen als Ersatz */ }
      dragging = true;
    }
    if (e.button === 0) attack();
  });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!started || (document.pointerLockElement !== canvas && !dragging)) return;
    state.yaw -= e.movementX * 0.0025;
    state.pitch = Math.max(-1.2, Math.min(0.9, state.pitch - e.movementY * 0.0025));
  });
  $('btn-new').addEventListener('click', () => begin(S.createSliceWorld()));
  $('btn-load').addEventListener('click', () => loadGame(false));

  // Fuer automatische Tests: Zustand lesen und Zeit vorspulen.
  window.__sdv = { world: () => W, registry: () => REG, rebuild: () => rebuild(), attack, damagePlayer, worldTick, key: (code) => { onKey({ code, repeat: false, preventDefault() {} }, true); onKey({ code, repeat: false, preventDefault() {} }, false); } };
  boot();
})();
