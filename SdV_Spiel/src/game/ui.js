// Oberflaeche (09_WELTJOURNAL_UI): HUD, Dialog, Journal, Karte, Inventar, Handel, Lehrer, Speichern, Einstellungen.
// Reines DOM, keine Spiellogik: alle Aenderungen laufen ueber Kernfunktionen.
import { dayOf, hourOf, removeItem } from '../core/world.js';
import { ST, currentStep } from '../core/quests.js';
import { tradeQuote, trade, describeEvent } from '../core/sim.js';
import { dialogueOptions, chooseDialogue, teachable, learnSpell, trainSkill, rest } from '../core/interact.js';
import { ritualRequirements, performRitual, plantsAt, animalsAt, harvest, hunt } from '../core/living.js';
import { advanceTime } from '../core/sim.js';
import { propertiesFor, buyProperty, collectProperty, delegate, PROPERTY_TYPES, travelPlan, bounty } from '../core/politics.js';
import { listSlots } from '../core/save.js';
import { joinRequirements, joinFaction, leaveFaction, nextRank, promote, RANK_NAMES, factionSuccesses, stationOf, recipesAt, craftNow } from '../core/career.js';
import { practice } from '../core/world.js';
import { trainingCost } from '../core/rules.js';
import { ACTIONS } from './keys.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WEATHER = { clear: 'klar', cloud: 'bewölkt', rain: 'Regen', fog: 'Nebel' };
export const money = (c) => { const g = Math.floor(c / 10000), s = Math.floor(c % 10000 / 100), k = c % 100; return (g ? g + ' G ' : '') + (s ? s + ' S ' : '') + k + ' K'; };

export class UI {
  constructor(game) { this.g = game; this.root = $('#ui'); this.panel = null; this.lastNote = {}; }
  get D() { return this.g.D; } get W() { return this.g.W; }

  notify(text) {
    const now = performance.now();
    if (this.lastNote[text] && now - this.lastNote[text] < 1500) return;
    this.lastNote[text] = now;
    const d = document.createElement('div'); d.textContent = text; $('#notes').appendChild(d);
    setTimeout(() => d.remove(), 5000);
    while ($('#notes').children.length > 5) $('#notes').firstChild.remove();
  }
  flashStat(k) { const el = $(k === 'stamina' ? '#st' : k === 'mana' ? '#mp' : '#hp'); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 250); }
  hurt() { const h = $('#hurt'); h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 250); }

  hud() {
    const W = this.W, D = this.D, P = W.player, f = this.g.player.f;
    $('#hp i').style.width = (f.hp / f.hpMax * 100) + '%';
    $('#st i').style.width = (f.stamina / f.staminaMax * 100) + '%';
    $('#mp i').style.width = (f.mana / f.manaMax * 100) + '%';
    const L = D.locationById.get(P.location);
    $('#locname').textContent = L ? L.name : 'Unterwegs';
    const h = hourOf(W.time), m = Math.floor(W.time % 3600 / 60);
    $('#time').textContent = 'Tag ' + dayOf(W.time) + ', ' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ' · ' + (WEATHER[W.weather.state] || W.weather.state);
    // aktuelles Ziel: zuletzt verfolgter oder erster aktiver Hauptauftrag
    const track = this.trackedQuest();
    if (track) { const st = currentStep(D, W, track.id); $('#objective').innerHTML = '<b>' + esc(track.title) + '</b><br>' + esc(st ? st.objective : 'Belohnung abholen') + this.extraObjective(track.id); }
    else $('#objective').innerHTML = '<span class="dim">Kein aktiver Auftrag (J: Journal)</span>';
    const w = D.weaponById.get(f.weaponId);
    const spell = P.spells.length ? D.spellById.get(P.spells[this.g.player.spellIndex % P.spells.length]).name : '–';
    $('#info').innerHTML = esc(w.name) + (w.kind === 'ranged' ? (f.loaded ? ' (geladen)' : ' (leer – R)') + ' · Munition ' + (P.inventory[w.ammo_id] || 0) : '') +
      '<br>Zauber: ' + esc(spell) + ' · ' + money(P.cash) + ' · Stufe ' + P.level + (P.learnPoints ? ' · ' + P.learnPoints + ' LP' : '') +
      (P.injuries.length ? '<br><span class="bad">Verletzt</span>' : '') + (P.escort ? '<br>Geleit aktiv' : '') + ((this.g.detect || 0) > 1 || this.g.player.crouch ? '<br>' + ((this.g.detect || 0) >= 100 ? '<span class="bad">Entdeckt</span>' : 'Entdeckung ' + Math.round(this.g.detect || 0) + ' %') : '') + (this.g.siegeInfo ? '<br><span class="bad">Eroberung – ' + this.g.siegeInfo + '</span>' : '') + (P.faction ? '<br>' + esc((this.D.factionById.get(P.faction) || {}).name) + ' · ' + ['', 'Anwärter', 'Mitglied', 'Veteran', 'Offizier', 'Oberhaupt'][P.rank || 0] : '') + (() => { const L = W.locations[P.location]; const b = L ? bounty(W, L.controller) : 0; return b ? '<br><span class="bad">Gesucht: ' + b + ' K Bußgeld</span>' : ''; })();
    this.compass();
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
    const marks = [['N', 0], ['O', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]];
    const tgt = this.g.questTarget();
    if (tgt) marks.push(['◆', Math.atan2(tgt.x - this.g.player.f.x, tgt.y - this.g.player.f.y), true]);
    el.innerHTML = marks.map(([t, a, q]) => {
      let d = a - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > 1.2) return '';
      return '<span style="left:' + (50 + d / 1.2 * 50) + '%;' + (q ? 'color:var(--accent)' : '') + '">' + t + '</span>';
    }).join('');
  }
  prompt(text, hold) {
    const p = $('#prompt');
    if (!text) { p.hidden = true; $('#holdbar').hidden = true; return; }
    p.hidden = false; p.textContent = text;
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
  close(silent) { if (this.panel) { this.panel.remove(); this.panel = null; } this.g.dialogOpen = false; this.g.tactical = false; this.capture = null; if (!silent) this.g.setPaused(false); }

  // Dialog mit NPC (Akteur aus Actors)
  dialogue(actor, intro) {
    const D = this.D, W = this.W, e = actor.e;
    const npc = { role: e.role, faction: e.faction, entityId: e.id };
    const ctx = { location: W.player.location };
    this.g.dialogOpen = true;
    const fac = (D.factionById.get(e.faction) || {}).name || '';
    const render = (speech) => {
      const opts = dialogueOptions(D, W, npc, ctx);
      this.opts = opts;
      this.open('<h2>' + esc(e.role) + '</h2><div class="dim">' + esc(fac) + (e.unique ? ' · einzigartige Figur' : '') + '</div>' +
        '<div class="speech">' + esc(speech || D.raw.dialogue_facts.generic_dialogue.greeting) + '</div><div class="opts">' +
        opts.map((o, i) => '<button data-a="' + i + '"' + (o.disabled ? ' title="' + esc(o.reason) + '"' : '') + '>' + (i + 1) + '. ' + esc(o.label) + (o.disabled ? ' <span class="dim">– ' + esc(o.reason) + '</span>' : '') + '</button>').join('') + '</div>',
        (a) => pick(Number(a)));
      this.g.dialogOpen = true;
    };
    const pick = (i) => {
      const o = this.opts[i];
      if (!o) return;
      if (o.disabled) { this.notify(o.reason); return; }
      if (o.kind === 'offer' && !this._confirm) { this._confirm = o; this.open('<h2>' + esc(D.questById.get(o.quest).title) + '</h2><div class="speech">' + esc(o.text) + '</div><div class="opts"><button data-a="y">Annehmen</button><button data-a="n">Ablehnen</button></div>', (a) => { const c = this._confirm; this._confirm = null; if (a === 'y') { const r = chooseDialogue(D, W, npc, c, ctx); this.g.afterQuestChange(); render(r.text); } else render(); }); this.g.dialogOpen = true; return; }
      if (o.kind === 'treat') { this.g.actors.flushAll(); this.g.player.syncToWorld(); }
      const r = chooseDialogue(D, W, npc, o, ctx);
      if (r.reload) { this.g.actors.clear(); this.g.player.loadFromWorld(); }
      this.g.afterQuestChange();
      if (r.open === 'join') return this.career(actor);
      if (r.open === 'craft') return this.craft(actor);
      if (r.spar) { this.close(); this.g.startSpar(actor, o.quest, { arena: !!r.arena }); return; }
      if (r.open === 'ritual') return this.ritual(actor);
      if (r.open === 'trade') return this.trade(actor);
      if (r.open === 'train') return this.train(actor);
      if (r.open === 'teach') return this.teach(actor);
      if (r.open === 'property') return this.property(actor);
      if (r.close) { this.close(); if (r.text) this.notify(r.text); return; }
      render(r.text);
    };
    this.dialogueKey = (n) => { if (this.opts && this.g.dialogOpen) pick(n - 1); };
    render(intro);
  }

  trade(actor) {
    const D = this.D, W = this.W, loc = W.player.location, L = W.locations[loc];
    const items = [...new Set([...Object.keys(L.stocks), ...Object.keys(W.player.inventory)])].filter((k) => D.itemPrice(k) > 0).sort();
    const draw = (msg) => this.open('<h2>Handel – ' + esc(D.locationById.get(loc).name) + '</h2><div class="dim">Dein Geld: ' + money(W.player.cash) + ' · Kasse des Händlers: ' + money(L.marketCash) + '</div>' +
      (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
      items.map((k) => '<div class="row"><span>' + esc(D.itemName(k)) + ' <span class="dim">(Markt ' + (L.stocks[k] || 0) + ' · du ' + (W.player.inventory[k] || 0) + ')</span></span><span>' +
        '<button data-a="buy:' + k + '"' + ((L.stocks[k] || 0) < 1 ? ' disabled' : '') + '>Kaufen ' + tradeQuote(D, W, loc, k, 'buy') + ' K</button> ' +
        '<button data-a="sell:' + k + '"' + ((W.player.inventory[k] || 0) < 1 ? ' disabled' : '') + '>Verkaufen ' + tradeQuote(D, W, loc, k, 'sell') + ' K</button></span></div>').join('') +
      '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => {
        if (a === 'back') return this.dialogue(actor);
        const [side, k] = a.split(':');
        const r = trade(D, W, loc, k, 1, side);
        draw(r && r.ok === false ? r.why : (side === 'buy' ? 'Gekauft: ' : 'Verkauft: ') + D.itemName(k));
      });
    draw();
    this.g.dialogOpen = true;
  }
  train(actor) {
    const W = this.W;
    const skills = ['onehand', 'twohand', 'polearm', 'shield', 'bow', 'crossbow', 'firearm'];
    const names = { onehand: 'Einhand', twohand: 'Zweihand', polearm: 'Stangenwaffe', shield: 'Schild', bow: 'Bogen', crossbow: 'Armbrust', firearm: 'Feuerwaffe' };
    const draw = (msg) => this.open('<h2>Unterricht – Kampf</h2><div class="dim">Lernpunkte ' + W.player.learnPoints + ' · ' + money(W.player.cash) + '</div>' + (msg ? '<div class="speech">' + esc(msg) + '</div>' : '') +
      skills.map((k) => '<div class="row"><span>' + names[k] + ' ' + W.player.skills[k] + '</span><button data-a="' + k + '">+5 (1 LP, ' + trainingCost(W.player.skills[k]) + ' K, 2 h)</button></div>').join('') +
      '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => a === 'back' ? this.dialogue(actor) : draw(this.trainFor(a)));
    draw(); this.g.dialogOpen = true;
  }
  // Training kostet Spielzeit: Figuren vorher sichern, danach neu aufbauen (wie Heilerbehandlung)
  trainFor(skill) {
    this.g.actors.flushAll(); this.g.player.syncToWorld();
    const t = trainSkill(this.D, this.W, skill, this.W.player.location);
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
          if (a === '+magic') return draw(this.trainFor('magic'));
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
        list.map((p) => '<div class="row"><span>' + esc(p.name) + ' <span class="dim">' + money(p.price) + (p.income ? ' · Ertrag bis ' + p.income + ' K/Tag' : '') + (p.output ? ' · fertigt Werkzeug (mit Verwalter)' : '') + '</span></span>' +
          (p.owner === 'player' ? '<span class="good">dein Eigentum</span>' : p.owner ? '<span class="dim">vergeben</span>' : '<button data-a="buy:' + p.id + '"' + (W.player.cash < p.price ? ' disabled' : '') + '>Kaufen</button>') + '</div>').join('') +
        (own.length ? '<h3>Dein Besitz</h3>' + own.map((p) => '<div class="row"><span>' + esc(PROPERTY_TYPES[p.kind].name) + ' · ' + esc(D.locationById.get(p.loc).name) + ' <span class="dim">' + (p.paused ? 'pausiert (kein Zugang) · ' : '') + 'Kasse ' + p.cash + ' K' + (Object.keys(p.stock).length ? ' · Lager ' + Object.entries(p.stock).map(([k, n]) => D.itemName(k) + ' ' + n).join(', ') : '') + (p.worker ? ' · Verwalter: ' + esc((W.entities[p.worker] || {}).role) + ' (' + p.wage + ' K/Tag)' : '') + '</span></span><span>' +
          (p.loc === loc ? '<button data-a="collect:' + p.id + '">Einnehmen</button> ' + (!p.worker ? '<button data-a="hire:' + p.id + '">' + esc(actor.e.role) + ' als Verwalter (12 K/Tag)</button> ' : '') + (p.kind === 'dwelling' ? '<button data-a="rest:' + p.id + '">Ausruhen (8 h)</button>' : '') : '') + '</span></div>').join('') : '') +
        '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => {
          if (a === 'back') return this.dialogue(actor);
          const c = a.split(':')[0], id = a.slice(c.length + 1);
          if (c === 'buy') { const r = buyProperty(D, W, id); return draw(r.ok ? 'Gekauft. Der Titel ist eingetragen.' : r.why); }
          if (c === 'collect') return draw('Eingenommen: ' + collectProperty(D, W, id) + ' Kupfer (und Lagerbestand ins Inventar).');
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
        (!pl.length && !an.length ? '<div class="dim">Hier wächst und lebt nichts Verwertbares.</div>' : '') + '<div class="opts"><button data-a="x">Schließen (H)</button></div>', (a) => {
          if (a === 'x') return this.close();
          const [c, id] = a.split(':');
          advanceTime(D, W, 1800, { playerLocation: loc });
          let r = c === 'h' ? harvest(D, W, loc, id) : hunt(D, W, loc, id);
          if (r.ok && c === 'j') { const an2 = D.raw.ecology.animals.find((x) => x.id === id); if (an2.behavior === 'territorial' && Math.random() < 0.3) { this.g.player.f.hp = Math.max(1, this.g.player.f.hp - 8); r = { ok: true, item: r.item, hurt: true }; } }
          draw(r.ok ? 'Erhalten: ' + D.itemName(r.item) + (r.qty ? ' ×' + r.qty : '') + (r.hurt ? ' (das Tier hat sich gewehrt: −8 Leben)' : '') : r.why);
        });
      this.kind = 'gather';
    };
    draw();
  }

  tacticalPanel() {
    const D = this.D, W = this.W, P = W.player;
    const list = (P.retinue || []).map((id) => W.entities[id]).filter((e) => e && e.alive);
    const ord = { follow: 'Folgen', hold: 'Halten', attack: 'Angreifen (sichtbare Feinde)', retreat: 'Rückzug zu mir' };
    const pend = (W.units && W.units['retinue'] && W.units['retinue'].pending) || [];
    this.open('<h2>Taktik (pausiert)</h2><div class="dim">Befehle wirken nach Fortsetzen mit 1–3 s Verzögerung, über 150 m per Bote.</div>' +
      (list.length ? list.map((e) => '<div class="row"><span>' + esc(e.role) + ' <span class="dim">' + Math.round(e.hp) + ' Leben · Treue ' + e.loyalty + '</span></span></div>').join('') + '<div class="row"><span>Aktueller Befehl: ' + ord[P.retinueOrder || 'follow'] + (pend.length ? ' · ausstehend: ' + pend.map((p) => ord[p.type] || p.type).join(', ') : '') + '</span></div>' +
        '<div class="opts">' + Object.entries(ord).map(([k, v]) => '<button data-a="' + k + '">' + v + '</button>').join('') + '</div>' : '<div class="dim">Du hast kein Gefolge. Kämpfer lassen sich bei ausreichendem Ruf im Gespräch anwerben.</div>') +
      '<div class="opts"><button data-a="x">Fortsetzen (Tab)</button></div>', (a) => { if (a === 'x') return this.close(); this.g.orderRetinue(a); this.tacticalPanel(); });
    this.kind = 'tactical';
  }

  journal(tab = 'quests') {
    const D = this.D, W = this.W;
    const tabs = [['quests', 'Aufträge'], ['know', 'Wissen'], ['rep', 'Ruf'], ['char', 'Charakter'], ['world', 'Weltlage']];
    let body = '';
    if (tab === 'quests') {
      const group = (st, title) => {
        const qs = D.quests.filter((q) => W.quests[q.id].status === st);
        if (!qs.length) return '';
        return '<h3>' + title + ' (' + qs.length + ')</h3>' + qs.map((q) => {
          const s = currentStep(D, W, q.id);
          return '<div class="row"><span>' + esc(q.title) + ' <span class="dim">' + (q.category === 'main' ? 'Haupt' : q.category === 'endgame' ? 'Endspiel' : 'Fraktion') + '</span>' +
            (s ? '<br><span class="dim">' + esc(s.objective) + '</span>' : st === ST.OFFERED ? '<br><span class="dim">' + esc(q.giver_role) + ' · ' + esc((D.locationById.get(q.offer_location) || {}).name) + '</span>' : '') + '</span>' +
            (st === ST.ACTIVE ? '<button data-a="track:' + q.id + '">' + (this.trackedQuest() && this.trackedQuest().id === q.id ? 'verfolgt' : 'Verfolgen') + '</button>' : '') + '</div>';
        }).join('');
      };
      body = group(ST.ACTIVE, 'Aktiv') + group(ST.OFFERED, 'Angeboten') + group(ST.DONE, 'Abgeschlossen');
    } else if (tab === 'know') {
      const k = Object.entries(W.knowledge).sort((a, b) => b[1].learned - a[1].learned).slice(0, 80);
      body = k.map(([id, e]) => '<div class="row"><span>' + esc(e.text) + '<br><span class="dim">Quelle: ' + esc(e.source) + ' · Tag ' + dayOf(e.learned) + ' ' + hourOf(e.learned) + ':00' + (e.confidence < 1 ? ' · Sicherheit ' + Math.round(e.confidence * 100) + '%' : '') + '</span></span></div>').join('') || '<div class="dim">Noch nichts erfahren.</div>';
    } else if (tab === 'rep') {
      body = D.factions.map((f) => { const r = W.player.rep[f.id] || 0; return '<div class="row"><span>' + esc(f.name) + '</span><span class="' + (r > 10 ? 'good' : r < -10 ? 'bad' : 'dim') + '">' + r + '</span></div>'; }).join('');
    } else if (tab === 'char') {
      const P = W.player;
      body = '<div class="row"><span>Stufe ' + P.level + ' · Erfahrung ' + P.xp + '/' + (150 + 50 * (P.level - 1)) + '</span><span>Lernpunkte ' + P.learnPoints + '</span></div>' +
        Object.entries(P.skills).map(([k, v]) => '<div class="row"><span>' + k + '</span><span>' + v + ' <span class="dim">(' + (P.practice[k] || 0) + '/' + (30 + v) + ' Praxis)</span></span></div>').join('') +
        '<h3>Zauber</h3>' + (P.spells.map((s) => esc(D.spellById.get(s).name)).join(', ') || '<span class="dim">keine</span>') +
        '<h3>Verletzungen</h3>' + (P.injuries.map((i) => (i.kind === 'heavy' ? 'schwer' : 'leicht') + ' bis Tag ' + dayOf(i.until) + ' ' + hourOf(i.until) + ':00').join('<br>') || '<span class="dim">keine</span>');
    } else if (tab === 'world') {
      const known = Object.entries(W.knowledge).filter(([id]) => id.startsWith('event:')).slice(-30).reverse();
      body = '<div class="dim">Nur Nachrichten, die dich erreicht haben (Boten, eigene Beobachtung).</div>' + (known.map(([id, e]) => '<div class="row"><span>' + esc(e.text) + '<br><span class="dim">' + esc(e.source) + ' · Tag ' + dayOf(e.learned) + '</span></span></div>').join('') || '<div class="dim">Keine Nachrichten.</div>') +
        '<h3>Plage</h3>' + (W.flags.active_plague ? '<span class="bad">aktiv</span>' : '<span class="good">beendet</span>');
    }
    this.open('<h2>Journal</h2><div class="tabs">' + tabs.map(([k, n]) => '<button data-a="tab:' + k + '" class="' + (k === tab ? 'on' : '') + '">' + n + '</button>').join('') + '<button data-a="close">Schließen (J)</button></div>' + body,
      (a) => { if (a === 'close') return this.close(); const [c, v] = a.split(':'); if (c === 'tab') this.journal(v); if (c === 'track') { this.g.tracked = v; this.journal('quests'); } });
    this.kind = 'journal';
  }

  map() {
    const D = this.D, W = this.W, P = W.player;
    const px = (x) => (35.05 + 0.085 * x) / 1240 * 100, py = (y) => (755 - 0.085 * y) / 850 * 100;
    const pins = D.locations.filter((l) => W.knownLocations[l.id] && l.type !== 'interior').map((l) => '<span class="pin" style="left:' + px(l.x_m) + '%;top:' + py(l.y_m) + '%">• ' + esc(l.name) + '</span>').join('');
    const t = this.g.questTarget();
    const tp = t ? '<span class="pin q" style="left:' + px(t.x) + '%;top:' + py(t.y) + '%">◆</span>' : '';
    const me = '<span class="pin me" style="left:' + px(P.pos.x) + '%;top:' + py(P.pos.y) + '%">▲</span>';
    const here = W.player.location || null;
    const trips = D.locations.filter((l) => W.knownLocations[l.id] && l.id !== here && l.type !== 'interior' && l.id !== 'schinder').map((l) => ({ l, plan: here ? travelPlan(D, W, here, l.id) : { ok: false, why: 'Erst einen Ort erreichen' } }))
      .sort((a, b) => (a.plan.hours || 99) - (b.plan.hours || 99));
    this.open('<h2>Karte</h2><div class="dim">Bekannte Orte (' + Object.keys(W.knownLocations).length + '/' + D.locations.length + ') · ◆ Ziel des verfolgten Auftrags · ▲ du</div><div id="mapwrap"><img src="data/world_map.svg" alt="Weltkarte">' + pins + tp + me + '</div>' +
      '<h3>Reisen</h3><div class="dim">Zu Fuß über bekannte Wege. Die Zeit läuft weiter; auf unsicheren Wegen droht ein Überfall.</div>' +
      trips.map(({ l, plan }) => '<div class="row"><span>' + esc(l.name) + ' <span class="dim">' + (plan.ok ? plan.hours.toFixed(1) + ' h · Überfallrisiko ' + Math.round(plan.risk * 100) + ' %' : esc(plan.why)) + '</span></span><button data-a="go:' + l.id + '"' + (plan.ok ? '' : ' disabled') + '>Reisen</button></div>').join('') +
      '<div class="opts"><button data-a="close">Schließen (M)</button></div>', (a) => { if (a.startsWith('go:')) return this.g.fastTravel(a.slice(3)); this.close(); });
    this.kind = 'map';
  }

  inventory() {
    const D = this.D, W = this.W, P = W.player;
    const inv = Object.entries(P.inventory).sort();
    const load = this.g.carryLoad();
    const line = ([k, n]) => {
      const w = D.weaponById.get(k), a = D.armorById.get(k), s = D.shieldById.get(k);
      let act = '';
      if (w) act = P.weapon === k ? '<span class="good">ausgerüstet</span>' : '<button data-a="eqw:' + k + '">Ausrüsten</button>';
      else if (a) act = P.armor === k ? '<span class="good">getragen</span>' : '<button data-a="eqa:' + k + '">Anziehen</button>';
      else if (s) act = P.shield === k ? '<span class="good">getragen</span>' : '<button data-a="eqs:' + k + '">Anlegen</button>';
      else if (['food', 'fish', 'fruit', 'meat', 'water', 'bandage', 'herbs'].includes(k)) act = '<button data-a="use:' + k + '">Benutzen</button>';
      return '<div class="row"><span>' + esc(D.itemName(k)) + ' ×' + n + ' <span class="dim">' + (D.itemMass(k) * n).toFixed(1) + ' kg</span></span><span>' + act + ' <button data-a="drop:' + k + '">Ablegen</button></span></div>';
    };
    const qi = Object.keys(P.questItems);
    this.open('<h2>Inventar</h2><div class="dim">Last ' + (load * D.combat.inventory_capacity_kg).toFixed(1) + ' / ' + D.combat.inventory_capacity_kg + ' kg · ' + money(P.cash) + '</div>' +
      '<div class="row"><span>Waffe: ' + esc(D.weaponById.get(P.weapon).name) + ' · Rüstung: ' + esc(D.armorById.get(P.armor).name) + ' · Schild: ' + esc(D.shieldById.get(P.shield).name) + '</span>' + (P.weapon !== 'fists' ? '<button data-a="eqw:fists">Waffe ablegen</button>' : '') + (P.shield !== 'none' ? ' <button data-a="eqs:none">Schild ablegen</button>' : '') + '</div>' +
      inv.map(line).join('') + (qi.length ? '<h3>Questgegenstände</h3>' + qi.map((k) => '<div class="row"><span>' + esc(k) + '</span></div>').join('') : '') +
      '<div class="opts"><button data-a="close">Schließen (I)</button></div>', (a) => {
        if (a === 'close') return this.close();
        const [c, k] = a.split(':');
        if (c === 'eqw') { P.weapon = k; P.drawn = k !== 'fists'; this.g.player.setWeapon(P.drawn ? k : 'fists'); }
        if (c === 'eqa') { P.armor = k; this.g.player.setWeapon(this.g.player.f.weaponId); }
        if (c === 'eqs') { P.shield = k; this.g.player.setWeapon(this.g.player.f.weaponId); }
        if (c === 'use') this.notify(this.g.useItem(k));
        if (c === 'drop') { removeItem(W, k, 1); if (P.weapon === k && !P.inventory[k]) { P.weapon = 'fists'; this.g.player.setWeapon('fists'); } }
        this.inventory();
      });
    this.kind = 'inventory';
  }

  saveLoad(mode) {
    const slots = listSlots(this.g.storage);
    const fmt = (h) => 'Tag ' + dayOf(h.worldTime) + ' ' + hourOf(h.worldTime) + ':00 · ' + new Date(h.savedAt).toLocaleString('de-DE');
    this.open('<h2>' + (mode === 'save' ? 'Speichern' : 'Laden') + '</h2>' + slots.filter((s) => mode === 'load' || s.slot.startsWith('slot')).map((s) =>
      '<div class="row"><span>' + (s.slot.startsWith('auto') ? 'Autospeicher ' + s.slot.slice(4) : s.slot === 'quick' ? 'Schnellspeicher' : 'Platz ' + s.slot.slice(4)) + ' <span class="dim">' + (s.empty ? 'leer' : s.broken ? 'beschädigt' : fmt(s.header)) + '</span></span>' +
      '<button data-a="' + s.slot + '"' + (mode === 'load' && s.empty ? ' disabled' : '') + '>' + (mode === 'save' ? 'Hier speichern' : 'Laden') + '</button></div>').join('') +
      '<div class="opts"><button data-a="back">Zurück</button></div>', (a) => {
        if (a === 'back') return this.g.started ? this.pause() : this.mainMenu();
        if (mode === 'save') { this.g.save(a); this.saveLoad('save'); } else { this.close(); this.g.load(a); }
      });
  }

  settings() {
    const s = this.g.settings;
    const back = () => (this.g.started ? this.pause() : this.mainMenu());
    this.open('<h2>Einstellungen</h2>' +
      '<div class="row"><span>Mausempfindlichkeit</span><input type="range" min="0.2" max="3" step="0.1" value="' + s.sens + '" data-k="sens"></div>' +
      '<div class="row"><span>Maus invertieren</span><input type="checkbox" data-k="invert"' + (s.invert ? ' checked' : '') + '></div>' +
      '<div class="row"><span>Sichtfeld Ego (°)</span><input type="range" min="70" max="110" step="1" value="' + s.fovFirst + '" data-k="fovFirst"></div>' +
      '<div class="row"><span>Sichtfeld Verfolger (°)</span><input type="range" min="60" max="100" step="1" value="' + s.fovThird + '" data-k="fovThird"></div>' +
      '<div class="row"><span>Grafik</span><select data-k="quality"><option value="low">niedrig</option><option value="mid">mittel</option><option value="high">hoch</option></select></div>' +
      '<div class="row"><span>Lautstärke</span><input type="range" min="0" max="1" step="0.05" value="' + s.volume + '" data-k="volume"></div>' +
      '<div class="row"><span>Schwierigkeit</span><select data-k="difficulty"><option value="easy">leicht</option><option value="normal">normal</option><option value="hard">schwer</option></select></div>' +
      '<div class="row"><span>Einstiegshinweise bei neuem Spiel</span><input type="checkbox" id="set-hints" data-k="hints"' + (s.hints !== false ? ' checked' : '') + '></div>' +
      '<div class="row"><span>Untertitel / Hinweise groß</span><input type="checkbox" data-k="bigText"' + (s.bigText ? ' checked' : '') + '></div>' +
      '<div class="dim">Tasten: WASD, Shift Sprint, C Ducken, Leertaste Springen, LMT Angriff (halten = schwer), RMT Block (antippen = Parade), Alt Ausweichen, R Laden, F Waffe ziehen, E Interagieren (halten bei Vorgängen), V Perspektive, Q Zauber wählen, X Zauber wirken, M Karte, J Journal, I Inventar, K Schnellspeichern, L Schnellladen, Esc Pause.</div>' +
      '<h3>Tastenbelegung</h3><div class="dim">Klicke eine Aktion und drücke dann die neue Taste. Esc bleibt Pause. Gamepad wird automatisch erkannt.</div>' +
      ACTIONS.map(([code, name]) => '<div class="row"><span>' + name + '</span><button data-a="key:' + code + '">' + esc(((s.keys || {})[code] || code).replace(/^Key|^Digit/, '')) + '</button></div>').join('') +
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
      if (k === 'difficulty') { s.difficulty = v; if (this.g.W) { this.g.W.player.difficulty = v; this.g.player.applyDifficulty(); } } else s[k] = v;
      this.g.applySettings();
    }));
  }

  pause() {
    this.open('<h2>Pause</h2><div class="opts"><button data-a="resume">Weiter</button><button data-a="save">Speichern</button><button data-a="load">Laden</button><button data-a="settings">Einstellungen</button><button data-a="menu">Hauptmenü</button></div>' +
      '<div class="dim" style="margin-top:12px">' + esc(this.D.raw.initial_world.content_version || '') + ' Browser-Fassung · Greybox (Platzhaltergeometrie)</div>', (a) => {
        if (a === 'resume') this.close();
        if (a === 'save') this.saveLoad('save');
        if (a === 'load') this.saveLoad('load');
        if (a === 'settings') this.settings();
        if (a === 'menu') { this.g.autosave(); location.reload(); }
      });
    this.kind = 'pause';
  }

  mainMenu() {
    const has = listSlots(this.g.storage).some((s) => !s.empty && !s.broken);
    this.open('<h1>STADT DER VERLORENEN</h1><div class="sub">Asche und Blut</div><div class="opts">' +
      (has ? '<button data-a="continue">Fortsetzen (neuester Spielstand)</button>' : '') +
      '<button data-a="new">Neues Spiel</button><button data-a="load"' + (has ? '' : ' disabled') + '>Laden</button><button data-a="settings">Einstellungen</button></div>' +
      '<div class="dim" style="margin-top:14px">Du bist ein mittelloser Reisender vor den Toren der Metropole. Die Plage frisst die Straßen, neunzehn Mächte ringen um die Stadt. Niemand wird dich retten.</div>' +
      '<div class="dim" style="margin-top:8px">Hinweis: Greybox-Fassung. Figuren und Gebäude sind Platzhaltergeometrie.</div>', (a) => {
        if (a === 'new') { this.close(); this.g.newGame(); }
        if (a === 'continue') { this.close(); this.g.loadLatest(); }
        if (a === 'load') this.saveLoad('load');
        if (a === 'settings') this.settings();
      });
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
