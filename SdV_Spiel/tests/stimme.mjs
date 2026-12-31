// Jeder Auftragsdialog hat eine Aufnahme in der Stimme seines Auftraggebers; Grenzen des Pakets stimmen
import fs from 'fs';
import { stimmeFuer, nackt } from '../src/game/stimme.js';
const T = JSON.parse(fs.readFileSync('assets/snd/stimmen.json')), n = fs.statSync('assets/snd/stimmen.bin').size, q = JSON.parse(fs.readFileSync('data/quests.json')), P = JSON.parse(fs.readFileSync('data/unit_runtime_profiles.json')); let f = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) f++; };
const Q = q.quests || q, fehlt = Q.flatMap((x) => [x.offer_dialogue, x.completion_dialogue].filter((t) => !(T.z[nackt(t)] || {})[T.rollen[x.giver_role]]).map(() => x.id)); ok(!fehlt.length, 'alle ' + Q.length * 2 + ' Auftragsdialoge gesprochen ' + fehlt);
ok(Object.values(T.z).every((z) => Object.values(z).every(([a, l, d]) => a + l <= n && d > 0.3 && d < 40)), 'Paketgrenzen und Dauern');
const U = P.units || P.profiles || Object.values(P).find(Array.isArray), stumm = U.filter((u) => !['construct', 'undead', 'fauna', 'flora'].includes(u.body_kind) && !stimmeFuer(T.rollen, { id: 'x', role: u.name }, u, false)).map((u) => u.name); ok(!stumm.length, 'jede sprechende Rolle hat eine Stimme ' + stumm);
ok(nackt('„Halt still.“ (3 Stunden später)') === 'Halt still.', 'Klammerzusatz wird nicht gesprochen'); process.exit(f ? 1 : 0);
