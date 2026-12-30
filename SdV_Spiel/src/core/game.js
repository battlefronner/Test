// Neues Spiel / Sitzung: verbindet Kernmodule (ohne Darstellung).
import { createWorld } from './world.js';
import { initQuests } from './quests.js';
import { initSim } from './sim.js';
import { initEcology } from './living.js';
import { setzeHerkunft } from './herkunft.js';
/** wahl: { herkunft, name } aus dem Startbildschirm; ohne Angabe der Start nach 03 */
export function newGame(D, seed, wahl) {
  const W = createWorld(D, seed);
  if (wahl) setzeHerkunft(D, W, wahl.herkunft, wahl.name);
  initSim(D, W);
  initQuests(D, W);
  initEcology(D, W);
  return W;
}
