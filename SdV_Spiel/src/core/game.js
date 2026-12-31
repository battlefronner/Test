// Neues Spiel / Sitzung: verbindet Kernmodule (ohne Darstellung).
import { createWorld } from './world.js';
import { initQuests } from './quests.js';
import { initSim } from './sim.js';
import { initEcology } from './living.js';
import { setzeHerkunft } from './herkunft.js';
import { sauber } from './aussehen.js';
/** wahl: { weg, name, aussehen } aus dem Startbildschirm; ohne Angabe der Start nach 03 */
export function newGame(D, seed, wahl) {
  const W = createWorld(D, seed);
  if (wahl) setzeHerkunft(D, W, wahl.weg, wahl.name);
  if (wahl && wahl.aussehen) W.player.aussehen = sauber(wahl.aussehen);
  initSim(D, W);
  initQuests(D, W);
  initEcology(D, W);
  return W;
}
