// Weitere Ablaeufe aus der Universal Animation Library (CC0, Quaternius): assets/chars/clips2.bin + clips2.json.
// Aufruf aus einem Ordner mit @gltf-transform/core: node clips.mjs <moorfall-assets> <assets/chars>. Gleiches Format wie in chars.mjs.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const { NodeIO } = await import(createRequire(process.cwd() + '/x.js').resolve('@gltf-transform/core'));
const [src, out] = process.argv.slice(2), io = new NodeIO(), FPS = 20, names = JSON.parse(fs.readFileSync(path.join(out, 'figuren.json'))).rigs.m.names;
const CLIPS = { UAL1: { Jump_Start: 'absprung', Jump_Land: 'landen', Walk_Formal_Loop: 'schreiten', PickUp_Table: 'aufheben', Sitting_Enter: 'hinsetzen', Spell_Simple_Enter: 'zauber_an', Spell_Simple_Idle_Loop: 'zauber_halt' },
  UAL2: { Chest_Open: 'truhe', ClimbUp_1m_RM: 'klettern', Farm_PlantSeed: 'saeen', Farm_Watering: 'giessen', Idle_Rail_Loop: 'anlehnen', Idle_Rail_Call: 'rufen', Idle_Shield_Break: 'schildbruch', Melee_Hook: 'haken', Sword_Regular_A_Rec: 'hieb_aus', Sword_Regular_B_Rec: 'hieb2_aus', Melee_Hook_Rec: 'haken_aus' } };
const bufs = [], clips = {}; let off = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, o = off; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return [o, a.length]; };
for (const [lib, map] of Object.entries(CLIPS)) {
  const doc = await io.read(path.join(src, `animations/${lib}.glb`)), J = doc.getRoot().listSkins()[0].listJoints(), ruhe = new Map(J.map((n) => [n.getName(), n]));
  for (const an of doc.getRoot().listAnimations()) {
    const key = map[an.getName()]; if (!key) continue; const tr = {}; let dur = 0;
    for (const ch of an.listChannels()) { const s = ch.getSampler(), t = s.getInput().getArray(); dur = Math.max(dur, t[t.length - 1]); tr[ch.getTargetNode().getName() + ':' + ch.getTargetPath()] = [t, s.getOutput()]; }
    const F = Math.max(2, Math.round(dur * FPS) + 1), q = new Int16Array(F * names.length * 4), p = new Float32Array(F * 3);
    const sample = ([t, o], time, n) => { let i = 0; while (i < t.length - 1 && t[i + 1] < time) i++; const e = Math.min(i + 1, t.length - 1), f = e === i ? 0 : Math.min(1, Math.max(0, (time - t[i]) / (t[e] - t[i]))), a = o.getElement(i, []), b = o.getElement(e, []); if (n === 3) return a.map((v, k) => v * (1 - f) + b[k] * f); const s = a.reduce((x, v, k) => x + v * b[k], 0) < 0 ? -1 : 1, r = a.map((v, k) => v * (1 - f) + b[k] * f * s), l = Math.hypot(...r); return r.map((v) => v / l); };
    for (let f = 0; f < F; f++) { const time = dur * f / (F - 1); names.forEach((n, i) => { const c = tr[n + ':rotation'], r = c ? sample(c, time, 4) : ruhe.get(n).getRotation(); for (let k = 0; k < 4; k++) q[(f * names.length + i) * 4 + k] = Math.round(r[k] * 32767); }); const c = tr['pelvis:translation']; p.set(c ? sample(c, time, 3) : ruhe.get('pelvis').getTranslation(), f * 3); }
    clips[key] = { dauer: +dur.toFixed(3), bilder: F, q: put(q), p: put(p) }; console.log(key, dur.toFixed(2), 'Becken', [0, F >> 1, F - 1].map((f) => [...p.slice(f * 3, f * 3 + 3)].map((x) => x.toFixed(2)).join('/')).join(' '));
  }
}
fs.writeFileSync(path.join(out, 'clips2.bin'), Buffer.concat(bufs)); fs.writeFileSync(path.join(out, 'clips2.json'), JSON.stringify(clips)); console.log('Bytes', off);
