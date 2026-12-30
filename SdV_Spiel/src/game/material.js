// Oberflaechen aus fotografierten Texturen (assets/tex, CC0 Poly Haven, gebaut mit tools/assets/textures.mjs).
// Texturen laden im Hintergrund; bis dahin zeigt das Material die reine Farbe.
const THREE = window.THREE;
// Gegenlicht: raue Flaechen (Erde, Nadeln, Putz) verschatten ihren Glanz selbst; ohne das leuchten sie bei tiefer Sonne weiss. Nasses und Glattes bleibt unberuehrt.
for (const k of ['standard', 'physical']) { const L = THREE.ShaderLib[k], a = '#include <lights_fragment_end>'; if (!L.fragmentShader.includes('matt_gegenlicht')) L.fragmentShader = L.fragmentShader.replace(a, a + '\n  reflectedLight.directSpecular *= 1.0 - 0.88 * smoothstep( 0.5, 0.92, material.roughness ); // matt_gegenlicht'); }
const BASE = new URL('../../assets/', import.meta.url).href;
const loader = new THREE.TextureLoader(), cache = new Map();
export const PROGRAMM = location.protocol === 'spiel:', HD = { an: false, geladen: 0, ani: 8 };
export const LADEN = { offen: 0, fertig: 0 };
export function tex(name, srgb = false, wrap = true) {
  const k = name; if (cache.has(k)) return cache.get(k);
  LADEN.offen++;
  const t = loader.load(BASE + name, geladen, undefined, () => { LADEN.fertig++; }); if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = HD.ani; if (srgb) t.encoding = THREE.sRGBEncoding; t.name = (/^tex\/(.+_[dnr])\.jpg$/.exec(name) || [])[1] || ''; cache.set(k, t); return t;
}
/** Stufe ultra im eigenstaendigen Programm: Oberflaechen mit doppelter Aufloesung (assets/hd, nur dort dabei). Fehlt ein Bild, bleibt das kleine */
const geladen = (t) => { LADEN.fertig++; t.userData.da = true; if (HD.an) feiner(t); };
const feiner = (t) => { if (t.name && !t.userData.hd) { t.userData.hd = true; new THREE.ImageLoader().load(BASE + 'hd/' + t.name + '.webp', (bild) => { t.dispose(); /* andere Groesse braucht neuen Speicher */ t.image = bild; t.needsUpdate = true; HD.geladen++; }, undefined, () => {}); } };
export function feinstufe(ultra) {
  const ani = ultra ? 16 : 8; for (const t of cache.values()) if (t.anisotropy === HD.ani && ani !== HD.ani) { t.anisotropy = ani; if (t.userData.da) t.needsUpdate = true; } HD.ani = ani;
  if (ultra && PROGRAMM && !HD.an) { HD.an = true; for (const t of cache.values()) if (t.userData.da) feiner(t); }
}
// Kantenlaenge einer Kachel in Metern; Welt-UVs sind auf 3 m je Einheit gelegt (worldUV)
const SIZE = { mauer: 2.6, burg: 3.6, bruch: 2.8, putz: 3.2, quader: 3.2, haus: 3.2, bretter: 2.2, schiefer: 3, ziegel: 2.6, platten: 2.4, dielen: 2.2, pflaster: 1.9, acker: 4, schlamm: 3, weg: 3.2, fels: 4, rinde: 1.4, wiese: 3, laub: 3 };
const mats = new Map();
// Mauerwerk auf langen Flaechen: zweite, versetzte Abtastung derselben Aufnahme je Steinlage mischt sich fleckweise ein
const WAND = new Set(['quader', 'mauer', 'burg', 'bruch', 'putz', 'haus']);
// Texturen mit neutraler Helligkeit werden mit der Bauteilfarbe getoent, die uebrigen nur leicht
const TINT = new Set(['quader', 'haus', 'rinde', 'mauer', 'burg', 'bruch', 'putz', 'bretter', 'schiefer', 'ziegel', 'platten', 'dielen']);
// Burgmauer: Aufnahme mit starken Hell-Dunkel-Spruengen beruhigt, dazu grosse Wetterzonen, dunkler Mauerfuss und Laufspuren von der Krone
const BURG = `
      { float l = dot(diffuseColor.rgb,vec3(0.3,0.59,0.11)), m = 0.20*dot(diffuse,vec3(0.3,0.59,0.11))/0.5; vec3 f = diffuseColor.rgb/max(l,0.01); l = m*pow(max(l,0.004)/m, 0.62); diffuseColor.rgb = mix(vec3(1.02,1.0,0.95),f,0.45)*l;
        diffuseColor.rgb *= mix(0.74,1.14,mn(vWp*vec3(0.09,0.13,0.09)+5.0)) * (1.0-0.30*smoothstep(0.52,0.82,mn(vec3(vWp.x*0.8,vWp.y*0.045,vWp.z*0.8)+9.0))); }`;
export function pbr(name, color = 0x808080, { side = THREE.FrontSide, unit = 3, metal = false } = {}) {
  const bild = name === 'quader' || name === 'haus' ? 'putz' : name, zweit = name === 'haus' ? 'bruch' : name === 'mauer' ? 'burg' : null; // Quaderwerk: glatter Grund, Fugen aus dem Shader; zweit: durchscheinendes Mauerwerk
  const key = name + ':' + color + ':' + side + ':' + unit; if (mats.has(key)) return mats.get(key);
  const c = new THREE.Color(color), l = Math.max(0.01, 0.3 * c.r + 0.59 * c.g + 0.11 * c.b), o = new THREE.Color(1, 1, 1);
  if (TINT.has(name)) { const k = Math.min(1, 0.07 + l * 1.12); o.setRGB(c.r / l, c.g / l, c.b / l).lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(k); }
  const map = tex('tex/' + bild + '_d.jpg', true), rep = unit / SIZE[name]; let d = map; if (rep !== 1) { const ck = bild + '@' + rep.toFixed(3); if (!cache.has(ck)) { LADEN.offen++; const t = loader.load(BASE + 'tex/' + bild + '_d.jpg', geladen); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = HD.ani; t.encoding = THREE.sRGBEncoding; t.repeat.set(rep, rep); t.name = bild + '_d'; cache.set(ck, t); } d = cache.get(ck); }
  const wand = WAND.has(name), arm = tex('tex/' + bild + '_r.jpg'), m = new THREE.MeshStandardMaterial({ color: o, map: d, normalMap: tex('tex/' + bild + '_n.jpg'), roughnessMap: arm, roughness: 1, metalness: metal ? 1 : 0, side });
  // Grossflaechige Helligkeitsschwankung und Schmutzfahnen in Weltkoordinaten: bricht die Kachelwiederholung
  m.onBeforeCompile = (s) => {
    if (zweit) s.uniforms.tZweit = { value: tex('tex/' + zweit + '_d.jpg', true) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wpP=vec4(position,1.0);\n#ifdef USE_INSTANCING\nwpP=instanceMatrix*wpP;\n#endif\nvWp=(modelMatrix*wpP).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${zweit ? 'uniform sampler2D tZweit; ' : ''}varying vec3 vWp; float mh(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float mn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(mh(i),mh(i+vec3(1,0,0)),f.x),mix(mh(i+vec3(0,1,0)),mh(i+vec3(1,1,0)),f.x),f.y),mix(mix(mh(i+vec3(0,0,1)),mh(i+vec3(1,0,1)),f.x),mix(mh(i+vec3(0,1,1)),mh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', (name === 'mauer' ? MAUER : wand ? BRUCH : '#include <map_fragment>') + (name === 'burg' ? BURG : '') + (name === 'haus' ? ABGEPLATZT : '') + (name === 'quader' ? QUADER : '') + '\n{ float g=mn(vWp*0.35)*0.6+mn(vWp*1.3)*0.4; float s=mn(vec3(vWp.x*1.6,vWp.y*0.22,vWp.z*1.6)); diffuseColor.rgb*=(0.62+0.7*g)*mix(1.0,0.72,smoothstep(0.5,0.85,s)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.80,0.86,0.66),smoothstep(0.55,0.8,mn(vWp*0.22+7.0))*0.6); }');
  };
  if (name === 'ziegel' || name === 'schiefer') { const vor = m.onBeforeCompile; m.onBeforeCompile = (s) => { vor(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'vec3 nVor = normal;\n#include <normal_fragment_maps>\nif (dachU) normal = nVor;').replace('#include <roughnessmap_fragment>', UNTERDACH + '\n#include <roughnessmap_fragment>'); }; m.customProgramCacheKey = () => 'dach1'; }
  if (wand || name === 'bretter') { const vor = m.onBeforeCompile; m.onBeforeCompile = (s) => { vor(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = max( roughnessFactor, 0.86 ); // Verwittertes glaenzt nicht'); }; m.customProgramCacheKey = () => 'bretter1'; }
  if (wand) { const k = { quader: 'quader1', haus: 'haus1', mauer: 'mauer1', burg: 'burg1' }[name] || 'wand1'; m.customProgramCacheKey = () => k; } m.normalScale.set(1.15, 1.15); m.userData.pbr = name; m.userData.sammel = [name, side, unit, metal].join(':'); mats.set(key, m); return m;
}
// vUv2/vNormalMapUv kennt diese Fassung nicht: vUv gilt fuer alle Karten. Die Normale bleibt bei der ersten Abtastung, ihr Beitrag ist auf Entfernung klein.
// Quaderlagen in Weltkoordinaten: Fugen und Tonwert je Stein, dazu Regenfahnen
const QUADER = `
      { vec3 nq = abs(normalize(cross(dFdx(vWp),dFdy(vWp)))); float gr = dot(diffuseColor.rgb,vec3(0.3,0.59,0.11)); diffuseColor.rgb = mix(vec3(gr),diffuseColor.rgb,0.5)*0.62;
        if (nq.y < 0.6) { vec2 q = vec2(nq.x>nq.z?vWp.z:vWp.x, vWp.y)/vec2(1.3,0.62); float lage = floor(q.y); q.x += mh(vec3(lage,3.0,7.0))*1.7+0.5*mod(lage,2.0); vec2 id = floor(q), f = fract(q), aa = fwidth(q)*1.2+0.001; vec2 e = min(f,1.0-f); float fuge = 1.0-min(smoothstep(0.012,0.012+aa.x+0.012,e.x), smoothstep(0.022,0.022+aa.y+0.02,e.y)); float weit = 1.0-smoothstep(0.25,0.8,max(aa.x,aa.y)); float t = mh(vec3(id,1.0)); diffuseColor.rgb *= mix(1.0,(0.86+0.24*t)*(1.0-0.42*fuge),weit); diffuseColor.rgb *= mix(vec3(1.0),t>0.6?vec3(1.04,1.0,0.93):vec3(0.95,0.99,1.04),weit); }
        diffuseColor.rgb *= 1.0-0.35*smoothstep(0.55,0.85,mn(vec3(vWp.x*0.9,vWp.y*0.05,vWp.z*0.9))); }`;
// Dach von unten: Schalbretter laengs zum First, darunter Sparren, statt Ziegel
const UNTERDACH = `
      vec3 dN = normalize(cross(dFdx(vWp),dFdy(vWp))); bool dachU = dN.y < -0.05;
      if (dachU) { float lg = abs(dN.x)>abs(dN.z) ? vWp.z : vWp.x, br = vWp.y/0.15, bi = floor(br), bf = fract(br), aB = fwidth(br); float ma = mn(vec3(lg*0.9+bi*7.3, bi*3.1, 2.0))*0.6+mn(vec3(lg*5.0+bi*3.7, br*6.0, 5.0))*0.4;
        vec3 hz = mix(vec3(0.052,0.034,0.021), vec3(0.125,0.086,0.055), ma)*(0.78+0.44*mh(vec3(bi,3.0,9.0))); hz *= 1.0-0.7*(1.0-smoothstep(0.03,0.05+aB,min(bf,1.0-bf)))*(1.0-smoothstep(0.3,0.8,aB));
        float sp = abs(fract(lg/0.95)-0.5)*0.95; hz = mix(vec3(0.075,0.050,0.031)*(0.7+0.6*mn(vWp*vec3(6.0,1.2,6.0))), hz*mix(0.55,1.0,smoothstep(0.08,0.17,sp)), smoothstep(0.070,0.076,sp)); diffuseColor.rgb = hz; }`;
const BRUCH = `vec2 uB = vUv*0.731+vec2(0.37,0.19); float mB = smoothstep(0.42,0.58,mn(vWp*vec3(0.21,0.34,0.21)+3.0)*0.65+mn(vWp*0.9)*0.35);
      vec4 tA = texture2D(map,vUv), tB = texture2D(map,uB); diffuseColor *= mix(tA,tB,mB);`;
// Bruchsteinmauer: Fugen aufgehellt, jeder Fleck mit eigenem Ton, helle Einzelsteine gedaempft (sie verraten das Raster), dazwischen Flickstellen aus Schichtmauerwerk
const MAUER = `vec4 tA = texture2D(map,vUv), tB = texture2D(tZweit,vUv*0.722); float lA = dot(tA.rgb,vec3(0.3,0.59,0.11)); float lB = dot(tB.rgb,vec3(0.3,0.59,0.11)); tB.rgb *= min(1.0,0.34/max(lB,0.01));
      tA.rgb = mix(tA.rgb, vec3(0.200,0.180,0.150), (1.0-smoothstep(0.10,0.26,lA))*0.62); tA.rgb *= mix(vec3(0.70,0.66,0.60),vec3(1.0,0.96,0.88),mn(vWp*vec3(1.9,2.6,1.9)+11.0));
      float mB = smoothstep(0.50,0.60,mn(vWp*vec3(0.23,0.36,0.23)+3.0)*0.72+mn(vWp*1.7)*0.28); diffuseColor *= mix(tA,tB*vec4(1.0,0.97,0.92,1.0),mB);`;
// Buergerhaus: Putz blaettert fleckweise ab, darunter Mauerwerk mit dunkler Bruchkante
const ABGEPLATZT = `
      { float ab = mn(vWp*vec3(0.42,0.55,0.42)+21.0)*0.66+mn(vWp*2.3+5.0)*0.24+mn(vWp*7.0)*0.10, f = smoothstep(0.635,0.650,ab), k = smoothstep(0.605,0.640,ab)*(1.0-f); vec3 st = texture2D(tZweit,vUv*1.143).rgb; float g = dot(diffuseColor.rgb,vec3(0.3,0.59,0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, st*mix(0.62,0.95,smoothstep(0.650,0.70,ab)), f); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(g*1.25+0.03), k*0.45); }`;
/** Findlinge: Farbe an das graue Gebirge angeglichen, Moos und Flechten auf der Wetterseite, dunkler Fuss */
let blockM = null; /** gebauter Felsblock: dieselbe Oberflaeche, Aufnahme von drei Seiten statt ueber UV */
export const blockMaterial = () => { if (blockM) return blockM; blockM = gestein(new THREE.MeshStandardMaterial({ map: tex('tex/fels_d.jpg', true), normalMap: tex('tex/fels_n.jpg'), normalScale: new THREE.Vector2(1.5, 1.5) }), true); return blockM; };
export function gestein(m, dreiseitig = false) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp, vWn; varying float vFuss;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 wM=modelMatrix;\n#ifdef USE_INSTANCING\nwM=modelMatrix*instanceMatrix;\n#endif\nvWp=(wM*vec4(position,1.0)).xyz; vWn=mat3(wM)*objectNormal; vFuss=vWp.y-(wM*vec4(0.0,0.0,0.0,1.0)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp, vWn; varying float vFuss; float mh(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float mn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(mh(i),mh(i+vec3(1,0,0)),f.x),mix(mh(i+vec3(0,1,0)),mh(i+vec3(1,1,0)),f.x),f.y),mix(mix(mh(i+vec3(0,0,1)),mh(i+vec3(1,0,1)),f.x),mix(mh(i+vec3(0,1,1)),mh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', `${dreiseitig ? 'vec3 gw=pow(abs(normalize(vWn)),vec3(5.0)); gw/=gw.x+gw.y+gw.z; diffuseColor.rgb*=texture2D(map,vWp.zy*0.31).rgb*gw.x+texture2D(map,vWp.xz*0.31).rgb*gw.y+texture2D(map,vWp.xy*0.31).rgb*gw.z;' : '#include <map_fragment>'}
      { float l=dot(diffuseColor.rgb,vec3(0.3,0.59,0.11)), a=mn(vWp*0.9), b=mn(vWp*4.1+7.0), c=mn(vWp*17.0); vec3 g=mix(vec3(l),diffuseColor.rgb,0.22)*mix(vec3(1.05,1.03,0.98),vec3(0.86,0.90,0.95),a)*(0.72+0.50*b);
        float oben=normalize(vWn).y, moos=smoothstep(0.35,0.80,oben*0.62+a*0.40+b*0.22-0.10)*smoothstep(0.25,0.55,c+oben*0.35), fl=smoothstep(0.52,0.80,mn(vWp*3.1+31.0)*0.62+mn(vWp*23.0)*0.38)*(1.0-moos)*0.38;
        g=mix(g,vec3(0.27,0.275,0.22),fl); g=mix(g,mix(vec3(0.055,0.072,0.022),vec3(0.125,0.135,0.045),c),moos*0.85); diffuseColor.rgb=g*mix(0.55,1.0,smoothstep(-0.05,0.45,vFuss)); }`);
  }; m.customProgramCacheKey = () => 'gestein' + dreiseitig; m.roughness = 1; m.needsUpdate = true; return m;
}
/** Aussenwand eines Hauses: fest aus der Bauteilfarbe, damit Mauerhaeuser einer Strasse verschieden aussehen */
const HAUSMAUER = { 0x5c5248: 'burg', 0x544a42: 'bruch' };
export const wandMat = (c) => { const n = setFor(c); return pbr(n === 'putz' ? 'haus' : n === 'mauer' && HAUSMAUER[c] || n, c); };
// Materialwahl nach Bauteilfarbe (gleiche Heuristik wie die frueheren Platzhalter): Brauntoene Holz, helle Toene Putz, sonst Mauerwerk
export function setFor(color, role) {
  if (role === 'roof') { const r = (color >> 16) & 255, b = color & 255; return r > b + 14 && r > 0x44 ? 'ziegel' : 'schiefer'; }
  if (!role && (color === 0x7a746c || color === 0x7a746a)) return 'quader'; /* Festungsmauern: Quaderwerk */ if (role === 'pflaster') return 'pflaster'; if (role === 'field') return 'acker'; if (role === 'burg') return 'burg'; if (role === 'platten') return 'platten'; if (role === 'dielen') return 'dielen';
  const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
  if ((r > g + 18 && g > b && r < 140) || (r < 0x60 && r > g * 1.25 && g > b * 1.2)) return 'bretter'; if (r >= 118 && g >= 100 && b >= 80) return 'putz'; return r + g + b < 0xc8 ? 'bruch' : 'mauer';
}
