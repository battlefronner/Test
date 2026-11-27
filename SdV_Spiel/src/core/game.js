// Neues Spiel / Sitzung: verbindet Kernmodule (ohne Darstellung).
import { createWorld } from './world.js';
import { initQuests } from './quests.js';
import { initSim } from './sim.js';
import { initEcology } from './living.js';
export function newGame(D, seed) {
  const W = createWorld(D, seed);
  initSim(D, W);
  initQuests(D, W);
  initEcology(D, W);
  return W;
}
