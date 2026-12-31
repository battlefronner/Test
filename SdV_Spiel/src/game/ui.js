// Oberflaeche (09_WELTJOURNAL_UI): HUD, Dialog, Journal, Karte, Inventar, Handel, Lehrer, Speichern, Einstellungen.
// Reines DOM, keine Spiellogik: alle Aenderungen laufen ueber Kernfunktionen.
import { ETAPPEN, ergebnis, wahlVon, wegGueltig } from '../core/herkunft.js';
import { dayOf, hourOf, removeItem, hinlegen, changeRep } from '../core/world.js';
import { ST, currentStep } from '../core/quests.js';
import { activeSystemic, systemicObjective } from '../core/systemic.js';
import { resolveDowned } from '../core/social.js';
import { takeLoan, damagedGear, repairItem, sendAgent, wearDisguise, hasMount } from '../core/services.js';
import { tradeQuote, trade, describeEvent } from '../core/sim.js';
import { dialogueOptions, chooseDialogue, teachable, learnSpell, trainSkill, trainable, teacherSkill, rest } from '../core/interact.js';
import { ritualRequirements, performRitual, plantsAt, animalsAt, harvest, hunt } from '../core/living.js';
import { advanceTime } from '../core/sim.js';
import { propertiesFor, buyProperty, collectProperty, delegate, upgradeProperty, PROPERTY_TYPES, travelPlan, bounty } from '../core/politics.js';
import { listSlots } from '../core/save.js';
import { joinRequirements, joinFaction, leaveFaction, nextRank, promote, RANK_NAMES, factionSuccesses, stationOf, recipesAt, craftNow } from '../core/career.js';
import { practice, praxisZiel } from '../core/world.js';
import { trainingCost } from '../core/rules.js';
import { ACTIONS, taste } from './keys.js';
import { dingName } from './namen.js';
import { Karte, symbol, figurBild } from './menue.js';
import { geste, makeSpieler } from './gestalt.js';
import { play, tick, disposeFigure } from './figuren.js';
import { sauber, gewuerfelt, HAUT, HAARFARBE, KLEIDUNG, FRISUR, REGLER, NARBE } from '../core/aussehen.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WEATHER = { clear: 'klar', cloud: 'bewölkt', rain: 'Regen', fog: 'Nebel' };
export const money = (c) => { const g = Math.floor(c / 10000), s = Math.floor(c % 10000 / 100), k = c % 100; return (g ? g + ' G ' : '') + (s ? s + ' S ' : '') + k + ' K'; };

export const ESSEN = ['food', 'fruit', 'fish', 'meat'];

const FERTIGKEIT = { onehand: 'Einhand', twohand: 'Zweihand', polearm: 'Stangenwaffe', shield: 'Schild', bow: 'Bogen', crossbow: 'Armbrust', firearm: 'Feuerwaffe', magic: 'Magie', stealth: 'Heimlichkeit', craft: 'Handwerk', trade: 'Handel', command: 'Führung' };
export class UI {
  constructor(game) { this.g = game; this.root = $('#ui'); this.panel = null; this.lastNote = {}; }
  get D() { return this.g.D; } get W() { return this.g.W; }

  notify(text) {
    const now = performance.now();
    if (this.lastNote[text] && now - this.lastNote[text] < 1500) return;
    this.lastNote[text] = now;
    if (text.startsWith('Entdeckt: ')) { const b = $('#ortstitel'); b.innerHTML = '<span>Entdeckt</span>' + esc(text.slice(10)); b.classList.remove('an'); void b.offsetWidth; b.classList.add('an'); return; }
    const d = document.createElement('div'); d.textContent = text; $('#notes').appendChild(d);
    const dauer = Math.min(14, Math.max(5, 2 + text.length * 0.065)); d.style.animationDuration = dauer + 's'; setTimeout(() => d.remove(), dauer * 1000); // lange Texte stehen laenger
    if (this.W && this.g.started) { const M = this.W.player.meldungen || (this.W.player.meldungen = []); M.push([Math.floor(this.W.time), text]); if (M.length > 80) M.splice(0, M.length - 80); }
    while ($('#notes').children.length > 5) $('#notes').firstChild.remove();
  }
  /** Name der Taste fuer eine Aktion, folgt der Umbelegung */
  t(act) { return taste(this.g.settings, act); }
  flashStat(k) { const el = $(k === 'stamina' ? '#st' : k === 'mana' ? '#mp' : '#hp'); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 250); }
  hurt() { const h = $('#hurt'); h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 250); }

  hud() {
    const W = this.W, D = this.D, P = W.player, f = this.g.player.f;
    $('#hp i').style.width = $('#hp u').style.width = (f.hp / f.hpMax * 100) + '%'; $('#hp').classList.toggle('knapp', f.hp < f.hpMax * 0.25);
    this.gegner();
    $('#st i').style.width = (f.stamina / f.staminaMax * 100) + '%';
    $('#mp i').style.width = (f.mana / f.manaMax * 100) + '%';
    const L = D.locationById.get(P.location);
    $('#locname').textContent = L ? L.name : 'Unterwegs';
    const h = hourOf(W.time), m = Math.floor(W.time % 3600 / 60);
    $('#time').textContent = 'Tag ' + dayOf(W.time) + ', ' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ' · ' + (WEATHER[W.weather.state] || W.weather.state);
    // aktuelles Ziel: zuletzt verfolgter oder erster aktiver Hauptauftrag
    const track = this.trackedQuest();
    if (track) { const st = currentStep(D, W, track.id); $('#objective').innerHTML = '<b>' + esc(track.title) + '</b><br>' + esc(st ? st.objective : 'Belohnung abholen') + this.extraObjective(track.id); }
    else $('#objective').innerHTML = '<span class="dim">Kein aktiver Auftrag (' + this.t('KeyJ') + ': Journal)</span>';
    // angeheftete Ziele (max. 2, 09)
    for (const id of P.pins || []) { const q = D.questById.get(id), st = q && currentStep(D, W, id), o = !q && activeSystemic(W).find((x) => x.id === id); if (track && track.id === id) continue; if (st) $('#objective').innerHTML += '<br><b>' + esc(q.title) + '</b><br>' + esc(st.objective); else if (o) $('#objective').innerHTML += '<br><b>' + esc(o.title) + '</b><br>' + esc(systemicObjective(D, W, o)); }
    const so = activeSystemic(W).find((x) => x.id === this.g.tracked); if (so) $('#objective').innerHTML = '<b>' + esc(so.title) + '</b><br>' + esc(systemicObjective(D, W, so));
    if (this.g.settings.colorBlind) { $('#hp').dataset.v = 'Leben ' + Math.round(f.hp); $('#st').dataset.v = 'Ausdauer ' + Math.round(f.stamina); $('#mp').dataset.v = 'Mana ' + Math.round(f.mana); }
    const w = D.weaponById.get(f.weaponId);
    const spell = this.g.player.zauber().length ? D.spellById.get(this.g.player.zauber()[this.g.player.spellIndex % this.g.player.zauber().length]).name : '–';
    $('#info').innerHTML = (this.g.battle ? '<span class="bad">Schlacht: ' + ['att', 'b'].map((s) => Object.values(this.g.battle[s].roster).reduce((x, y) => x + y, 0) + (this.g.battle.local ? this.g.battle.local[s].length : 0)).join(' gegen ') + '</span><br>' : '') + (this.g.player.lock ? 'Ziel: ' + esc(this.g.player.lock.e.role) + ' ' + Math.round(this.g.player.lock.f.hp) + '<br>' : '') + (P.disguise ? 'Verkleidet: ' + esc((D.factionById.get(P.disguise) || {}).name) + '<br>' : '') + (hasMount(W) ? 'Reittier (' + this.t('KeyG') + ')<br>' : '') + esc(w.name) + (f.durability < 60 ? ' <span class="bad">(Zustand ' + Math.round(f.durability) + ' %)</span>' : '') + (w.kind === 'ranged' ? (f.loaded ? ' (geladen)' : ' (leer – ' + this.t('KeyR') + ')') + ' · Munition ' + (P.inventory[w.ammo_id] || 0) : '') +
      '<br>Zauber: ' + esc(spell) + ' · ' + money(P.cash) + ' · Stufe ' + P.level + (P.learnPoints ? ' · ' + P.learnPoints + ' LP' : '') +
      (P.injuries.length ? '<br><span class="bad">Verletzt</span>' : '') + (P.escort ? '<br>Geleit aktiv' : '') + (this.g.player.crouch || (this.g.heimlich && (this.g.detect || 0) > 1) ? '<br>' + ((this.g.detect || 0) >= 100 ? '<span class="bad">Entdeckt</span>' : 'Entdeckung ' + Math.round(this.g.detect || 0) + ' %') : '') + (this.g.siegeInfo ? '<br><span class="bad">Eroberung – ' + this.g.siegeInfo + '</span>' : '') + (P.faction ? '<br>' + esc((this.D.factionById.get(P.faction) || {}).name) + ' · ' + ['', 'Anwärter', 'Mitglied', 'Veteran', 'Offizier', 'Oberhaupt'][P.rank || 0] : '') + (() => { const L = W.locations[P.location]; const b = L ? bounty(W, L.controller) : 0; return b ? '<br><span class="bad">Gesucht: ' + b + ' K Bußgeld</span>' : ''; })();
    { const t = this.g.questTarget(); if (t) { const d = Math.hypot(t.x - f.x, t.y - f.y); $('#objective').innerHTML += '<div class="weit">◆ ' + (d < 1000 ? Math.round(d / 5) * 5 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km') + (t.ort ? ' · ' + esc(t.ort) : '') + '</div>'; } this.marke(t); }
    this.vorrat(); this.gefahr();
    this.compass();
  }
  /** Verbaende, Essen und Wasser mit ihren Tasten */
  vorrat() {
    const I = this.W.player.inventory, n = [I.bandage || 0, ESSEN.reduce((s, k) => s + (I[k] || 0), 0), I.water || 0], z = n.join() + this.t('Digit1') + this.t('Digit2') + this.t('Digit3'); if (this._vor === z) return; this._vor = z;
    $('#vorrat').innerHTML = [['Digit1', 'Verband'], ['Digit2', 'Essen'], ['Digit3', 'Wasser']].map(([k, a], i) => '<span' + (n[i] ? '' : ' class="leer"') + '><kbd>' + esc(this.t(k)) + '</kbd>' + a + ' ' + n[i] + '</span>').join('');
  }
  /** Zielmarke im Bild, sobald das Auftragsziel nah ist */
  marke(t) {
    const el = $('#ziel'), f = this.g.player.f, d = t ? Math.hypot(t.x - f.x, t.y - f.y) : 0; let an = !!t && this.g.settings.marke !== false && d > 3.5 && d < 160;
    if (an) { const v = this._mv || (this._mv = new window.THREE.Vector3()); v.set(t.x, this.g.world.T.height(t.x, t.y) + 2.5, -t.y).project(this.g.camera); an = v.z < 1 && Math.abs(v.x) < 0.96 && Math.abs(v.y) < 0.92; if (an) el.style.transform = 'translate(' + ((v.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px,' + ((0.5 - v.y * 0.5) * innerHeight).toFixed(1) + 'px) translate(-50%,-100%)'; }
    if (el.hidden === an) el.hidden = !an;
  }
  /** Pfeile am Bildrand fuer Gegner ausserhalb des Blickfelds; rot, sobald sie ausholen */
  gefahr() {
    const G = this.g, P = this._pf || (this._pf = [...document.querySelectorAll('#gefahr i')]), f = G.player.f; let n = 0;
    if (G.settings.warnung !== false) for (const a of G.actors.live.values()) { if (n >= P.length) break; if (a.intent !== 'engage' || !a.target || !a.target.isPlayer || a.f.state === 'downed') continue; const dx = a.f.x - f.x, dy = a.f.y - f.y; if (dx * dx + dy * dy > 144) continue; let w = Math.atan2(dx, dy) - G.player.yaw; w = Math.atan2(Math.sin(w), Math.cos(w)); if (Math.abs(w) < 0.75) continue; const p = P[n++], hieb = a.f.state === 'windup' || a.f.state === 'active'; if (p.hidden) p.hidden = false; p.style.transform = 'rotate(' + w.toFixed(2) + 'rad) translateY(-150px)'; p.classList.toggle('hieb', hieb); }
    for (; n < P.length; n++) if (!P[n].hidden) P[n].hidden = true;
  }
  /** Leben des Gegners: anvisiert, sonst wer zuletzt getroffen hat oder getroffen wurde (8 s) */
  gegner() {
    const G = this.g, el = $('#gegner'), l = G.player.lock, z = l || (G.gegner && G.now - G.gegnerZeit < 8 ? G.gegner : null), a = z && z.f.state !== 'downed' && z.f.hp > 0 ? z : null; if (el.hidden !== !a) el.hidden = !a; if (!a) { this._geg = null; return; }
    if (this._geg !== a) { this._geg = a; el.querySelector('b').textContent = a.e.role; }
    const w = Math.max(0, a.f.hp / a.f.hpMax * 100) + '%'; if (this._gegW !== w) { this._gegW = w; el.querySelector('i').style.width = el.querySelector('u').style.width = w; }
  }
  extraObjective(qid) {
    const s = this.W.quests[qid];
    if (qid === 'Q02' && s.step === 1) return '<br><span class="dim">Lazarett ' + Math.min(60, Math.floor(s.data.infirmary || 0)) + '/60 s · Lager ' + (s.data.foodMoved || 0) + '/2' + (s.data.carrying ? ' (trägst Ration)' : '') + ' · Torposten ' + Math.min(60, Math.floor(s.data.watch || 0)) + '/60 s</span>';
    if (qid === 'Q01' && s.step === 3) return '<br><span class="dim">' + (this.W.player.questItems.q01_supply_crate ? 'Lieferung dabei' : 'Lieferung liegt am Westhof') + (this.W.flags.q01_recovery_requested ? (this.W.flags.militia_recovery_arrived ? ' · Bergungstrupp ist da' : ' · Bergungstrupp unterwegs') : '') + '</span>';
    return '';
  }
  trackedQuest() {
    const D = this.D, W = this.W;
    if (this.g.tracked && W.quests[this.g.tracked] && W.quests[this.g.tracked].status === ST.ACTIVE) return D.questById.get(this.g.tracked);
    return D.quests.find((q) => W.quests[q.id].status === ST.ACTIVE && q.category === 'main') || D.quests.find((q) => W.quests[q.id].status === ST.ACTIVE);
  }
  compass() {
    const yaw = this.g.player.yaw, el = $('#compass');
    const marks = [['N', 0], ['O', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]]; for (let i = 0; i < 24; i++) if (i % 6) marks.push([i % 3 ? '·' : ['NO', 'SO', 'SW', 'NW'][(i - 3) / 6], i * Math.PI / 12, false, i % 3 ? 'strich' : 'neben']);
    const tgt = this.g.questTarget();
    if (tgt) marks.push(['◆', Math.atan2(tgt.x - this.g.player.f.x, tgt.y - this.g.player.f.y), true]);
    el.innerHTML = marks.map(([t, a, q, kl]) => {
      let d = a - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > 1.2) return '';
      return '<span' + (kl ? ' class="' + kl + '"' : '') + ' style="left:' + (50 + d / 1.2 * 50) + '%;' + (q ? 'color:var(--accent)' : '') + '">' + t + '</span>';
    }).join('');
  }
  prompt(text, hold) {
    const p = $('#prompt');
    if (!text) { p.hidden = true; $('#holdbar').hidden = true; return; }
    p.hidden = false; if (p.dataset.t !== text) { p.dataset.t = text; const m = /^\[([^\]]+)\] (.*)$/.exec(text); p.innerHTML = m ? '<kbd>' + esc(m[1]) + '</kbd>' + esc(m[2]) : esc(text); }
    $('#holdbar').hidden = !hold; if (hold) $('#holdbar i').style.width = (hold * 100) + '%';
  }

  // ------------------------------------------------------------ Panels
  open(html, onBind) {
    this.close(true);
    const o = document.createElement('div'); o.className = 'overlay';
    o.innerHTML = '<div class="panel">' + html + '</div>';
    this.root.appendChild(o); this.panel = o;
    this.g.setPaused(true);
    o.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) onBind && onBind(b.dataset.a, b); });
    return o;
  }
  close(silent) { document.body.classList.remove('spricht'); if (this.g.dialogWith) this.g.stimme.still(); this.g.dialogWith = null; this._gesagt = null; if (this.panel) { this.panel.remove(); this.panel = null; } this.g.dialogOpen = false; this.g.tactical = false; this.capture = null; if (!silent) this.g.setPaused(false); }

  /** Alle Aktionen als Liste: damit ist auch ohne Tastatur alles erreichbar */
  aktionen(tipp) {
    const L = ACTIONS.filter(([a]) => !/^(KeyW|KeyS|KeyA|KeyD|ShiftLeft|KeyC|KeyE|Space|AltLeft)$/.test(a)); this.kind = 'aktionen';
    this.open('<h2>Aktionen</h2><div class="opts">' + L.map(([a, n]) => '<button data-a="' + a + '">' + esc(n) + '</button>').join('') + '<button data-a="zu">Zurück</button></div>', (a) => { this.close(); if (a !== 'zu') tipp(a); });
  }

  /** Gespraechsfenster am unteren Bildrand; die Kamera zeigt derweil die Person (main.js gespraech) */
  rede(actor, html, onBind) { const o = this.open(html, onBind); o.classList.add('rede'); document.body.classList.add('spricht'); this.g.dialogOpen = true; this.g.dialogWith = actor.e.id; { const t = o.querySelector('.speech'), n = t ? t.textContent.length : 0; if (n && t.textContent !== this._gesagt) { this._gesagt = t.textContent; this.g.redeRest = this.g.stimme.sag(actor, t.textContent) || Math.max(1.5, Math.min(9, n / 15)); } } return o; }

  // Dialog mit NPC (Akteur aus Actors)
  dialogue(actor, intro) {
    const D = this.D, W = this.W, e = actor.e;
    const npc = { role: e.role, faction: e.faction, entityId: e.id };
    const ctx = { location: W.player.location };
    this.g.dialogOpen = true; this.g.dialogWith = e.id;
    const fac = (D.factionById.get(e.faction) || {}).name || '';
    const render = (speech, weiter) => {
      const opts = dialogueOptions(D, W, npc, ctx);
      this.opts = opts;
      this.rede(actor, '<h2>' + esc(e.role) + '</h2><div class="dim">' + esc(fac) + (e.unique ? ' · einzigartige Figur' : '') + '</div>' +
        '<div class="speech">' + esc(speech || D.raw.dialogue_facts.generic_dialogue.greeting) + '</div>' + (weiter ? '<div class="dim">◆ ' + esc(weiter) + '</div>' : '') + '<div class="opts">' +
        opts.map((o, i) => '<button data-a="' + i + '"' + (o.disabled ? ' title="' + esc(o.reason) + '"' : '') + '>' + (i + 1) + '. ' + esc(o.label) + (o.disabled ? ' <span class="dim">– ' + esc(o.reason) + '</span>' : '') + '</button>').join('') + '</div>',
        (a) => pick(Number(a)));
      this.g.dialogOpen = true;
    };
    const pick = (i) => {
      const o = this.opts[i];
      if (!o) return;
      if (o.disabled) { this.notify(o.reason); return; }
      if (o.kind === 'offer' && !this._confirm) { this._confirm = o; this.rede(actor, '<h2>' + esc(D.questById.get(o.quest).title) + '</h2><div class="speech">' + esc(o.text) + '</div><div class="opts"><button data-a="y">Annehmen</button><button data-a="n">Ablehnen</button></div>', (a) => { const c = this._confirm; this._confirm = null; if (a === 'y') { const r = chooseDialogue(D, W, npc, c, ctx); this.g.afterQuestChange(); render(r.text); } else render(); }); this.g.dialogOpen = true; return; }
      if (o.kind === 'sysoffer' && !this._confirm) { this._confirm = o; this.rede(actor, '<h2>' + esc(o.title) + '</h2><div class="speech">„' + esc(o.text) + '“</div><div class="opts"><button data-a="y">Annehmen</button><button data-a="n">Ablehnen</button></div>', (a) => { const c = this._confirm; this._confirm = null; if (a !== 'y') return render(); const r = chooseDialogue(D, W, npc, c, ctx); if (r.spar) { this.close(); this.g.stimme.sag(actor, r.text); return this.g.startSpar(actor, null); } if (r.close) { this.close(); return this.notify(r.text); } render(r.text); }); this.g.dialogOpen = true; return; }
      if (o.kind === 'treat') { this.g.actors.flushAll(); this.g.player.syncToWorld(); }
      const r = chooseDialogue(D, W, npc, o, ctx);
      if (r.reload) { this.g.actors.clear(); this.g.player.loadFromWorld(); }
      this.g.afterQuestChange();
      if (r.meal) { this.g.player.addRegen('food', this.g.player.f.hpMax * 0.1, 50); this.g.player.f.stamina = this.g.player.f.staminaMax; }
      if (r.open === 'loan') return this.loan(actor);
      if (r.open === 'repair') return this.repair(actor);
      if (r.open === 'join') return this.career(actor);
      if (r.open === 'craft') return this.craft(actor);
      if (r.spar) { this.close(); this.g.stimme.sag(actor, r.text); this.g.startSpar(actor, o.quest, { arena: !!r.arena }); return; }
      if (r.open === 'ritual') return this.ritual(actor);
      if (r.open === 'trade') return this.trade(actor);
      if (r.open === 'train') return this.train(actor);
      if (r.open === 'teach') return this.teach(actor);
      if (r.open === 'property') return this.property(actor);
      if (r.close) { this.close(); if (r.text) { this.notify(r.text); this.g.stimme.sag(actor, r.text); } return; }
      render(r.text, r.weiter);
    };
    this.dialogueKey = (n) => { if (this.opts && this.g.dialogOpen) pick(n - 1); };
    render(intro);
  }

  trade(actor) {
    const D = this.D, W = this.W, loc = W.player.location, L = W.locations[loc];
    const items = [...new Set([...Object.keys(L.stocks), ...Object.keys(W.player.inventory)])].filter((k) => D.itemPrice(k) > 0).sort();
    const gesehen = W.player.preise || (W.player.preise = {}), hier = gesehen[loc] = { t: W.time, v: {} }; for (const k of items) hier.v[k] = tradeQuote(D, W, loc, k, 'sell');
    const wo = (k) => { let b = null; for (const [id, p] of Object.entries(gesehen)) if (id !== loc && p.v[k] > hier.v[k] && (!b || p.v[k] > b[1])) b = [id, p.v[k], p.t]; return b ? '<br><span class="dim">Bester gesehener Ankauf: ' + b[1] + ' K, ' + esc((D.locationById.get(b[0]) || {}).name) + ' (Tag ' + dayOf(b[2]) + ')</span>' : ''; };
    const lage = (k) => { const q = tradeQuote(D, W, loc, k, 'buy') / D.itemPrice(k); return q > 1.4 ? ' <span class="bad">teuer</span>' : q < 1 ? ' <span class="good">günstig</span>' : ''; };
    const getragen = (k) => ([W.player.weapon, W.player.armor, W.player.shield].includes(k) ? 1 : 0), frei = (k) => Math.max(0, (W.player.inventory[k] || 0) - getragen(k));
    const viel = (k, side) => (side === 'buy' ? Math.min(L.stocks[k] || 0, Math.floor(W.player.cash / tradeQuote(D, W, loc, k, 'buy'))) : Math.min(frei(k), Math.floor(L.marketCash / tradeQuote(D, W, loc, k, 'sell')))), mein = () => this.handelMein;
    const knopf = (k, side) => { const n = viel(k, side), p = tradeQuote(D, W, loc, k, side); return '<button data-a="' + side + ':' + k + '"' + (n < 1 ? ' disabled' : '') + '>' + (side === 'buy' ? 'Kaufen ' : 'Verkaufen ') + p + ' K</button>' + (n >= 5 ? ' <button data-a="' + side + ':' + k + ':5" title="5 Stück, ' + 5 * p + ' K">×5</button>' : '') + (side === 'sell' && n > 1 ? ' <button data-a="sell:' + k + ':' + n + '" title="' + n + ' Stück, ' + n * p + ' K">alle</button>' : ''); };
    let alt = 0; const draw = (msg) => { const o = this.open('<h2>Handel – ' + esc(D.locationById.get(loc).name) + '</h2><div class="dim">Dein Geld: ' + money(W.player.cash) + ' · Kasse des Händlers: ' + money(L.marketCash) + ' · K = Kupfer, 100 K = 1 S (Silber)</div><div class="tabs" style="margin-top:8px"><button data-a="alle"' + (mein() ? '' : ' class="on"') + '>Alle Waren</button><button data-a="mein"' + (mein() ? ' class="on"' : '') + '>Nur meine Waren</button></div>' +
      (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
      items.filter((k) => !mein() || W.player.inventory[k]).map((k) => '<div class="row"><span class="ware">' + symbol(k) + '<span>' + esc(D.itemName(k)) + ' <span class="dim">(Markt ' + (L.stocks[k] || 0) + ' · du ' + (W.player.inventory[k] || 0) + (getragen(k) ? ', davon 1 angelegt' : '') + ')</span>' + lage(k) + wo(k) + '</span></span><span>' + knopf(k, 'buy') + ' ' + knopf(k, 'sell') + '</span></div>').join('') +
      '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => {
        if (a === 'back') return this.dialogue(actor);
        alt = o.querySelector('.panel').scrollTop; if (a === 'alle' || a === 'mein') { this.handelMein = a === 'mein'; alt = 0; return draw(); }
        const [side, k, m] = a.split(':'), n = Number(m) || 1;
        const r = trade(D, W, loc, k, n, side); if (!r || r.ok !== false) this.g.klang.spiel('muenze', null, 0.7);
        draw(r && r.ok === false ? r.why : (side === 'buy' ? 'Gekauft: ' : 'Verkauft: ') + (n > 1 ? n + ' × ' : '') + D.itemName(k)); const b = [...this.panel.querySelectorAll('[data-a]')].find((x) => x.dataset.a === a && !x.disabled); if (b) b.focus({ preventScroll: true });
      }); o.querySelector('.panel').scrollTop = alt; this.g.dialogOpen = true; };
    draw();
    this.g.dialogOpen = true;
  }
  train(actor) {
    const W = this.W;
    const npc = { role: actor.e.role, faction: actor.e.faction, entityId: actor.e.id }, skills = trainable(this.D, W, npc);
    const names = { onehand: 'Einhand', twohand: 'Zweihand', polearm: 'Stangenwaffe', shield: 'Schild', bow: 'Bogen', crossbow: 'Armbrust', firearm: 'Feuerwaffe', craft: 'Handwerk', trade: 'Handel', stealth: 'Heimlichkeit', command: 'Führung' };
    const draw = (msg) => this.open('<h2>Unterricht</h2><div class="dim">Lernpunkte ' + W.player.learnPoints + ' · ' + money(W.player.cash) + '</div>' + (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
      skills.map((k) => '<div class="row"><span>' + names[k] + ' ' + W.player.skills[k] + '</span><button data-a="' + k + '">+5 (1 LP, ' + trainingCost(W.player.skills[k]) + ' K, 2 h)</button></div>').join('') +
      '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => a === 'back' ? this.dialogue(actor) : draw(this.trainFor(a, teacherSkill(this.D, npc))));
    draw(); this.g.dialogOpen = true;
  }
  // Training kostet Spielzeit: Figuren vorher sichern, danach neu aufbauen (wie Heilerbehandlung)
  trainFor(skill, teacher) {
    this.g.actors.flushAll(); this.g.player.syncToWorld();
    const t = trainSkill(this.D, this.W, skill, this.W.player.location, teacher);
    this.g.actors.clear(); this.g.player.loadFromWorld();
    return t;
  }
  teach(actor) {
    const D = this.D, W = this.W, npc = { role: actor.e.role, faction: actor.e.faction, location: W.player.location };
    const draw = (msg) => {
      const list = teachable(D, W, npc);
      this.open('<h2>Unterricht – Magie</h2><div class="dim">Lernpunkte ' + W.player.learnPoints + ' · ' + money(W.player.cash) + ' · Magie ' + W.player.skills.magic + '</div>' + (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
        '<div class="row"><span>Magie-Fertigkeit ' + W.player.skills.magic + '</span><button data-a="+magic">+5 (1 LP, ' + trainingCost(W.player.skills.magic) + ' K, 2 h)</button></div>' +
        (list.length ? list.map((s) => '<div class="row"><span>' + esc(s.name) + '</span>' + (s.known ? '<span class="good">bekannt</span>' : s.why ? '<span class="dim">' + esc(s.why) + '</span>' : '<button data-a="' + s.id + '">Lernen (' + s.cost + ' LP, ' + s.copper + ' K)</button>') + '</div>').join('') : '<div class="dim">Diese Person lehrt keine Zauber.</div>') +
        '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => {
          if (a === 'back') return this.dialogue(actor);
          if (a === '+magic') return draw(this.trainFor('magic', teacherSkill(D, npc)));
          const r = learnSpell(D, W, npc, a);
          if (r.ok) this.g.player.f.knownSpells.add(a); // sofort wirkbar, nicht erst nach dem Laden
          draw(r.text);
        });
    };
    draw(); this.g.dialogOpen = true;
  }

  property(actor) {
    const D = this.D, W = this.W, loc = W.player.location;
    const draw = (msg) => {
      const list = propertiesFor(D, W, loc);
      const own = Object.values(W.properties).filter((p) => p.owner === 'player');
      this.open('<h2>Immobilien – ' + esc(D.locationById.get(loc).name) + '</h2><div class="dim">Eigentum ist unabhängig davon, wer den Ort kontrolliert. ' + money(W.player.cash) + '</div>' + (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
        list.map((p) => '<div class="row"><span>' + esc(p.name) + ' <span class="dim">' + money(p.price) + (p.income ? ' · Ertrag bis ' + p.income + ' K/Tag' : '') + (p.output ? ' · fertigt Teile aus Eisen und Kohle (mit Verwalter)' : '') + '</span></span>' +
          (p.owner === 'player' ? '<span class="good">dein Eigentum</span>' : p.owner ? '<span class="dim">vergeben</span>' : '<button data-a="buy:' + p.id + '"' + (W.player.cash < p.price ? ' disabled' : '') + '>Kaufen</button>') + '</div>').join('') +
        (own.length ? '<h3>Dein Besitz</h3>' + own.map((p) => '<div class="row"><span>' + esc(PROPERTY_TYPES[p.kind].name) + ' · ' + esc(D.locationById.get(p.loc).name) + ' <span class="dim">Ausbau ' + p.level + '/2 · ' + (p.paused ? 'pausiert (kein Zugang) · ' : p.idle ? 'ruht (Rohstoffe, Verwalter oder Geld fehlen) · ' : '') + 'Kasse ' + p.cash + ' K' + (Object.keys(p.stock).length ? ' · Lager ' + Object.entries(p.stock).map(([k, n]) => D.itemName(k) + ' ' + n).join(', ') : '') + (p.worker ? ' · Verwalter: ' + esc((W.entities[p.worker] || {}).role) + ' (' + p.wage + ' K/Tag)' : '') + '</span></span><span>' +
          (p.loc === loc ? '<button data-a="collect:' + p.id + '">Einnehmen</button> ' + (!p.worker ? '<button data-a="hire:' + p.id + '">' + esc(actor.e.role) + ' als Verwalter (12 K/Tag)</button> ' : '') + (p.level < 2 ? '<button data-a="up:' + p.id + '">Ausbauen (' + PROPERTY_TYPES[p.kind].price / 2 + ' K)</button> ' : '') + (p.kind === 'dwelling' ? '<button data-a="rent:' + p.id + '">' + (p.rented ? 'Selbst nutzen' : 'Vermieten (15 K/Tag)') + '</button> ' : '') + (p.kind === 'dwelling' && !p.rented ? '<button data-a="rest:' + p.id + '">Ausruhen (8 h)</button>' : '') : '') + '</span></div>').join('') : '') +
        '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => {
          if (a === 'back') return this.dialogue(actor);
          const c = a.split(':')[0], id = a.slice(c.length + 1);
          if (c === 'buy') { const r = buyProperty(D, W, id); return draw(r.ok ? 'Gekauft. Der Titel ist eingetragen.' : r.why); }
          if (c === 'collect') return draw('Eingenommen: ' + collectProperty(D, W, id) + ' Kupfer (und Lagerbestand ins Inventar).');
          if (c === 'up') { const r = upgradeProperty(D, W, id); return draw(r.ok ? 'Ausgebaut auf Stufe ' + r.level + '.' : r.why); }
          if (c === 'rent') { W.properties[id].rented = !W.properties[id].rented; return draw(); }
          if (c === 'hire') { const r = delegate(D, W, id, actor.e.id, 12); return draw(r.ok ? 'Vertrag geschlossen.' : r.why); }
          if (c === 'rest') { this.g.actors.flushAll(); this.g.player.syncToWorld(); const t = rest(D, W, 8, { location: loc }); this.g.actors.clear(); this.g.player.loadFromWorld(); this.close(); this.notify(t); }
        });
      this.g.dialogOpen = true;
    };
    draw();
  }

  career(actor) {
    const D = this.D, W = this.W, fid = actor.e.faction, F = D.factionById.get(fid);
    const draw = (msg) => {
      const member = W.player.faction === fid;
      const req = member ? (nextRank(D, W) || { req: [], name: null }) : { req: joinRequirements(D, W, fid) };
      this.open('<h2>' + esc(F.name) + '</h2><div class="dim">' + esc(F.goal || '') + '</div>' + (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
        '<div class="row"><span>Dein Stand</span><span>' + (member ? RANK_NAMES[W.player.rank] : 'kein Mitglied') + ' · Ruf ' + (W.player.rep[fid] || 0) + ' · Erfolge ' + factionSuccesses(D, W, fid) + '</span></div>' +
        (member && req.name ? '<h3>Nächster Rang: ' + req.name + '</h3>' : member ? '<div class="dim">Höchster erreichbarer Rang. Oberhaupt wird man nur durch ein politisches Nachfolgeereignis.</div>' : '<h3>Aufnahme</h3>') +
        req.req.map((r) => '<div class="row"><span>' + esc(r.text) + '</span><span class="' + (r.ok ? 'good' : 'bad') + '">' + (r.ok ? 'erfüllt' : 'fehlt') + '</span></div>').join('') +
        '<div class="opts">' + (member ? (req.name ? '<button data-a="promote"' + (req.req.every((r) => r.ok) ? '' : ' disabled') + '>Beförderung erbitten</button>' : '') + '<button data-a="leave">Austreten (Ruf −10)</button>' : '<button data-a="join"' + (req.req.every((r) => r.ok) ? '' : ' disabled') + '>Beitreten</button>') + '<button data-a="back">Zurück</button></div>', (a) => {
          if (a === 'back') return this.dialogue(actor);
          if (a === 'join') { const r = joinFaction(D, W, fid); return draw(r.ok ? 'Du gehörst nun dazu. Verträge mit anderen bleiben erlaubt.' : r.why); }
          if (a === 'promote') { const r = promote(D, W); return draw(r.ok ? 'Befördert: ' + RANK_NAMES[r.rank] : r.why); }
          if (a === 'leave') { leaveFaction(D, W); return draw('Du hast die Fraktion verlassen.'); }
        });
      this.g.dialogOpen = true;
    };
    draw();
  }
  craft(actor) {
    const D = this.D, W = this.W, st = stationOf(actor.e.role), loc = W.player.location;
    const draw = (msg) => {
      this.open('<h2>Werkstatt</h2><div class="dim">Handwerk ' + W.player.skills.craft + ' · Die Arbeit kostet Zeit; Material wird beim Beginn verbraucht.</div>' + (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
        recipesAt(D, st).map((r) => { const have = Object.entries(r.inputs).every(([k, n]) => (W.player.inventory[k] || 0) >= n), sk = W.player.skills.craft >= r.skill;
          return '<div class="row"><span>' + esc(D.itemName(r.output)) + ' ×' + r.quantity + ' <span class="dim">' + Object.entries(r.inputs).map(([k, n]) => D.itemName(k) + ' ' + (W.player.inventory[k] || 0) + '/' + n).join(', ') + ' · Handwerk ' + r.skill + ' · ' + Math.round(r.seconds * 12 / 60) + ' Min.</span></span><button data-a="' + r.id + '"' + (have && sk ? '' : ' disabled') + '>Herstellen</button></div>'; }).join('') +
        '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => {
          if (a === 'back') return this.dialogue(actor);
          const r = craftNow(D, W, a, st, loc);
          if (r.ok) practice(W, 'craft', 'recipe:' + a);
          draw(r.ok ? 'Hergestellt: ' + D.itemName(r.output) + ' ×' + r.quantity : r.why);
        });
      this.g.dialogOpen = true;
    };
    draw();
  }
  ritual(actor) {
    const D = this.D, W = this.W;
    const draw = (msg, confirm) => {
      const req = ritualRequirements(D, W);
      this.open('<h2>Das Blutbecken</h2><div class="speech">„Was hier geschieht, geschieht einmal. Wer hinabsteigt, kommt als etwas anderes zurück.“</div>' + (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
        req.map((r) => '<div class="row"><span>' + esc(r.text) + '</span><span class="' + (r.ok ? 'good' : 'bad') + '">' + (r.ok ? 'erfüllt' : 'fehlt') + '</span></div>').join('') +
        '<div class="dim" style="margin-top:8px">Folgen: Sonderform (Leben 320, Ausdauer 200, Mana 40, Schaden ×1,35, Rüstung 45), Vertrauen außerhalb der Nachtschatten −25. Nicht umkehrbar, einmal pro Kampagne.</div><div class="opts">' +
        (confirm ? '<button data-a="yes">Ja. Ich steige hinab.</button>' : '<button data-a="try"' + (req.every((r) => r.ok) ? '' : ' disabled') + '>Ritual beginnen</button>') + '<button data-a="back">Zurück</button></div>', (a) => {
          if (a === 'back') return this.dialogue(actor);
          if (a === 'try') return draw('Bist du sicher? Es gibt kein Zurück.', true);
          if (a === 'yes') { const r = performRitual(D, W, { confirm: true }); if (r.ok) { this.g.player.loadFromWorld(); this.close(); this.notify('Die Verwandlung ist vollzogen.'); } else draw((r.missing || []).join(', ')); }
        });
      this.g.dialogOpen = true;
    };
    draw();
  }

  gather() {
    const D = this.D, W = this.W, loc = W.player.location;
    if (!loc) return this.notify('Hier gibt es nichts zu sammeln.');
    const draw = (msg) => {
      const pl = plantsAt(D, W, loc), an = animalsAt(D, W, loc);
      this.open('<h2>Sammeln und Jagen – ' + esc(D.locationById.get(loc).name) + '</h2><div class="dim">Jede Tätigkeit dauert 30 Spielminuten. Nur Arten, die hier vorkommen.</div>' + (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
        (pl.length ? '<h3>Pflanzen</h3>' + pl.map((p) => '<div class="row"><span>' + esc(p.name) + ' <span class="dim">→ ' + esc(D.itemName(p.resource)) + ' ×' + p.harvest_qty + (p.ready ? '' : ' · wächst nach') + '</span></span><button data-a="h:' + p.id + '"' + (p.ready ? '' : ' disabled') + '>Ernten</button></div>').join('') : '') +
        (an.length ? '<h3>Tiere</h3>' + an.map((a) => '<div class="row"><span>' + esc(a.name) + ' <span class="dim">' + a.count + ' im Gebiet · ' + (a.behavior === 'territorial' ? 'verteidigt sein Revier' : 'flieht') + '</span></span><button data-a="j:' + a.id + '"' + (a.count > 0 ? '' : ' disabled') + '>Jagen</button></div>').join('') : '') +
        (!pl.length && !an.length ? '<div class="dim">Hier wächst und lebt nichts Verwertbares.</div>' : '') + '<div class="opts"><button data-a="x">Schließen (' + this.t('KeyH') + ')</button></div>', (a) => {
          if (a === 'x') return this.close();
          const [c, id] = a.split(':');
          advanceTime(D, W, 1800, { playerLocation: loc });
          let r = c === 'h' ? harvest(D, W, loc, id) : hunt(D, W, loc, id);
          if (r.ok && c === 'j') { const an2 = D.raw.ecology.animals.find((x) => x.id === id); if (an2.behavior === 'territorial' && Math.random() < 0.3) { this.g.player.f.hp = Math.max(1, this.g.player.f.hp - 8); r = { ok: true, item: r.item, hurt: true }; } }
          draw(r.ok ? (r.item ? 'Erhalten: ' + D.itemName(r.item) : 'Nichts Verwertbares') + (r.qty ? ' ×' + r.qty : '') + (r.hurt ? ' (das Tier hat sich gewehrt: −8 Leben)' : '') : r.why);
        });
      this.kind = 'gather'; if (msg) geste(this.g.player.h, 'saeen', 2);
    };
    draw();
  }

  tacticalPanel() {
    const D = this.D, W = this.W, P = W.player;
    const list = (P.retinue || []).map((id) => W.entities[id]).filter((e) => e && e.alive);
    const ord = { follow: 'Folgen', hold: 'Halten', attack: 'Angreifen (sichtbare Feinde)', retreat: 'Rückzug zu mir' };
    const pend = (W.units && W.units['retinue'] && W.units['retinue'].pending) || [];
    this.open('<h2>Taktik (pausiert)</h2><div class="dim">Befehle wirken nach Fortsetzen mit 1–3 s Verzögerung, über 150 m per Bote.</div>' +
      (list.length ? list.map((e) => '<div class="row"><span>' + esc(e.role) + ' <span class="dim">' + Math.round(e.hp) + ' Leben · Treue ' + e.loyalty + '</span></span><button data-a="spy:' + e.id + '">Auskundschaften</button></div>').join('') + '<div class="row"><span>Aktueller Befehl: ' + ord[P.retinueOrder || 'follow'] + (pend.length ? ' · ausstehend: ' + pend.map((p) => ord[p.type] || p.type).join(', ') : '') + '</span></div>' +
        '<div class="opts">' + Object.entries(ord).map(([k, v]) => '<button data-a="' + k + '">' + v + '</button>').join('') + '</div>' : '<div class="dim">Du hast kein Gefolge. Kämpfer lassen sich bei ausreichendem Ruf im Gespräch anwerben.</div>') +
      '<div class="opts"><button data-a="x">Fortsetzen (' + this.t('Tab') + ')</button></div>', (a) => { if (a === 'x') return this.close(); if (a.startsWith('spy:')) return this.spy(a.slice(4)); this.g.orderRetinue(a); this.tacticalPanel(); });
    this.kind = 'tactical';
  }

  // Journal (09): Aufgaben, Personen, Fraktionen, Orte, Ereignisse, Geruechte, Rezepte, Charakter. Suche und zwei Pins.
  journal(tab = 'quests') {
    const D = this.D, W = this.W, P = W.player, filter = this.jf || '';
    const tabs = [['quests', 'Aufgaben'], ['people', 'Personen'], ['rep', 'Fraktionen'], ['places', 'Orte'], ['world', 'Ereignisse'], ['rumor', 'Gerüchte'], ['recipes', 'Rezepte'], ['char', 'Charakter'], ['log', 'Meldungen']];
    const row = (l, r = '') => '<div class="row jrow"><span>' + l + '</span><span>' + r + '</span></div>', dim = (t) => '<br><span class="dim">' + t + '</span>';
    const when = (t) => 'Tag ' + dayOf(t) + ' ' + hourOf(t) + ':00', none = (t) => '<div class="dim">' + t + '</div>';
    const fact = (e) => row((e.confidence < 0.6 ? '<span class="dim">ungeprüft: </span>' : '') + esc(e.text) + dim('Quelle: ' + esc(e.source) + ' · ' + when(e.learned) + (e.lastSeen > e.learned ? ' · zuletzt ' + when(e.lastSeen) : '') + ' · Zuverlässigkeit ' + Math.round(e.confidence * 100) + ' %'));
    const know = Object.entries(W.knowledge).sort((a, b) => b[1].learned - a[1].learned);
    let body = '';
    if (tab === 'quests') {
      const pin = (id) => ((P.pins || []).includes(id) ? '<button data-a="pin:' + id + '">Lösen</button>' : '<button data-a="pin:' + id + '">Anheften</button>') + ' <button data-a="track:' + id + '">' + (this.g.tracked === id ? 'verfolgt' : 'Verfolgen') + '</button>';
      const lohn = (q) => { const r = q.rewards; return r ? dim('Lohn: ' + this.lohn(r)) : ''; };
      const group = (st, title) => { const qs = D.quests.filter((q) => W.quests[q.id].status === st); return !qs.length ? '' : '<h3>' + title + ' (' + qs.length + ')</h3>' + qs.map((q) => {
        const s = currentStep(D, W, q.id); return row(esc(q.title) + ' <span class="dim">' + (q.category === 'main' ? 'Haupt' : q.category === 'endgame' ? 'Endspiel' : 'Fraktion') + '</span>' + (s ? dim(esc(s.objective)) + (s.journal ? dim('„' + esc(s.journal) + '“') : '') + lohn(q) : st === ST.OFFERED || st === ST.READY ? dim(esc(q.giver_role) + ' · ' + esc((D.locationById.get(q.offer_location) || {}).name)) + lohn(q) : ''), st === ST.ACTIVE ? pin(q.id) : ''); }).join(''); };
      const sys = activeSystemic(W);
      const ob = P.obligation;
      body = (ob ? row(esc(ob.label) + dim('Noch ' + (ob.rest ?? 2) + ' · Frist ' + when(ob.due))) : '') + group(ST.ACTIVE, 'Aktiv') + group(ST.READY, 'Abzugeben') + (sys.length ? '<h3>Laufende Arbeiten (' + sys.length + '/12)</h3>' + sys.map((o) => row(esc(o.title) + ' <span class="dim">' + o.copper + ' K, ' + o.xp + ' Erfahrung</span>' + dim(esc(systemicObjective(D, W, o)) + ' · Frist ' + when(o.due)), pin(o.id))).join('') : '') + group(ST.OFFERED, 'Angeboten') + group(ST.DONE, 'Abgeschlossen');
    } else if (tab === 'log') {
      body = (P.meldungen || []).slice().reverse().map(([t, x]) => row(esc(x), '<span class="dim">Tag ' + dayOf(t) + ' ' + String(hourOf(t)).padStart(2, '0') + ':' + String(Math.floor(t % 3600 / 60)).padStart(2, '0') + '</span>')).join('') || none('Noch keine Meldungen.');
    } else if (tab === 'people') {
      const ps = Object.values(W.entities).filter((e) => e.met || e.retainer || e.rival);
      body = ps.map((e) => row(esc(e.role) + (e.rival ? ' <span class="bad">Rivale</span>' : e.retainer ? ' <span class="good">Gefolge</span>' : '') + dim(esc((D.factionById.get(e.faction) || {}).name || 'ohne Fraktion') + ' · zuletzt bekannt: ' + esc((D.locationById.get(e.location) || {}).name || '?') + dim(e.history.slice(-3).map((h) => esc(h.what || h.type || '')).filter(Boolean).join(' · '))), 'Beziehung ' + (e.rel || 0))).join('') || none('Noch keine prägenden Begegnungen.');
    } else if (tab === 'rep') {
      body = D.factions.map((f) => { const r = P.rep[f.id] || 0; return row(esc(f.name) + (P.faction === f.id ? ' <span class="good">Mitglied</span>' : ''), '<span class="' + (r > 10 ? 'good' : r < -10 ? 'bad' : 'dim') + '">Ruf ' + r + (r <= -50 ? ' (feindlich)' : '') + '</span>'); }).join('');
    } else if (tab === 'places') {
      body = D.locations.filter((l) => W.knownLocations[l.id]).map((l) => { const k = know.filter(([, e]) => e.location === l.id).slice(0, 2); return row(esc(l.name) + (k.length ? dim(k.map(([, e]) => esc(e.text)).join(' · ')) : '')); }).join('');
    } else if (tab === 'world' || tab === 'rumor') {
      const k = know.filter(([, e]) => (tab === 'rumor') === (e.confidence < 0.6)).slice(0, 80);
      body = (tab === 'world' ? none('Nur was du selbst gesehen oder erfahren hast.') + row('Plage', W.flags.active_plague || !W.knowledge.plague_ended ? '<span class="bad">aktiv</span>' : '<span class="good">beendet</span>') : '') + (k.map(([, e]) => fact(e)).join('') || none('Nichts bekannt.'));
    } else if (tab === 'recipes') {
      body = D.raw.items.recipes.filter((r) => r.skill <= P.skills.craft + 10).sort((a, b) => a.skill - b.skill).map((r) => row(esc(D.itemName(r.output)) + ' ×' + r.quantity + dim(Object.entries(r.inputs).map(([k, n]) => esc(D.itemName(k)) + ' ' + n).join(', ') + ' · ' + { smith: 'Schmiede', healer: 'Heilstube', machine: 'Maschinenwerkstatt' }[r.station]), 'Handwerk ' + r.skill)).join('');
    } else {
      const N = FERTIGKEIT, hk = wegGueltig(P.herkunft) ? ergebnis(P.herkunft).wahlen : null;
      body = '<h3>' + esc(P.name) + '</h3>' + (hk ? dim(hk.map((w, i) => esc(ETAPPEN[i].name) + ': ' + esc(w.name)).join(' · ')) + dim(esc(hk[5].name) + ' – ' + esc(hk[5].text)) : '') + row('Stufe ' + P.level + ' · Erfahrung ' + P.xp + '/' + (150 + 50 * (P.level - 1)), 'Lernpunkte ' + P.learnPoints) + Object.entries(P.skills).map(([k, v]) => row(N[k] || k, v + ' <span class="dim">(' + (P.practice[k] || 0) + '/' + praxisZiel(P, k) + ' Praxis)</span>')).join('') +
        '<h3>Zauber</h3>' + (P.spells.map((s) => esc(D.spellById.get(s).name)).join(', ') || none('keine')) + '<h3>Verletzungen</h3>' + (P.injuries.map((i) => (i.kind === 'heavy' ? 'schwer (Ausdauer und Tempo −20 %)' : 'leicht (Sprint und Haltung −10 %)') + ' bis ' + when(i.until)).join('<br>') || none('keine'));
    }
    this.open('<h2>Journal</h2><div class="tabs">' + tabs.map(([k, n]) => '<button data-a="tab:' + k + '" class="' + (k === tab ? 'on' : '') + '">' + n + '</button>').join('') + '<button data-a="close">Schließen (' + this.t('KeyJ') + ')</button></div><input id="jsearch" type="search" placeholder="Suchen" aria-label="Journal durchsuchen" value="' + esc(filter) + '">' + body,
      (a) => { if (a === 'close') return this.close(); const c = a.split(':')[0], v = a.slice(c.length + 1); if (c === 'tab') this.journal(v); if (c === 'track') { this.g.tracked = v; this.journal('quests'); }
        if (c === 'pin') { const p = P.pins || []; P.pins = p.includes(v) ? p.filter((x) => x !== v) : [...p, v].slice(-D.sim.journal.max_pinned_objectives); this.journal('quests'); } });
    this.kind = 'journal';
    (this.panel.matches('.panel') ? this.panel : this.panel.querySelector('.panel')).style.width = 'min(980px, calc(100vw - 32px))'; // alle Reiter in einer Zeile
    const inp = this.panel.querySelector('#jsearch'), go = () => { this.jf = inp.value; const t = inp.value.toLowerCase(); this.panel.querySelectorAll('.jrow').forEach((r) => { r.hidden = !!t && !r.textContent.toLowerCase().includes(t); }); };
    inp.addEventListener('input', go); go();
  }

  /** Lohn eines Auftrags in Worten */
  lohn(r) { return [r.xp && r.xp + ' Erfahrung', r.copper && money(r.copper), ...Object.entries(r.items || {}).map(([k, n]) => (n > 1 ? n + ' × ' : '') + esc(this.D.itemName(k)))].filter(Boolean).join(', '); }
  downed(actor) {
    const D = this.D, W = this.W, e = actor.e, ctrl = (W.locations[W.player.location] || {}).controller, ok = ctrl && ctrl !== 19 && (W.player.rep[ctrl] || 0) > -20;
    this.open('<h2>' + esc(e.role) + '</h2><div class="speech">Am Boden, außer Gefecht. Was tust du?</div><div class="opts"><button data-a="spare">Verschonen</button><button data-a="rob">Ausrauben</button><button data-a="arrest"' + (ok ? '' : ' disabled') + '>Den Wachen übergeben' + (ok ? '' : ' (hier nicht möglich)') + '</button><button data-a="cloth">Kleidung nehmen (Verkleidung)</button><button data-a="kill">Töten</button><button data-a="x">Liegen lassen</button></div>', (a) => {
      this.close(); if (a === 'x') return;
      if (a === 'kill') return this.g.execute(actor);
      if (a === 'cloth') { W.player.outfits = W.player.outfits || {}; W.player.outfits[e.faction] = (W.player.outfits[e.faction] || 0) + 1; this.notify('Kleidung genommen: ' + ((D.factionById.get(e.faction) || {}).name || 'ohne Zeichen')); a = 'rob'; }
      const wasHostile = e.hostile, r = resolveDowned(D, W, e.id, a);
      if (a === 'arrest' && wasHostile) { changeRep(W, ctrl, 3); W.player.cash += 10; r.text += ' (Ruf +3, 10 Kupfer)'; }
      if (e.status === 'captured') this.g.actors.despawn(actor); else { actor.f.hp = e.hp; actor.f.state = 'idle'; actor.f.t = 0; actor.f.weaponId = e.weapon || 'fists'; actor.lastHitByPlayer = false; actor.target = null; actor.intent = 'routine'; }
      if (e.battle) { e.status = 'downed'; e.hold = 1; } // aus der Schlacht ausgeschieden, wird als Verwundeter verbucht
      this.notify(r.text);
    });
    this.kind = 'downed';
  }
  loan(actor) {
    this.open('<h2>Kredit der Konklave</h2><div class="speech">„Ein Prozent am Tag. Zehn Tage. Danach mahnen wir einmal.“</div><div class="opts">' + [500, 1000, 3000, 10000].map((n) => '<button data-a="' + n + '">' + money(n) + ' aufnehmen</button>').join('') + '<button data-a="back">Zurück</button></div>', (a) => { if (a === 'back') return this.dialogue(actor); const r = takeLoan(this.D, this.W, Number(a)); this.dialogue(actor, r.ok ? '„Unterschrieben. Wir vergessen keine Fristen.“' : r.why); });
    this.g.dialogOpen = true;
  }
  repair(actor) {
    const D = this.D, W = this.W;
    const draw = (m) => { this.g.player.syncToWorld(); this.open('<h2>Reparatur</h2>' + (m ? '<div class="speech">' + esc(m) + '</div>' : '') + (damagedGear(D, W).map((g) => '<div class="row"><span>' + esc(D.itemName(g.id)) + ' <span class="dim">Zustand ' + g.dur + ' %</span></span><button data-a="' + g.id + '"' + (W.player.cash < g.cost ? ' disabled' : '') + '>Reparieren (' + g.cost + ' K)</button></div>').join('') || '<div class="dim">Alles in Ordnung.</div>') + '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => { if (a === 'back') return this.dialogue(actor); const r = repairItem(D, W, a); if (r.ok && this.g.player.f.weaponId === a) this.g.player.f.durability = 100; draw(r.ok ? 'Repariert.' : r.why); }); this.g.dialogOpen = true; };
    draw();
  }
  spy(id) {
    const D = this.D, W = this.W, e = W.entities[id];
    this.open('<h2>Auskundschaften</h2><div class="dim">' + esc(e.role) + ' beobachtet einen bekannten Ort und berichtet nach 6 bis 24 Stunden. Bei Entdeckung droht Gefangenschaft.</div>' + D.locations.filter((l) => W.knownLocations[l.id] && l.id !== W.player.location && !['interior', 'entrance', 'road'].includes(l.type)).map((l) => '<div class="row"><span>' + esc(l.name) + '</span><button data-a="' + l.id + '">Losschicken</button></div>').join('') + '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => {
      if (a === 'back') return this.tacticalPanel(); const r = sendAgent(D, W, id, a); if (r.ok) { const x = this.g.actors.live.get(id); if (x) this.g.actors.despawn(x); } this.close(); this.notify(r.ok ? e.role + ' bricht auf. Rückkehr in etwa ' + r.hours + ' Stunden.' : r.why); });
    this.kind = 'tactical';
  }

  map() {
    const D = this.D, W = this.W, P = W.player, G = this.g, f = G.player.f, t = G.questTarget(), here = P.location || null;
    const trips = D.locations.filter((l) => W.knownLocations[l.id] && l.id !== here && l.type !== 'interior' && l.id !== 'schinder').map((l) => ({ l, plan: here ? travelPlan(D, W, here, l.id) : { ok: false, why: 'Erst einen Ort erreichen' } }))
      .sort((a, b) => (a.plan.hours || 99) - (b.plan.hours || 99));
    const herr = (l) => { const c = (P.herrscher || {})[l.id] ?? l.initial_controller, F = c && D.factionById.get(c); return F ? ' <span class="' + ((P.rep[c] || 0) <= -50 ? 'bad' : 'dim') + '">' + esc(F.name) + ((P.rep[c] || 0) <= -50 ? ' – feindlich' : '') + ' ·</span>' : ''; }; // zuletzt gesehener Herrscher, sonst der allgemein bekannte
    const o = this.open('<h2>Karte</h2><div class="dim">Entdeckte Orte ' + Object.keys(W.knownLocations).length + ' von ' + D.locations.length + ' · Ziehen verschiebt, Mausrad vergrößert</div><canvas id="karte" aria-label="Karte der entdeckten Gebiete"></canvas>' +
      '<div class="tabs"><button data-a="zm:1.4">Vergrößern</button><button data-a="zm:0.71">Verkleinern</button><button data-a="ich">▲ Zu mir</button>' + (t ? '<button data-a="ziel">◆ Zum Auftragsziel</button>' : '') + '</div>' +
      '<h3>Reisen</h3><div class="dim">Zu Fuß über bekannte Wege. Die Zeit läuft weiter; auf unsicheren Wegen droht ein Überfall.</div>' +
      trips.map(({ l, plan }) => '<div class="row" data-ort="' + l.id + '"><span>' + esc(l.name) + herr(l) + ' <span class="dim">' + (plan.ok ? (plan.hours < 0.95 ? Math.max(1, Math.round(plan.hours * 60)) + ' Min.' : plan.hours.toFixed(1).replace('.', ',') + ' Std.') + ' · Überfallrisiko ' + Math.round(plan.risk * 100) + ' %' : esc(plan.why)) + '</span></span><button data-a="go:' + l.id + '"' + (plan.ok ? '' : ' disabled') + '>Reisen</button></div>').join('') +
      '<div class="opts"><button data-a="close">Schließen (' + this.t('KeyM') + ')</button></div>', (a) => {
        if (a.startsWith('go:')) return this.g.fastTravel(a.slice(3)); if (a.startsWith('zm:')) return K.zoom(Number(a.slice(3))); if (a === 'ich') return K.mitte(); if (a === 'ziel') return K.mitte(t.x, t.y); this.close(); });
    o.querySelector('.panel').classList.add('breit');
    const ich = { x: f.x, y: f.y, yaw: G.player.yaw }, K = this.karte = new Karte(o.querySelector('#karte'), { D, W, world: G.world, ich, ziel: t }, { x: ich.x, y: ich.y, s: this.karte ? this.karte.v.s : 0.3 });
    K.gewaehlt = (l) => { for (const r of o.querySelectorAll('[data-ort]')) { const an = !!l && r.dataset.ort === l.id; r.classList.toggle('an', an); if (an) r.scrollIntoView({ block: 'nearest' }); } };
    this.kind = 'map';
  }

  inventory() {
    const D = this.D, W = this.W, P = W.player, w0 = D.weaponById.get(P.weapon), a0 = D.armorById.get(P.armor), s0 = D.shieldById.get(P.shield);
    const art = (k) => D.weaponById.has(k) ? 'waffen' : D.armorById.has(k) || D.shieldById.has(k) ? 'schutz' : ['food', 'fish', 'fruit', 'meat', 'water', 'bandage', 'herbs'].includes(k) ? 'vorrat' : 'material';
    const TAB = { alles: 'Alles', waffen: 'Waffen', schutz: 'Rüstung', vorrat: 'Vorräte', material: 'Material' }, tab = this.invTab || 'alles', load = this.g.carryLoad(), kap = this.g.tragkraft();
    const inv = Object.entries(P.inventory).filter(([, n]) => n > 0).sort((a, b) => Object.keys(TAB).indexOf(art(a[0])) - Object.keys(TAB).indexOf(art(b[0])) || D.itemName(a[0]).localeCompare(D.itemName(b[0]), 'de')), zeig = inv.filter(([k]) => tab === 'alles' || art(k) === tab);
    const an = (k) => P.weapon === k || P.armor === k || P.shield === k; if (!P.inventory[this.invWahl] || !zeig.some(([k]) => k === this.invWahl)) this.invWahl = zeig.length ? zeig[0][0] : null; const k = this.invWahl;
    const wert = (n, v, alt, e = '', gut = 1) => { const d = alt === undefined || alt === null ? 0 : v - alt; return '<div class="row"><span>' + n + '</span><span>' + zahl(v) + e + (Math.abs(d) > 1e-6 ? ' <span class="' + (d * gut > 0 ? 'good' : 'bad') + '">(' + (d > 0 ? '+' : '−') + zahl(Math.abs(d)) + ')</span>' : '') + '</span></div>'; }, zahl = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
    const platz = (n, id, name, ab) => '<div class="platz">' + (id && id !== 'none' && id !== 'fists' ? symbol(id) : '<span class="leer"></span>') + '<span><span class="dim">' + n + '</span><br>' + esc(name) + '</span>' + (ab ? '<button data-a="' + ab + '" title="' + n + ' ablegen">✕</button>' : '') + '</div>';
    let det = '<div class="dim">Hier ist nichts.</div>';
    if (k) { const w = D.weaponById.get(k), a = D.armorById.get(k), s = D.shieldById.get(k), n = P.inventory[k], ab = P.weapon === k ? 'eqw:fists' : P.shield === k ? 'eqs:none' : P.armor === k && k !== 'cloth' && P.inventory.cloth ? 'eqa:cloth' : ''; let act = '';
      if (w) act = P.weapon === k ? '<span class="good">ausgerüstet</span>' : '<button data-a="eqw:' + k + '">Ausrüsten</button>'; else if (a) act = P.armor === k ? '<span class="good">getragen</span>' : '<button data-a="eqa:' + k + '">Anziehen</button>'; else if (s) act = P.shield === k ? '<span class="good">getragen</span>' : '<button data-a="eqs:' + k + '">Anlegen</button>'; else if (['food', 'fish', 'fruit', 'meat', 'water', 'bandage'].includes(k)) act = '<button data-a="use:' + k + '">Benutzen</button>';
      det = '<div class="kopf">' + symbol(k) + '<span><b>' + esc(D.itemName(k)) + '</b><br><span class="dim">' + n + ' Stück · ' + zahl(D.itemMass(k) * n) + ' kg' + (D.itemPrice(k) ? ' · Grundwert ' + money(D.itemPrice(k)) : '') + '</span></span></div>' +
        (w ? wert('Schaden', w.damage, w0.damage) + wert('Durchschlag', w.armor_penetration, w0.armor_penetration) + wert('Reichweite', w.range_m, w0.range_m, ' m') + wert('Ausholen', w.windup_s, w0.windup_s, ' s', -1) + wert('Ausdauer je Hieb', w.stamina, w0.stamina, '', -1) : '') + (a ? wert('Rüstwert', a.armor, a0.armor) + wert('Behinderung', a.mobility_penalty * 100, a0.mobility_penalty * 100, ' %', -1) + wert('Gewicht', a.mass_kg, a0.mass_kg, ' kg', -1) : '') + (s ? wert('Blockwirkung', s.block_pct * 100, s0.block_pct * 100, ' %') + wert('Standfestigkeit', s.stability, s0.stability) : '') +
        '<div class="tabs" style="margin-top:10px">' + act + (ab ? ' <button data-a="' + ab + '">Ablegen</button>' : '') + ' <button data-a="drop:' + k + '">Auf den Boden legen</button>' + (n > 1 ? ' <button data-a="dropall:' + k + '">Alle auf den Boden</button>' : '') + '</div>'; }
    const qi = Object.keys(P.questItems), alt = this.kind === 'inventory' && this.panel ? this.panel.querySelector('.panel').scrollTop : 0;
    const o = this.open('<h2>Inventar</h2><div class="tasche"><div class="ich"><canvas id="figur" aria-label="Deine Figur"></canvas>' + platz('Waffe', P.weapon, w0.name, P.weapon !== 'fists' && 'eqw:fists') + platz('Rüstung', P.armor, a0.name) + platz('Schild', P.shield, s0.name, P.shield !== 'none' && 'eqs:none') +
      '<div class="row"><span>Geld</span><span>' + money(P.cash) + '</span></div><div class="row"><span>Last</span><span class="' + (load > 1 ? 'bad' : '') + '">' + (load * kap).toFixed(1).replace('.', ',') + ' / ' + kap + ' kg</span></div><div class="last"><i style="width:' + Math.min(100, load * 100) + '%"' + (load > 1 ? ' class="voll"' : '') + '></i></div></div>' +
      '<div><div class="tabs">' + Object.entries(TAB).map(([q, n]) => '<button data-a="tab:' + q + '"' + (q === tab ? ' class="on"' : '') + '>' + n + '</button>').join('') + '</div><div class="gitter">' + zeig.map(([q, n]) => '<button class="ding' + (q === k ? ' on' : '') + (an(q) ? ' an' : '') + '" data-a="sel:' + q + '" title="' + esc(D.itemName(q)) + '" aria-label="' + esc(D.itemName(q)) + ', ' + n + ' Stück">' + symbol(q) + '<span class="zahl">' + (n > 1 ? n : '') + '</span></button>').join('') + '<span class="ding"></span>'.repeat(Math.max(0, 12 - zeig.length)) + '</div><div class="detail">' + det + '</div>' +
      (Object.keys(P.outfits || {}).length ? '<h3>Verkleidung</h3>' + Object.keys(P.outfits).map((q) => '<div class="row"><span>Kleidung: ' + esc((D.factionById.get(Number(q)) || {}).name || 'ohne Zeichen') + '</span><button data-a="dis:' + q + '">' + (P.disguise === Number(q) ? 'Ablegen' : 'Anlegen') + '</button></div>').join('') : '') + (qi.length ? '<h3>Questgegenstände</h3>' + qi.map((q) => '<div class="row"><span>' + esc(((W.systemic || {}).list || []).find((x) => x.id === q)?.title || dingName(q)) + '</span></div>').join('') : '') + '</div></div>' +
      '<div class="opts"><button data-a="optik">Aussehen ändern</button><button data-a="close">Schließen (' + this.t('KeyI') + ')</button></div>', (a) => {
        if (a === 'close') return this.close(); if (a === 'optik') return this.aussehenWahl(true);
        const [c, q] = a.split(':');
        if (c === 'tab') this.invTab = q;
        if (c === 'sel') this.invWahl = q;
        if (c === 'eqw') { P.weapon = q; P.drawn = q !== 'fists'; this.g.player.setWeapon(P.drawn ? q : 'fists'); }
        if (c === 'eqa') { P.armor = q; this.g.player.setWeapon(this.g.player.f.weaponId); }
        if (c === 'eqs') { P.shield = q; this.g.player.setWeapon(this.g.player.f.weaponId); }
        if (c === 'dis') wearDisguise(W, P.disguise === Number(q) ? null : Number(q));
        if (c === 'use') this.notify(this.g.useItem(q));
        if (c === 'drop' || c === 'dropall') { const m = c === 'drop' ? 1 : P.inventory[q]; if (removeItem(W, q, m)) { hinlegen(W, q, m, this.g.player.f, this.g.player.underground); this.g.bodenDinge(); if (!P.inventory[q]) { const w = P.weapon === q; if (w) { P.weapon = 'fists'; P.drawn = false; } if (P.shield === q) P.shield = 'none'; if (P.armor === q) P.armor = 'cloth'; this.g.player.setWeapon(w ? 'fists' : this.g.player.f.weaponId); } this.notify(D.itemName(q) + ' liegt vor dir (E: aufheben)'); } }
        this.inventory(); const b = [...this.panel.querySelectorAll('[data-a]')].find((x) => x.dataset.a === a); if (b) b.focus({ preventScroll: true });
      });
    o.querySelector('.panel').classList.add('breit'); o.querySelector('.panel').scrollTop = alt; this.kind = 'inventory';
    try { figurBild(this.g.renderer, this.g.player.h, o.querySelector('#figur')); } catch (e) { console.warn('Figurbild', e); }
  }

  saveLoad(mode) {
    const slots = listSlots(this.g.storage);
    const fmt = (h) => 'Tag ' + dayOf(h.worldTime) + ' ' + hourOf(h.worldTime) + ':00 · ' + new Date(h.savedAt).toLocaleString('de-DE');
    this.open('<h2>' + (mode === 'save' ? 'Speichern' : 'Laden') + '</h2>' + slots.filter((s) => mode === 'load' || s.slot.startsWith('slot')).map((s) =>
      '<div class="row"><span>' + (s.slot.startsWith('auto') ? 'Autospeicher ' + s.slot.slice(4) : s.slot === 'quick' ? 'Schnellspeicher' : 'Platz ' + s.slot.slice(4)) + ' <span class="dim">' + (s.empty ? 'leer' : s.broken ? 'beschädigt' : fmt(s.header)) + '</span></span>' +
      '<button data-a="' + s.slot + '"' + (mode === 'load' && s.empty ? ' disabled' : '') + '>' + (mode === 'save' ? 'Hier speichern' : 'Laden') + '</button></div>').join('') +
      '<div class="opts"><button data-a="back">Zurück</button></div>', (a, b) => {
        if (a === 'back') return this.g.started ? this.pause() : this.mainMenu();
        const s = slots.find((x) => x.slot === a); if (mode === 'save' && s && !s.empty && !b.dataset.ja) { b.dataset.ja = 1; b.textContent = 'Wirklich überschreiben?'; return; }
        if (mode === 'save') { this.g.save(a); this.saveLoad('save'); } else { this.close(); this.g.load(a); }
      });
  }

  /** Schnellladen fragt nach, wenn dabei Fortschritt verloren geht */
  schnellladen() {
    const s = listSlots(this.g.storage).find((x) => x.slot === 'quick'); if (!s || s.empty || s.broken) return this.notify('Kein Schnellspeicherstand vorhanden (' + this.t('KeyK') + ' speichert).');
    const min = Math.max(0, Math.round((Date.now() - s.header.savedAt) / 60000));
    this.open('<h2>Schnellspeicher laden?</h2><div class="speech">Stand: Tag ' + dayOf(s.header.worldTime) + ', ' + String(hourOf(s.header.worldTime)).padStart(2, '0') + ' Uhr, gespeichert vor ' + (min < 1 ? 'weniger als einer Minute' : min < 120 ? min + ' Minuten' : Math.round(min / 60) + ' Stunden') + '. Alles danach geht verloren.</div><div class="opts"><button data-a="ja">Laden</button><button data-a="nein">Zurück zum Spiel</button></div>', (a) => { this.close(); if (a === 'ja') this.g.load('quick'); }); this.kind = 'schnellladen';
  }

  settings() {
    const s = this.g.settings;
    const back = () => (this.g.started ? this.pause() : this.mainMenu());
    this.open('<h2>Einstellungen</h2>' +
      '<div class="row"><span>Mausempfindlichkeit</span><input type="range" min="0.2" max="3" step="0.1" value="' + s.sens + '" data-k="sens"></div>' +
      '<div class="row"><span>Maus invertieren</span><input type="checkbox" data-k="invert"' + (s.invert ? ' checked' : '') + '></div>' +
      '<div class="row"><span>Rohe Mauseingabe (ohne Mausbeschleunigung)</span><input type="checkbox" data-k="rohmaus"' + (s.rohmaus !== false ? ' checked' : '') + '></div><div class="row"><span>Zielhilfe im Nahkampf</span><input type="checkbox" data-k="zielhilfe"' + (s.zielhilfe !== false ? ' checked' : '') + '></div><div class="row"><span>Vibration am Gamepad</span><input type="checkbox" data-k="vibration"' + (s.vibration !== false ? ' checked' : '') + '></div>' +
      '<div class="row"><span>Sichtfeld Ego (°)</span><input type="range" min="70" max="110" step="1" value="' + s.fovFirst + '" data-k="fovFirst"></div>' +
      '<div class="row"><span>Sichtfeld Verfolger (°)</span><input type="range" min="60" max="100" step="1" value="' + s.fovThird + '" data-k="fovThird"></div>' +
      '<div class="row"><span>Grafik</span><select data-k="quality"><option value="low">niedrig</option><option value="mid">mittel</option><option value="high">hoch</option><option value="ultra">ultra (starke Grafikkarte)</option></select></div><div class="row"><span>Auflösung automatisch anpassen</span><input type="checkbox" data-k="autoRes"' + (s.autoRes === false ? '' : ' checked') + '></div>' +
      '<div class="row"><span>Lautstärke</span><input type="range" min="0" max="1" step="0.05" value="' + s.volume + '" data-k="volume"></div>' +
      '<div class="row"><span>Umgebungsgeräusche</span><input type="range" min="0" max="1" step="0.05" value="' + (s.volAmb ?? 1) + '" data-k="volAmb"></div><div class="row"><span>Effekte</span><input type="range" min="0" max="1" step="0.05" value="' + (s.volFx ?? 1) + '" data-k="volFx"></div><div class="row"><span>Stimmen</span><input type="range" min="0" max="1" step="0.05" value="' + (s.volStimme ?? 1) + '" data-k="volStimme"></div><div class="row"><span>Musik</span><input type="range" min="0" max="1" step="0.05" value="' + (s.volMus ?? 0.7) + '" data-k="volMus"></div>' +
      '<div class="row"><span>Schriftgröße (100–160 %)</span><input type="range" min="100" max="160" step="10" value="' + (s.fontScale || 100) + '" data-k="fontScale"></div>' +
      '<div class="row"><span>Zielmarke im Bild anzeigen</span><input type="checkbox" data-k="marke"' + (s.marke !== false ? ' checked' : '') + '></div><div class="row"><span>Vor Gegnern außerhalb des Blickfelds warnen</span><input type="checkbox" data-k="warnung"' + (s.warnung !== false ? ' checked' : '') + '></div><div class="row"><span>Bildrate anzeigen</span><input type="checkbox" data-k="fps"' + (s.fps ? ' checked' : '') + '></div><div class="row"><span>Kamerawackeln</span><input type="checkbox" data-k="shake"' + (s.shake !== false ? ' checked' : '') + '></div><div class="row"><span>Zeitlupe beim letzten Gegner</span><input type="checkbox" data-k="zeitlupe"' + (s.zeitlupe !== false ? ' checked' : '') + '></div><div class="row"><span>Sprinten und Ducken umschalten statt halten</span><input type="checkbox" data-k="toggleMove"' + (s.toggleMove ? ' checked' : '') + '></div><div class="row"><span>Farbblind-Modus (Muster und Werte an den Balken)</span><input type="checkbox" data-k="colorBlind"' + (s.colorBlind ? ' checked' : '') + '></div>' +
      '<div class="row"><span>Schwierigkeit</span><select data-k="difficulty"><option value="easy">leicht</option><option value="normal">normal</option><option value="hard">schwer</option></select></div>' +
      '<div class="row"><span>Einstiegshinweise bei neuem Spiel</span><input type="checkbox" id="set-hints" data-k="hints"' + (s.hints !== false ? ' checked' : '') + '></div>' +
      '<div class="dim">Linke Maustaste: Angriff (halten = schwer). Rechte Maustaste: Block (antippen = Parade). Mit Bogen, Armbrust oder Büchse: eine der beiden Tasten halten = zielen, linke loslassen = schießen. Springen vor einem hüfthohen Hindernis setzt darüber hinweg. Bei fixiertem Ziel wechselt ein Mauswisch das Ziel. Geduckt von hinten lässt sich eine Person bestehlen.</div>' +
      '<h3>Tastenbelegung</h3><div class="dim">Klicke eine Aktion und drücke dann die neue Taste. Esc bleibt Pause. Gamepad wird automatisch erkannt.</div>' +
      ACTIONS.map(([code, name]) => '<div class="row"><span>' + name + '</span><button data-a="key:' + code + '">' + esc(this.t(code)) + '</button></div>').join('') +
      '<div class="opts"><button data-a="resetkeys">Standardbelegung</button><button data-a="back">Zurück</button></div>', (a, btn) => {
        if (a === 'back') return back();
        if (a === 'resetkeys') { s.keys = {}; this.g.applySettings(); return this.settings(); }
        if (a.startsWith('key:')) {
          const act = a.slice(4); btn.textContent = '… Taste drücken';
          this.capture = (code) => {
            this.capture = null;
            if (code !== 'Escape') { s.keys = s.keys || {}; for (const [k, v] of Object.entries(s.keys)) if (v === code) delete s.keys[k]; s.keys[act] = code; this.g.applySettings(); }
            this.settings();
          };
        }
      });
    const p = this.panel;
    p.querySelector('[data-k=quality]').value = s.quality; p.querySelector('[data-k=difficulty]').value = this.g.W ? this.g.W.player.difficulty : s.difficulty;
    p.querySelectorAll('[data-k]').forEach((el) => el.addEventListener('input', () => {
      const k = el.dataset.k;
      const v = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : Number(el.value);
      if (k === 'difficulty') { s.difficulty = v; if (this.g.W) { this.g.W.player.difficulty = v; this.g.player.applyDifficulty(); } } else s[k] = v; if (k === 'quality') s.stufeSelbst = true;
      this.g.applySettings();
    }));
  }

  pause() {
    this.open('<h2>Pause</h2><div class="opts"><button data-a="resume">Weiter</button><button data-a="save">Speichern</button><button data-a="load">Laden</button><button data-a="settings">Einstellungen</button><button data-a="menu">Hauptmenü</button></div>' +
      '<div class="dim" style="margin-top:12px">' + esc(this.D.raw.initial_world.content_version || '') + '</div>', (a) => {
        if (a === 'resume') this.close();
        if (a === 'save') this.saveLoad('save');
        if (a === 'load') this.saveLoad('load');
        if (a === 'settings') this.settings();
        if (a === 'menu') { this.g.autosave(); location.reload(); }
      });
    this.kind = 'pause';
  }

  /** Neues Spiel: Name und Vorgeschichte. Links die Wahl, rechts, was sie wirklich aendert */
  /** Vorgeschichte in Etappen: weg = bisherige Wahlen, i = offene Etappe; nach der letzten folgt das fertige Blatt mit Namen */
  herkunftWahl(weg = [], i = 0, name = '') {
    const D = this.D, F = FERTIGKEIT, B = D.raw.initial_world.player, S = ETAPPEN[i], w = S && wahlVon(i, weg[i]), voll = weg.slice(0, i + 1), E = ergebnis(voll), vor = ergebnis(weg.slice(0, i)), z = (n) => (n > 0 ? '+' : '−') + Math.abs(n);
    const balken = (t, v, max, d) => '<div class="wert"><span>' + t + '</span><i><b style="width:' + Math.round(v / max * 100) + '%"></b></i><em class="' + (d ? (d > 0 ? 'good' : 'bad') : 'dim') + '">' + v + (d ? ' (' + z(d) + ')' : '') + '</em></div>';
    const neu = (a, k) => (S ? (a(E)[k] || 0) - (a(vor)[k] || 0) : 0), sk = Object.keys(F).filter((k) => E.skills[k]), W1 = (x) => x.werte, S1 = (x) => x.skills;
    const blatt = '<h3>Körper und Geist</h3>' + balken('Leben', B.hp + E.werte.hp, 130, neu(W1, 'hp')) + balken('Ausdauer', B.stamina + E.werte.stamina, 130, neu(W1, 'stamina')) + balken('Mana', B.mana + E.werte.mana, 70, neu(W1, 'mana')) +
      '<h3>Fertigkeiten</h3><div class="zwei">' + sk.map((k) => balken(F[k], Math.min(25, B.skills[k] + E.skills[k]), 25, neu(S1, k))).join('') + '</div><div class="dim">' + (sk.length ? 'Alle übrigen auf 5' : 'Alle Fertigkeiten auf 5') + '</div>' +
      '<h3>Ausrüstung</h3><div class="habe">' + Object.entries(E.habe).map(([k, n]) => '<span' + (S && n > (vor.habe[k] || 0) ? ' class="good"' : '') + '>' + symbol(k) + esc(D.itemName(k)) + (n > 1 ? ' ×' + n : '') + (k === E.waffe || k === E.schild || k === E.ruestung ? ' <small class="dim">angelegt</small>' : '') + '</span>').join('') + '<span class="dim">dazu einfache Kleidung, 2 Nahrung, 1 Wasser</span></div><div class="wert"><span>Startgeld</span><em class="' + (E.geld > vor.geld && S ? 'good' : '') + '">' + money(E.geld) + '</em></div>' +
      (E.zauber.length ? '<h3>Magie</h3><div>' + E.zauber.map((s) => esc(D.spellById.get(s).name)).join(', ') + '</div>' : '') +
      (Object.keys(E.ruf).length ? '<h3>Ruf</h3>' + Object.entries(E.ruf).map(([f, n]) => '<div class="wert"><span>' + esc(D.factionById.get(Number(f)).name) + '</span><em class="' + (n > 0 ? 'good' : 'bad') + '">' + z(n) + '</em></div>').join('') : '') +
      (E.talent ? '<h3>Talent</h3><div>' + esc(wahlVon(5, E.talent).name) + ' <span class="dim">' + esc(wahlVon(5, E.talent).text) + '</span></div>' : '');
    const leiste = '<ol class="etappen">' + [...ETAPPEN.map((x) => x.name), 'Dein Blatt'].map((n, k) => '<li' + (k === i ? ' class="on" aria-current="step"' : k < i ? ' class="fertig"' : '') + '>' + esc(n) + '</li>').join('') + '</ol>';
    const links = S ? '<div class="opts" role="group" aria-label="' + esc(S.name) + '">' + S.wahl.map((x) => '<button data-a="w:' + x.id + '" aria-pressed="' + (x === w) + '"' + (x === w ? ' class="on"' : '') + '>' + esc(x.name) + '<small>' + esc(x.text) + '</small></button>').join('') + '</div>'
      : '<div class="blatt"><label class="wert"><span>Name</span><input id="heldname" type="text" maxlength="24" autocomplete="off" placeholder="Reisender" value="' + esc(name) + '"></label>' + E.wahlen.slice(0, 5).map((x, k) => '<h3>' + esc(ETAPPEN[k].name) + ': ' + esc(x.name) + '</h3><p>' + esc(x.text) + '</p>').join('') + '</div>';
    this.open('<h2>' + (S ? esc(S.frage) : 'Das bist du') + '</h2>' + leiste + '<div class="herkunft">' + links + '<div class="blatt" id="blatt">' + blatt + '</div></div><div class="row"><button data-a="zurueck">Zurück</button>' + (i === 0 ? '<button data-a="ohne">Ohne Vorgeschichte beginnen</button>' : '') + (S ? '<button data-a="zufall">Auswürfeln</button><button data-a="weiter" class="on"' + (w ? '' : ' disabled') + '>Weiter</button>' : '<button data-a="los" class="on">Beginnen</button>') + '</div>', (a) => {
      const feld = this.panel.querySelector('#heldname'), n = feld ? feld.value : name;
      if (a === 'zurueck') return i ? this.herkunftWahl(weg, i - 1, n) : this.aussehenWahl();
      if (a === 'ohne') { this.close(); return this.g.vorspann({ name: '', aussehen: this.gesicht }); }
      if (a === 'zufall') return this.herkunftWahl(ETAPPEN.map((e, k) => (k < i ? weg[k] : e.wahl[Math.floor(Math.random() * e.wahl.length)].id)), ETAPPEN.length, n);
      if (a === 'weiter') return this.herkunftWahl(weg, i + 1, n);
      if (a === 'los') { this.close(); return this.g.vorspann({ weg, name: n, aussehen: this.gesicht }); }
      const liste = this.panel.querySelector('.opts'), oben = liste.scrollTop, w2 = weg.slice(); w2[i] = a.slice(2); this.herkunftWahl(w2, i, n); this.panel.querySelector('.opts').scrollTop = oben; const b = this.panel.querySelector('[aria-pressed=true]'); if (b) b.focus({ preventScroll: true });
    });
    this.panel.querySelector('.panel').classList.add('breit'); this.kind = 'herkunft';
  }

  /** Aussehen der eigenen Figur mit Vorschau. imSpiel: aus dem Inventar heraus aendern, sonst erster Schritt eines neuen Spiels */
  aussehenWahl(imSpiel = false) {
    const P = imSpiel ? this.W.player : null, A = sauber(imSpiel ? P.aussehen : this.gesicht); let dreh = 0.35, nah = true, fig = null, raf = 0;
    const hex = (c) => '#' + c.toString(16).padStart(6, '0'), farben = (k, n, L, t) => '<div class="wert"><span>' + n + '</span><div class="proben" role="group" aria-label="' + n + '">' + L.map((c, i) => '<button data-a="' + k + ':' + i + '" style="background:' + (c ? hex(c) : 'transparent') + '" aria-label="' + n + ' ' + (i + 1) + '">' + (c ? '' : t) + '</button>').join('') + '</div></div>';
    const wahl = (k, n, L) => '<div class="wert"><span>' + n + '</span><div class="proben wort" role="group" aria-label="' + n + '">' + L.map(([v, t]) => '<button data-a="' + k + ':' + v + '">' + t + '</button>').join('') + '</div></div>', regler = (k, n, u, o, v) => '<label class="wert"><span>' + n + '</span><input type="range" data-r="' + k + '" min="' + u + '" max="' + o + '" step="0.05" value="' + v + '"></label>';
    const baue = () => '<div class="blatt">' + wahl('form', 'Körper', [['m', 'Mann'], ['f', 'Frau']]) + farben('haut', 'Haut', HAUT.map((c, i) => [0xe8c4a4, 0xd8ae8c, 0xbf9270, 0x9a6c4c, 0x7a5238, 0x54382a][i])) + wahl('frisur', 'Haare', FRISUR[A.form]) + farben('haar', 'Haarfarbe', HAARFARBE) + (A.form === 'm' ? wahl('bart', 'Bart', [['1', 'Bart'], ['', 'Rasiert']]) : '') + wahl('narbe', 'Narbe', NARBE.map((t, i) => [i, t])) + regler('alter', 'Alter', 0, 1, A.alter) + REGLER.map(([k, n, i, u, o]) => regler(k, n, u, o, A.kopf[i])).join('') + farben('stoff', 'Kleidung', KLEIDUNG, '–') + '</div>';
    const marke = (o) => { const z = { form: A.form, haut: A.haut, haar: A.haar, frisur: A.frisur, bart: A.bart ? '1' : '', narbe: A.kopf[7], stoff: A.stoff }; for (const b of o.querySelectorAll('.proben button')) { const [k, v] = b.dataset.a.split(':'); b.setAttribute('aria-pressed', String(z[k]) === v); } };
    const weg = () => { if (fig) { disposeFigure(fig); fig = null; } }, zeig = (neu) => { if (neu) { weg(); fig = makeSpieler({ armor: P ? P.armor : 'cloth', farbe: 0, aussehen: A, helm: false }); play(fig, 'stehen', { fade: 0 }); fig.hunch = false; tick(fig, 0.3); } try { figurBild(this.g.renderer, fig, o.querySelector('#figur'), { dreh, nah }); } catch (e) { console.warn('Figurbild', e); } }, bald = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (this.panel === o) zeig(true); }); };
    const o = this.open('<h2>Wie siehst du aus?</h2><div class="optik"><div><canvas id="figur" width="300" height="460" role="img" aria-label="Vorschau deiner Figur"></canvas><label class="wert"><span>Drehen</span><input type="range" data-r="dreh" min="-3.14" max="3.14" step="0.05" value="0.35"></label><div class="row"><button data-a="nah">Ganze Figur</button><button data-a="wurf">Auswürfeln</button></div></div><div id="regler">' + baue() + '</div></div><div class="dim">Das Aussehen ändert keine Werte.</div><div class="row"><button data-a="zurueck">Zurück</button><button data-a="weiter" class="on">' + (imSpiel ? 'Übernehmen' : 'Weiter') + '</button></div>', (a, b) => {
      if (a === 'zurueck') { weg(); return imSpiel ? this.inventory() : this.mainMenu(); }
      if (a === 'weiter') { weg(); if (!imSpiel) { this.gesicht = A; return this.herkunftWahl(); } P.aussehen = A; this.g.player.setWeapon(this.g.player.f.weaponId); return this.inventory(); }
      if (a === 'nah') { nah = !nah; b.textContent = nah ? 'Ganze Figur' : 'Gesicht'; return zeig(false); }
      const [k, v] = a.split(':'), alt = A.form;
      if (a === 'wurf') Object.assign(A, gewuerfelt()); else if (k === 'form' || k === 'frisur') A[k] = v; else if (k === 'bart') A.bart = !!v; else if (k === 'narbe') A.kopf[7] = Number(v); else A[k] = Number(v);
      Object.assign(A, sauber(A)); if (a === 'wurf' || A.form !== alt) { o.querySelector('#regler').innerHTML = baue(); const f = o.querySelector('[data-a="' + a + '"]'); if (f) f.focus({ preventScroll: true }); } marke(o); bald();
    });
    o.addEventListener('input', (e) => { const k = e.target.dataset.r; if (!k) return; const v = Number(e.target.value); if (k === 'dreh') { dreh = v; return zeig(false); } if (k === 'alter') A.alter = v; else A.kopf[REGLER.find((x) => x[0] === k)[2]] = v; bald(); });
    o.querySelector('.panel').classList.add('breit'); this.kind = 'aussehen'; marke(o); zeig(true);
  }

  mainMenu() {
    const has = listSlots(this.g.storage).some((s) => !s.empty && !s.broken);
    this.open('<h1>STADT DER VERLORENEN</h1><div class="sub">Asche und Blut</div><div class="opts">' +
      (has ? '<button data-a="continue">Fortsetzen (neuester Spielstand)</button>' : '') +
      '<button data-a="new">Neues Spiel</button><button data-a="load"' + (has ? '' : ' disabled') + '>Laden</button><button data-a="settings">Einstellungen</button><div class="row"><span>Schwierigkeit für ein neues Spiel</span><select id="grad" aria-label="Schwierigkeit">' + [['easy', 'leicht'], ['normal', 'normal'], ['hard', 'schwer']].map(([k, n]) => '<option value="' + k + '"' + (this.g.settings.difficulty === k ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div><div class="dim" id="gradtext"></div>' + (location.protocol === 'spiel:' ? '<button data-a="ende">Spiel beenden</button>' : '') + '</div>' +
      '<div class="dim" style="margin-top:14px">Du bist ein Reisender vor den Toren der Metropole. Die Plage frisst die Straßen, neunzehn Mächte ringen um die Stadt. Niemand wird dich retten.</div>' +
      '', (a) => {
        if (a === 'new') this.aussehenWahl();
        if (a === 'continue') { this.close(); this.g.loadLatest(); }
        if (a === 'ende') window.close();
        if (a === 'load') this.saveLoad('load');
        if (a === 'settings') this.settings();
      });
    { const g = this.panel.querySelector('#grad'), z = () => { this.panel.querySelector('#gradtext').textContent = { easy: 'Du teilst 20 % mehr aus und steckst 20 % weniger ein.', normal: 'Die vorgesehene Härte.', hard: 'Du teilst 10 % weniger aus und steckst 15 % mehr ein.' }[g.value]; }; g.addEventListener('input', () => { this.g.settings.difficulty = g.value; this.g.applySettings(); z(); }); z(); }
    this.panel.id = 'menu';
    this.kind = 'menu';
  }

  wasted(r) {
    const D = this.D;
    const t = { recovered: 'Übung verloren', rescued: 'Gerettet', captured: 'Gefangen genommen', wounded: 'Schwer verwundet' }[r.outcome];
    const el = document.createElement('div'); el.id = 'wasted';
    el.innerHTML = '<h1>NIEDERGESTRECKT</h1><div style="font-size:20px;margin-top:10px">' + esc(t) + '</div><div class="dim">' + (r.hours ? r.hours + ' Stunden vergehen' : '') + (r.destination ? ' · ' + esc(D.locationById.get(r.destination).name) : '') + (r.looted && (r.looted.cash || r.looted.item) ? ' · Verloren: ' + money(r.looted.cash) + (r.looted.item ? ', ' + esc(D.itemName(r.looted.item)) : '') : '') + '</div>';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  captivity(options, onPick) {
    const c = this.W.player.captive;
    this.open('<h2>Gefangenschaft</h2><div class="speech">Du sitzt bei ' + esc((this.D.factionById.get(c.by) || {}).name) + ' fest (' + esc(this.D.locationById.get(c.location).name) + '). Spätestens am Tag ' + dayOf(c.until) + ' um ' + hourOf(c.until) + ':00 kommst du frei.</div><div class="opts">' +
      options.map((o) => '<button data-a="' + o.id + '"' + (o.disabled ? ' disabled' : '') + '>' + esc(o.label) + '</button>').join('') + '<button data-a="wait">Abwarten (6 Stunden)</button><button data-a="save">Speichern</button></div>', (a) => (a === 'save' ? this.saveLoad('save') : onPick(a)));
  }
}
