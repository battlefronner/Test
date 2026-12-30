// Aufruf: node textures.mjs <quelle> <assets-ordner> [2k]. Mit 2k: desktop/hd/*.webp fuer die Stufe ultra des eigenstaendigen Programms; Quellen ohne 2k-Fassung fehlen dort und bleiben 1k.
// Baut assets/tex (1024er JPEG: _d Farbe, _n Normalen OpenGL, _r AO/Rauheit/Metall) und assets/sky aus Poly Haven (CC0).
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const req = createRequire(process.cwd() + '/x.js'), sharp = (await import(req.resolve('sharp'))).default;
const [src, out, G = '1k'] = process.argv.slice(2), HD = G === '2k', raus = HD ? out : path.join(out, 'tex'), auf = (b, n, q) => HD ? b.webp({ quality: q + 4, smartSubsample: true }).toFile(path.join(raus, n + '.webp')) : null;
// Name: [Quelle, Saettigung, Zielhelligkeit 0-255 (0 = unveraendert; sonst wird im Spiel mit der Materialfarbe multipliziert)]
const T = { mauer: ['stone_wall_04', 0.5, 150], burg: ['castle_wall_slates', 0.55, 140], bruch: ['rustic_stone_wall', 0.5, 140], putz: ['rough_plaster_brick_04', 0.6, 165], bretter: ['brown_planks_03', 0.6, 150], schiefer: ['roof_slates_02', 0.6, 140], ziegel: ['roof_tiles_14', 0.7, 110],
  wiese: ['forrest_ground_01', 0.75, 0], schlamm: ['brown_mud_02', 0.8, 0], weg: ['brown_mud_rocks_01', 0.8, 0], pflaster: ['cobblestone_floor_07', 0.6, 0], acker: ['dry_mud_field_001', 0.8, 0], platten: ['stone_pavers', 0.6, 140], dielen: ['dark_wooden_planks', 0.7, 120], rinde: ['bark_brown_02', 0.7, 0], laub: ['forest_leaves_03', 0.8, 0], fels: ['rock_face', 0.6, 0] };
const find = (n) => { for (const d of fs.readdirSync(src)) { const p = path.join(src, d, n, G); if (/^(polyhaven-)?tex/.test(d) && fs.existsSync(p)) return p; } return null; };
await Promise.all(Object.entries(T).map(async ([name, [s, sat, lum]]) => {
  const p = find(s); if (!p && HD) { console.log('ohne 2k:', name); return; } const f = (k) => path.join(p, fs.readdirSync(p).find((x) => x.endsWith(`_${k}_${G}.jpg`)));
  let im = sharp(await sharp(f('diff')).modulate({ saturation: sat }).toBuffer());
  if (lum) { const st = await im.stats(), m = (st.channels[0].mean + st.channels[1].mean + st.channels[2].mean) / 3; im = im.linear(lum / m, 0); }
  if (HD) { await auf(im, name + '_d', 78); await auf(sharp(f('nor_gl')), name + '_n', 82); await auf(sharp(f('arm')).resize(1024), name + '_r', 76); return; }
  await im.jpeg({ quality: 78 }).toFile(path.join(out, 'tex', name + '_d.jpg'));
  await sharp(f('nor_gl')).jpeg({ quality: 80, chromaSubsampling: '4:4:4' }).toFile(path.join(out, 'tex', name + '_n.jpg'));
  await sharp(f('arm')).resize(512).jpeg({ quality: 76, chromaSubsampling: '4:4:4' }).toFile(path.join(out, 'tex', name + '_r.jpg'));
}));
