// Aussehen: Eingaben bleiben gueltig, Werte unveraendert, Spielstand traegt es
import assert from 'node:assert'; import { sauber, gewuerfelt, REGLER } from '../src/core/aussehen.js';
const A = sauber(null); assert.equal(A.form, 'm'); assert.equal(A.frisur, 'scheitel'); assert.equal(A.bart, true); assert.equal(A.kopf.length, 8);
const B = sauber({ form: 'f', bart: true, frisur: 'scheitel', haut: 99, haar: 'x', kopf: [NaN, 7, -7, null, 0.5, 0, 9, 5], alter: Infinity }); assert.equal(B.bart, false); assert.equal(B.frisur, 'lang'); assert.equal(B.haut, 1); assert.deepEqual(B.kopf, [0, 1, -1, 0, 0.5, 0, 1, 0]);
for (let i = 0; i < 500; i++) { const a = gewuerfelt(); assert.deepEqual(sauber(JSON.parse(JSON.stringify(a))), a); REGLER.forEach(([, , k, u, o]) => assert(a.kopf[k] >= u && a.kopf[k] <= o)); }
console.log('PASS Aussehen: Eingaben gueltig, 500 Wuerfe unveraendert durch den Spielstand');
