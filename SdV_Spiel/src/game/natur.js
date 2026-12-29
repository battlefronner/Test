// Gelaende (12,5-m-Raster mit Relief ausserhalb der Orte), gemischte Bodentexturen, Wasser, Baeume, Gras.
import { tex, pbr } from './material.js';
import { Satz } from './bau.js';
const THREE = window.THREE;
export const ZEIT = { value: 0 }; // Wind und Wellen
const NOISE = `float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }`;

const G = 12.5, N = 640; // 8000 m
const vnoise = (() => { const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }; return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }; })();

/** Hoehenfeld: Ortshoehen (Inverse Distanz) plus Huegel, die an Orten, Wegen und in der Stadt auslaufen */
export function hoehenfeld(D, inside) {
  const pts = D.locations.filter((l) => l.type !== 'interior').map((l) => [l.x_m, l.y_m, l.z_m]), C = D.world.city_polygon, L = (id) => D.locationById.get(id);
  const inC = (x, y) => { let c = false; for (let i = 0, j = C.length - 1; i < C.length; j = i++) if ((C[i][1] > y) !== (C[j][1] > y) && x < (C[j][0] - C[i][0]) * (y - C[i][1]) / (C[j][1] - C[i][1]) + C[i][0]) c = !c; return c; };
  const roads = D.edges.filter((e) => e.type !== 'tunnel').map((e) => [L(e.a), L(e.b)]).map(([a, b]) => [a.x_m, a.y_m, b.x_m - a.x_m, b.y_m - a.y_m]);
  // grob auf 50 m, dann bilinear
  const M = N / 4, base = new Float32Array((M + 1) ** 2), mask = new Float32Array((M + 1) ** 2);
  for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
    const x = i * 50, y = j * 50; let num = 0, den = 0, near = 1e9;
    for (const [px, py, pz] of pts) { const q = (px - x) ** 2 + (py - y) ** 2, d2 = q + 160000, w = 1 / (d2 * d2); num += w * pz; den += w; near = Math.min(near, Math.sqrt(q)); }
    let rd = 1e9; for (const [ax, ay, dx, dy] of roads) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); rd = Math.min(rd, Math.hypot(x - ax - t * dx, y - ay - t * dy)); }
    base[j * (M + 1) + i] = num / den; const s = (v, a, b) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    let stadt = inC(x, y) ? 0 : 1; if (stadt) for (const [ox, oy] of [[60, 0], [-60, 0], [0, 60], [0, -60]]) if (inC(x + ox, y + oy)) stadt = 0;
    mask[j * (M + 1) + i] = s(near, 170, 420) * s(rd, 60, 260) * stadt;
  }
  const bil = (F, x, y) => { const u = Math.min(M - 0.001, Math.max(0, x / 50)), v = Math.min(M - 0.001, Math.max(0, y / 50)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (M + 1) + i; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + M + 1] * (1 - a) + F[k + M + 2] * a) * b; };
  // Bauplatz: um jeden Ort eben, damit Haeuser und Mauern nicht am Hang haengen
  const platz = D.locations.filter((l) => l.type !== 'interior').map((l) => [l.x_m, l.y_m, bil(base, l.x_m, l.y_m) + Math.max(-11, Math.min(11, l.z_m - bil(base, l.x_m, l.y_m))), /village|farm|camp|hq/.test(l.type) || /barbaren|village/.test(l.id) ? 1 : 0]);
  const H = new Float32Array((N + 1) ** 2), W = new Float32Array((N + 1) ** 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = i * G, y = j * G, m = bil(mask, x, y); let h = bil(base, x, y);
    let gw = 0, sw = 0, sz = 0, dorf = 0; for (const [px, py, pz, dz] of platz) { const dx = px - x, dy = py - y; if (dx > 190 || dx < -190 || dy > 190 || dy < -190) continue; const d = Math.hypot(dx, dy); if (dz && d < 95) dorf = 0.5; const t = 1 - Math.max(0, Math.min(1, (d - 105) / 80)); if (t > 0) { const w = t * t * (3 - 2 * t); gw = Math.max(gw, w); sw += w; sz += w * pz; } }
    if (gw > 0) h += (sz / sw - h) * gw;
    if (m > 0) h += m * (vnoise(x / 260, y / 260) * 34 + vnoise(x / 90 + 7, y / 90) * 11 + vnoise(x / 34, y / 34 + 3) * 2.4 - 9);
    if (!inside(x, y)) h = Math.min(h, -4); else if (m > 0) h = Math.max(h, 1.2);
    H[j * (N + 1) + i] = h; W[j * (N + 1) + i] = inC(x, y) ? 1 : dorf;
  }
  // gleiche Dreiecksaufteilung wie das Netz, damit Fuesse und Boden uebereinstimmen
  const at = (x, y) => { const u = Math.min(N - 0.0001, Math.max(0, x / G)), v = Math.min(N - 0.0001, Math.max(0, y / G)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (N + 1) + i, h00 = H[k], h10 = H[k + 1], h01 = H[k + N + 1], h11 = H[k + N + 2]; return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b); };
  return { H, W, at };
}

export function bodenMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, map: tex('tex/wiese_d.jpg', true), normalMap: tex('tex/wiese_n.jpg') });
  const u = { tS: { value: tex('tex/schlamm_d.jpg', true) }, tP: { value: tex('tex/pflaster_d.jpg', true) }, tF: { value: tex('tex/fels_d.jpg', true) }, tL: { value: tex('tex/laub_d.jpg', true) }, nS: { value: tex('tex/schlamm_n.jpg') }, nP: { value: tex('tex/pflaster_n.jpg') }, uNass: { value: 0 } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 erde; varying vec2 vErde; varying vec3 vW; varying float vHang;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvErde=erde; vW=position; vHang=1.0-normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tS,tP,tF,tL,nS,nP; uniform float uNass; varying vec2 vErde; varying vec3 vW; varying float vHang; vec4 gG; float gN, gD, pf;\n' + NOISE)
      .replace('#include <map_fragment>', `
        vec2 w = vW.xz; float a = n2(w*0.045), b = n2(w*0.21+9.0), c = n2(w*0.9);
        float stadt = smoothstep(0.35,0.65,vErde.x + (b-0.5)*0.5);
        float wald = smoothstep(0.52,0.68, a*0.75 + b*0.25) * (1.0-stadt);
        float fels = smoothstep(0.16,0.30, vHang + (b-0.5)*0.10);
        float matsch = clamp(smoothstep(0.55,0.72, n2(w*0.075+31.0)*0.7 + b*0.3), 0.0, 1.0);
        float pfl = stadt * smoothstep(0.40,0.56, n2(w*0.041+5.0)*0.55+b*0.33+c*0.12); float dreh = smoothstep(0.47,0.53, n2(w*0.024+17.0)+(b-0.5)*0.06); gD = dreh; // Pflaster liegt in Feldern mit wechselnder Richtung, dazwischen festgetretener Lehm
        float lehm = stadt*(1.0-pfl); matsch = max(matsch, stadt*(1.0-pfl));
        vec4 g = mix(texture2D(map, w/3.1), texture2D(map, w.yx/11.3), 0.4); g.rgb *= mix(vec3(0.21,0.27,0.13), vec3(0.42,0.38,0.22), a)*(1.0 - vErde.y*vec3(-0.15,0.06,0.3));
        g = mix(g, texture2D(tL, w/3.4)*0.9, wald*0.85);
        g = mix(g, mix(texture2D(tS, w/3.2), texture2D(tS, w.yx/9.0), 0.35)*1.15, matsch*0.92);
        { float kraut = smoothstep(0.60,0.76, n2(w*0.33+40.0)*0.6+c*0.4)*lehm; vec3 er = texture2D(tS, w/2.3).rgb*mix(vec3(0.86,0.74,0.60),vec3(1.05,0.96,0.84),b); g.rgb = mix(g.rgb, er*(0.62+0.34*a), lehm*0.85); g.rgb = mix(g.rgb, texture2D(map, w/2.1).rgb*vec3(0.24,0.29,0.13), kraut*0.8); }
        pf = stadt*smoothstep(0.80,0.84, n2(w*0.31+60.0)*0.8+b*0.12+c*0.08)*(1.0-fels);
        g = mix(g, mix(texture2D(tP, w/1.9), texture2D(tP, w.yx/2.05), dreh)*mix(0.30,0.52,b)*mix(1.0,0.62,smoothstep(0.55,0.8,n2(w*0.11+77.0)))*vec4(mix(vec3(0.86,0.9,1.0),vec3(1.0,0.95,0.88),n2(w*0.031+3.0)),1.0), pfl);
        g = mix(g, mix(texture2D(tF, w/6.0), texture2D(tF, vec2(w.x+w.y, vW.y*1.5)/7.0), 0.5)*0.8, fels);
        g.rgb *= 0.82 + 0.36*n2(w*0.013); g.rgb *= 1.0-0.55*pf; gG = vec4(matsch,pfl,fels,wald); gN = c; g.rgb *= 1.0 - 0.32*uNass; diffuseColor *= g;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mN = mix(texture2D(normalMap, vW.xz/3.1).xyz, texture2D(nS, vW.xz/3.2).xyz, gG.x); mN = mix(mN, mix(texture2D(nP, vW.xz/1.9).xyz, texture2D(nP, vW.zx/2.05).yxz, gD), gG.y); mN = mN*2.0-1.0; mN.xy *= 1.25*(1.0-0.94*pf);
        normal = perturbNormal2Arb(-vViewPosition, normal, mN, faceDirection);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.97, 0.86, gG.y); roughnessFactor = mix(roughnessFactor, mix(0.35,0.12,smoothstep(0.45,0.7,gN)*max(gG.x,gG.y)), uNass*max(gG.x,gG.y*0.8)); roughnessFactor = mix(roughnessFactor, 0.09, pf);')
      .replace('#include <output_fragment>', '#ifdef USE_FOG\n{ float fr = 0.08+0.92*pow(1.0-clamp(dot(normalize(vViewPosition),normal),0.0,1.0),3.0); outgoingLight = mix(outgoingLight, fogColor*vec3(0.98,0.93,0.86), pf*fr*0.8); }\n#endif\n#include <output_fragment>'); // Pfuetzen spiegeln den Himmel
    s.fragmentShader = s.fragmentShader.replace('perturbNormal2Arb(-vViewPosition, normal, mN, faceDirection)', 'bodenN(-vViewPosition, normal, mN, vW.xz)').replace('void main() {', `vec3 bodenN(vec3 p, vec3 n, vec3 m, vec2 uv){ vec3 q0=dFdx(p),q1=dFdy(p); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 q1p=cross(q1,n),q0p=cross(n,q0); vec3 T=q1p*s0.x+q0p*s1.x, B=q1p*s0.y+q0p*s1.y; float d=max(dot(T,T),dot(B,B)); float k = d==0.0?0.0:inversesqrt(d); return normalize(T*(m.x*k)+B*(m.y*k)+n*m.z); }\nvoid main() {`);
  };
  return m;
}
/** Netz in 16 x 16 Kacheln (500 m), nah volle, fern viertel Aufloesung mit Schuerze gegen Spalten */
export function gelaende(scene, F, trocken) {
  const m = bodenMaterial(), T = 16, S = N / T, tiles = [];
  const mk = (ti, tj, step) => {
    const n = S / step, P = [], E = [], I = [], NN = []; const H = (i, j) => F.H[Math.max(0, Math.min(N, j)) * (N + 1) + Math.max(0, Math.min(N, i))];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const gi = ti * S + i * step, gj = tj * S + j * step, h = H(gi, gj); P.push(gi * G, h, -gj * G); const dx = (H(gi + 1, gj) - H(gi - 1, gj)) / (2 * G), dy = (H(gi, gj + 1) - H(gi, gj - 1)) / (2 * G), l = Math.hypot(dx, 1, dy); NN.push(-dx / l, 1 / l, dy / l); E.push(F.W[gj * (N + 1) + gi], trocken(gi * G, gj * G)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
    const rand = []; for (let i = 0; i <= n; i++) rand.push(i); const kante = (idx, rev) => { const b0 = P.length / 3; idx.forEach((v) => { P.push(P[v * 3], P[v * 3 + 1] - 6, P[v * 3 + 2]); NN.push(NN[v * 3], NN[v * 3 + 1], NN[v * 3 + 2]); E.push(E[v * 2], E[v * 2 + 1]); }); for (let i = 0; i < idx.length - 1; i++) { const a = idx[i], b = idx[i + 1], c = b0 + i, d = b0 + i + 1; rev ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); } };
    kante(rand, false); kante(rand.map((i) => n * (n + 1) + i), true); kante(rand.map((i) => i * (n + 1)), true); kante(rand.map((i) => i * (n + 1) + n), false);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('erde', new THREE.Float32BufferAttribute(E, 2)); const uv = new Float32Array(P.length / 3 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = P[i * 3]; uv[i * 2 + 1] = P[i * 3 + 2]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
  };
  for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) { let nass = true; for (let j = 0; j <= S && nass; j += 4) for (let i = 0; i <= S; i += 4) if (F.H[(tj * S + j) * (N + 1) + ti * S + i] > -3.5) { nass = false; break; } if (nass) continue; const o = new THREE.Mesh(mk(ti, tj, 2), m); o.receiveShadow = true; scene.add(o); tiles.push({ o, ti, tj, fern: o.geometry, nah: null, x: (ti + 0.5) * 500, y: (tj + 0.5) * 500 }); }
  return { m, update(px, py) { for (const t of tiles) { const d = Math.max(Math.abs(t.x - px), Math.abs(t.y - py)), nah = d < 620; if (nah && !t.nah) t.nah = mk(t.ti, t.tj, 1); const g = nah ? t.nah : t.fern; if (t.o.geometry !== g) t.o.geometry = g; if (!nah && t.nah && d > 1300) { t.nah.dispose(); t.nah = null; } } } };
}
/** Weg als Band mit weich auslaufenden Raendern */
export function weg(T, a, b, strasse, zu = () => false) {
  const w = strasse ? 9 : 5, dx = b.x_m - a.x_m, dy = b.y_m - a.y_m, len = Math.hypot(dx, dy), n = Math.max(2, Math.ceil(len / 3)), nx = -dy / len, ny = dx / len, P = [], U = [], C = [], I = [], Q = [-0.5, -0.34, 0, 0.34, 0.5];
  for (let i = 0; i <= n; i++) { const t = i / n, s = Math.sin(t * len / 23) * Math.min(1, Math.min(t, 1 - t) * len / 40) * (strasse ? 0 : 1.1); Q.forEach((q, k) => { const o = q * w * (1 + (vnoise(i * 0.35, k) - 0.5) * 0.12) + s, x = a.x_m + dx * t + nx * o, y = a.y_m + dy * t + ny * o; P.push(x, T.height(x, y) + 0.07, -y); U.push((q + 0.5) * w / 3, t * len / 3); C.push(1, 1, 1, k === 0 || k === 4 || zu(x, y) ? 0 : 1); }); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const v = i * 5 + k; I.push(v, v + 5, v + 1, v + 1, v + 5, v + 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; g.computeVertexNormals(); } return g;
}
export function wegMaterial(strasse) { const m = pbr(strasse ? 'pflaster' : 'weg', 0x808080).clone(); m.onBeforeCompile = pbr(strasse ? 'pflaster' : 'weg', 0x808080).onBeforeCompile; m.vertexColors = true; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.color.setScalar(strasse ? 0.62 : 0.8); if (!strasse) { m.roughnessMap = null; m.roughness = 0.97; } /* trockener Weg glaenzt nicht */ return m; }

export function wasser(scene) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0a1416, roughness: 0.14, envMapIntensity: 0.55, metalness: 0.0, normalMap: tex('tex/wiese_n.jpg') });
  m.onBeforeCompile = (s) => { s.uniforms.uT = ZEIT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vW;\n' + NOISE).replace('#include <normal_fragment_maps>', `{ vec2 p=vW.xz; float e=0.35; float fern=clamp(1.0-length(vViewPosition)/900.0,0.05,1.0);
      #define WH(q) (n2((q)*0.13+uT*0.35)*1.1+n2((q)*0.37-uT*0.5)*0.45+n2((q)*1.3+uT*0.9)*0.12)
      float h0=WH(p),hx=WH(p+vec2(e,0.0)),hz=WH(p+vec2(0.0,e)); vec3 nw=normalize(vec3(-(hx-h0)/e*0.55*fern,1.0,-(hz-h0)/e*0.55*fern)); normal=normalize((viewMatrix*vec4(nw,0.0)).xyz); }`); };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), m); o.rotation.x = -Math.PI / 2; o.position.set(4000, 0, -4000); scene.add(o); return o;
}

// ---------------------------------------------------------------- Baeume
// Blattwerk: Normalen beidseitig gleich (keine schwarzen Rueckseiten), etwas Gegenlicht
const wind = (m, k) => { const alt = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { if (alt) alt(s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;'); s.uniforms.uT = ZEIT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n vec3 ip=instanceMatrix[3].xyz; float wk=${k.toFixed(3)}*max(0.0,position.y); transformed.x+=sin(uT*1.3+ip.x*0.15+position.y*0.4)*wk; transformed.z+=cos(uT*1.05+ip.z*0.17+position.x*0.5)*wk*0.7;\n#endif`); }; return m; };
const nadel = [null, null];
/** Blattwerk; fern: Kartenbild, das dunkler gemalt ist als die Zweige und darum heller getoent wird */
export function nadelMaterial(fern = false) { const i = fern ? 1 : 0; if (nadel[i]) return nadel[i]; const m = nadel[i] = wind(new THREE.MeshStandardMaterial({ map: tex('tex/tanne.webp', true, false), alphaTest: fern ? 0.3 : 0.42, side: THREE.DoubleSide, roughness: 0.95, color: fern ? 0x8c9a78 : 0x5f6b52 }), 0.006); m.map.anisotropy = 4; m.shadowSide = THREE.DoubleSide; return m; }
/** Tanne aus Zweigkarten: Stamm + Quirle; Normalen zeigen nach aussen, damit die Krone als Koerper schattiert */
export function tanne(seed, fern = false) {
  let r = seed * 7919 + 13; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 4; i++) R();
  const H = 11 + R() * 4, P = [], Nn = [], U = [], I = [];
  const karte = (y, a, l, neig, b, weg = false) => { if (weg) return; if (fern) { b *= 1.75; l *= 1.03; } const c = Math.cos(a), s = Math.sin(a), k = P.length / 3; const q = fern ? [[0, 0], [1, -neig]] : [[0, 0], [0.55, -neig * 0.35], [1, -neig]]; q.forEach(([t, dy], i) => { for (const e of [-1, 1]) { const ox = c * l * t - s * e * b * l, oz = s * l * t + c * e * b * l; P.push(ox, y + dy * l - Math.abs(e) * 0.03, oz); const n = new THREE.Vector3(ox, 0.7 * l + 0.2, oz).normalize(); Nn.push(n.x, n.y, n.z); U.push(e < 0 ? 0.52 : 0.98, 0.505 + t * 0.48); } if (i) { const v = k + (i - 1) * 2; I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }); };
  const q = 15; for (let i = 0; i < q; i++) { const t = i / (q - 1), y = H * (0.14 + 0.84 * Math.pow(t, 0.92)), l = (1 - Math.pow(t, 1.15)) * (2.9 + R() * 0.7) + 0.35, n = t > 0.85 ? 3 : 5; for (let j = 0; j < n; j++) karte(y + (R() - 0.5) * 0.4, j / n * 6.283 + i * 1.1 + R() * 0.5, l * (0.8 + R() * 0.35), 0.28 + (1 - t) * 0.22 - (t > 0.8 ? 0.5 : 0), 0.46, fern && n > 3 && (j + i) % 5 > 2); }
  for (let j = 0; j < 5; j++) karte(H * (0.9 + j * 0.02), j * 1.257, 0.75, -0.9, 0.3);
  // Spitze: zwei gekreuzte schmale Karten aus dem Gesamtbild
  for (const a of [0, Math.PI / 2]) { const k = P.length / 3, w = 0.16; for (const [e, yy, v] of [[-1, H * 0.9, 0.86], [1, H * 0.9, 0.86], [-1, H * 1.08, 0.985], [1, H * 1.08, 0.985]]) { P.push(Math.cos(a) * w * e, yy, Math.sin(a) * w * e); Nn.push(0, 1, 0); U.push(0.285 + e * 0.07, v); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const st = new THREE.CylinderGeometry(0.03, 0.24, H, fern ? 3 : 7, 1, true); st.translate(0, H / 2 - 0.3, 0); const uv = st.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1, uv.getY(i) * H / 2.4); return { krone: g, stamm: st, H };
}
/** Ferne Tanne der Hoehe 1: drei gekreuzte Karten mit dem Gesamtbild (Stamm inbegriffen) */
export function tannenkarten() {
  const P = [], N = [], U = [], I = []; for (let j = 0; j < 3; j++) { const a = j * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), k = P.length / 3; for (const [e, y, u, v] of [[-0.262, -0.02, 0, 0.005], [0.238, -0.02, 0.498, 0.005], [-0.262, 1.04, 0, 0.985], [0.238, 1.04, 0.498, 0.985]]) { P.push(c * e, y, s * e); const n = new THREE.Vector3(c * e * 3, 0.75, s * e * 3).normalize(); N.push(n.x, n.y, n.z); U.push(u, v); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** Kahler Laubbaum: rekursiv verzweigt. tiefe < 5 laesst die feinsten Zweige weg, die Form bleibt gleich */
export function kahl(seed, tiefe = 5) {
  let r = seed * 6271 + 3; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 4; i++) R(); const s = new Satz(), m = {}; const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const ast = (p, d, l, w, t) => { const e = p.clone().addScaledVector(d, l); if (t <= tiefe) { const dick = tiefe < 5 && t === tiefe ? 1.5 : 1, g = new THREE.CylinderGeometry(w * 0.62 * dick, w * dick, l * 1.04, tiefe < 5 ? 3 : t < 2 ? 6 : 4, 1, true); { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (t < 2 ? 1 : 0.4), uv.getY(i) * l / 2.4); } s.roh(g, m, new THREE.Matrix4().compose(p.clone().addScaledVector(d, l / 2), q.setFromUnitVectors(up, d), new THREE.Vector3(1, 1, 1))); } if (t >= 5) return; const n = t === 0 ? 3 : 2 + (R() < 0.35 ? 1 : 0); for (let i = 0; i < n; i++) { const a = R() * 6.28, k = 0.45 + R() * 0.55, v = d.clone().add(new THREE.Vector3(Math.cos(a) * k, 0.12 + R() * 0.15, Math.sin(a) * k)).normalize(); ast(e, v, l * (0.62 + R() * 0.24), w * 0.6, t + 1); } };
  ast(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((R() - 0.5) * 0.2, 1, (R() - 0.5) * 0.2).normalize(), 2.6 + R(), 0.3, 0); return s.bauen()[0][1];
}
export function rindenMaterial() { return pbr('rinde', 0x808080); }

// ---------------------------------------------------------------- Gras und Kraut um den Spieler
/** Halmbueschel als gemalte Textur: viele schmale, gebogene Halme mit dunklem Fuss, dazwischen trockene Halme und Rispen */
function grasBild() {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); let r = 4711; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  g.fillStyle = 'rgba(58,66,30,0)'; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 190; k++) {
    const vorn = k / 190, x = 26 + R() * (W - 52), mitte = 1 - Math.pow(Math.abs(x / W - 0.5) * 2, 2.2) * 0.55, h = H * (0.34 + R() * 0.6) * mitte, bieg = (R() - 0.5) * 74, b = 1.5 + R() * 2.3, alt = R() < 0.27, v = 0.62 + vorn * 0.5;
    const fuss = H + 4 - R() * R() * 34; const f = (q) => { const l = (0.5 + 0.5 * q) * v; return alt ? `rgb(${158 * l | 0},${142 * l | 0},${96 * l | 0})` : `rgb(${(96 + 34 * q) * l | 0},${(116 + 22 * q) * l | 0},${(50 + 10 * q) * l | 0})`; };
    const gr = g.createLinearGradient(0, H, 0, H - h); gr.addColorStop(0, f(0)); gr.addColorStop(0.45, f(0.55)); gr.addColorStop(1, f(1)); g.fillStyle = gr;
    g.beginPath(); g.moveTo(x - b * 0.4, fuss); g.quadraticCurveTo(x - b * 0.7 + bieg * 0.2, H - h * 0.6, x + bieg, H - h); g.quadraticCurveTo(x + b * 0.9 + bieg * 0.2, H - h * 0.6, x + b * 0.4, fuss); g.fill();
    if (alt && R() < 0.4) { g.beginPath(); g.ellipse(x + bieg, H - h, 2.4, 9, bieg * 0.012, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export function grasMaterial() { const m = new THREE.MeshStandardMaterial({ map: grasBild(), alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, color: 0xb4c0ac }); return wind(m, 0.1); }
/** Gekreuzte Karten; oben leicht nach aussen geneigt, damit das Bueschel auch von oben Fuelle hat */
export function grasBueschel(karten = 3, breite = 0.95, hoehe = 0.5) {
  const P = [], U = [], N = [], I = [];
  for (let k = 0; k < karten; k++) { const a = k / karten * Math.PI + 0.3, c = Math.cos(a), s = Math.sin(a), nx = -s * 0.16, nz = c * 0.16, v = P.length / 3, w = breite / 2, o = (k - (karten - 1) / 2) * 0.24; for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { P.push(c * x * w - s * o + nx * y, y * hoehe, s * x * w + c * o + nz * y); U.push(x < 0 ? 0 : 1, y); N.push(0, 1, 0); } I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
