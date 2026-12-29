// Oberflaechen aus fotografierten Texturen (assets/tex, CC0 Poly Haven, gebaut mit tools/assets/textures.mjs).
// Texturen laden im Hintergrund; bis dahin zeigt das Material die reine Farbe.
const THREE = window.THREE;
const BASE = new URL('../../assets/', import.meta.url).href;
const loader = new THREE.TextureLoader(), cache = new Map();
export const LADEN = { offen: 0, fertig: 0 };
export function tex(name, srgb = false, wrap = true) {
  const k = name; if (cache.has(k)) return cache.get(k);
  LADEN.offen++; const done = () => { LADEN.fertig++; };
  const t = loader.load(BASE + name, done, undefined, done); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.encoding = THREE.sRGBEncoding; cache.set(k, t); return t;
}
// Kantenlaenge einer Kachel in Metern; Welt-UVs sind auf 3 m je Einheit gelegt (worldUV)
const SIZE = { mauer: 2.6, burg: 3.6, bruch: 2.8, putz: 3.2, bretter: 2.2, schiefer: 3, ziegel: 2.6, platten: 2.4, dielen: 2.2, pflaster: 1.9, acker: 4, schlamm: 3, weg: 3.2, fels: 4, rinde: 1.4, wiese: 3, laub: 3 };
const mats = new Map();
// Mauerwerk auf langen Flaechen: zweite, versetzte Abtastung derselben Aufnahme je Steinlage mischt sich fleckweise ein
const WAND = new Set(['mauer', 'burg', 'bruch', 'putz']);
// Texturen mit neutraler Helligkeit werden mit der Bauteilfarbe getoent, die uebrigen nur leicht
const TINT = new Set(['mauer', 'burg', 'bruch', 'putz', 'bretter', 'schiefer', 'ziegel', 'platten', 'dielen']);
export function pbr(name, color = 0x808080, { side = THREE.FrontSide, unit = 3, metal = false } = {}) {
  const key = name + ':' + color + ':' + side + ':' + unit; if (mats.has(key)) return mats.get(key);
  const c = new THREE.Color(color), l = Math.max(0.01, 0.3 * c.r + 0.59 * c.g + 0.11 * c.b), o = new THREE.Color(1, 1, 1);
  if (TINT.has(name)) { const k = Math.min(1, 0.07 + l * 1.12); o.setRGB(c.r / l, c.g / l, c.b / l).lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(k); }
  const map = tex('tex/' + name + '_d.jpg', true), rep = unit / SIZE[name]; let d = map; if (rep !== 1) { const ck = name + '@' + rep.toFixed(3); if (!cache.has(ck)) { LADEN.offen++; const t = loader.load(BASE + 'tex/' + name + '_d.jpg', () => { LADEN.fertig++; }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.encoding = THREE.sRGBEncoding; t.repeat.set(rep, rep); cache.set(ck, t); } d = cache.get(ck); }
  const wand = WAND.has(name), arm = tex('tex/' + name + '_r.jpg'), m = new THREE.MeshStandardMaterial({ color: o, map: d, normalMap: tex('tex/' + name + '_n.jpg'), roughnessMap: arm, roughness: 1, metalness: metal ? 1 : 0, side });
  // Grossflaechige Helligkeitsschwankung und Schmutzfahnen in Weltkoordinaten: bricht die Kachelwiederholung
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wpP=vec4(position,1.0);\n#ifdef USE_INSTANCING\nwpP=instanceMatrix*wpP;\n#endif\nvWp=(modelMatrix*wpP).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; float mh(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float mn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(mh(i),mh(i+vec3(1,0,0)),f.x),mix(mh(i+vec3(0,1,0)),mh(i+vec3(1,1,0)),f.x),f.y),mix(mix(mh(i+vec3(0,0,1)),mh(i+vec3(1,0,1)),f.x),mix(mh(i+vec3(0,1,1)),mh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', (wand ? BRUCH : '#include <map_fragment>') + '\n{ float g=mn(vWp*0.35)*0.6+mn(vWp*1.3)*0.4; float s=mn(vec3(vWp.x*1.6,vWp.y*0.22,vWp.z*1.6)); diffuseColor.rgb*=(0.62+0.7*g)*mix(1.0,0.72,smoothstep(0.5,0.85,s)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.80,0.86,0.66),smoothstep(0.55,0.8,mn(vWp*0.22+7.0))*0.6); }');
  };
  if (wand) m.customProgramCacheKey = () => 'wand1'; m.normalScale.set(1.15, 1.15); m.userData.pbr = name; m.userData.sammel = [name, side, unit, metal].join(':'); mats.set(key, m); return m;
}
// vUv2/vNormalMapUv kennt diese Fassung nicht: vUv gilt fuer alle Karten. Die Normale bleibt bei der ersten Abtastung, ihr Beitrag ist auf Entfernung klein.
const BRUCH = `vec2 uB = vUv*0.731+vec2(0.37,0.19); float mB = smoothstep(0.42,0.58,mn(vWp*vec3(0.21,0.34,0.21)+3.0)*0.65+mn(vWp*0.9)*0.35);
      vec4 tA = texture2D(map,vUv), tB = texture2D(map,uB); diffuseColor *= mix(tA,tB,mB);`;
// Materialwahl nach Bauteilfarbe (gleiche Heuristik wie die frueheren Platzhalter): Brauntoene Holz, helle Toene Putz, sonst Mauerwerk
export function setFor(color, role) {
  if (role === 'roof') { const r = (color >> 16) & 255, b = color & 255; return r > b + 14 && r > 0x44 ? 'ziegel' : 'schiefer'; }
  if (role === 'field') return 'acker'; if (role === 'burg') return 'burg'; if (role === 'platten') return 'platten'; if (role === 'dielen') return 'dielen';
  const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
  if ((r > g + 18 && g > b && r < 140) || (r < 0x60 && r > g * 1.25 && g > b * 1.2)) return 'bretter'; if (r >= 118 && g >= 100 && b >= 80) return 'putz'; return r + g + b < 0xc8 ? 'bruch' : 'mauer';
}
