// Auftragsgegenstaende als erkennbare Dinge: Kisten, Schriftstuecke, Spuren und Bedienpulte statt Platzhaltern (Decision Log D-146).
import { EISEN, Satz } from './bau.js';
import { pbr } from './material.js';
import { mat } from './scene.js';
const THREE = window.THREE, PI = Math.PI;
const holz = () => pbr('bretter', 0x6a4c30), dunkel = () => pbr('bretter', 0x33251b), papier = () => mat(0x5e5138, 1, 'plain'), strick = () => mat(0x2a1e12, 0.95, 'plain'), siegel = () => mat(0x4a0c08, 0.6, 'plain');
const rolle = (r, l) => new THREE.CylinderGeometry(r, r, l, 10);
const ART = {
  kiste(s) {
    s.box(holz(), 1.0, 0.56, 0.66, 0, 0.3, 0); s.box(holz(), 1.04, 0.07, 0.7, 0, 0.61, 0, 0, 0.04);
    for (const x of [-0.36, 0.36]) s.box(EISEN, 0.06, 0.66, 0.74, x, 0.32, 0);
    for (const z of [-0.35, 0.35]) for (const y of [0.08, 0.52]) s.box(dunkel(), 1.04, 0.07, 0.04, 0, y, z);
    s.box(EISEN, 0.12, 0.14, 0.05, 0, 0.5, 0.36); for (const x of [-0.53, 0.53]) s.add(new THREE.TorusGeometry(0.09, 0.016, 6, 12, PI), strick(), x, 0.36, 0, 0, PI / 2, PI);
  },
  schrift(s) {
    s.box(dunkel(), 0.74, 0.05, 0.52, 0, 0.9, 0, 0, 0.16); for (const x of [-0.28, 0.28]) s.box(dunkel(), 0.07, 0.9, 0.07, x, 0.44, 0); s.box(dunkel(), 0.7, 0.06, 0.4, 0, 0.05, 0);
    s.box(papier(), 0.3, 0.012, 0.4, -0.08, 0.935, 0.01, 0.12, 0.16); s.box(papier(), 0.26, 0.012, 0.34, 0.16, 0.945, 0.0, -0.2, 0.16);
    s.add(rolle(0.03, 0.34), papier(), 0.02, 0.985, -0.14, 0, 0.1, PI / 2); s.add(rolle(0.028, 0.014), siegel(), 0.18, 0.955, 0.08, 0.16);
  },
  spur(s) {
    s.box(dunkel(), 0.07, 1.5, 0.07, 0, 0.72, -0.2, 0, 0.1, 0.05); s.box(siegel(), 0.3, 0.46, 0.015, 0.17, 1.15, -0.12, 0, 0.1, 0.05);
    const st = pbr('bruch', 0x5a554e); for (let i = 0; i < 7; i++) { const a = i * 0.9, k = 0.1 + (i % 3) * 0.05; s.box(st, k * 1.5, k, k * 1.2, Math.sin(a) * 0.42, k * 0.4, -0.2 + Math.cos(a) * 0.4, a); }
    const kn = mat(0x4e4636, 0.8, 'plain'); for (let i = 0; i < 5; i++) s.add(rolle(0.018, 0.34), kn, -0.3 + i * 0.16, 0.03, 0.42 + (i % 2) * 0.12, PI / 2, i * 1.3, 0);
  },
  pult(s) {
    const st = pbr('quader', 0x6a655c); s.box(st, 0.9, 0.16, 0.7, 0, 0.08, 0); s.box(st, 0.62, 0.7, 0.46, 0, 0.5, 0); s.box(st, 0.92, 0.12, 0.68, 0, 0.9, 0);
    s.add(new THREE.TorusGeometry(0.17, 0.026, 8, 20), EISEN, 0, 1.0, 0.02, PI / 2); s.box(EISEN, 0.05, 0.34, 0.05, 0.3, 1.1, 0, 0, 0.35); s.box(EISEN, 0.05, 0.34, 0.05, -0.3, 1.1, 0, 0, -0.35);
  },
};
/** Art aus Kennung und Feld `kind` der Auftragsdaten */
export const dingArt = (fx) => (fx.kind === 'quest_container' || fx.id === 'forge_tools' ? 'kiste' : /threat|trace|entrance|route|pass|road|access/.test(fx.id) ? 'spur' : /control|workshop|check|test/.test(fx.id) ? 'pult' : 'schrift');
const FERTIG = new Map();
/** Gruppe mit Fusspunkt im Ursprung; Geometrien je Art einmal gebaut und geteilt */
export function ding(fx) {
  const art = dingArt(fx); if (!FERTIG.has(art)) { const s = new Satz(); ART[art](s); FERTIG.set(art, s.bauen()); }
  const g = new THREE.Group(); for (const [m, geo] of FERTIG.get(art)) { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}
