// Einstieg und Spielschleife der Browser-Fassung. Verbindet getesteten Kern (src/core) mit Darstellung (src/game).
import { loadData } from '../core/data.js';
import { newGame as coreNewGame } from '../core/game.js';
import { advanceTime, deliverInfo, questTick } from '../core/sim.js';
import { locationAt, addEvent, changeRep, learn, removeItem, aufheben, hourOf, DAY } from '../core/world.js';
import { ST, currentStep, questEvent } from '../core/quests.js';
import { resolveDefeat, captivityOptions, leaveCaptivity } from '../core/defeat.js';
import { writeSlot, readSlot, listSlots, autosaveSlot } from '../core/save.js';
import { applySpell, receiveHit } from '../core/combat.js';
import { rueckstoss } from '../core/kampftaktik.js';
import { loanedSpell, ensureQuestRoles, activeFixtures, useFixture, onEnterLocation, enterSubzone, WORKSHOP_RADIUS_M, stationTick, takeQ02Food, rest } from '../core/interact.js';
import { UNDEAD } from '../core/sim.js';
import { commitCrime, travel, travelPlan, siegeTick, mayEnter, leaderDeath } from '../core/politics.js';
import { createUnit, issueOrder, tacticalStep } from '../core/military.js';
import { arenaReward } from '../core/living.js';
import { systemicEvent, systemicTarget, activeSystemic } from '../core/systemic.js';
import { remember, resolveDowned } from '../core/social.js';
import { battleAt, localizeBattle, foldLocal } from '../core/war.js';
import { pickpocket, hausTruhe, hasMount } from '../core/services.js';
import { makeEntity, practice } from '../core/world.js';
import { talent } from '../core/herkunft.js';
import { canSee, updateDetection, verzagt } from '../core/ai.js';
import { Terrain, WorldScene, toV, mat } from './scene.js';
import { makeRain, updateRain } from './look.js';
import { makeHimmel, Umgebung, Nachbild } from './himmel.js';
import { Flammen, LampenVorrat, makeBlut, Teilchen, Klingenspur } from './effekte.js';
import { FENSTER, FENSTER_INNEN } from './bau.js';
import { LADEN, PROGRAMM, feinstufe } from './material.js';
import { ZEIT } from './natur.js';
import { Klang } from './klang.js';
import { Stimme } from './stimme.js';
import { Tiere } from './tiere.js';
import { richte, NAHBREITE } from './schatten.js';
import { FIG, loadFiguren, disposeFigure } from './figuren.js';
import { Vorspann } from './vorspann.js';
import { Player } from './player.js';
import { Actors } from './actors.js';
import { buendel } from './platz.js';
import { geste, makePerson, vorrat } from './gestalt.js';
import { UI, ESSEN } from './ui.js';
import { ACTIONS, taste } from './keys.js';
import { dingName } from './namen.js';
import { ding } from './dinge.js';
import { umflaggen } from './wahrzeichen.js';
const THREE = window.THREE;
const $ = (s) => document.querySelector(s);
// Gamepad (Standardbelegung): A springen, B ausweichen, X benutzen, Y Perspektive, LB Zauber, RB Zauber waehlen, Steuerkreuz Waffe/Ducken/Sammeln/Nachladen, R3 Ziel, Ansicht-Taste alle Aktionen
const PAD = [[0, 'Space'], [1, 'AltLeft'], [3, 'KeyV'], [4, 'KeyX'], [5, 'KeyQ'], [11, 'KeyT'], [12, 'KeyF'], [14, 'KeyH'], [15, 'KeyR']];
const TIME_SCALE = 12; // 1 reale Sekunde = 12 Spielsekunden (simulation_rules.clock)

const lsStorage = {
  get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { localStorage.setItem(k, v); },
  remove: (k) => { try { localStorage.removeItem(k); } catch (e) { /* */ } },
  keys: () => { try { return Object.keys(localStorage); } catch (e) { return []; } },
};
/** Grafikstufen von fein nach grob; ultra ist die Vorgabe des eigenstaendigen Programms auf starken Grafikkarten */
const STUFEN = ['ultra', 'high', 'mid', 'low'], fein = (q) => q === 'high' || q === 'ultra';
const DEFAULT_SETTINGS = { sens: 1, invert: false, fovFirst: 90, fovThird: 80, quality: 'mid', stufeSelbst: false, volume: 0.6, volAmb: 1, volFx: 1, fontScale: 100, shake: true, toggleMove: false, colorBlind: false, difficulty: 'normal', bigText: false };

class Game {
  constructor(D) {
    this.D = D; this.W = null; this.started = false; this.paused = true; this.dialogOpen = false; this.tactical = false;
    this.storage = lsStorage;
    try { this.settings = Object.assign({}, DEFAULT_SETTINGS, JSON.parse(localStorage.getItem('sdv17:settings') || '{}')); } catch (e) { this.settings = { ...DEFAULT_SETTINGS }; }
    this.input = {}; this.now = 0; this.lastAuto = 0; this.fixtureMeshes = new Map(); this.tracers = [];
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); this.renderer.info.autoReset = false; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.enabled = true;
    if (PROGRAMM && !localStorage.getItem('sdv17:settings')) { const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; this.settings.quality = /intel|swiftshader|llvmpipe|basic render/i.test(n) ? 'mid' : 'high'; } if (this.settings.quality === 'ultra' && !this.settings.stufeSelbst) this.settings.quality = 'high'; /* ultra nur auf Wunsch: sie war als Vorgabe zu schwer */ /* erster Start: Vorgabe nach Grafikkarte, tempo() stuft bei Bedarf ab */
    this.renderer.outputEncoding = THREE.sRGBEncoding; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    document.body.prepend(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.1, 3000);
    this.terrain = new Terrain(D); FIG.boden = (x, y) => this.terrain.height(x, y); FIG.tritt = (x, y, z) => this.world.stand(x, y, z);
    this.world = new WorldScene(D, this.terrain, this.renderer);
    this.spur = new Klingenspur(this.world.scene);
    this.sky = makeHimmel(this.world.scene); this.umgebung = new Umgebung(this.renderer, this.sky); this.nachbild = new Nachbild(this.renderer); this.rain = makeRain(this.world.scene); this.blood = makeBlut(this.world.scene); this.teilchen = new Teilchen(this.world.scene);
    this.flammen = new Flammen(this.world.scene, this.world.flammen); this.lampen = new LampenVorrat(this.world.scene, this.world.lampen); this.innen = 0;
    this.shake = 0; this.hitstop = 0;
    this.world.scene.add(this.camera);
    this.world.amb = new THREE.AmbientLight(0xb0a090, 0.3); this.world.scene.add(this.world.amb);
    this.ui = new UI(this);
    this.fx = { hit: (f, r, isPlayer, w) => this.hitFx(f, r, isPlayer, w) };
    this.applySettings();
    addEventListener('resize', () => this.resize()); this.resize();
    this.bindInput();
    this.klang = new Klang(this); this.stimme = new Stimme(this);
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => this.klang.start());
  }

  // ------------------------------------------------------------ Spielstart / Laden
  vorspann(wahl) { $('#hud').hidden = true; if (!FIG.ready) return this.newGame(wahl); this.film = new Vorspann(this, wahl, () => this.newGame(wahl)); }
  newGame(wahl) {
    this.W = coreNewGame(this.D, this.D.raw.initial_world.seed, wahl);
    this.W.player.difficulty = this.settings.difficulty;
    this.begin();
    this.ui.notify('Vor dir liegt die Metropole. Folge dem Weg nach Osten zum Westtor.');
    this.hintQueue = this.settings.hints !== false ? this.hinweise() : []; this._hintT = undefined;
  }
  begin() {
    if (this.actors) this.actors.clear();
    if (this.player) { this.world.scene.remove(this.player.h.group); this.camera.remove(this.player.fpArms); }
    // Nichts aus dem vorigen Spielstand mitnehmen: eine alte Uebung machte sonst alle Umstehenden unverwundbar
    this.sparring = null; this.sparQuest = null; this.sparEnde = 0; this.arenaDuel = false; this.lastAttacker = null; this.gegner = null; this.battle = null; this.zeitlupe = 0; this.tactical = false; this.input = {};
    for (const e of Object.values(this.W.entities)) if (e.spar) { e.spar = false; if (!e.hostileAt) e.hostile = false; }
    this.player = new Player(this); this.world.spieler = this.player;
    this.actors = new Actors(this);
    if (this.tiere) this.tiere.leeren(); this.tiere = new Tiere(this);
    ensureQuestRoles(this.D, this.W); this.bodenDinge();
    this.started = true; $('#hud').hidden = false;
    this.lastLoc = null;
    this.setPaused(false);
    this.requestLock();
  }
  save(slot) {
    if (!this.W) return;
    this.actors.flushAll(); this.player.syncToWorld();
    try { writeSlot(this.storage, slot, this.W, this.settings); this.ui.notify('Gespeichert (' + slot + ')'); }
    catch (e) { this.ui.notify('Speichern fehlgeschlagen: ' + e.message); }
  }
  autosave() { if (this.W && this.started) { this.actors.flushAll(); this.player.syncToWorld(); try { writeSlot(this.storage, autosaveSlot(this.storage), this.W, this.settings); } catch (e) { this.ui.notify('Autospeichern fehlgeschlagen: ' + e.message); } } }
  load(slot) {
    const r = readSlot(this.storage, slot);
    if (!r.ok) { this.ui.notify('Laden fehlgeschlagen: ' + r.why); return; }
    if (r.warning) this.ui.notify(r.warning);
    this.W = r.W;
    this.begin();
    this.ui.notify('Geladen: ' + slot);
  }
  loadLatest() {
    const s = listSlots(this.storage).filter((x) => x.header).sort((a, b) => b.header.savedAt - a.header.savedAt)[0];
    if (s) this.load(s.slot); else this.newGame();
  }

  setPaused(p) {
    if (p && this.player) { const q = this.player; q.lmbDown = 0; q.rmbHalt = false; q.pufferBis = 0; if (q.f && q.f.state === 'block') { q.f.state = 'idle'; q.f.t = 0; } } // losgelassene Tasten waehrend der Pause bleiben nicht haengen
    this.paused = p;
    if (p && document.pointerLockElement) { this.expectUnlock = true; document.exitPointerLock(); }
    if (!p && this.started) this.requestLock();
  }
  /** Maus roh und ohne Beschleunigung des Betriebssystems, wo der Browser das kann */
  requestLock() {
    const c = this.renderer.domElement; if (this.touch || !c.requestPointerLock) return; const einfach = () => { try { const v = c.requestPointerLock(); if (v && v.catch) v.catch(() => {}); } catch (e) { /* Browser verweigert ohne Geste */ } };
    if (this.settings.rohmaus === false || this._rohNein) return einfach();
    try { const v = c.requestPointerLock({ unadjustedMovement: true }); if (v && v.catch) v.catch((e) => { if (e && e.name === 'NotSupportedError') { this._rohNein = true; einfach(); } }); } catch (e) { einfach(); }
  }
  applySettings() { FIG.fernAb = /low|mid/.test(this.settings.quality) ? 13 : 26;
    try { localStorage.setItem('sdv17:settings', JSON.stringify(this.settings)); } catch (e) { /* */ }
    const q = this.settings.quality;
    const dpr = q === 'low' ? 0.75 : fein(q) ? Math.min(2, devicePixelRatio || 1) : 1, punkte = innerWidth * innerHeight * dpr * dpr, grenze = { ultra: 8.4e6, high: 3.8e6 }[q] || 2.4e6; /* 4K, 1440p, sonst knapp ueber 1080p */
    this.renderer.setPixelRatio(dpr * Math.min(1, Math.sqrt(grenze / punkte)) * (this.settings.autoRes === false ? 1 : this.skala || 1));
    this.renderer.shadowMap.enabled = q !== 'low'; this._sb = 0;
    const ms = q === 'ultra' ? 4096 : q === 'high' ? 2048 : 1024; for (const l of [this.world.sun, this.world.sunNah]) if (l.shadow.mapSize.x !== ms) { l.shadow.mapSize.set(ms, ms); l.shadow.normalBias = l === this.world.sun ? 140 / ms * 1.4 : NAHBREITE / ms * 2.4; /* sonst streift die Karte schraeg beleuchtete Rundungen */ if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }
    this.renderer.toneMapping = q === 'low' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; this.world.sichtweite = { low: 700, mid: 1100, high: 1700, ultra: 2600 }[q]; this.world.grasWeite = { high: 38, ultra: 48 }[q] || 28; this.world.waldNah = q === 'ultra' ? 1.7 : 1; feinstufe(q === 'ultra'); this.world._gx = undefined; this.resize();
    if (this.settings.bigText) { this.settings.fontScale = 120; this.settings.bigText = false; }
    document.body.style.fontSize = 14 * (this.settings.fontScale || 100) / 100 + 'px';
    document.body.classList.toggle('cb', !!this.settings.colorBlind);
  }
  /** Aufloesung folgt der echten Bildrate; reicht das nicht, faellt die Grafikstufe um eine Stufe */
  tempo(ms) {
    if (!this.started || this.paused || !this.bereit || ms > 1000) return;
    this.ms = (this.ms || 17) + (ms - (this.ms || 17)) * 0.05; if (this.settings.autoRes === false) return; this.msT = (this.msT || 0) + ms; if (this.msT < 2500) return; const k = this.skala || 1; let n = k;
    if (this.ms > 21 && k <= 0.8 && this.settings.quality !== 'low') { const q = this.settings.quality = STUFEN[STUFEN.indexOf(this.settings.quality) + 1]; this.skala = 1; this.msT = -1500; this.ms = 17; this.applySettings(); this.ui.notify('Grafik auf „' + { high: 'hoch', mid: 'mittel', low: 'niedrig' }[q] + '“ gestellt, damit es flüssiger läuft (Einstellungen)'); return; } /* lieber eine Stufe tiefer als dauerhaft unscharf und zaeh */
    if (this.ms > 21) n = Math.max(0.55, k * 0.86); else if (this.ms < 14 || (this.ms < 17.5 && k < 0.8)) n = Math.min(1, k * 1.06); this.msT = 0;
    if (n !== k) { this.skala = n; this.applySettings(); }
  }
  /** Ein Bild: niedrig direkt, sonst ueber HDR-Ziel mit Nachbearbeitung */
  zeichne() {
    const r = this.renderer; r.info.reset(); if (this.settings.quality === 'low') { r.setRenderTarget(null); r.render(this.world.scene, this.camera); return; }
    // Ferne Schattenkarte jedes zweite Bild, nahe bei hoher Stufe jedes, sonst im Wechsel (Karte und Lichtmatrix bleiben zusammen)
    r.shadowMap.autoUpdate = false; this._sb = (this._sb || 0) ^ 1; { const w = this.world, hoch = fein(this.settings.quality); w.sun.shadow.autoUpdate = w.sunNah.shadow.autoUpdate = false; w.sun.shadow.needsUpdate = this._sb === 0 || !w.sun.shadow.map; w.sunNah.shadow.needsUpdate = hoch || this._sb === 1 || !w.sunNah.shadow.map; } r.shadowMap.needsUpdate = true;
    const b = r.getDrawingBufferSize(this._gr || (this._gr = new THREE.Vector2())); this.nachbild.groesse(b.x, b.y, this.settings.quality); this.nachbild.render(this.world.scene, this.camera, this.now);
  }
  resize() { this.renderer.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }

  // ------------------------------------------------------------ Eingabe
  bindInput() {
    const cv = this.renderer.domElement;
    // Umbelegung: physische Taste -> Standardaktion (T040). Esc bleibt fest.
    const canon = (code) => { const kb = this.settings.keys || {}; for (const [act, c] of Object.entries(kb)) if (c === code) return act; return Object.values(kb).includes(code) ? null : (kb[code] && kb[code] !== code ? '__unbound' : code); };
    addEventListener('keydown', (ev) => {
      if (ev.target && ev.target.tagName === 'INPUT' && /^(search|text)$/.test(ev.target.type) && ev.code !== 'Escape') return;
      if (ev.isTrusted) this.amPad = false;
      if (this.ui.capture) { ev.preventDefault(); this.ui.capture(ev.code); return; }
      const code = ev.code === 'Escape' ? 'Escape' : canon(ev.code);
      if (!code || code === '__unbound') return;
      const e = { code, repeat: ev.repeat };
      if (['Tab', 'AltLeft', 'AltRight', 'Space'].includes(ev.code) || ['Tab', 'AltLeft', 'Space'].includes(code)) ev.preventDefault();
      if (e.repeat && e.code !== 'KeyE') return;
      this.input[e.code] = true;
      if (!this.started) return;
      if (this.dialogOpen && /^Digit[1-9]$/.test(e.code)) { this.ui.dialogueKey(Number(e.code.slice(5))); return; }
      if (e.code === 'Escape') { if (this.ui.panel) { if (this.ui.kind !== 'captive') this.ui.close(); } else this.ui.pause(); return; }
      const toggle = (k, fn) => { if (this.ui.panel && this.ui.kind === k) this.ui.close(); else if (!this.ui.panel) fn(); };
      if (e.code === 'KeyJ') return toggle('journal', () => this.ui.journal());
      if (e.code === 'KeyM') return toggle('map', () => this.ui.map());
      if (e.code === 'KeyI') return toggle('inventory', () => this.ui.inventory());
      if (e.code === 'KeyH') return toggle('gather', () => this.ui.gather());
      if (e.code === 'Tab') { if (this.ui.panel && this.ui.kind === 'tactical') { this.tactical = false; this.ui.close(); } else if (!this.ui.panel) { this.tactical = true; this.ui.tacticalPanel(); } return; }
      if (e.code === 'KeyK') return this.save('quick');
      if (e.code === 'KeyL') { if (!this.ui.panel) this.ui.schnellladen(); return; }
      if (this.paused) return;
      const now = this.now;
      if (e.code === 'Space') this.input._jump = true;
      if (e.code === 'AltLeft' || e.code === 'AltRight') this.player.dodge(now);
      if (/^Digit[123]$/.test(e.code)) this.schnell(Number(e.code[5]));
      if (e.code === 'KeyR') this.player.reload(now);
      if (e.code === 'KeyF') this.player.toggleDraw();
      if (e.code === 'KeyV') this.player.togglePerspective();
      if (e.code === 'KeyG') this.player.toggleMount();
      if (e.code === 'KeyT') this.player.toggleLock();
      if (e.code === 'KeyB') this.player.leftShoulder = !this.player.leftShoulder;
      if (e.code === 'KeyY') this.player.swapWeapons();
      if (e.code === 'KeyQ') this.player.cycleSpell();
      if (e.code === 'KeyX') this.player.cast(now);
      if (e.code === 'KeyE' && !e.repeat) { this.ePressed = now || 1e-6; const c = this.candidates(); if (!c || !c.hold) { this.ePressed = 0; if (c && !this.ui.panel) this.interact(c, 0); } } // sofort beim Druecken; nur Halten-Aktionen warten
    });
    addEventListener('keyup', (ev) => {
      const code = ev.code === 'Escape' ? 'Escape' : canon(ev.code);
      if (!code || code === '__unbound') return;
      const e = { code };
      this.input[e.code] = false;
      if (e.code === 'KeyE' && this.started && !this.paused) { this.interactRelease(); }
    });
    addEventListener('blur', () => { this.input = {}; });
    cv.addEventListener('mousedown', (e) => {
      this.klang.start();
      if (!this.started || this.paused) return;
      if (this.touch) return; // nachgereichte Mausereignisse einer Beruehrung
      if (!document.pointerLockElement && !this.fangLos) { this.requestLock(); const t = this.klickAb = performance.now(); setTimeout(() => { if (this.klickAb === t && !document.pointerLockElement && !this.fangLos && this.started) { this.fangLos = true; this.ui.notify('Maus lässt sich hier nicht einfangen: Blick folgt der Mausbewegung'); } }, 600); return; }
      if (this.fangLos && !document.pointerLockElement) this.requestLock();
      if (e.button === 0) this.player.lmb(true, this.now);
      if (e.button === 2) this.player.rmb(true, this.now);
    });
    addEventListener('mouseup', (e) => { if (!this.started || this.paused) return; if (e.button === 0) this.player.lmb(false, this.now); if (e.button === 2) this.player.rmb(false, this.now); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.paused || !this.started) return; if (document.pointerLockElement === cv) this.player.onMouse(e.movementX, e.movementY); else if (this.fangLos) { this.player.onMouse(e.movementX, e.movementY); const r = e.clientX / innerWidth; this.randX = r < 0.03 ? -1 : r > 0.97 ? 1 : 0; } });
    document.addEventListener('pointerlockchange', () => { const had = this.hadLock; this.hadLock = !!document.pointerLockElement; if (this.hadLock) this.fangLos = false; const expected = this.expectUnlock; if (!document.pointerLockElement) this.expectUnlock = false; if (had && !expected && !document.pointerLockElement && this.started && !this.paused && !this.ui.panel && !this.touch) this.ui.pause(); });
    // Touch: einfache Bedienelemente (Bewegung links, Blick durch Ziehen rechts)
    // Erst eine echte Beruehrung schaltet um, die Maus schaltet zurueck: viele PCs haben einen Touchbildschirm und werden mit der Maus gespielt
    addEventListener('touchstart', () => { if (!this.touchDa) this.setupTouch(); this.touch = true; $('#touch').hidden = false; }, { passive: true, capture: true });
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && this.touch) { this.touch = false; $('#touch').hidden = true; } }, true);
  }
  setupTouch() {
    this.touchDa = true;
    const t = $('#touch');
    const pads = [['W', 70, 150, 'KeyW'], ['S', 70, 20, 'KeyS'], ['A', 5, 85, 'KeyA'], ['D', 135, 85, 'KeyD'], ['E', -80, 160, 'KeyE'], ['Schlag', -80, 85, 'atk'], ['Block', -150, 85, 'blk'], ['Spr.', -150, 160, 'Space'], ['Menü', -80, 235, 'Escape']];
    for (const [label, x, y, code] of pads) {
      const b = document.createElement('div'); b.className = 'pad'; b.textContent = label;
      b.style[x < 0 ? 'right' : 'left'] = Math.abs(x) + 'px'; b.style.bottom = y + 'px'; t.appendChild(b);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); if (code === 'atk') this.player.lmb(true, this.now); else if (code === 'blk') this.player.rmb(true, this.now); else dispatchEvent(new KeyboardEvent('keydown', { code })); });
      b.addEventListener('touchend', (e) => { e.preventDefault(); if (code === 'atk') this.player.lmb(false, this.now); else if (code === 'blk') this.player.rmb(false, this.now); else dispatchEvent(new KeyboardEvent('keyup', { code })); });
    }
    let last = null;
    this.renderer.domElement.addEventListener('touchmove', (e) => { const p = e.touches[0]; if (last && !this.paused) this.player.onMouse((p.clientX - last.x) * 2, (p.clientY - last.y) * 2); last = { x: p.clientX, y: p.clientY }; });
    this.renderer.domElement.addEventListener('touchend', () => { last = null; });
  }

  // ------------------------------------------------------------ Interaktion
  candidates() {
    const D = this.D, W = this.W, f = this.player.f, out = [];
    const near = (x, y, r) => Math.hypot(x - f.x, y - f.y) < r, blick = this.player.yaw, wert = (x, y) => { const d = Math.hypot(x - f.x, y - f.y); return d + 0.9 * (1 - Math.cos(Math.atan2(x - f.x, y - f.y) - blick)); }; // was man ansieht, geht vor
    for (const a of this.actors.live.values()) if (a.f.state === 'downed' && a.byPlayer && a.e.alive && a.e.status === 'downed' && near(a.f.x, a.f.y, 2.4)) out.push({ kind: 'downed', a, label: 'Am Boden: ' + a.e.role, d: 0.1 });
    const a = this.actors.nearestTalkable(f.x, f.y, 3, this.player.yaw);
    const behind = a && Math.abs(Math.atan2(Math.sin(Math.atan2(f.x - a.f.x, f.y - a.f.y) - a.f.yaw), Math.cos(Math.atan2(f.x - a.f.x, f.y - a.f.y) - a.f.yaw))) > 1.9;
    if (a && this.player.crouch && behind && !a.e.following) out.push({ kind: 'steal', a, label: 'Bestehlen: ' + a.e.role, d: 0.2 });
    if (a) out.push({ kind: 'npc', a, label: 'Sprechen: ' + a.e.role, d: wert(a.f.x, a.f.y) });
    const under = this.player.underground, tier = under ? null : this.tiere.naechstes(f.x, f.y); if (tier) out.push({ kind: 'tier', tier, label: 'Ausnehmen: ' + tier.S.name, d: 0.15 });
    for (const fx of activeFixtures(D, W)) {
      if ((fx.location === 'schinder') !== under) continue;
      if (near(fx.x, fx.y, 2.6)) out.push({ kind: 'fixture', fx, label: (fx.event === 'pickup' ? 'Lieferung aufnehmen' : fx.event === 'interact' ? 'Bedienen (halten)' : fx.event === 'retrieve' ? 'Aufnehmen' : 'Untersuchen') + ': ' + dingName(fx.id), d: wert(fx.x, fx.y) - 1.7 /* Auftragsdinge gehen vor Umstehenden */, hold: fx.duration });
    }
    for (const b of W.boden || []) if (!!b.unten === !!under && near(b.x, b.y, 2.2)) out.push({ kind: 'boden', b, label: 'Aufheben: ' + D.itemName(b.id) + (b.n > 1 ? ' (' + b.n + ')' : ''), d: wert(b.x, b.y) });
    for (const it of this.world.interactables) {
      if (it.kind === 'fixture') continue; // Questobjekte kommen aus activeFixtures
      const ug = it.id === 'schinder_stairs';
      if (ug !== under) continue;
      if (it.data.requiresFlag && !W.flags[it.data.requiresFlag] && !(it.data.requiresFlag === 'Q01_done' && W.quests.Q01.status === ST.DONE)) continue;
      if (near(it.x, it.y, 2.6)) out.push({ kind: 'it', it, label: it.label, d: wert(it.x, it.y) });
    }
    if (!under) { const z = this.world.stadt.wohnungen.ziel(f.x, f.y, this.player.z); if (z) out.push(z); }
    out.sort((p, q) => p.d - q.d);
    return out[0] || null;
  }
  /** Abgelegte Dinge als Buendel zeigen */
  bodenDinge() {
    const L = this.W.boden || [], G = this.bodenG || (this.bodenG = new THREE.Group()); if (!G.parent) this.world.scene.add(G); while (G.children.length > L.length) G.remove(G.children[G.children.length - 1]);
    L.forEach((b, i) => { const m = G.children[i] || buendel(); if (!m.parent) G.add(m); m.position.set(b.x, b.unten ? this.player.groundAt(b.x, b.y) : this.world.fuss(b), -b.y); m.rotation.y = i * 2.4; });
  }
  interactRelease() {
    if (!this.ePressed) return; // schon beim Druecken erledigt
    const c = this.candidates();
    const held = this.ePressed ? this.now - this.ePressed : 0;
    this.ePressed = 0;
    if (!c || this.ui.panel) return;
    if (c.kind === 'fixture' && c.hold && held < c.hold) { this.ui.notify('Länger halten (' + c.hold + ' s)'); return; }
    this.interact(c, held);
  }
  interact(c, held = 0) {
    const D = this.D, W = this.W, P = W.player;
    if (this.player.mounted) this.player.mounted = false;
    if (c.kind === 'downed') { this.ui.downed(c.a); return; }
    if (c.kind === 'boden') { geste(this.player.h, 'aufheben'); if (aufheben(W, c.b)) { this.bodenDinge(); this.ui.notify('Aufgehoben: ' + D.itemName(c.b.id) + (c.b.n > 1 ? ' (' + c.b.n + ')' : '')); } return; }
    if (c.kind === 'tier') { geste(this.player.h, 'saeen', 1.8); this.ui.notify(this.tiere.ausnehmen(c.tier)); this.klang.spiel('fleisch', null, 0.5, 0.8); return; }
    if (c.kind === 'steal') {
      const r = pickpocket(D, W, c.a.e.id, this.detect || 0);
      if (r.ok) { practice(W, 'stealth', 'steal'); this.ui.notify(r.copper ? 'Gestohlen: ' + r.copper + ' Kupfer' : 'Leere Taschen'); }
      else { this.ui.notify(r.why); if (r.caught) { remember(W, c.a.e.id, { rel: -20, what: 'beim Stehlen ertappt' }); this.crime('theft', c.a); } }
      return;
    }
    if (c.kind === 'tuer') { geste(this.player.h, 'greifen', 0.9); this.world.stadt.wohnungen.tuer(c.h); this.klang.spiel('tuer', null, 0.7); return; }
    if (c.kind === 'hausTruhe') { geste(this.player.h, 'truhe'); const r = hausTruhe(D, W, c.h.id, c.h); if (r.ok) { practice(W, 'stealth', 'steal'); this.ui.notify(r.copper ? 'Gestohlen: ' + r.copper + ' Kupfer' : 'Die Truhe ist leer'); this.crime('theft', null); } else this.ui.notify(r.why); return; }
    if (c.kind === 'npc') { this.actors.flush(c.a); c.a.f.yaw = Math.atan2(this.player.f.x - c.a.f.x, this.player.f.y - c.a.f.y); this.ui.dialogue(c.a); return; }
    if (c.kind === 'fixture') { geste(this.player.h, 'aufheben'); const r = useFixture(D, W, c.fx, { held, location: P.location }); this.ui.notify(r.text); this.afterQuestChange(); return; }
    const it = c.it;
    switch (it.kind) {
      case 'sign': this.ui.notify(it.data.text); break;
      case 'q02crate': geste(this.player.h, 'truhe'); this.ui.notify(takeQ02Food(D, W)); break;
      case 'bed': this.ui.open('<h2>Ausruhen</h2><div class="opts"><button data-a="2">2 Stunden</button><button data-a="8">8 Stunden</button><button data-a="x">Abbrechen</button></div>', (a) => {
        this.ui.close(); if (a === 'x') return;
        this.actors.flushAll(); this.player.syncToWorld();
        this.ui.notify(rest(D, W, Number(a), { location: P.location }));
        this.actors.clear(); this.player.loadFromWorld();
      }); break;
      case 'board': {
        const offers = D.quests.filter((q) => W.quests[q.id].status === ST.OFFERED).slice(0, 8);
        this.ui.open('<h2>Auftragsbrett</h2>' + (offers.map((q) => '<div class="row"><span>' + q.title + '<br><span class="dim">' + q.giver_role + ' · ' + (D.locationById.get(q.offer_location) || {}).name + (q.rewards ? '<br>Lohn: ' + this.ui.lohn(q.rewards) : '') + '</span></span></div>').join('') || '<div class="dim">Keine Aushänge.</div>') + '<div class="opts"><button data-a="x">Schließen</button></div>', () => this.ui.close());
        for (const q of offers) W.knownLocations[q.offer_location] = true;
        break;
      }
      case 'access': {
        const L = W.locations[it.data.location];
        const ok = (P.rep[L.controller] || 0) > -50;
        this.ui.notify(ok ? 'Die Wache mustert dich und lässt dich passieren. Benimm dich.' : 'Die Wache verweigert dir den Zutritt.');
        if (ok) learn(W, 'access:' + it.data.location, { source: 'Torwache', text: 'Zugang zu ' + D.locationById.get(it.data.location).name + ' erhalten.', location: it.data.location });
        break;
      }
      case 'stairs': this.useStairs(it.data.to); break;
      default: break;
    }
  }
  useStairs(to) {
    const D = this.D, W = this.W, ug = this.world.underground;
    this.actors.flushAll();
    if (to === 'schinder') {
      if (!W.knownLocations.schinder && !this.W.knowledge['loc:schinder']) { this.ui.notify('Ohne Ortskenntnis findest du dich im Kanal nicht zurecht. Frag den Kanallotsen.'); return; }
      this.player.underground = true; this.player.f.x = ug.x - 5; this.player.f.y = ug.y - 3; W.player.location = 'schinder';
    } else {
      const s = D.locationById.get('sewer');
      this.player.underground = false; this.player.f.x = s.x_m + 2; this.player.f.y = s.y_m + 2; W.player.location = 'sewer';
    }
    this.player.z = this.player.groundAt(this.player.f.x, this.player.f.y); this.klang.spiel('eisentor', null, 0.7);
    this.actors.clear();
    this.enterLocation(W.player.location);
  }
  enterLocation(loc) {
    const D = this.D, W = this.W;
    (W.player.herrscher = W.player.herrscher || {})[loc] = (W.locations[loc] || {}).controller || 0;
    const first = onEnterLocation(D, W, loc);
    this.flushNotes();
    this.trespassT = 0;
    if (first) this.ui.notify('Entdeckt: ' + D.locationById.get(loc).name);
    const n = deliverInfo(D, W, loc);
    if (n) this.ui.notify(n + ' neue Nachricht(en) erreicht (Journal → Ereignisse)');
    this.afterQuestChange();
  }
  flushNotes() { for (const n of this.W.sysNotes || []) this.ui.notify(n); this.W.sysNotes = []; }
  sysEvent(ev) { for (const n of systemicEvent(this.D, this.W, { location: this.W.player.location, ...ev })) this.ui.notify(n); }
  afterQuestChange() {
    const D = this.D, W = this.W;
    ensureQuestRoles(D, W); this.player.setLeih(loanedSpell(D, W));
    this.questSnapshot = this.questSnapshot || {};
    const neu = [];
    for (const q of D.quests) {
      const s = W.quests[q.id], key = s.status + ':' + s.step;
      const prev = this.questSnapshot[q.id];
      if (prev && prev !== key) {
        if (s.status === ST.DONE) this.ui.notify('Auftrag abgeschlossen: ' + q.title);
        else if (s.status === ST.OFFERED && prev.startsWith(ST.LOCKED)) neu.push(q);
        else if (s.status === ST.ACTIVE) { const st = currentStep(D, W, q.id); if (st) this.ui.notify(q.title + ': ' + st.objective); }
      }
      this.questSnapshot[q.id] = key;
    }
    // Schaltet ein Abschluss viele Auftraege frei, werden nur die am eigenen Ort genannt, der Rest gezaehlt
    const hier = neu.length > 3 ? neu.filter((q) => q.offer_location === W.player.location).slice(0, 3) : neu;
    for (const q of hier) this.ui.notify('Neuer Auftrag verfügbar: ' + q.title + ' (' + q.giver_role + ')');
    if (neu.length > hier.length) this.ui.notify((neu.length - hier.length) + ' weitere Aufträge in Stadt und Umland verfügbar (Journal)');
  }

  // Ziel des verfolgten Auftrags (nur, wenn der Ort bekannt oder vom Auftrag benannt ist)
  /** Wo eine Person gerade ist: in der Naehe die lebende Figur, sonst der gespeicherte Ort */
  steht(e) { const a = this.actors.live.get(e.id); return a ? { x: a.f.x, y: a.f.y } : { x: e.pos.x, y: e.pos.y }; }
  /** Auftragsziel mit Ortsnamen */
  questTarget() { const t = this.zielpunkt(); if (!t) return null; const l = locationAt(this.D, t.x, t.y); return { x: t.x, y: t.y, ort: l ? l.name : '' }; }
  zielpunkt() {
    if (!this.W) return null;
    const D = this.D, W = this.W, so = activeSystemic(W).find((o) => o.id === this.tracked), q = so ? null : this.ui.trackedQuest();
    if (so) return systemicTarget(D, W, so);
    if (!q) return null;
    const st = currentStep(D, W, q.id);
    let loc = null;
    if (st) {
      const a = st.args;
      if (st.event === 'choice_resolved' || (st.event === 'dialogue_complete' && !a.location)) {
        const e = Object.values(W.entities).find((x) => x.alive && (x.role === (a.role || q.giver_role)) && (x.location === q.offer_location || x.unique));
        if (e) return this.steht(e);
        loc = q.offer_location;
      } else if (q.id === 'Q01' && st.id === 'Q01_S04' && !W.player.questItems.q01_supply_crate) loc = 'miliz_hq';
      else loc = a.location || a.destination || (a.locations && a.locations[0]) || (st.event === 'delivery_complete' && !W.player.questItems[a.quest_item] ? a.origin : null) || (st.event === 'escort_complete' ? (W.player.escort ? a.destination : a.origin) : null);
      if (st.event === 'inspect' || st.event === 'retrieve' || st.event === 'interact') { const fx = activeFixtures(D, W).find((x) => x.id === a.object); if (fx) return { x: fx.x, y: fx.y }; }
      if (st.event === 'visit_all') { const nx = this.world.stations.find((s) => a.stations.includes(s.id) && !(W.quests[q.id].data.visited || {})[s.id]); if (nx) return nx; }
      if (st.event === 'known_facts_count') { const f = D.raw.dialogue_facts.facts.find((x) => a.facts.includes(x.id) && !W.knowledge[x.id]); if (f) loc = f.location; }
      if (q.id === 'Q01' && st.id === 'Q01_S02') { const e = Object.values(W.entities).find((x) => x.role === 'Milizsoldat' && x.location === 'west_gate'); if (e) return this.steht(e); }
    }
    const l = loc && D.locationById.get(loc);
    return l ? { x: l.x_m, y: l.y_m } : null;
  }

  // ------------------------------------------------------------ Schnellreise (D-050)
  fastTravel(to) {
    const D = this.D, W = this.W;
    if (this.actors && [...this.actors.live.values()].some((a) => a.intent === 'engage' && a.target && a.target.isPlayer)) { this.ui.notify('Nicht während eines Kampfes.'); return; }
    if (this.player.underground) { this.ui.notify('Erst zurück an die Oberfläche.'); return; }
    if (!W.player.location) W.player.location = nearestId(D, this.player.f.x, this.player.f.y);
    this.actors.flushAll(); this.player.syncToWorld();
    const r = travel(D, W, to, hasMount(W) ? 8 / 3 : 1);
    if (!r.ok) { this.ui.notify(r.why); return; }
    this.ui.close();
    this.actors.clear(); this.player.loadFromWorld(); this.lastLoc = null;
    if (r.interrupted) {
      this.ui.notify('Überfall unterwegs! (' + r.hours.toFixed(1) + ' Stunden gereist)');
      // Begegnung aus vorhandenem Bestand: bei aktiver Plage Untote, sonst feindlich gesinnte Fraktion in Reichweite
      const prof = W.flags.active_plague ? D.profiles.find((p) => p.name === 'Zombie') : null;
      if (prof) for (let i = 0; i < 2; i++) {
        const id = 'amb:' + W.time + ':' + i, near = nearestId(D, W.player.pos.x, W.player.pos.y);
        const e = makeEntity(D, W, id, prof, near, false);
        e.pos = { x: W.player.pos.x + 8 + i * 3, y: W.player.pos.y + 6 - i * 4 }; e.hostile = true; e.home = near;
        W.entities[id] = e;
      }
    } else this.ui.notify('Angekommen: ' + D.locationById.get(to).name + ' (' + r.hours.toFixed(1) + ' Stunden)');
    this.autosave();
  }

  // ------------------------------------------------------------ Kampf-Rueckmeldungen
  carryLoad() {
    const D = this.D, P = this.W.player;
    let kg = 0;
    for (const [k, n] of Object.entries(P.inventory)) kg += D.itemMass(k) * n;
    return kg / this.tragkraft();
  }
  tragkraft() { return this.D.combat.inventory_capacity_kg + talent(this.W.player, 'packesel', 10, 0);
  }
  hitFx(f, r, isPlayer, waffe = '') {
    if (!r || r.result === 'ignored') return;
    if (isPlayer && r.damage > 0) this.ui.hurt();
    { const p = toV(f.x, f.y, (isPlayer ? this.player.z : this.world.fuss(f)) + 1.35), fl = r.result === 'hit' || r.result === 'stagger'; if (fl && r.damage > 0) this.teilchen.blut(p.x, p.y, p.z, Math.min(34, 10 + r.damage * 0.6)); else if (r.result === 'blocked' || r.result === 'parried' || r.result === 'guardbreak') this.teilchen.funken(p.x, p.y, p.z, r.result === 'parried' ? 26 : 13); }
    if ((r.result === 'hit' || r.result === 'stagger' || r.result === 'guardbreak') && r.damage > 0) {
      const gp = toV(f.x + (Math.random() - 0.5) * 0.8, f.y + (Math.random() - 0.5) * 0.8, isPlayer ? this.player.z : this.world.fuss(f));
      this.blood.add(gp, Math.min(0.9, 0.28 + r.damage / 80)); if (r.downed) { const k = f.construct ? 0 : 1.25; this.blood.add(toV(f.x - Math.sin(f.yaw) * k, f.y - Math.cos(f.yaw) * k, isPlayer ? this.player.z : this.world.fuss(f)), 1.35, true); } /* der Koerper faellt nach hinten */
      this.hitstop = Math.max(this.hitstop, (this.D.combat.hitstop_s || 0.05) * (isPlayer ? 1 : r.downed ? 2.4 : f.hitHeavy ? 1.8 : 1));
      if (isPlayer && this.settings.shake !== false) this.shake = Math.min(0.5, this.shake + r.damage / 60);
    }
    { const k = f.hitFrom === undefined ? 0 : rueckstoss(r, f.hitHeavy, f.construct); if (k) { f.kx = -Math.sin(f.hitFrom) * k; f.ky = -Math.cos(f.hitFrom) * k; } }
    if (r.result === 'parried') this.ui.notify('Parade!');
    if (r.result === 'guardbreak' && isPlayer) this.ui.notify('Deckung gebrochen!');
    { const a = isPlayer ? null : [...this.actors.live.values()].find((x) => x.f === f); this.klang.treffer(f, r, isPlayer, a ? { role: a.e.role, weiblich: a.h.form === 'f' } : null, waffe); }
  }
  onPlayerHit(r, attacker) {
    if (attacker) { this.gegner = attacker; this.gegnerZeit = this.now; }
    const W = this.W, loc = W.player.location;
    if (attacker && attacker.e.spar && (r.result === 'blocked' || r.result === 'parried')) this.training(r.result === 'blocked' ? 'block' : 'parry');
    if (attacker && !UNDEAD.test(attacker.e.role)) this.lastAttacker = attacker;
    else if (attacker) this.lastAttacker = attacker;
    void loc;
  }
  onPlayerHitNpc(a, r) {
    this.gegner = a; this.gegnerZeit = this.now;
    const W = this.W;
    if (r.damage > 0 && !a.e.spar && !a.e.unique && !UNDEAD.test(a.e.role) && verzagt(a.p, a.f.hp, a.f.hpMax)) { a.e.angst = W.time + 86400; a.nextThink = 0; }
    if (a.e.spar) { if (r.damage > 0 || r.result === 'stagger') this.training('hit'); return; }
    // Angriff auf Friedliche: Ruf und Feindseligkeit (nur bei echtem Schaden)
    if (!this.actors.hostileToPlayer(a) && r.damage > 0) {
      a.e.hostile = true; a.e.hostileAt = W.time;
      this.crime('assault', a);
      for (const o of this.actors.live.values()) if (o !== a && o.e.faction === a.e.faction && Math.hypot(o.f.x - a.f.x, o.f.y - a.f.y) < 30) { o.e.hostile = true; o.e.hostileAt = W.time; }
    }
  }
  witnesses(victim) {
    const W = this.W, D = this.D, pf = this.player.f, out = [];
    const los = (o, t) => !this.world.segmentBlocked(o.x, o.y, this.world.fuss(o) + 1.6, t.x, t.y, this.player.z + 1.4);
    for (const o of this.actors.live.values()) {
      if (o.f.state === 'downed' || UNDEAD.test(o.e.role) || o.p.ai_role === 'animal') continue;
      if (o.liegt) continue; if (o === victim || (Math.hypot(o.f.x - pf.x, o.f.y - pf.y) < 4 && (!this.world.raum || !this.world.raum.haus || this.world.stadt.wohnungen.innen(this.world.raum.haus, o.f.x, o.f.y) && Math.abs(this.world.fuss(o.f) - this.player.z) < 1)) || canSee(W, D, { x: o.f.x, y: o.f.y, yaw: o.f.yaw }, pf, los)) out.push(o.e.id);
    }
    return out;
  }
  crime(type, victim) {
    const W = this.W;
    const wit = this.witnesses(victim).filter((id) => !(type === 'kill' && victim && id === victim.e.id));
    const c = commitCrime(this.D, W, { type, location: W.player.location, witnesses: wit, victimFaction: victim ? victim.e.faction : null });
    if (c.reported) this.ui.notify({ assault: 'Körperverletzung', kill: 'Tötung', theft: 'Diebstahl', trespass: 'Unbefugter Zutritt' }[type] + ' wurde bezeugt. Bußgeld ' + c.fine + ' Kupfer' + (this.D.factionById.get(c.jurisdiction) ? ' bei ' + this.D.factionById.get(c.jurisdiction).name : '') + '.');
    else this.ui.notify('Niemand hat es gesehen.');
  }
  onNpcDowned(a) {
    const W = this.W; remember(W, a.e.id, { fame: -10, what: 'vom Spieler besiegt', consequential: false });
    if (a.e.battle && W.player.faction) changeRep(W, W.player.faction, 1);
    if (a.e.battle) a.e.hold = W.time + 25 * 12; // 25 s Bedenkzeit, danach holen die eigenen Leute den Verwundeten
    this.ui.notify(a.e.role + ' liegt am Boden (E: entscheiden)');
  }
  // Hinrichtung eines Besiegten: immer eine Toetung, wenn kein Gefecht/Krieg vorliegt
  execute(a) {
    const W = this.W, D = this.D; a.wasHostile = a.e.hostile || !!a.e.battle;
    const F = W.factions[a.e.faction], lead = F && F.leader === a.e.id;
    if (lead) { const r = leaderDeath(D, W, a.e.id); if (r.retreated) { this.ui.notify(a.e.role + ' entkommt.'); return; } }
    a.e.alive = false; a.e.status = 'dead'; a.e.hp = 0; a.e.history.push({ time: W.time, what: 'vom Spieler getötet' });
    this.onNpcKilled(a); changeRep(W, a.e.faction, a.e.battle ? -2 : -8);
  }
  onNpcKilled(a) {
    const W = this.W, D = this.D;
    if (!UNDEAD.test(a.e.role) && !a.e.battle && !a.e.spar) this.crime('kill', a);
    addEvent(W, { type: 'npc_killed', role: a.e.role, faction: a.e.faction, location: W.player.location, key: 'kill:' + a.e.id, report: { to: [W.factions[a.e.faction] ? W.factions[a.e.faction].hq : W.player.location], hours: [2, 12] } });
    if (UNDEAD.test(a.e.role)) this.sysEvent({ type: 'kill', undead: true });
    if (UNDEAD.test(a.e.role) || a.e.hostile) {
      // Bedrohung beseitigt: naechste Wegverbindung wird sicherer (technische Setzung, Decision Log D-041)
      let best = null, bd = 120;
      for (const e of D.edges) {
        const A = D.locationById.get(e.a), B = D.locationById.get(e.b);
        const d = segDist(a.f.x, a.f.y, A.x_m, A.y_m, B.x_m, B.y_m);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) W.edges[best.id].safety = Math.min(100, W.edges[best.id].safety + 4);
      const L = W.locations[W.player.location]; if (L) L.safety = Math.min(100, L.safety + 1);
      questEvent(D, W, { type: 'recheck' });
    }
    if (a.e.unique) this.ui.notify(a.e.role + ' ist tot. Das bleibt so.');
  }
  training(what, spell) {
    const W = this.W;
    questEvent(this.D, W, { type: 'training', what, spell, location: W.player.location });
    this.afterQuestChange();
    // Uebungsziel erreicht: der Partner senkt die Waffe
    const a = this.sparring, st = a && this.sparQuest && currentStep(this.D, W, this.sparQuest);
    if (a && this.sparQuest && (!st || st.event !== 'training_complete')) { a.e.spar = false; a.f.state = 'idle'; a.f.t = 0; a.f.attack = null; a.intent = 'routine'; a.target = null; a.nextThink = 0; this.sparring = null; this.sparEnde = this.now + 1.5; this.sparQuest = null; this.ui.notify('„Genug. Du hast gezeigt, was du kannst.“'); }
  }
  startSpar(actor, qid, opt = {}) { this.arenaDuel = !!opt.arena; actor.e.spar = true; actor.intent = 'engage'; actor.target = { f: this.player.f, isPlayer: true }; this.sparring = actor; this.sparQuest = opt.arena ? null : qid; this.ui.notify('Übungskampf: Blocken, parieren, treffen. Niemand stirbt.'); void qid; }
  onSparEnd(a, won) {
    this.sparring = null; this.sparEnde = this.now + 1.5;
    if (won) this.sysEvent({ type: 'duel', entity: a.e.id });
    if (this.arenaDuel) { this.arenaDuel = false; const c = won ? arenaReward(this.D, this.W, 'aetherdom') : 0; this.ui.notify(won ? (c ? 'Arenasieg! ' + c + ' Kupfer, Ruhm +3.' : 'Sieg – der Preis für heute ist schon vergeben.') : 'Arenaduell verloren.'); return; }
    this.ui.notify(won ? 'Übungskampf gewonnen.' : 'Übungskampf beendet.'); this.training('hit');
  }
  orderRetinue(order) {
    const D = this.D, W = this.W, P = W.player;
    const ids = (P.retinue || []).filter((id) => W.entities[id] && W.entities[id].alive);
    if (!ids.length) return;
    W.units = W.units || {};
    if (!W.units.retinue) { const u = createUnit(D, W, 0, ids); delete W.units[u.id]; u.id = 'retinue'; u.name = 'Gefolge'; W.units.retinue = u; }
    W.units.retinue.roster = ids;
    const map = { follow: 'move', hold: 'hold', attack: 'attack', retreat: 'retreat' };
    const live = ids.map((id) => this.actors.live.get(id)).filter(Boolean);
    const up = live.length ? { x: live.reduce((s, a) => s + a.f.x, 0) / live.length, y: live.reduce((s, a) => s + a.f.y, 0) / live.length } : { x: P.pos.x + 9999, y: P.pos.y };
    const r = issueOrder(D, W, 'retinue', map[order], { commanderPos: { x: this.player.f.x, y: this.player.f.y }, unitPos: up, now: this.now });
    if (r.ok) W.units.retinue.pending.at(-1).label = order;
    this.ui.notify(r.ok ? 'Befehl erteilt (' + (r.via === 'signal' ? 'Zeichen, ' + r.delay.toFixed(1) + ' s' : 'Bote, ' + Math.round(r.delay) + ' s') + ')' : r.why);
  }

  fireProjectile(f, hit, aim) {
    const W = this.W, from = { x: f.x, y: f.y, h: this.player.z + 1.5 };
    const dx = aim.x - from.x, dy = aim.y - from.y, dh = aim.h - from.h, L = Math.hypot(dx, dy, dh);
    let best = null, bt = Infinity;
    for (const a of this.actors.live.values()) {
      if (a.f.state === 'downed' || this.actors.geschont(a, this.now)) continue;
      const tx = a.f.x - from.x, ty = a.f.y - from.y, th = this.world.fuss(a.f) + 1.1 - from.h;
      const t = (tx * dx + ty * dy + th * dh) / L;
      if (t < 0 || t > 60) continue;
      const px = from.x + dx / L * t, py = from.y + dy / L * t, ph = from.h + dh / L * t;
      if (Math.hypot(a.f.x - px, a.f.y - py) < 0.6 && Math.abs(this.world.fuss(a.f) + 1.1 - ph) < 1.1 && t < bt) { bt = t; best = a; }
    }
    const wild = this.tiere.schuss(from, { x: dx / L, y: dy / L, h: dh / L }), jagd = wild && wild.t < bt && !this.world.segmentBlocked(from.x, from.y, from.h, wild.a.x, wild.a.y, this.terrain.height(wild.a.x, wild.a.y) + wild.a.hoch + wild.a.r * 0.6); if (jagd) { best = null; this.tiere.treffe(wild.a, hit.base); }
    const end = jagd ? { x: wild.a.x, y: wild.a.y, h: this.terrain.height(wild.a.x, wild.a.y) + wild.a.hoch + wild.a.r * 0.6 } : best ? { x: best.f.x, y: best.f.y, h: this.world.fuss(best.f) + 1.1 } : { x: from.x + dx / L * 60, y: from.y + dy / L * 60, h: from.h + dh / L * 60 };
    if (best && this.world.segmentBlocked(from.x, from.y, from.h, end.x, end.y, end.h)) best = null; // echte Sichtlinie
    const g = new THREE.BufferGeometry().setFromPoints([toV(from.x, from.y, from.h), toV(end.x, end.y, end.h)]);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe0a0 }));
    this.world.scene.add(line); this.tracers.push({ m: line, until: this.now + 0.12 });
    if (best) {
      best.lastHitByPlayer = true;
      const r = receiveHit(this.D, best.f, Object.assign({}, hit, { fromX: f.x, fromY: f.y }), this.now, f);
      this.hitFx(best.f, r); this.onPlayerHitNpc(best, r);
    }
    void W;
  }
  castComplete(f, cast, now) {
    const D = this.D, sp = cast.spell;
    let target = null, bd = sp.range_m;
    for (const a of this.actors.live.values()) {
      if (a.f.state === 'downed') continue;
      const d = Math.hypot(a.f.x - f.x, a.f.y - f.y);
      const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(a.f.x - f.x, a.f.y - f.y) - f.yaw), Math.cos(Math.atan2(a.f.x - f.x, a.f.y - f.y) - f.yaw)));
      if (d < bd && ang < 0.5) { bd = d; target = a; }
    }
    const los = (c, t) => !this.world.segmentBlocked(c.x, c.y, this.player.z + 1.5, t.x, t.y, this.world.fuss(t) + 1.2);
    const self = ['ward', 'heal', 'defense', 'blood_boost'].includes(sp.id) && (!target || this.actors.hostileToPlayer(target) || (sp.id === 'heal' && target.f.hp >= target.f.hpMax && f.hp < f.hpMax)); // Heilung nicht an Unverletzte verschwenden
    const r = applySpell(D, f, cast, self ? null : target && target.f, now, { los });
    if (!r.ok) this.ui.notify({ target: 'Kein gültiges Ziel', no_revival: 'Heilung belebt nicht wieder' }[r.why] || 'Zauber ohne Wirkung');
    else { this.klang.zauber(sp.id, self || !target ? null : target.f); this.ui.notify(sp.name + ' gewirkt'); practice(this.W, 'magic', sp.id); if (r.hit && target) { target.lastHitByPlayer = true; this.hitFx(target.f, r.hit); this.onPlayerHitNpc(target, r.hit); } this.training('cast', sp.id); }
  }
  /** Schnellzugriff im Spiel: 1 Verband, 2 Essen, 3 Trinken. Gleiche Regeln wie im Inventar, aber ohne nutzlosen Verbrauch */
  schnell(n) {
    const I = this.W.player.inventory, f = this.player.f, laeuft = (a) => (this.player.regen || []).some((r) => r.kind === a);
    const k = n === 1 ? 'bandage' : n === 3 ? 'water' : ESSEN.find((x) => I[x] > 0) || 'food'; if (!(I[k] > 0)) return this.ui.notify(['Keine Verbände', 'Nichts zu essen', 'Kein Wasser'][n - 1] + ' im Gepäck.');
    if (n < 3 && laeuft(n === 1 ? 'bandage' : 'food')) return this.ui.notify(n === 1 ? 'Der Verband wird noch angelegt.' : 'Du isst bereits.');
    if (n === 3 ? f.stamina >= f.staminaMax - 1 : f.hp >= f.hpMax - 0.5 && !(n === 1 && this.W.player.injuries.some((i) => i.kind === 'heavy'))) return this.ui.notify(n === 3 ? 'Du bist nicht erschöpft.' : 'Du bist unverletzt.');
    this.ui.notify(this.useItem(k));
  }
  /** Einstiegshinweise erscheinen erst, wenn sie gebraucht werden, und nennen die eingestellten Tasten */
  hinweise() {
    const t = (k) => taste(this.settings, k), P = this.player, f = P.f, W = this.W, feind = () => [...this.actors.live.values()].some((a) => a.intent === 'engage' && a.target && a.target.isPlayer && Math.hypot(a.f.x - f.x, a.f.y - f.y) < 22), t0 = this.now;
    return [[() => true, () => 'Bewegen: ' + ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(t).join(' ') + ' · Umsehen: Maus'], [feind, () => 'Angriff: linke Maustaste, halten für einen schweren Hieb · Block: rechte Maustaste, im letzten Moment antippen = Parade'], [feind, () => 'Ausweichen: ' + t('AltLeft') + ' mit Richtung · Ziel fixieren: ' + t('KeyT')], [() => W.player.weapon === 'fists' && Object.keys(W.player.inventory).some((k) => k !== 'fists' && this.D.weaponById.has(k) && W.player.inventory[k] > 0), () => 'Du trägst eine Waffe bei dir. Anlegen: Inventar ' + t('KeyI')], [() => f.hp < f.hpMax * 0.65, () => (W.player.inventory.bandage ? 'Verband anlegen: ' + t('Digit1') + ' · ' : '') + 'Essen: ' + t('Digit2') + (W.player.inventory.bandage ? '. Ein Treffer unterbricht den Verband.' : ' · Trinken: ' + t('Digit3'))],
      [() => !!this.candidates(), () => 'Sprechen und Benutzen: ' + t('KeyE')], [() => this.now - t0 > 8, () => 'Sprinten: ' + t('ShiftLeft') + ' halten · Die Raute ◆ im Kompass zeigt dein Ziel'], [() => this.now - t0 > 30, () => 'Journal: ' + t('KeyJ') + ' · Karte und Reisen: ' + t('KeyM') + ' · Inventar: ' + t('KeyI')], [() => hasMount(W), () => 'Auf- und absitzen: ' + t('KeyG')], [() => f.loaded === false && (D => D && D.kind === 'ranged')(this.D.weaponById.get(f.weaponId)), () => 'Nachladen: ' + t('KeyR')],
      [() => this.now - t0 > 90, () => 'Schnellspeichern: ' + t('KeyK') + ' · Schnellladen: ' + t('KeyL') + ' · Pause: Esc. Das Spiel speichert auch von selbst.'], [() => !!W.player.location && this.now - t0 > 150, () => 'Pflanzen sammeln und jagen: ' + t('KeyH') + ' · Ducken: ' + t('KeyC') + ' · Perspektive: ' + t('KeyV')], [() => (W.player.retinue || []).length > 0, () => 'Befehle an dein Gefolge: ' + t('Tab')]];
  }
  useItem(k) {
    const W = this.W, P = W.player, f = this.player.f;
    if (!removeItem(W, k, 1)) return 'Nicht vorhanden'; if (k === 'bandage') geste(this.player.h, 'greifen', 1.8); else if (['food', 'fish', 'fruit', 'meat', 'water'].includes(k)) geste(this.player.h, 'trinken');
    if (['food', 'fish', 'fruit', 'meat'].includes(k)) { this.player.addRegen('food', f.hpMax * 0.1, 50); return 'Gegessen (10 % Leben über 10 Spielminuten)'; }
    if (k === 'water') { f.stamina = f.staminaMax; return 'Getrunken'; }
    if (k === 'bandage') { this.player.addRegen('bandage', 20, 4); P.injuries.forEach((i) => { if (i.kind === 'heavy') i.until = Math.min(i.until, W.time + 6 * 3600); }); return 'Verband wird angelegt (20 Leben in 4 s, ein Treffer unterbricht)'; }
    P.inventory[k] = (P.inventory[k] || 0) + 1; return 'Nicht benutzbar';
  }

  // ------------------------------------------------------------ Niederlage
  handleDefeat() {
    const D = this.D, W = this.W;
    const a = this.lastAttacker;
    const nonlethal = !!(this.sparring && a === this.sparring);
    this.actors.flushAll(); this.player.syncToWorld();
    let ally = null;
    for (const o of this.actors.live.values()) if (o !== a && o.f.state !== 'downed' && !this.actors.hostileToPlayer(o) && !UNDEAD.test(o.e.role) && o.p.ai_role !== 'civilian' && Math.hypot(o.f.x - this.player.f.x, o.f.y - this.player.f.y) < 20 && (W.player.rep[o.e.faction] || 0) >= 0 && a && o.e.faction !== a.e.faction) { ally = o.e.faction; break; }
    const ctx = { nonlethal, allyFaction: ally, location: W.player.location, captorAlive: !!(a && a.f.state !== 'downed'),
      attacker: a ? { tier: a.p.runtime_balance_tier || 1, faction: a.e.faction, role: a.e.role, undead: UNDEAD.test(a.e.role), human: !UNDEAD.test(a.e.role) && a.p.body_kind !== 'construct' && a.p.ai_role !== 'animal' } : {} };
    if (nonlethal && a) { a.e.spar = false; a.intent = 'routine'; this.sparring = null; this.sparEnde = this.now + 1.5; }
    // Verfolger geben auf und kehren heim (keine Niederlagenschleife)
    for (const o of this.actors.live.values()) { if (o.e.hostile && !o.e.unique) o.e.hostile = false; o.e.pos = { ...o.home }; }
    if (a && !nonlethal && !UNDEAD.test(a.e.role)) { a.e.successes++; remember(W, a.e.id, { fame: 10, what: 'hat den Spieler besiegt' }); a.e.hunting = false; }
    if (this.battle) { foldLocal(D, W, this.battle); this.battle = null; }
    const r = resolveDefeat(D, W, ctx);
    this.ui.wasted(r);
    this.lastAttacker = null;
    this.actors.clear();
    this.player.loadFromWorld();
    this.lastLoc = null;
    if (W.player.captive) setTimeout(() => this.captivityMenu(), 2700);
  }
  captivityMenu() {
    const D = this.D, W = this.W;
    if (!W.player.captive) return;
    this.ui.captivity(captivityOptions(D, W), (how) => {
      if (how === 'wait') { advanceTime(D, W, 6 * 3600); this.ui.close(); return this.captivityMenu(); }
      const ok = leaveCaptivity(D, W, how);
      this.ui.close();
      if (!ok) { this.ui.notify('Das gelingt nicht.'); return this.captivityMenu(); }
      this.ui.notify({ escape: 'Du entkommst durch einen unbewachten Gang.', ransom: 'Freigekauft.', work: 'Du nimmst die Arbeitsauflage an und kommst frei.', released: 'Man lässt dich gehen.' }[how]);
      this.actors.clear(); this.player.loadFromWorld();
    });
    this.ui.kind = 'captive';
  }

  // ------------------------------------------------------------ Schleife
  frame(dt) {
    const D = this.D, W = this.W;
    this.now += dt; this._dt = dt;
    if (this.film) { this.pollGamepad(dt); if (this.film) this.film.tick(dt); this.zeichne(); return; }
    if (!this.started) { this.pollGamepad(dt); this.menuBild(); this.zeichne(); return; }
    this.pollGamepad(dt);
    if (!this.dialogWith) this.lampen.zurueck();
    if (this._gesW && !this.dialogWith) { this._gesW.visible = true; this._gesW = null; }
    if (this._gesS && !this.dialogWith) { this._gesS.visible = true; this._gesS = null; } // Waffe und Schild nach dem Gespraech wieder in die Hand
    if (this.hitstop > 0) { this.hitstop -= dt; dt *= 0.15; } // Trefferstopp (combat_rules.hitstop_s)
    else if (this.zeitlupe > 0) { this.zeitlupe -= dt; dt *= 0.32; }
    if (!this.paused) {
      for (const [uid, type] of tacticalStep(W, this.now, false)) if (uid === 'retinue') { const inv = { move: 'follow', hold: 'hold', attack: 'attack', retreat: 'retreat' }; W.player.retinueOrder = inv[type] || 'follow'; this.ui.notify('Gefolge: ' + ({ follow: 'folgt', hold: 'hält die Stellung', attack: 'greift an', retreat: 'zieht sich zu dir zurück' }[W.player.retinueOrder])); }
      advanceTime(D, W, dt * TIME_SCALE);
      if (this.fangLos && this.randX) this.player.yaw += this.randX * dt * 1.9; // am Bildrand weiterdrehen
      this.player.update(dt, this.now, this.input);
      this.blood.tick(dt); this.actors.update(dt, this.now); this.tiere.update(dt, this.now);
      { const p = this.player.f; this.spur.folge(this.player.h, p, dt); for (const o of this.actors.live.values()) if (o.h.real && !o.h.maschine && Math.abs(o.f.x - p.x) < 18 && Math.abs(o.f.y - p.y) < 18) this.spur.folge(o.h, o.f, dt); this.spur.m.uniforms.hell.value = 0.12 + 0.9 * this.sky.material.uniforms.hell.value; }
      const f = this.player.f;
      W.player.pos = { x: f.x, y: f.y, z: this.player.z };
      // Ort bestimmen
      const loc = this.player.underground ? 'schinder' : (locationAt(D, f.x, f.y) || {}).id || null;
      if (loc && loc !== this.lastLoc) { W.player.location = loc; this.enterLocation(loc); if (this.now - this.lastAuto > 60) { this.autosave(); this.lastAuto = this.now; } }
      else if (!loc && this.lastLoc) W.player.location = this.player.underground ? 'schinder' : (nearestId(D, f.x, f.y));
      this.lastLoc = loc;
      // Teilzone "workshop" (Krypta-Werkstatt u. a.)
      if (loc) { const L = D.locationById.get(loc); if (Math.hypot(L.x_m - f.x, L.y_m - f.y) <= WORKSHOP_RADIUS_M && this.lastSub !== loc) { this.lastSub = loc; if (enterSubzone(D, W, loc, 'workshop')) this.afterQuestChange(); } }
      // Stationen (Q02) und Ortsziele
      let note = null;
      for (const s of this.world.stations) if (Math.hypot(s.x - f.x, s.y - f.y) < s.r) note = stationTick(D, W, s, dt) || note;
      if (note) { this.ui.notify(note); }
      // Entdeckung (06): steigt, solange jemand den Spieler sieht; Ducken daempft. Untote und Gefolge zaehlen nicht.
      if ((this._detT = (this._detT || 0) + dt) > 0.2) {
        const pf = f, los = (o, t) => !this.world.segmentBlocked(o.x, o.y, this.world.fuss(o) + 1.6, t.x, t.y, this.player.z + (this.player.crouch ? 0.9 : 1.4));
        let vis = false, near = false;
        for (const a of this.actors.live.values()) {
          if (a.f.state === 'downed' || a.e.following || !a.h.group.visible || UNDEAD.test(a.e.role)) continue;
          if (canSee(W, D, { x: a.f.x, y: a.f.y, yaw: a.f.yaw }, pf, los)) { vis = true; if (Math.hypot(a.f.x - pf.x, a.f.y - pf.y) < 10) near = true; }
        }
        // Gehoer (06): Schritte 6 m, Laufen 14 m, auch ohne Sicht
          // (Ducken ist lautlos)
        if (!vis && this.player.moving && !this.player.crouch) for (const a of this.actors.live.values()) if (a.f.state !== 'downed' && a.h.group.visible && !a.e.following && !UNDEAD.test(a.e.role) && Math.hypot(a.f.x - pf.x, a.f.y - pf.y) < (this.player.sprinting || this.player.mounted ? 14 : 6)) { vis = true; break; }
        const l0 = this.detect || 0; if (this.player.crouch && l0 < 100 && vis) practice(W, 'stealth', 'sneak');
        // Anzeige nur, wenn Gesehenwerden etwas ausmacht: Ducken, Verkleidung, verbotener Ort, Beobachtungsauftrag
        this.heimlich = this.player.crouch || !!W.player.disguise || (!!W.player.location && !mayEnter(D, W, W.player.location)) || activeSystemic(W).some((o) => o.kind === 'observe') || D.quests.some((q) => W.quests[q.id].status === ST.ACTIVE && (currentStep(D, W, q.id) || {}).event === 'stealth_observe');
        this.detect = updateDetection(this.detect || 0, { visible: vis, near, crouch: this.player.crouch, cover: false }, this._detT); if (this.detect > l0) this.detect = l0 + (this.detect - l0) * talent(W.player, 'leise', 0.75);
        this._detT = 0;
      }
      questTick(D, W, W.player.location, dt, { detected: (this.detect || 0) >= 100 || [...this.actors.live.values()].some((a) => a.engagedPlayer && a.intent === 'engage') });
      this.sysEvent({ type: 'tick', seconds: dt, detected: (this.detect || 0) >= 100 });
      // Unbefugter Zutritt: erst Warnung, nach 15 s entdecktem Aufenthalt eine Meldung (hoechstens alle 6 h)
      // Nachts in einem bewohnten Haus: wer wach ist und dich sieht, warnt erst, nach 15 s ist es unbefugter Zutritt
      { const h = this.world.raum && this.world.raum.haus, std = hourOf(W.time), wer = h && (std >= 21 || std < 6) && [...this.actors.live.values()].find((o) => o.haus === h && !o.liegt && o.f.state !== 'downed' && Math.hypot(o.f.x - f.x, o.f.y - f.y) < 9 && !this.world.segmentBlocked(o.f.x, o.f.y, this.world.fuss(o.f) + 1.5, f.x, f.y, this.player.z + 1.4));
        if (wer && this.hausT !== -1) { if (!this.hausT) this.ui.notify(wer.e.role + ': Das ist mein Haus. Hinaus!'); this.hausT = (this.hausT || 0) + dt; if (this.hausT > 15) { this.hausT = -1; this.crime('trespass', null); } } else if (!h) this.hausT = 0; else if (this.hausT > 0) this.hausT = Math.max(0, this.hausT - dt * 0.1); }
      if (loc && (this.detect || 0) >= 100 && !mayEnter(D, W, loc) && !W.player.captive && W.time > (W.player.trespassAt || 0)) {
        if (!this.trespassT) this.ui.notify('Du bist hier nicht erwünscht. Geh, oder verdiene dir Zutritt.');
        this.trespassT = (this.trespassT || 0) + dt;
        if (this.trespassT > 15) { this.trespassT = 0; W.player.trespassAt = W.time + 6 * 3600; this.crime('trespass', null); }
      }
      this.battleTick(dt);
      // Eroberung (08): Mitglied haelt die Ortsmitte eines feindlich kontrollierten Ortes 60 s ohne kampffaehige Verteidiger
      if (loc && W.player.faction && !this.player.underground) {
        const L = W.locations[loc], ctrl = L.controller, c = D.locationById.get(loc);
        if (ctrl && ctrl !== W.player.faction && (W.player.rep[ctrl] || 0) <= -50 && Math.hypot(c.x_m - f.x, c.y_m - f.y) < 25) {
          const def = [...this.actors.live.values()].filter((a) => a.e.faction === ctrl && a.f.state !== 'downed' && !['civilian', 'merchant', 'worker'].includes(a.p.ai_role) && Math.hypot(a.f.x - f.x, a.f.y - f.y) < 80).length;
          const r = siegeTick(D, W, loc, W.player.faction, def, dt);
          this.siegeInfo = def ? 'Verteidiger: ' + def : 'Halten: ' + Math.floor(r.hold || 0) + '/60 s';
          if (r.captured) { this.siegeInfo = null; this.ui.notify(c.name + ' gehört jetzt ' + D.factionById.get(W.player.faction).name + '.'); changeRep(W, W.player.faction, 10); }
        } else this.siegeInfo = null;
      } else this.siegeInfo = null;
      if ((this._qt = (this._qt || 0) + dt) > 1) { this._qt = 0; if (W.player.captive && !this.ui.panel && !document.querySelector('#wasted')) this.captivityMenu(); /* auch nach dem Laden oder Speichern in der Zelle */ { const s = this.sparring; /* Partner fort: die Uebung ist vorbei, sonst blieben alle anderen unverwundbar */ if (s && (!this.actors.live.has(s.e.id) || Math.hypot(s.f.x - this.player.f.x, s.f.y - this.player.f.y) > 20)) { s.e.spar = false; s.intent = 'routine'; s.target = null; this.onSparEnd(s, false); } } this.afterQuestChange(); this.syncFixtures(); if (W.flags.q01_recovery_requested && !W.flags.militia_recovery_arrived && W.time >= W.flags.q01_recovery_eta && W.player.location === 'west_farm') { W.flags.militia_recovery_arrived = true; this.ui.notify('Der Bergungstrupp der Miliz ist am Westhof eingetroffen.'); } }
      if (this.now - this.lastAuto > 300) { this.autosave(); this.lastAuto = this.now; }
      if (this.hintQueue && this.hintQueue.length && this.now - (this._hintT ?? -9) > 5 && (this._hintP = (this._hintP || 0) + dt) > 0.4) { this._hintP = 0; const i = this.hintQueue.findIndex(([wann]) => wann()); if (i >= 0) { this._hintT = this.now; this.ui.notify(this.hintQueue.splice(i, 1)[0][1]()); } }
      if (f.state === 'downed') this.handleDefeat();
      // Interaktionshinweis
      const c = this.ui.panel ? null : this.candidates();
      const hold = c && c.hold && this.ePressed ? Math.min(1, (this.now - this.ePressed) / c.hold) : 0;
      this.ui.prompt(c && (hold || !['windup', 'active', 'recovery', 'block', 'parry'].includes(f.state)) ? '[' + (this.amPad ? 'X' : taste(this.settings, 'KeyE')) + '] ' + c.label : null, hold);
      if (c && c.hold && this.ePressed && this.now - this.ePressed >= c.hold) { this.ePressed = 0; this.interact(c, c.hold); }
      this.world.updateVisibility(f.x, f.y); this.world.stadt.wohnungen.tick(this._dt);
      this.world.updateChunks(f.x, f.y);
      if (!((this._tuch = (this._tuch || 0) + 1) % 60)) for (const l of this.D.locations) { const c = (W.locations[l.id] || {}).controller ?? 0; if (c !== (this.tuecher || (this.tuecher = {}))[l.id]) { this.tuecher[l.id] = c; umflaggen(l.id, c); } } // Fahnen folgen dem Herrscher
      if (this.settings.quality !== 'low') this.world.updateGrass(f.x, f.y);
      this.lighting();
      this.ui.hud();
    }
    else if (this.dialogWith) this.gespraech(dt);
    for (const t of this.tracers) if (t.until < this.now) { this.world.scene.remove(t.m); t.dead = true; }
    this.tracers = this.tracers.filter((t) => !t.dead);
    if (this.settings.fps) { const e = $('#fps'); e.hidden = false; if ((this._fpsT = (this._fpsT || 0) + 1) % 20 === 0) e.textContent = Math.round(1000 / (this.ms || 17)) + ' Bilder/s'; } else if (this._fpsT) { this._fpsT = 0; $('#fps').hidden = true; }
    this.zeichne();
  }
  // Gamepad (Standard-Layout): linker Stick Bewegung, rechter Stick Blick, A Springen, B Ausweichen, X Interagieren,
  // Y Perspektive, LT Block, RT Angriff, LB Zauber, RB Zauber wählen, Back Journal, Start Pause.
  pollGamepad(dt) {
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g) : null;
    if (!gp) { if (this._gp) { this._gp = null; this.padLos(); } return; } // abgezogen: nichts bleibt gedrueckt
    const prev = this._gp || [], b = gp.buttons.map((x) => x.pressed), edge = (i) => b[i] && !prev[i], up = (i) => !b[i] && prev[i];
    this._gp = b; if (b.some(Boolean) || gp.axes.some((v) => Math.abs(v) > 0.4)) this.amPad = true;
    if (this.film) { if ([0, 1, 9].some(edge)) this.film.ende(); return; } // Vorspann ueberspringen mit A, B oder Start
    const runden = (x, y, t) => { const l = Math.hypot(x || 0, y || 0); if (l < t) return [0, 0]; const k = Math.min(1, (l - t) / (0.95 - t)) / l; return [x * k, y * k]; }; // runde Totzone, stufenlos bis zum Anschlag
    const [lx, ly] = runden(gp.axes[0], gp.axes[1], 0.18), [rx, ry] = runden(gp.axes[2], gp.axes[3], 0.14);
    if (this.shake > (this._rs || 0) + 0.03 && this.settings.vibration !== false && gp.vibrationActuator && gp.vibrationActuator.playEffect) { const v = Math.min(1, this.shake * 4); try { const e = gp.vibrationActuator.playEffect('dual-rumble', { duration: 90 + v * 130, strongMagnitude: v, weakMagnitude: v * 0.6 }); if (e && e.catch) e.catch(() => {}); } catch (e) { /* Geraet ohne Vibration */ } } this._rs = this.shake || 0;
    const phys = (a) => (this.settings.keys && this.settings.keys[a]) || a, key = (a) => dispatchEvent(new KeyboardEvent('keydown', { code: phys(a) })), keyUp = (a) => dispatchEvent(new KeyboardEvent('keyup', { code: phys(a) })), tipp = (a) => { key(a); keyUp(a); };
    if (this.player) { if (up(7)) this.player.lmb(false, this.now); if (up(6)) this.player.rmb(false, this.now); } if (up(2)) keyUp('KeyE');
    if (this.ui.panel || !this.started) { this.padLos(); this.padMenu(b, edge, lx, ly, dt, rx, ry); return; }
    if (this.paused) { this.padLos(); if (edge(9) || edge(0)) this.setPaused(false); return; }
    if (lx || ly || this._gpMove) { const I = this.input; I.KeyW = ly < -0.3; I.KeyS = ly > 0.3; I.KeyA = lx < -0.3; I.KeyD = lx > 0.3; I.ShiftLeft = !!b[10] || (I.ShiftLeft && Math.hypot(lx, ly) > 0.7 && this._gpMove); this._gpMove = !!(lx || ly); I.stick = this._gpMove ? { v: -ly, q: lx } : null; }
    if (rx || ry) { const k = Math.pow(Math.hypot(rx, ry), 0.7); this.player.onMouse(rx * k * 1500 * dt, ry * k * 850 * dt); } // fein in der Mitte, schnell am Anschlag
    for (const [i, a] of PAD) if (edge(i)) tipp(a);
    if (edge(2)) key('KeyE'); if (edge(13)) this.input.KeyC = this._gpDuck = !this.input.KeyC;
    if (edge(8)) this.ui.aktionen(tipp); if (edge(9)) tipp('Escape');
    if (edge(7)) this.player.lmb(true, this.now); if (edge(6)) this.player.rmb(true, this.now);
  }
  padLos() { if (this._gpMove || this._gpDuck) { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'KeyC']) this.input[k] = false; this.input.stick = null; this._gpMove = this._gpDuck = false; } }
  /** Menues mit dem Gamepad: Steuerkreuz/Stick waehlt, A bestaetigt, B zurueck, links/rechts verstellt Regler und Auswahl */
  padMenu(b, edge, lx, ly, dt, rx, ry) {
    const L = [...document.querySelectorAll('.overlay')].filter((o) => o.id !== 'boot').pop(); if (!L) return; const E = [...L.querySelectorAll('button,input,select')].filter((e) => !e.disabled && e.type !== 'search' && e.offsetParent); if (!E.length) { if (edge(1)) dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); return; }
    if (this.ui.kind === 'map' && this.ui.karte) { if (rx || ry) { const K = this.ui.karte, w = 700 * dt / K.v.s; K.mitte(K.v.x + rx * w, K.v.y - ry * w); } }
    let i = E.indexOf(document.activeElement); const richt = b[12] || ly < -0.5 ? 'o' : b[13] || ly > 0.5 ? 'u' : b[14] || lx < -0.5 ? 'l' : b[15] || lx > 0.5 ? 'r' : null;
    this._padT = richt && richt === this._padR ? (this._padT || 0) - dt : 0; const los = richt && this._padT <= 0; if (los) this._padT = richt === this._padR ? 0.11 : 0.38; this._padR = richt;
    if (i < 0) { E[0].focus({ focusVisible: true }); i = 0; if (los) return; }
    if (los) { const e = E[i], d = richt === 'o' || richt === 'l' ? -1 : 1, melde = () => { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      if (/[lr]/.test(richt) && e.type === 'range') { d > 0 ? e.stepUp() : e.stepDown(); melde(); } else if (/[lr]/.test(richt) && e.tagName === 'SELECT') { e.selectedIndex = Math.max(0, Math.min(e.options.length - 1, e.selectedIndex + d)); melde(); }
      else { const n = E[(i + d + E.length) % E.length]; n.focus({ focusVisible: true }); n.scrollIntoView({ block: 'nearest' }); } }
    if (edge(0)) E[i].click(); if (edge(1) || edge(9)) { const z = E.find((e) => /^(Zurück|Schließen|Weiter)/.test(e.textContent)); if (this.started && !z) dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); else if (z) z.click(); }
  }
  // Schlachten in der Naehe: Truppen werden zu Figuren, beim Verlassen zurueckgebucht (eine Autoritaet)
  battleTick(dt) {
    if ((this._bt = (this._bt || 0) + dt) < 1) return; this._bt = 0;
    const D = this.D, W = this.W, f = this.player.f;
    if (this.battle && (this.battle.done || this.battle.phase !== 'battle' || battleAt(W, f.x, f.y, D, 260) !== this.battle)) {
      this.actors.flushAll(); const b = this.battle; this.battle = null; const ids = b.local ? [...b.local.att, ...b.local.b] : [];
      foldLocal(D, W, b); this.dropGone();
      if (b.done) this.ui.notify('Schlacht entschieden: ' + (b.result === 'attacker' ? 'Die Angreifer haben gesiegt.' : 'Der Angriff ist gescheitert.'));
    }
    const b = this.battle || battleAt(W, f.x, f.y, D, 200);
    if (b && !this.player.underground) {
      if (!this.battle) { this.battle = b; const n = (x) => (D.factionById.get(x) || {}).name || 'Verteidiger'; this.ui.notify('Schlacht: ' + n(b.att.faction) + ' gegen ' + n(b.b.faction)); learn(W, 'battle:' + b.id, { source: 'eigene Beobachtung', text: 'Schlacht bei ' + D.locationById.get(b.loc).name + ': ' + n(b.att.faction) + ' gegen ' + n(b.b.faction) + '.', location: b.loc }); }
      this.actors.flushAll(); localizeBattle(D, W, b);
    }
    this.dropGone();
  }
  // Ausgebuchte Figuren entfernen; Gefallene bleiben noch 40 s liegen (hoechstens 24)
  dropGone() { let lying = 0; for (const [id, a] of [...this.actors.live].reverse()) if (!this.W.entities[id]) { if (a.f.state === 'downed') { a.byPlayer = false; a.goneAt = a.goneAt || this.now + 40; if (this.now < a.goneAt && ++lying <= 24) continue; } this.world.scene.remove(a.h.group); if (a.h.body) disposeFigure(a.h); this.actors.live.delete(id); } }
  syncFixtures() {
    const act = activeFixtures(this.D, this.W), ids = new Set(act.map((x) => x.id));
    for (const [id, m] of this.fixtureMeshes) if (!ids.has(id)) { this.world.scene.remove(m); this.fixtureMeshes.delete(id); }
    for (const fx of act) {
      if (this.fixtureMeshes.has(fx.id)) continue;
      const m = ding(fx), base = fx.location === 'schinder' && this.world.underground ? this.world.underground.base : this.terrain.height(fx.x, fx.y);
      m.position.copy(toV(fx.x, fx.y, base)); m.rotation.y = (fx.x * 7 + fx.y * 3) % 1 - 0.5;
      this.world.scene.add(m); this.fixtureMeshes.set(fx.id, m);
    }
  }
  /** Hauptmenue: langsame Fahrt vor dem Westtor in der Abenddaemmerung */
  /** Gespraech: die Zeit steht, aber die Umstehenden atmen weiter; Kamera halbnah auf das Gegenueber */
  gespraech(dt) {
    this.redeRest = Math.max(0, (this.redeRest || 0) - dt);
    const a = this.actors.live.get(this.dialogWith); if (!a) return; const f = this.player.f, zu = Math.atan2(f.x - a.f.x, f.y - a.f.y), wi = (x) => x - Math.round(x / 6.2831853) * 6.2831853, cam = this.camera, K = this._ges || (this._ges = { kopf: new THREE.Vector3(), ort: new THREE.Vector3(), blick: new THREE.Vector3(), a: new THREE.Vector3(), id: null });
    if (!a.sitzt && !a.liegt) { a.f.yaw = zu; a.kyaw += wi(zu - a.kyaw) * Math.min(1, dt * 7); a.h.group.rotation.y = -a.kyaw + Math.PI; }
    for (const o of this.actors.live.values()) if (o.h.group.visible && Math.abs(o.f.x - f.x) < 22 && Math.abs(o.f.y - f.y) < 22) this.actors.anim(o, dt);
    this.player.zuhoeren(dt, zu + Math.PI); if (a.h.weapon && this._gesW !== a.h.weapon) { if (this._gesW) this._gesW.visible = true; this._gesW = a.h.weapon; this._gesW.visible = false; } if (a.h.schild && this._gesS !== a.h.schild) { if (this._gesS) this._gesS.visible = true; this._gesS = a.h.schild; this._gesS.visible = false; } /* sonst steht die Klinge vor dem Gesicht */
    a.h.group.updateWorldMatrix(true, true); if (a.h.bones && a.h.bones.head) K.a.setFromMatrixPosition(a.h.bones.head.matrixWorld); else K.a.copy(a.h.group.position).y += 1.62;
    if (K.id !== a.e.id || this.now - K.t > 0.5) { K.id = a.e.id; K.kopf.copy(K.a); const kx = K.a.x, ky = -K.a.z; for (const [w, d] of [[0.45, 1.5], [-0.45, 1.5], [0.9, 1.4], [-0.9, 1.4], [0.45, 1.05], [-0.45, 1.05], [0, 0.95]]) { const x = kx + Math.sin(zu + w) * d, y = ky + Math.cos(zu + w) * d; K.w = zu + w; K.d = d; if (!this.world.segmentBlocked(kx, ky, K.a.y, x, y, K.a.y + 0.05)) break; } K.p = 0; K.von = cam.position.clone(); K.dreh = cam.quaternion.clone(); K.fov = cam.fov; }
    K.t = this.now; K.kopf.lerp(K.a, Math.min(1, dt * 3)); K.p = Math.min(1, K.p + dt / 0.55); const s = K.p * K.p * (3 - 2 * K.p), q = K.q || (K.q = new THREE.Quaternion());
    K.ort.set(K.kopf.x + Math.sin(K.w) * K.d, K.kopf.y - 0.1, K.kopf.z - Math.cos(K.w) * K.d); K.blick.copy(K.kopf); K.blick.y -= 0.2; cam.position.copy(K.ort); cam.lookAt(K.blick); q.copy(cam.quaternion); cam.position.lerpVectors(K.von, K.ort, s); cam.quaternion.slerpQuaternions(K.dreh, q, s); cam.fov = K.fov + (44 - K.fov) * s; cam.updateProjectionMatrix(); this.player.fov = cam.fov;
    this.player.h.group.visible = Math.hypot(cam.position.x - f.x, cam.position.z + f.y) > 0.75; this.lighting(); this.lampen.gesicht(K.ort.x + Math.cos(K.w) * 0.5, K.ort.y + 0.35, K.ort.z + Math.sin(K.w) * 0.5, (this.world.sun.intensity > 1.5 && !this.player.underground ? 0.35 : 0.85) * s); /* bei Sonne genuegt ein Hauch */ if (this.world.sun.intensity > 1.5 && !this.player.underground) this.nachbild.end.uniforms.bel.value = this.bel * (1 - 0.26 * s); /* Haut in der Sonne nicht ausbrennen */
  }
  menuBild() {
    const l = this.D.locationById.get('west_gate'), a = -0.35 + Math.sin(this.now * 0.03) * 0.22, x = l.x_m - Math.cos(a) * 74, y = l.y_m + Math.sin(a) * 74, z = this.terrain.height(x, y) + 9; this.camera.position.copy(toV(x, y, z)); this.camera.lookAt(toV(l.x_m, l.y_m, z + 3)); this.camera.updateMatrixWorld();
    if (!this._mt || this.now - this._mt > 1) { this._mt = this.now; this.world.updateVisibility(x, y); this.world.updateChunks(x, y); this.world.updateGrass(x, y); }
    this.licht(17.35, 'clear', false, x, y, z, 0.016);
  }
  lighting() { const f = this.player.f; this.licht((this.W.time % DAY) / 3600, this.W.weather.state, this.player.underground, f.x, f.y, this.player.z, this._dt || 0.016); }
  /** Tageszeit und Wetter -> Sonne/Mond, Himmel, Dunst, Umgebungslicht, Belichtung */
  licht(h, wetter, ug, px, py, pz, dt) {
    const S = this.world.scene, u = this.sky.material.uniforms, T = this.sky.userData.tex, w = this.world, gl = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const el = Math.sin((h - 6) / 12 * Math.PI), tag = gl(-0.2, 0.35, el), abend = gl(-0.35, -0.02, el) * (1 - gl(0.12, 0.45, el)), nacht = 1 - gl(-0.38, -0.06, el), truebe = { clear: 0, cloud: 0.7, rain: 1, fog: 0.85 }[wetter] ?? 0.4;
    // Himmelsbilder: ueber Tag 'klar' oder 'tag' je nach Wetter, Daemmerung 'abend', Nacht 'nacht', Regen/Nebel 'regen'
    const A = el < -0.06 ? T.nacht : truebe < 0.3 ? T.klar : T.tag; u.tA.value = A; u.tB.value = truebe > 0.8 ? T.regen : T.abend; u.mixB.value = truebe > 0.8 ? 0.85 : gl(0.4, 0.95, abend); /* weich in die Daemmerung */
    const hell = 0.085 + 0.9 * tag * (1 - truebe * 0.35) + abend * 0.22; u.hell.value = hell; u.nacht.value = nacht * (1 - truebe); u.dreh.value = 0.1;
    const F = this._f || (this._f = { s: new THREE.Color(), w: new THREE.Color(1, 0.83, 0.60), a: new THREE.Color(1, 0.52, 0.24), n: new THREE.Color(0.5, 0.62, 0.95), h: new THREE.Color(), g: new THREE.Color(), v: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3() });
    u.farbe.value.setRGB(1, 0.97, 0.93).lerp(F.g.setRGB(1.05, 0.8, 0.66), abend * 0.7).lerp(F.g.setRGB(0.5, 0.62, 0.95), nacht);
    F.h.setRGB(0.40, 0.45, 0.52).lerp(F.g.setRGB(0.62, 0.40, 0.27), abend * (1 - truebe * 0.7) * 0.85).lerp(F.g.setRGB(0.36, 0.46, 0.68), nacht).multiplyScalar(ug ? 0.02 : hell * 0.82); u.horizont.value.copy(F.h); S.fog.color.copy(F.h); u.dunst.value = { cloud: 0.1, rain: 0.7, fog: 1 }[wetter] ?? 0;
    S.fog.density = ug ? 0.05 : { clear: 0.0011, cloud: 0.0015, rain: 0.0036, fog: 0.0115 }[wetter] ?? 0.0015; if (this.settings.quality === 'low') S.fog.density = Math.max(S.fog.density, 0.0026);
    // Sonne bzw. Mond
    const mond = el < -0.03, a = (h - 6) / 12 * Math.PI, dir = F.v; if (mond) dir.set(-0.45, 0.8, 0.4); else dir.set(Math.cos(a), Math.max(0.16, Math.sin(a) * 0.62), 0.5); /* tief stehende Herbstsonne: lange Schatten */ dir.normalize(); u.sonne.value.copy(dir); u.sonneK.value = mond ? 0.02 : gl(-0.05, 0.1, el) * (1 - truebe) * 0.8;
    const innen = this.innen += ((w.raum && !ug ? 1 : 0) - this.innen) * Math.min(1, dt * 3);
    w.sun.color.copy(F.w).lerp(F.a, abend * 0.8); if (mond) w.sun.color.copy(F.n);
    w.sun.intensity = ug ? 0 : mond ? 0.75 * (1 - truebe * 0.7) * gl(-0.03, -0.17, el) : 5.4 * gl(-0.03, 0.3, el) * (1 - truebe * 0.82);
    w.hemi.color.copy(F.h).multiplyScalar(1 / Math.max(0.02, F.h.r * 0.3 + F.h.g * 0.6 + F.h.b * 0.1)); w.hemi.groundColor.setRGB(0.36, 0.3, 0.24); w.hemi.intensity = (ug ? 0.05 : 0.09 + 0.58 * hell + nacht * 0.10) * (1 - innen * 0.6); w.amb.intensity = ug ? 0.05 : 0.035 + 0.075 * innen * hell;
    this.umgebung.update(S, ug ? 'unten' : [A.uuid, Math.round(hell * 24), truebe, Math.round(abend * 6)].join(), this.now, LADEN.fertig >= LADEN.offen ? 1 : 0, ug);
    if (S.environment) S.userData.umg = hell;
    // Schattenbereich folgt dem Spieler in ganzen Bildpunkten (kein Flimmern)
    F.x.set(0, 1, 0).cross(dir).normalize(); F.y.copy(dir).cross(F.x); { const ca = this.camera.getWorldDirection(this._cw || (this._cw = new THREE.Vector3())), m = this._sm || (this._sm = new THREE.Vector3()); m.set(px + ca.x * 28, pz, -py + ca.z * 28); richte(w.sun, m, dir, F, 140); m.set(px + ca.x * 8, pz + 1, -py + ca.z * 8); richte(w.sunNah, m, dir, F, NAHBREITE); w.sunNah.visible = w.sun.visible; }
    { // Raeumlicher Dunst: morgens und bei Naesse dicht am Boden, mittags duenn; in Raeumen nur Staub im Licht
      const N = this.nachbild, D = N.dunst.uniforms, frueh = gl(0.75, 0.1, el) * (1 - nacht * 0.4); N.sonne.copy(dir); N.licht = w.sun; N.kontakt = !ug && !w.raum && w.sun.intensity > 0.5; N.nass = ug || w.raum ? -1 : this.nass || 0; /* -1: keine Spiegelung */
      const dicht = ug ? 0 : (0.0011 + frueh * 0.0017 + truebe * 0.0016) * (1 - innen) + innen * 0.010; D.mass.value.set(dicht, pz - 1.5, innen > 0.5 ? 40 : 16 + (1 - frueh) * 26, 1);
      D.sF.value.copy(w.sun.color).multiplyScalar(w.sun.intensity * (innen > 0.5 ? 0.12 : 0.13)); D.hF.value.copy(F.h).multiplyScalar(1.05 * (1 - innen * 0.9)); }
    // Belichtung passt sich an (Auge): nachts und innen heller
    const bel = ug ? 1.6 : 0.82 + nacht * 1.5 + abend * (1 - nacht) * 0.85 + innen * 0.55 * (1 - nacht * 0.5) + truebe * tag * 0.2; this.bel = (this.bel || bel) + (bel - (this.bel || bel)) * Math.min(1, dt * 2.5); this.renderer.toneMappingExposure = this.bel; const e = this.nachbild.end.uniforms; e.bel.value = this.bel * 1.0; { const q = F.p || (F.p = new THREE.Vector3()); q.copy(dir).multiplyScalar(1000).add(this.camera.position).project(this.camera); const vorn = q.z < 1 && Math.abs(q.x) < 1.6 && Math.abs(q.y) < 1.6; e.strahl.value.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5, vorn && !ug && !innen ? (mond ? 0.10 : 0.24) * (1 - truebe) * (1 - Math.max(0, Math.max(Math.abs(q.x), Math.abs(q.y)) - 0.9) / 0.7) * gl(-0.06, 0.05, mond ? 1 : el) : 0); } e.sat.value = 0.92 - truebe * 0.12 - nacht * 0.12;
    FENSTER_INNEN.color.copy(F.h).multiplyScalar(nacht > 0.5 ? 0.6 : 1.5); FENSTER.emissiveIntensity = (1 - gl(0.0, 0.3, el)) * (h > 23.5 || h < 4.5 ? 0.35 : 1.1); w.boden.m.userData.u.uNass.value = this.nass = (this.nass || 0) + ((wetter === 'rain' ? 1 : 0) - (this.nass || 0)) * Math.min(1, dt * 0.25);
    updateRain(this.rain, this.camera, dt, ug || w.raum ? null : wetter === 'rain', this.bodenHoehe || (this.bodenHoehe = (x, y) => this.terrain.height(x, y)), F.h);
    this.klang.tick(dt, el, wetter);
    for (const [o, v] of this.world.dreher) o.rotation.z = this.now * v;
    ZEIT.value = this.now; this.sky.visible = !ug; this.sky.position.copy(this.camera.position); const dunkel = el < 0.22 || ug || truebe >= 1; this.flammen.update(this.now, px, py, dunkel); this.lampen.update(dt, this.now, px, py, dunkel, w.raum); this.teilchen.update(dt, this.renderer.domElement.height, Math.min(1, hell + 0.12));
    if (this.started && !this.paused && (this.rauchT = (this.rauchT || 0) - dt) < 0) { // Rauch an nahen Feuern, Staub unter schnellen Fuessen
      this.rauchT = 0.22; for (const q of w.flammen) if (!q[4] && (q[3] || 1) > 0.8 && Math.abs(q[0] - px) < 40 && Math.abs(q[2] - py) < 40) this.teilchen.rauch(q[0], q[1] + 0.9, -q[2]);
      if (!ug) { for (const [sx, sh, sy, k] of w.schlote) if (Math.abs(sx - px) < 260 && Math.abs(sy - py) < 260 && Math.random() < 0.5) this.teilchen.qualm(sx, sh, -sy, k); let n = 0; for (const z of w.stadt.zellen.values()) if (z.nah && z.nah.visible) for (const h of z.list) if (h.schlot && n < 9 && Math.random() < 0.4 && Math.abs(h.x - px) < 90 && Math.abs(h.y - py) < 90) { this.teilchen.schlot(h.schlot[0], h.schlot[1], -h.schlot[2]); n++; } } /* Rauch aus den Schornsteinen */
      const pl = this.player; if (wetter !== 'rain' && !ug && !w.raum && (pl.v || 0) > 4.5 && pl.z - pl.groundAt(px, py) < 0.05) this.teilchen.staub(px, pl.z, -py, pl.mounted ? 4 : 2, pl.mounted ? 1.7 : 1);
    }
    void hourOf;
  }
}
/** Vor dem Spiel alle Figurennetze bauen und die Shader seltener Teile uebersetzen; die Muster bleiben unsichtbar in der Szene, sonst gaebe three.js die Programme wieder frei */
async function aufwaermen(game) {
  await vorrat(game.D); const g = new THREE.Group(), D = game.D; g.visible = false;
  const muster = ['Fahrender Händler', 'Gardist', 'Der König', 'Bürger', 'Miliz-Schildträger', 'Mönch', 'Zyklop'], gesehen = new Set();
  for (const p of D.profiles) { const art = [p.weapon_id, p.shield_id, p.armor_id].join(); if (gesehen.has(art) && !muster.includes(p.name)) continue; gesehen.add(art); g.add(makePerson({ id: 'muster' + g.children.length, role: p.name, profile: p.id, hp: 1 }, p, { cloth: 0x5a4a3a, accent: 0x6a3a2a }).group); if (g.children.length % 6 === 0) await new Promise((r) => setTimeout(r)); }
  game.world.scene.add(g); game.applySettings(); const r = game.renderer, b = r.getDrawingBufferSize(new THREE.Vector2()), alt = r.getRenderTarget(); if (game.settings.quality !== 'low') { game.nachbild.groesse(b.x, b.y, game.settings.quality); r.setRenderTarget(game.nachbild.rt); } /* die Programme haengen am Ziel */ r.compile(game.world.scene, game.camera); r.setRenderTarget(alt);
}
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
function nearestId(D, x, y) { let b = null, bd = Infinity; for (const l of D.locations) { const d = Math.hypot(l.x_m - x, l.y_m - y); if (d < bd) { bd = d; b = l.id; } } return b; }

// ------------------------------------------------------------ Start
(async () => {
  try {
    if (!THREE) throw new Error('three.js konnte nicht geladen werden (Netzwerk?)');
    const D = await loadData(async (f) => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f + ': ' + r.status); return r.json(); });
    await loadFiguren().catch((e) => console.warn('Figuren nicht geladen, einfache Darstellung:', e.message));
    const game = new Game(D);
    window.__sdv = game; // fuer automatisierte Browser-Tests
    { const z = $('#lade'); const tick = () => { if (game.bereit) { if (z) z.remove(); return; } if (z) { z.hidden = false; z.firstElementChild.style.width = Math.round(100 * LADEN.fertig / Math.max(1, LADEN.offen)) + '%'; } setTimeout(tick, 120); }; tick(); }
    game.world.fertig.then(() => { const w = () => { if (LADEN.fertig >= LADEN.offen) aufwaermen(game).catch((e) => console.warn('Aufwaermen:', e.message)).then(() => { game.bereit = true; }); else setTimeout(w, 100); }; w(); });
    $('#boot').remove();
    game.ui.mainMenu();
    let last = performance.now();
    const crash = (msg) => { try { const log = JSON.parse(localStorage.getItem('sdv17:crashlog') || '[]'); log.push({ t: Date.now(), msg: String(msg).slice(0, 500) }); localStorage.setItem('sdv17:crashlog', JSON.stringify(log.slice(-20))); } catch (e) { /* */ } };
    addEventListener('error', (e) => crash(e.message)); addEventListener('unhandledrejection', (e) => crash(e.reason));
    const loop = (t) => { game.tempo(t - last); const dt = Math.max(0, Math.min(0.05, (t - last) / 1000)); last = Math.max(last, t); try { game.frame(dt); } catch (e) { console.error(e); crash(e.stack || e.message); game.ui.notify('Fehler: ' + e.message); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  } catch (e) {
    console.error(e);
    $('#boot').innerHTML = '<div style="max-width:600px;padding:20px">Start fehlgeschlagen: ' + String(e.message).replace(/</g, '&lt;') + '</div>';
  }
})();
