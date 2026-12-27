// Langzeitlauf: node tests/longrun.mjs [tage] [seeds] - Kriege, Horden, Kopfbilanz, Bestaende, Laufzeit.
import fs from 'fs';
import { loadData } from '../src/core/data.js';
import { newGame } from '../src/core/game.js';
import { advanceTime } from '../src/core/sim.js';
import { DAY } from '../src/core/world.js';
const D = await loadData(async (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url))));
const days = Number(process.argv[2] || 90), seeds = Number(process.argv[3] || 4); let bad = 0;
const UN = /Zombie|Skelett|Ghul|Fleischmutant/;
for (let s = 1; s <= seeds; s++) {
  const W = newGame(D, s * 101); W.player.location = 'market'; W.knownLocations.market = true;
  const heads = () => { let n = 0; for (const p of Object.values(W.population)) for (const [k, c] of Object.entries(p)) if (!UN.test(D.profileById.get(k).name)) n += c;
    for (const c of (W.war || { campaigns: [] }).campaigns) if (!c.done) for (const S of [c.att, c.b]) if (S && S.faction !== 19) for (const r of [S.roster, S.back || {}]) for (const x of Object.values(r)) n += x; return n; };
  const h0 = heads(), t0 = performance.now(); let worst = 0, peak = 0;
  for (let d = 0; d < days; d++) { const t = performance.now(); advanceTime(D, W, DAY, { playerLocation: 'market' }); worst = Math.max(worst, performance.now() - t); peak = Math.max(peak, Object.keys(W.relations).filter((k) => W.relations[k].war && !k.includes('19')).length); }
  const err = [];
  for (const [id, L] of Object.entries(W.locations)) { for (const [k, v] of Object.entries(L.stocks)) if (v < 0 || !Number.isInteger(v)) err.push(id + ' ' + k + ' ' + v); if (L.marketCash < 0) err.push(id + ' Kasse'); if (L.population < 0) err.push(id + ' Bev ' + L.population); }
  for (const p of Object.values(W.population)) for (const [k, c] of Object.entries(p)) if (c < 0) err.push('Pop ' + k);
  const st = W.war.stats || { battles: 0, taken: 0 }, fallen = W.war.fallen || 0, diff = h0 - heads();
  if (diff !== fallen) err.push('Kopfbilanz ' + diff + ' != Gefallene ' + fallen);
  console.log(`Seed ${s * 101}: Schlachten ${st.battles}, Eroberungen ${st.taken}, zugleich max ${peak} Kriege; Gefallene ${fallen} von ${h0}; ${((performance.now() - t0) / days).toFixed(0)} ms/Tag, max ${worst.toFixed(0)}; Spielstand ${(JSON.stringify(W).length / 1024).toFixed(0)} KB; Fehler ${err.length ? err.slice(0, 4).join('; ') : 0}`);
  if (err.length) bad++;
}
console.log(bad ? bad + ' FEHLER' : 'ALLE PASS'); process.exit(bad ? 1 : 0);
