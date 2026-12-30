// Baut assets/chars/figuren.bin + figuren.json + atlas.jpg aus den CC0-Figuren von Quaternius (Ablage Dallolz/moorfall-assets).
// Ein Skelett je Koerperform, ein Atlas, Teile mit zwei Detailstufen, Animationen als int16-Quaternionen (20 Bilder/s).
// Eigenbau aus denselben Netzen: Plattenteile (nach aussen versetzte, geglaettete Kopien der Kleidung).
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const req = createRequire(process.cwd() + '/x.js'), imp = (n) => import(req.resolve(n));
const { NodeIO } = await imp('@gltf-transform/core'), { MeshoptSimplifier } = await imp('meshoptimizer'), sharp = (await imp('sharp')).default;
const [src, out] = process.argv.slice(2); await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO(), read = (p) => io.read(path.join(src, p));

// --- Atlas 2048 x 2048: Zellen [x, y, Kante]
const CELL = { MI_Peasant: [0, 0, 1024], MI_Ranger: [1024, 0, 1024], MI_Superhero_Male: [0, 1024, 512], MI_Regular_Male: [512, 1024, 512], MI_Superhero_Female: [1024, 1024, 512], MI_Regular_Female: [1536, 1024, 512], MI_Eyes: [0, 1536, 256], MI_Hair_1: [512, 1536, 512], MI_Hair_2: [1024, 1536, 512] };
// Zonen: 0 Stoff (faerbt nach Fraktion, wo die Textur grau ist), 1 Haut, 2 Haar, 3 Stahl, 4 Auge
const ZONE = { MI_Peasant: 0, MI_Ranger: 0, MI_Eyes: 4, MI_Hair_1: 2, MI_Hair_2: 2 }, zone = (m) => ZONE[m] ?? 1;
const atlasImg = new Map();
async function cellImage(name, buf) {
  const [, , s] = CELL[name], { data, info } = await sharp(buf).removeAlpha().resize(s, s).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += info.channels) {
    let [r, g, b] = [data[i], data[i + 1], data[i + 2]]; const l = 0.35 * r + 0.5 * g + 0.15 * b;
    if (name === 'MI_Ranger') { if (g > r * 1.12 && g > b * 1.05) { const v = Math.min(215, 95 + l * 0.95); r = g = b = v; } else { r = l + (r - l) * 0.55; g = l + (g - l) * 0.55; b = l + (b - l) * 0.55; } }
    else if (name === 'MI_Peasant') { const gl = (v, a, e) => { const q = Math.max(0, Math.min(1, (v - a) / (e - a))); return q * q * (3 - 2 * q); }, mx = Math.max(r, g, b, 1), tuch = gl(l, 58, 88) * (1 - gl((mx - Math.min(r, g, b)) / mx, 0.42, 0.54)); // Leinen samt schattierter Borte weich trennen, sonst fransen die Kanten aus
      if (b > g * 1.02 && l > 30 && l < 118) { const v = Math.min(205, 60 + l * 1.4); r = g = b = v; } else if (tuch > 0) { const v = Math.min(205, l * 0.95), u = [r, g, b].map((x) => 8 + l + (x - l) * 0.6); [r, g, b] = u.map((x) => x + (v - x) * tuch); } else { r = 8 + l + (r - l) * 0.6; g = 8 + l + (g - l) * 0.6; b = 8 + l + (b - l) * 0.6; } }
    else if (zone(name) === 1) { r = l + (r - l) * 0.62; g = l + (g - l) * 0.62; b = l + (b - l) * 0.62; }
    else if (name === 'MI_Eyes') { r = l + (r - l) * 0.5; g = l + (g - l) * 0.5; b = l + (b - l) * 0.5; }
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

// --- Matrizen (spaltenweise)
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function inv(m) { const a = [0, 1, 2, 3].map((r) => [...[0, 1, 2, 3].map((c) => m[c * 4 + r]), ...[0, 1, 2, 3].map((c) => +(c === r))]); for (let i = 0; i < 4; i++) { let p = i; for (let r = i; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r; [a[i], a[p]] = [a[p], a[i]]; const d = a[i][i]; a[i] = a[i].map((v) => v / d); for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; a[r] = a[r].map((v, k) => v - f * a[i][k]); } } const o = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o.push(a[r][4 + c]); return o; }
const ap = (m, v, w = 1) => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * w);

function rig(doc) {
  const s = doc.getRoot().listSkins()[0], j = s.listJoints(), names = j.map((n) => n.getName()), a = s.getInverseBindMatrices(), ibm = names.map((_, i) => a.getElement(i, []));
  return { names, ibm, parent: j.map((n) => { const p = n.getParentNode(); return p ? names.indexOf(p.getName()) : -1; }), rest: j.map((n) => [n.getTranslation(), n.getRotation(), n.getScale()]), top: (() => { let p = j[0].getParentNode(); const c = []; while (p) { c.push([p.getName(), p.getTranslation(), p.getRotation(), p.getScale()]); p = p.getParentNode(); } return c; })() };
}
const rigs = {};
// Liest Netze als einfache Dreiecksliste, umgerechnet auf die Bindepose des Zielskeletts
async function load(file, form, pick = () => true) {
  const doc = await read(file), R = rig(doc), T = rigs[form], fix = T.ibm.map((m, i) => mul(inv(m), R.ibm[i])), parts = {};
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh || !pick(mesh.getName())) continue;
    for (const p of mesh.listPrimitives()) {
      const mat = p.getMaterial().getName(), tex = p.getMaterial().getBaseColorTexture(); if (tex && !atlasImg.has(mat)) atlasImg.set(mat, await cellImage(mat, tex.getImage()));
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), I = p.getIndices();
      const g = { pos: [], nor: [], uv: [], j: [], w: [], z: [], idx: Array.from(I.getArray()) }, [cx, cy, cs] = CELL[mat];
      for (let i = 0; i < P.getCount(); i++) {
        const v = P.getElement(i, []), n = N.getElement(i, []), jj = J.getElement(i, []), ww = W.getElement(i, []), sum = ww.reduce((a, b) => a + b) || 1, q = [0, 0, 0], m = [0, 0, 0];
        for (let k = 0; k < 4; k++) if (ww[k]) { const a = ap(fix[jj[k]], v), b = ap(fix[jj[k]], n, 0); for (let c = 0; c < 3; c++) { q[c] += a[c] * ww[k] / sum; m[c] += b[c] * ww[k] / sum; } }
        const l = Math.hypot(...m) || 1; g.pos.push(...q); g.nor.push(...m.map((x) => x / l)); g.j.push(...jj); g.w.push(...ww.map((x) => x / sum)); g.z.push(zone(mat));
        const uv = U.getElement(i, []).map((x) => Math.min(0.998, Math.max(0.002, x - (x > 1.001 || x < -0.001 ? Math.floor(x) : 0)))); g.uv.push((cx + uv[0] * cs) / 2048, (cy + uv[1] * cs) / 2048);
      }
      (parts[mesh.getName() + '|' + mat] = g);
    }
  }
  return parts;
}
const merge = (list) => { const o = { pos: [], nor: [], uv: [], j: [], w: [], z: [], idx: [] }; for (const g of list) { const b = o.pos.length / 3; for (const k of ['pos', 'nor', 'uv', 'j', 'w', 'z']) for (const x of g[k]) o[k].push(x); for (const i of g.idx) o.idx.push(i + b); } return o; };
const compact = (g) => { const map = new Map(), o = { pos: [], nor: [], uv: [], j: [], w: [], z: [], idx: [] }; for (const i of g.idx) { if (!map.has(i)) { map.set(i, map.size); o.pos.push(...g.pos.slice(i * 3, i * 3 + 3)); o.nor.push(...g.nor.slice(i * 3, i * 3 + 3)); o.uv.push(...g.uv.slice(i * 2, i * 2 + 2)); o.j.push(...g.j.slice(i * 4, i * 4 + 4)); o.w.push(...g.w.slice(i * 4, i * 4 + 4)); o.z.push(g.z[i]); } o.idx.push(map.get(i)); } return o; };
// Dreiecke behalten, deren Ecken ueberwiegend an den genannten Knochen haengen
const region = (g, names, form, min = 0.5) => { const ok = new Set(names.map((n) => rigs[form].names.indexOf(n))), s = (i) => { let t = 0; for (let k = 0; k < 4; k++) if (ok.has(g.j[i * 4 + k])) t += g.w[i * 4 + k]; return t; }, idx = []; for (let t = 0; t < g.idx.length; t += 3) if (Math.min(s(g.idx[t]), s(g.idx[t + 1]), s(g.idx[t + 2])) >= min) idx.push(g.idx[t], g.idx[t + 1], g.idx[t + 2]); return compact({ ...g, idx }); };
// Platte: ueber die Lage verschweissen, glaetten, nach aussen versetzen, als Stahl markieren
function plate(g, off, smooth = 6) {
  const key = (i) => [0, 1, 2].map((c) => Math.round(g.pos[i * 3 + c] * 2000)).join(), m = new Map(), of = [], n = g.pos.length / 3, P = [];
  for (let i = 0; i < n; i++) { const k = key(i); if (!m.has(k)) { m.set(k, P.length); P.push(g.pos.slice(i * 3, i * 3 + 3)); } of.push(m.get(k)); }
  const nb = P.map(() => new Set()); for (let t = 0; t < g.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => of[g.idx[t + k]]); nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  let Q = P; for (let s = 0; s < smooth; s++) Q = Q.map((p, i) => { const L = [...nb[i]]; if (!L.length) return p; const a = [0, 0, 0]; for (const x of L) for (let c = 0; c < 3; c++) a[c] += Q[x][c] / L.length; return p.map((v, c) => v * 0.5 + a[c] * 0.5); });
  const N = Q.map(() => [0, 0, 0]); for (let t = 0; t < g.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => of[g.idx[t + k]]), u = Q[b].map((v, i) => v - Q[a][i]), v = Q[c].map((x, i) => x - Q[a][i]), cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const x of [a, b, c]) for (let i = 0; i < 3; i++) N[x][i] += cr[i]; }
  N.forEach((v) => { const l = Math.hypot(...v) || 1; v[0] /= l; v[1] /= l; v[2] /= l; });
  // Verlust durch Glaettung ausgleichen: nie unter die Ausgangsflaeche
  const o = { pos: [], nor: [], uv: [], j: [], w: [], z: [], idx: [] };
  for (let q = 0; q < P.length; q++) { const i = of.indexOf(q), d = P[q].reduce((s, v, c) => s + (v - Q[q][c]) * N[q][c], 0), e = off + Math.max(0, d); o.pos.push(...Q[q].map((v, c) => v + N[q][c] * e)); o.nor.push(...N[q]); o.uv.push(Q[q][0] % 1 * 0.5 + 0.5, Q[q][1] % 1 * 0.5); o.j.push(...g.j.slice(i * 4, i * 4 + 4)); o.w.push(...g.w.slice(i * 4, i * 4 + 4)); o.z.push(3); }
  o.idx = g.idx.map((i) => of[i]); return o;
}
// tris: Zieldreiecke nah; fern = ein Viertel
function lods(g, tris) {
  const P = new Float32Array(g.pos), I = new Uint32Array(g.idx), sim = (t, e) => { if (I.length / 3 <= t) return I; return MeshoptSimplifier.simplify(I, P, 3, Math.floor(t) * 3, e)[0]; };
  const a = sim(tris, 0.02); let b = MeshoptSimplifier.simplifySloppy ? null : null; b = sim(tris * 0.22, 0.12); return [a, b];
}

rigs.m = rig(await read('outfits/Male_Ranger.glb')); rigs.f = rig(await read('outfits/Female_Ranger.glb'));
const L = {}; // Name -> Netz
const has = (o, re) => merge(Object.entries(o).filter(([k]) => re.test(k)).map(([, v]) => v));
for (const [form, S] of [['m', 'Male'], ['f', 'Female']]) {
  const P = await load(`outfits/${S}_Peasant.glb`, form), R = await load(`outfits/${S}_Ranger.glb`, form), H = await load(`characters/Superhero_${S}.glb`, form);
  L[form + '_bauer'] = [has(P, /./), 6500]; L[form + '_jaeger'] = [has(R, /Arms|Body|Feet|Legs/), 8500];
  L[form + '_kapuze'] = [has(R, /Hood/), 1200]; L[form + '_schulter'] = [has(R, /Pauldron/), 800];
  const face = Object.entries(H).filter(([k]) => /Superhero/.test(k.split('|')[1])).map(([, v]) => region(v, ['Head', 'neck_01'], form, 0.45)), rest = Object.entries(H).filter(([k]) => !/Superhero/.test(k.split('|')[1])).map(([, v]) => v);
  L[form + '_kopf'] = [merge([...face, ...rest]), 4200];
  const body = has(R, /Body\|/), arms = has(R, /Arms\|MI_Ranger/), legs = has(R, /Legs/), feet = has(R, /Feet/);
  L[form + '_brust'] = [plate(region(body, ['spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'], form, 0.35), 0.016), 1600];
  L[form + '_platte'] = [merge([plate(region(arms, ['upperarm_l', 'upperarm_r'], form, 0.4), 0.014), plate(region(legs, ['thigh_l', 'thigh_r'], form, 0.6), 0.014), plate(region(feet, ['calf_l', 'calf_r'], form, 0.5), 0.012)]), 2600];
}
for (const [f, form, n] of [['Hair_Beard', 'm', 'bart'], ['Hair_Buzzed', 'm', 'kurz'], ['Hair_SimpleParted', 'm', 'scheitel'], ['Hair_Buns', 'f', 'knoten'], ['Hair_Long', 'f', 'lang'], ['Hair_BuzzedFemale', 'f', 'kurz']]) L[form + '_' + n] = [has(await load(`hair/${f}.glb`, form), /./), 1500];

const bufs = []; let off = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, o = off; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return [o, a.length]; };
const meta = { rigs: {}, teile: {}, clips: {} };
for (const k of ['m', 'f']) meta.rigs[k] = { names: rigs[k].names, parent: rigs[k].parent, rest: rigs[k].rest.map((r) => r.map((v) => v.map((x) => +x.toFixed(5)))), ibm: rigs[k].ibm.map((m) => Array.from(m, (x) => +x.toFixed(6))), top: rigs[k].top };
for (const [name, [g, t]] of Object.entries(L)) {
  const [a, b] = lods(g, t), used = compact({ ...g, idx: [...a, ...b] }), na = a.length, n = used.pos.length / 3;
  meta.teile[name] = { n, pos: put(new Float32Array(used.pos)), nor: put(Int8Array.from(used.nor, (x) => Math.round(x * 127))), uv: put(Uint16Array.from(used.uv, (x) => Math.round(Math.min(1, Math.max(0, x)) * 65535))), j: put(Uint8Array.from(used.j)), w: put(Uint8Array.from(used.w, (x) => Math.round(x * 255))), z: put(Uint8Array.from(used.z)), idx: put(Uint16Array.from(used.idx.slice(0, na))), fern: put(Uint16Array.from(used.idx.slice(na))) };
  console.log(name.padEnd(12), g.idx.length / 3, '->', na / 3, '/', b.length / 3, 'Ecken', n);
}
// --- Animationen
const CLIPS = { UAL1: { Idle_Loop: 'stehen', Idle_Talking_Loop: 'reden', Walk_Loop: 'gehen', Jog_Fwd_Loop: 'laufen', Sprint_Loop: 'rennen', Crouch_Idle_Loop: 'ducken', Crouch_Fwd_Loop: 'schleichen', Death01: 'tod', Hit_Chest: 'treffer', Hit_Head: 'treffer2', Roll: 'rolle', Sword_Attack: 'schwer', Sword_Idle: 'kampf', Punch_Cross: 'faust', Punch_Jab: 'faust2', Pistol_Aim_Neutral: 'zielen', Pistol_Shoot: 'schuss', Pistol_Reload: 'laden', Spell_Simple_Shoot: 'zauber', Sitting_Idle_Loop: 'sitzen', Sitting_Talking_Loop: 'sitzreden', Fixing_Kneeling: 'knien', Idle_Torch_Loop: 'fackel', Jump_Loop: 'sprung', Interact: 'greifen', Push_Loop: 'schieben', Driving_Loop: 'reiten' },
  UAL2: { Sword_Regular_A: 'hieb', Sword_Regular_B: 'hieb2', Sword_Regular_C: 'hieb3', Sword_Block: 'block', Idle_Shield_Loop: 'schild', Shield_OneShot: 'schildstoss', Hit_Knockback: 'umgeworfen', Zombie_Idle_Loop: 'ztstehen', Zombie_Walk_Fwd_Loop: 'ztgehen', Zombie_Scratch: 'zthieb', Idle_FoldArms_Loop: 'arme', Farm_Harvest: 'ernten', TreeChopping_Loop: 'hacken', Walk_Carry_Loop: 'tragen', Consume: 'trinken', LayToIdle: 'aufstehen', OverhandThrow: 'werfen', Idle_No_Loop: 'nein', Yes: 'ja' } };
const FPS = 20, names = rigs.m.names;
for (const [lib, map] of Object.entries(CLIPS)) {
  const doc = await read(`animations/${lib}.glb`), A = rig(doc);
  if (!meta.animPelvis) { meta.animPelvis = A.rest[1][0]; const d = names.map((n, i) => [n, Math.abs(A.rest[A.names.indexOf(n)][1].reduce((s, x, k) => s + x * rigs.m.rest[i][1][k], 0))]).filter(([, x]) => x < 0.999); console.log('Ruhedrehung abweichend:', d.length, d.slice(0, 5)); }
  for (const an of doc.getRoot().listAnimations()) {
    const key = map[an.getName()]; if (!key) continue;
    const tr = {}; let dur = 0; for (const ch of an.listChannels()) { const s = ch.getSampler(), t = s.getInput().getArray(); dur = Math.max(dur, t[t.length - 1]); tr[ch.getTargetNode().getName() + ':' + ch.getTargetPath()] = [t, s.getOutput(), s.getInterpolation()]; }
    const F = Math.max(2, Math.round(dur * FPS) + 1), q = new Int16Array(F * names.length * 4), p = new Float32Array(F * 3);
    const sample = (c, time, n) => { const [t, o] = c; let i = 0; while (i < t.length - 1 && t[i + 1] < time) i++; const e = Math.min(i + 1, t.length - 1), f = e === i ? 0 : Math.min(1, Math.max(0, (time - t[i]) / (t[e] - t[i]))), a = o.getElement(i, []), b = o.getElement(e, []); if (n === 4) { const s = a.reduce((x, v, k) => x + v * b[k], 0) < 0 ? -1 : 1, r = a.map((v, k) => v * (1 - f) + b[k] * f * s), l = Math.hypot(...r); return r.map((v) => v / l); } return a.map((v, k) => v * (1 - f) + b[k] * f); };
    for (let f = 0; f < F; f++) { const time = dur * f / (F - 1); names.forEach((n, i) => { const c = tr[n + ':rotation'], r = c ? sample(c, time, 4) : A.rest[A.names.indexOf(n)][1]; for (let k = 0; k < 4; k++) q[(f * names.length + i) * 4 + k] = Math.round(r[k] * 32767); }); const c = tr['pelvis:translation']; p.set(c ? sample(c, time, 3) : A.rest[1][0], f * 3); }
    meta.clips[key] = { dauer: +dur.toFixed(3), bilder: F, q: put(q), p: put(p) };
  }
}
fs.writeFileSync(path.join(out, 'figuren.bin'), Buffer.concat(bufs)); fs.writeFileSync(path.join(out, 'figuren.json'), JSON.stringify(meta));
const roh = await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#808080' } }).composite([...atlasImg].map(([n, input]) => ({ input, left: CELL[n][0], top: CELL[n][1] }))).removeAlpha().raw().toBuffer();
// Kachelraender auffuellen: nur Bildpunkte, die sicher in einem Dreieck liegen, gelten; alles andere uebernimmt die naechste gueltige Farbe. Sonst scheint der Rand als Naht durch
{ const G = 2048, innen = new Uint8Array(G * G), alle = Buffer.concat(bufs); for (const t of Object.values(meta.teile)) { const uv = new Uint16Array(alle.buffer.slice(alle.byteOffset + t.uv[0], alle.byteOffset + t.uv[0] + t.uv[1] * 2)), I = new Uint16Array(alle.buffer.slice(alle.byteOffset + t.idx[0], alle.byteOffset + t.idx[0] + t.idx[1] * 2));
    for (let i = 0; i < I.length; i += 3) { const P = [0, 1, 2].map((k) => [uv[I[i + k] * 2] / 65535 * G - 0.5, uv[I[i + k] * 2 + 1] / 65535 * G - 0.5]), F = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0]); if (Math.abs(F) < 1e-6) continue; const x0 = Math.max(0, Math.ceil(Math.min(...P.map((p) => p[0])))), x1 = Math.min(G - 1, Math.floor(Math.max(...P.map((p) => p[0])))), y0 = Math.max(0, Math.ceil(Math.min(...P.map((p) => p[1])))), y1 = Math.min(G - 1, Math.floor(Math.max(...P.map((p) => p[1]))));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { let ok = true; for (let k = 0; k < 3 && ok; k++) { const a = P[k], b = P[(k + 1) % 3]; if (((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) * Math.sign(F) < -1e-6) ok = false; } if (ok) innen[y * G + x] = 1; } } }
  let kern = innen.slice(); for (let r = 0; r < 2; r++) { const k2 = kern.slice(); for (let i = G; i < G * (G - 1); i++) if (kern[i] && !(kern[i - 1] && kern[i + 1] && kern[i - G] && kern[i + G])) k2[i] = 0; kern = k2; } // zwei Bildpunkte Rand gelten als verfaelscht
  for (let r = 0; r < 14; r++) { const k2 = kern.slice(); for (let i = G; i < G * (G - 1); i++) { if (kern[i]) continue; let n = 0, s = [0, 0, 0]; for (const o of [-1, 1, -G, G, -G - 1, -G + 1, G - 1, G + 1]) if (kern[i + o]) { n++; for (let c = 0; c < 3; c++) s[c] += roh[(i + o) * 3 + c]; } if (n) { for (let c = 0; c < 3; c++) roh[i * 3 + c] = s[c] / n; k2[i] = 1; } } kern = k2; }
  await sharp(roh, { raw: { width: G, height: G, channels: 3 } }).jpeg({ quality: 86, chromaSubsampling: '4:4:4' }).toFile(path.join(out, 'atlas.jpg')); }
console.log(Object.entries(meta.clips).map(([k, c]) => k + ' ' + c.dauer).join(', '), JSON.stringify(rigs.m.top), 'Becken', meta.animPelvis, rigs.m.rest[1][0], rigs.f.rest[1][0]);
