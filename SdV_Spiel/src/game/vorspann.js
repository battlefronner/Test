// Vorspann: kurzer Film in der Spielgrafik vor einem neuen Spiel. Text und Sprecher aus assets/snd/stimmen (Schluessel 'vorspann').
import { toV } from './scene.js';
import { makePerson, makeSpieler } from './gestalt.js';
import { FIG, play, tick, setNaehe, disposeFigure } from './figuren.js';
import { LOOK } from './actors.js';
const THREE = window.THREE;
const TEXT = [[0.1, 'Eine Insel. Eine Stadt. Und Tote, die nicht liegen bleiben.'], [6.8, 'Der König verlangt Gehorsam. Der Graf verlangt Veränderungen.'], [11.4, 'Beide sagen, sie schützen die Menschen.'], [14.6, 'Doch auf den Straßen verschwinden Waren. Und Menschen.'], [18.9, 'Die Priester bannen die Toten. Und die Toten kehren wieder. Immer wieder.'], [24.4, 'Neunzehn Mächte leben in Reichweite dieser Mauern. Keine traut der anderen.'], [29.4, 'Und du? Kein Geld. Keine Freunde.'], [32.6, 'Nur die Straße … und das Tor vor dir.'], [35.6, '']];
/* Einstellungen: Beginn, Ort, Stunde, Wetter, Kamera von/bis und Blickziel von/bis [Ost, Hoehe ueber Grund, Nord] zum Ort, Oeffnungswinkel, Leute [Rolle, Ost, Nord, schaut nach [Ost, Nord], Ablauf, Zusatz] */
const BILDER = [
  [0, 'harbor', 17.6, 'cloud', [-270, 80, -205], [-215, 62, -175], [60, 10, 120], [60, 14, 120], 48, []],
  [3.7, 'marsh', 17.8, 'fog', [-5.2, 0.75, -4.6], [-4.3, 0.95, -3.8], [1, 0.8, 1.5], [1, 1.2, 1.5], 40, [['Zombie', 0, 0, [-5, -4], 'aufstehen', { einmal: 2.6 }], ['Zombie', 5, 3.4, [-5, -4], 'ztgehen', { v: 0.6 }], ['Zombie', 2.4, 7, [-5, -4], 'ztgehen', { v: 0.55 }], ['Zombie', 9, 9, [-5, -4], 'ztgehen', { v: 0.6 }]]],
  [6.8, 'castle', 15.6, 'clear', [-1.9, 1.35, -45.6], [-1.3, 1.45, -45.4], [0.5, 1.75, -42], [0.4, 1.8, -42], 40, [['Der König', 0, -42, [-2.4, -48], 'stehen'], ['Ritter des Königreichs', 1.9, -40.4, [0, -50], 'stehen'], ['Ritter des Königreichs', -1.9, -40.4, [0, -50], 'stehen']]],
  [10.3, 'graf', 16.6, 'cloud', [2.0, 1.35, -63.6], [1.4, 1.45, -63.4], [-0.4, 1.75, -60], [-0.3, 1.8, -60], 40, [['Der Graf', 0, -60, [2.4, -66], 'stehen'], ['Stoßtrupp-Krieger', 1.9, -58.2, [0, -68], 'stehen'], ['Schwarzer Hauptmann', -1.9, -58.2, [0, -68], 'stehen']]],
  [14.5, 'start', 17.4, 'fog', [146, 1.5, -1.6], [144.5, 1.9, -1.8], [156, 1.1, 0], [160, 1.3, 0], 42, [['Fahrender Händler', 151, 0, [200, 0], 'gehen', { v: 1.25 }]]],
  [18.8, 'marsh', 17.2, 'fog', [43.2, 1.3, -6.0], [42.4, 1.45, -5.6], [40.6, 1.1, 0], [40.4, 1.15, 0.5], 44, [['Lichtpriester', 39, -3, [41, 4], 'zauber_halt'], ['Hoher Abt / Ordensführer', 40.6, -3.4, [41, 4], 'zauber_halt'], ['Zombie', 40.2, 2, [40, -4], 'aufstehen', { einmal: 2.6, ab: 2.0 }], ['Zombie', 42.2, 3.2, [41, -4], 'aufstehen', { einmal: 2.6, ab: 2.7 }], ['Zombie', 38.6, 4.2, [40, -4], 'aufstehen', { einmal: 2.6, ab: 3.2 }]]],
  [24.3, 'castle', 16.4, 'clear', [-4.6, 1.6, -57], [4.2, 1.6, -57], [-3.6, 1.55, -52], [5.0, 1.55, -52], 38, [['Kreuzritter', -5.2, -52, [-4.6, -60], 'stehen'], ['Barbarischer Krieger', -3.7, -52, [-3, -60], 'arme'], ['Runenmagier', -2.3, -52, [-2, -60], 'stehen'], ['Zyklop-Schmied / Krieger', -0.4, -51.6, [0, -60], 'stehen'], ['Schattenkrieger', 1.5, -52, [1.5, -60], 'stehen'], ['Säbelkämpfer', 2.9, -52, [3, -60], 'arme'], ['Grauer Richter', 4.3, -52, [4, -60], 'stehen'], ['Protektor', 5.8, -52, [5, -60], 'stehen']]],
  [29.3, 'start', 17.3, 'clear', [-5.2, 1.25, -1.6], [-3.6, 1.8, -0.9], [8, 1.7, 0.6], [30, 3.2, 1.5], 46, [['ich', 0, 0, [60, 0], 'gehen', { v: 1.2 }]]],
  [33.2, 'west_gate', 17.35, 'clear', [-165, 15, -34], [-120, 11, -20], [0, 17, 14], [0, 17, 8], 42, [['ich', -104, -9, [0, 0], 'gehen', { v: 1.2 }]]]
];
const ENDE = 40, weich = (t) => t * t * (3 - 2 * t);
export class Vorspann {
  constructor(g, wahl, fertig) {
    this.g = g; this.wahl = wahl || {}; this.fertig = fertig; this.t = 0; this.nr = -1; this.leute = BILDER.map(() => []); this.offen = BILDER.flatMap((b, i) => b[9].map((p) => [i, p])); this.v = new THREE.Vector3(); this.zu = new THREE.Vector3();
    const o = this.el = document.createElement('div'); o.id = 'vorspann'; o.innerHTML = '<div class="schwarz"></div><div class="titel"><h1>STADT DER VERLORENEN</h1><div>Asche und Blut</div></div><p aria-live="polite"></p><button>Überspringen</button>'; document.body.appendChild(o);
    this.p = o.querySelector('p'); this.s = o.querySelector('.schwarz'); this.titel = o.querySelector('.titel'); o.querySelector('button').addEventListener('click', () => this.ende());
    this.taste = (e) => { if (['Escape', 'Space', 'Enter', 'KeyE'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); this.ende(); } }; addEventListener('keydown', this.taste, true); this.fov = g.camera.fov;
    while (this.offen.length && this.offen[0][0] < 2) this.baue(); // die ersten Einstellungen sofort, der Rest nebenbei
  }
  baue() {
    const [i, [rolle, , , , ablauf, z = {}]] = this.offen.shift(), D = this.g.D, p = D.profiles.find((x) => x.name === rolle), h = rolle === 'ich' ? makeSpieler({ aussehen: this.wahl.aussehen }) : p && makePerson({ id: 'film' + i + this.leute[i].length, role: rolle, profile: p.id, hp: p.hp }, p, LOOK[p.faction_id] || LOOK[0]); if (!h) return;
    h.group.visible = false; if (h.real && !h.maschine) { if (z.einmal) { play(h, 'tod', { once: true, fade: 0 }); tick(h, 20); } else play(h, ablauf, { fade: 0, t: this.leute[i].length * 0.4, rate: z.v ? z.v / (ablauf === 'gehen' ? 1.05 : 1) : 1 }); }
    this.g.world.scene.add(h.group); this.leute[i].push([h, BILDER[i][9][this.leute[i].length]]);
  }
  tick(dt) {
    const g = this.g; if (this.offen.length) this.baue(); if (!this.t) g.stimme.sag(null, 'vorspann'); this.t += Math.min(dt, 0.1); const t = this.t; if (t >= ENDE) return this.ende();
    let i = BILDER.length - 1; while (BILDER[i][0] > t) i--; const [t0, ort, h, w, a, b, za, zb, fov] = BILDER[i], t1 = i + 1 < BILDER.length ? BILDER[i + 1][0] : ENDE, l = g.D.locationById.get(ort), k = (t - t0) / (t1 - t0), T = g.terrain, e = 0.5 * k + 0.5 * weich(k), mix = (p, q, o) => p[o] + (q[o] - p[o]) * e;
    if (i !== this.nr) { if (this.nr >= 0) for (const [f] of this.leute[this.nr]) f.group.visible = false; this.nr = i; this.grund = T.height(l.x_m + za[0], l.y_m + za[2]); const x = l.x_m + a[0], y = l.y_m + a[2]; g.world.updateVisibility(x, y); g.world.updateChunks(x, y); g.world.updateGrass(x, y); }
    const kx = l.x_m + mix(a, b, 0), ky = l.y_m + mix(a, b, 2), H = Math.max(this.grund + mix(a, b, 1), T.height(kx, ky) + 0.5), c = g.camera; c.position.copy(toV(kx, ky, H)); c.lookAt(this.zu.copy(toV(l.x_m + mix(za, zb, 0), l.y_m + mix(za, zb, 2), this.grund + mix(za, zb, 1)))); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
    for (const [f, [, x, y, zu, ablauf, z = {}]] of this.leute[i]) {
      const dx = zu[0] - x, dy = zu[1] - y, d = Math.hypot(dx, dy), s = (z.v || 0) * (t - t0), px = l.x_m + x + dx / d * s, py = l.y_m + y + dy / d * s; f.group.visible = true; f.group.position.copy(toV(px, py, T.height(px, py))); f.group.rotation.y = Math.atan2(dx, -dy);
      if (!f.real || f.maschine) continue; if (z.einmal && !f.los && t - t0 > (z.ab || 0.3)) { f.los = true; play(f, ablauf, { once: true, fade: 0.3, dauer: z.einmal }); } setNaehe(f, Math.hypot(px - kx, py - ky)); f.uhrS = (f.uhrS || 0) + dt; f.zFuss = !z.einmal; f.gang = z.v ? 1 : 0; tick(f, dt);
    }
    g.licht(h, w, false, kx, ky, T.height(kx, ky), Math.min(dt, 0.05)); this.s.style.opacity = Math.max(1 - (t - t0) / 0.45, 1 - (t1 - t) / 0.35, 0);
    let j = TEXT.length - 1; while (j > 0 && TEXT[j][0] > t) j--; const x = TEXT[j][1]; if (this.p.textContent !== x) this.p.textContent = x; this.titel.classList.toggle('an', t > 35.8);
  }
  ende() {
    if (this.aus) return; this.aus = true; const g = this.g; removeEventListener('keydown', this.taste, true); g.stimme.still(); this.el.remove(); g.camera.fov = this.fov; g.camera.updateProjectionMatrix();
    for (const L of this.leute) for (const [h] of L) { g.world.scene.remove(h.group); if (h.real && !h.maschine) disposeFigure(h); } g.film = null; this.fertig();
  }
}
