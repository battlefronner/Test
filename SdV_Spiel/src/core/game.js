// Neues Spiel / Sitzung: verbindet Kernmodule (ohne Darstellung).
import { createWorld } from './world.js';
import { initQuests } from './quests.js';
import { initSim } from './sim.js';
export function newGame(D, seed) {
  const W = createWorld(D, seed);
  initSim(D, W);
  initQuests(D, W);
  return W;
}
