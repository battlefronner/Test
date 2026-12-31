// Wegrand: Halte, Unfaelle, Graeber und Felder an den Landstrassen ausserhalb der Stadt. Anonyme Requisiten ohne Spielfunktion (Decision Log D-146).
import { Satz } from './bau.js';
import { TEIL, MASS } from './platz.js';
import { MEHR } from './szenen.js';
const THREE = window.THREE, PI = Math.PI;
const reihe = (n, z = 0) => Array.from({ length: n }, (_, i) => ['zaun', (i - (n - 1) / 2) * 3.8, z, 0]);
/** Halt am Weg: Teile [Name, x, z, Drehung], +z zeigt zum Weg */
const HALT = {
  unfall: [['karren', 0, 0, 0.5], ['saecke', 2.6, 0.9, 1.1], ['kisten', -2.6, 0.6, 0.4], ['truemmer', 1.2, 2.2, 0]],
  rast: [['bank', -1.2, 0.8, 0.3], ['bank', 1.6, 0.6, -0.4], ['holzstapel', 0.2, -2.0, 0.1], ['kahl', 3.6, -1.8, 0]],
  graeber: [['grab', -2.2, 0, 0.05], ['grab', -0.4, 0.3, -0.08], ['grab', 1.5, -0.1, 0.1], ['kahl', 3.6, -1.6, 0], ...reihe(2, -2.4)],
  feld: [...reihe(4, 1.8), ['beet', -4, -1, 0], ['beet', 0, -1, 0], ['beet', 4, -1, 0], ['heu', 7.6, -1.6, 0.4]],
  weide: [...reihe(4, 2), ['heu', -3, -1.4, 0], ['trog', 1.6, -0.6, 0.1]],
  lager: [['lager', -1.4, -1, 0.2], ['saecke', 2, 0.2, 0.4], ['holzstapel', 1.8, -2.4, 0.2]],
  ruine: [['mauerrest', -2, -1.8, 0], ['mauerrest', 2.4, -1.8, 0], ['mauerrest', -4.1, 0.4, PI / 2], ['truemmer', 0.6, 0.4, 0], ['kahl', 4.8, 0.8, 0]],
  mal: [['mal', 0, 0, 0], ['bank', 2.8, 0.6, -0.4]],
  hof: [['mauerrest', -3, -3, 0], ['mauerrest', 1.1, -3, 0], ['mauerrest', -5, -0.8, PI / 2], ['mauerrest', 3.2, -0.6, PI / 2], ['truemmer', -1, -0.4, 0.4], ['heu', 6.8, -1.6, 0.3], ['holzstapel', 5.4, 1.4, 1.5], ['zaun', 8.4, 1.6, 0.06], ['kahl', -7, 1.4, 0], ['karren', 0.4, 2.6, 1.2]],
  holzplatz: [['saegebock', 0, 0.6, 0.2], ['holzstapel', -3, -0.6, 0.1], ['holzstapel', -3.2, -2.6, 0], ['holzstapel', 3.2, -1.4, 1.4], ['kahl', 5.4, 0.6, 0]],
  friedhof: [...[-4.4, -2.2, 0, 2.2, 4.4].flatMap((x, i) => [['grab', x, 0.9, (i - 2) * 0.05], ['grab', x + 0.3, -1.7, (2 - i) * 0.06]]), ['mauerrest', -3, -4, 0], ['mauerrest', 1.4, -4, 0.03], ['kahl', 6.6, -2.6, 0], ['mal', 0, 3.4, 0]],
};
/** Reihenfolge am Startweg; die uebrigen Wege beginnen versetzt */
const FOLGE = ['unfall', 'feld', 'graeber', 'rast', 'weide', 'ruine', 'lager', 'mal'];
const ABSTAND = 95, RAND = 95;

export function wegrand(W, D, wild) {
  const wege = D.edges.filter((e) => e.type === 'road' || e.type === 'trail'), stellen = []; let r = 4711; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  wege.forEach((e, nr) => {
    const a = D.locationById.get(e.a), b = D.locationById.get(e.b), dx = b.x_m - a.x_m, dy = b.y_m - a.y_m, l = Math.hypot(dx, dy), n = Math.floor((l - 2 * RAND) / ABSTAND);
    for (let i = 0; i <= n; i++) {
      const name = FOLGE[(nr * 3 + i) % FOLGE.length], teile = HALT[name], breit = Math.max(...teile.map((t) => Math.abs(t[1]))) + 1.6;
      for (let v = 0; v < 8; v++) {
        const t = (RAND + (n ? i * (l - 2 * RAND) / n : (l - 2 * RAND) / 2) + (R() - 0.5) * 50) / l, seite = (i + nr + v) % 2 ? 1 : -1, d = 8.5 + R() * 2.5, x = a.x_m + dx * t - dy / l * d * seite, y = a.y_m + dy * t + dx / l * d * seite;
        const h = W.T.height(x, y), eben = [[breit, 0], [-breit, 0], [0, 3], [0, -3]].every(([p, q]) => Math.abs(W.T.height(x + p, y + q) - h) < 0.9);
        if (!eben || h < 0.8 || !wild(x, y, 0) || stellen.some((s) => Math.hypot(s[0] - x, s[1] - y) < 52) || W.colliders.some((c) => x > c.minX - breit && x < c.maxX + breit && y > c.minY - breit && y < c.maxY + breit)) continue;
        setze(W, teile, x, y, Math.atan2(dy / l * seite, dx / l * seite), R); stellen.push([x, y, breit + 2, name]); break;
      }
    }
  });
  // Abseits der Wege: verfallene Hoefe, vergessene Graeber, Lager und Holzplaetze; so liegt in jeder Richtung etwas am Horizont (D-232)
  const FERN = ['hof', 'friedhof', 'holzplatz', 'ruine', 'lager', 'mal', 'hof', 'graeber'];
  for (let i = 0, n = 0; i < 6000 && n < 230; i++) {
    const x = 200 + R() * 7600, y = 200 + R() * 7600, name = FERN[n % FERN.length], teile = HALT[name], breit = Math.max(...teile.map((t) => Math.max(Math.abs(t[1]), Math.abs(t[2])))) + 1.8; if (!W.T.inside(x, y)) continue;
    const h = W.T.height(x, y); if (h < 4 || h > 300 || !wild(x, y, 14) || stellen.some((s) => Math.hypot(s[0] - x, s[1] - y) < 130) || ![[breit, 0], [-breit, 0], [0, breit], [0, -breit]].every(([p, q]) => Math.abs(W.T.height(x + p, y + q) - h) < 1.3) || W.colliders.some((c) => x > c.minX - breit && x < c.maxX + breit && y > c.minY - breit && y < c.maxY + breit)) continue;
    setze(W, teile, x, y, R() * 6.283, R); stellen.push([x, y, breit + 2, name, 1]); n++;
  }
  return stellen;
}
/** w = Drehung um die Hochachse: Teil-x laeuft entlang des Weges, Teil-z zum Weg hin */
function setze(W, teile, x, y, w, R) {
  const g = W.group(x, y, 60); W.groups[W.groups.length - 1].fern = 0.45;
  for (const [name, a, b, ry] of teile) {
    const [rad, hoch, bau, mass = MASS[name]] = TEIL[name] || MEHR[name], c0 = Math.cos(w), q0 = Math.sin(w), px = x + a * c0 + b * q0, py = y + a * q0 - b * c0, yaw = w + ry, c = Math.cos(yaw), q = Math.sin(yaw), h = W.T.height(px, py) - 0.04;
    const S = new Satz(); S.versatz = R(); bau(S, (m, u, k, d, dr = 0) => W.einrichtung.stell(m, px + u * c + d * q, h + k, -py - u * q + d * c, dr + yaw), R);
    W.satz(g, px, py, (s, sx, sz) => { const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(sx, h, sz); for (const [mt, L] of S.m) for (const [geo, m] of L) s.roh(geo, mt, m.premultiply(M)); });
    if (!hoch) continue; const [u, v] = mass || [rad * 0.68, rad * 0.68], ex = Math.abs(c) * u + Math.abs(q) * v, ey = Math.abs(q) * u + Math.abs(c) * v;
    W.colliders.push({ minX: px - ex, maxX: px + ex, minY: py - ey, maxY: py + ey, bottom: h - 0.5, top: h + hoch, ob: { x: px, y: py, c, q, w: u, d: v } });
  }
}
