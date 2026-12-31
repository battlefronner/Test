// Stimme -> Rollen; gemeinsame Zeilen spricht jede Stimme
import fs from 'fs';
export const ROLLEN = {
 marek: ['Miliz-Hauptmann'], philipp: ['Milizsoldat','Stadtwache','Stoßtrupp-Krieger','Basarwache','Armbrustschütze des Grafen','Glevenwächter','Landsknecht'],
 friedrich: ['Runenmagier','Gelehrter','Hofmagier','Erzmagier / Runenmeister'], voss: ['Meister-Nekromant','Nekromant','Blutmagier'],
 leon: ['Lichtpriester','Kreuzritter'], niander: ['Archon-Lord','Sentinel'], silas: ['Schattenkrieger','Veteran / Goldfeder (Assassinen-Elite)','Assassine der Bruderschaft'],
 fox: ['Kommandant der Garde','Schwarzer Hauptmann','Sturmhauptmann','Präfekt der Eisenwacht'], christoph: ['Gerichtswache','Kreditwächter','Königlicher Quartiermeister','Schuldbuchführer','Zinswächter'],
 frederick: ['Barbarischer Krieger','Dorfveteran','Huskarle','Dorf-Schmied'], helmut: ['Zyklopen-Lehrling','Zyklopen-Erzträger','Zyklop-Schmied / Krieger'],
 marlowe: ['Söldner-Anführer','Schwarzmarkt-Bote','Kopfgeldjäger','Schwarzmarkt-Träger'], gunk: ['Der Schinder'], nils: ['Mechanik-Lehrling','Bergungsmeister','Erz-Ingenieur / Maschinenfürst'],
 emily: ['Gelehrter','Schwarzmarkt-Bote','Schwarzmarkt-Träger'], lola: [] };
export const FAKT = { philipp: ['royal_position','graf_position'], friedrich: ['crypt_location'], leon: ['plague_origin'], gunk: ['q03_schinder_report'], marlowe: ['q03_market_report','q03_prison_report','F04_witness_1','F04_witness_2'], emily: ['q03_market_report','F04_witness_1','F04_witness_2'] };
export const ALLE = ['Was brauchst du?','Nichts Neues. Und das ist heutzutage eine gute Nachricht.','Zeig, was du kannst. Wir hören auf, bevor jemand ernsthaft verletzt wird.','Nicht jetzt.','Das wirst du bereuen!','Genug! Ich gebe auf!','Pass auf, wo du hintrittst.','Nachts bleibt man besser hinter den Mauern.'];
const L = JSON.parse(fs.readFileSync('data/quests.json')), Q = L.quests || L, F = JSON.parse(fs.readFileSync('data/dialogue_facts.json')).facts, nackt = (s) => s.replace(/[„“]/g, '');
export const zeilen = (v) => [...ROLLEN[v].flatMap((r) => Q.filter((q) => q.giver_role === r).flatMap((q) => [q.offer_dialogue, q.completion_dialogue])), ...(FAKT[v] || []).map((i) => F.find((f) => f.id === i).line)].map(nackt).concat(ALLE);
if (process.argv[2]) { const o = {}; for (const v in ROLLEN) o[v] = zeilen(v); fs.writeFileSync(process.argv[2], JSON.stringify(o)); for (const v in o) console.log(v, o[v].length, o[v].join('').length); const da = new Set(Object.values(o).flat()); console.log('fehlt', Q.flatMap((q) => [q.offer_dialogue, q.completion_dialogue]).filter((s) => !da.has(nackt(s)))); }
