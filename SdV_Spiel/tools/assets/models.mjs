// Baut die Modelle in assets/models aus den CC0-Quellen (Poly Haven, Spiegel zuujis-cc0): vereinfachen, Texturen verkleinern, quantisieren.
// Aufruf aus einem Ordner mit installierten Paketen @gltf-transform/*, meshoptimizer, sharp: node models.mjs <quellordner> <ziel>
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const req = createRequire(process.cwd() + '/x.js'), imp = (n) => import(req.resolve(n));
const { NodeIO } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions');
const F = await imp('@gltf-transform/functions'), { MeshoptSimplifier } = await imp('meshoptimizer'), sharp = (await imp('sharp')).default;
const [src, out] = process.argv.slice(2); await MeshoptSimplifier.ready;
// Name: [Quelle, Zieldreiecke, Texturkante, nur diese Knoten]
const LIST = {
  bett: ['GothicBed_01', 5000, 512], schrank: ['GothicCabinet_01', 4000, 512], kommode: ['GothicCommode_01', 3500, 512], thron: ['WoodenChair_01', 5000, 512],
  tafel: ['WoodenTable_01', 1500, 512], stuhl: ['gallinera_chair', 3500, 512], truhe_tisch: ['gallinera_table', 2500, 512], tisch: ['wooden_table_02', 1000, 512], hocker: ['wooden_stool_02', 700, 256],
  regal: ['wooden_bookshelf_worn', 1500, 512], truhe: ['treasure_chest', 3500, 512], fass: ['wine_barrel_01', 1200, 512], eimer: ['wooden_bucket_01', 1000, 256], kiste: ['wooden_crate_01', 1000, 512],
  korb: ['wicker_basket_01', 1500, 256], kerzen: ['brass_candleholders', 5000, 256], laterne: ['wooden_lantern_01', 2000, 256], luster: ['lantern_chandelier_01', 6000, 256], feuerstelle: ['stone_fire_pit', 2500, 512],
  tor: ['large_castle_door', 4000, 512], gitter: ['large_iron_gate', 6000, 256], bank: ['painted_wooden_bench', 1500, 256], felsen: ['rock_moss_set_01', 6000, 512], findling: ['boulder_01', 1800, 512], stumpf: ['tree_stump_01', 2500, 512],
  stamm: ['dead_tree_trunk_02', 2500, 512], gras: ['grass_medium_01', 0, 512], strauch: ['shrub_01', 0, 512], strauch2: ['shrub_03', 0, 512], farn: ['fern_02', 0, 512], nessel: ['nettle_plant', 0, 512],
  w_estoc: ['antique_estoc', 1500, 512], w_schild: ['kite_shield', 1800, 512], w_kolben: ['ornate_medieval_mace', 2000, 256], w_hammer: ['ornate_war_hammer', 1800, 256], w_dolch: ['ornate_medieval_dagger', 1500, 256], w_saebel: ['wooden_handle_saber', 1200, 256],
};
const find = (n) => { for (const d of fs.readdirSync(src)) { const p = path.join(src, d, n, '1k'); if (d.startsWith('polyhaven-') && fs.existsSync(p)) return path.join(p, fs.readdirSync(p).find((f) => f.endsWith('.gltf'))); } return null; };
const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);
for (const [name, [s, target, tex]] of Object.entries(LIST)) {
  const file = find(s); if (!file) { console.log('FEHLT', s); continue; }
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file), t0 = tris(doc);
  await doc.transform(F.dedup(), F.flatten(), F.weld());
  if (target && t0 > target) await doc.transform(F.simplify({ simplifier: MeshoptSimplifier, ratio: target / t0, error: 0.02 }));
  for (const m of doc.getRoot().listMaterials()) { m.setOcclusionTexture(null); }
  // Blattwerk braucht Alpha: PNG/WebP belassen, sonst JPEG
  for (const t of doc.getRoot().listTextures()) {
    const im = sharp(Buffer.from(t.getImage())), md = await im.metadata(), st = md.hasAlpha ? await im.stats() : null, alpha = st && !st.isOpaque, k = Math.min(tex, md.width);
    const r = im.resize(k, k, { fit: 'fill' }); t.setImage(await (alpha ? r.webp({ quality: 82 }) : r.jpeg({ quality: 80 })).toBuffer()); t.setMimeType(alpha ? 'image/webp' : 'image/jpeg'); t.setURI('');
    if (alpha) doc.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
  }
  await doc.transform(F.prune(), F.quantize());
  const b = await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc); fs.writeFileSync(path.join(out, name + '.glb'), b);
  const bb = F.getBounds(doc.getRoot().listScenes()[0]);
  console.log(name.padEnd(12), s.padEnd(24), Math.round(t0), '->', Math.round(tris(doc)), Math.round(b.length / 1024) + ' KB', 'Groesse', bb.max.map((v, i) => +(v - bb.min[i]).toFixed(2)).join('x'), doc.getRoot().listNodes().filter((n) => n.getMesh()).length + ' Teile');
}
