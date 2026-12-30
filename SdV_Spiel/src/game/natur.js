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
  const pts = D.locations.filter((l) => l.type !== 'interior').map((l) => [l.x_m, l.y_m, l.z_m, /wild|road/.test(l.type) ? 130 : 0, l.type === 'wild' && l.z_m >= 150 ? 1 : 0]), C = D.world.city_polygon, L = (id) => D.locationById.get(id);
  const inC = (x, y) => { let c = false; for (let i = 0, j = C.length - 1; i < C.length; j = i++) if ((C[i][1] > y) !== (C[j][1] > y) && x < (C[j][0] - C[i][0]) * (y - C[i][1]) / (C[j][1] - C[i][1]) + C[i][0]) c = !c; return c; };
  const roads = D.edges.filter((e) => e.type !== 'tunnel').map((e) => [L(e.a), L(e.b)]).map(([a, b]) => [a.x_m, a.y_m, b.x_m - a.x_m, b.y_m - a.y_m]);
  // grob auf 50 m, dann bilinear
  const M = N / 4, base = new Float32Array((M + 1) ** 2), mask = new Float32Array((M + 1) ** 2), berg = new Float32Array((M + 1) ** 2), sanft = new Float32Array((M + 1) ** 2), ufer = new Float32Array((M + 1) ** 2).fill(1), K = D.world.coast_polygon;
  for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
    const x = i * 50, y = j * 50; let num = 0, den = 0, near = 1e9, hang = 0;
    for (const [px, py, pz, frei, hoch] of pts) { const q = (px - x) ** 2 + (py - y) ** 2, d2 = q + 160000, w = 1 / (d2 * d2); num += w * pz; den += w; near = Math.min(near, Math.sqrt(q) + frei); if (hoch) hang = Math.max(hang, Math.exp(-q / 640000)); } // unbebaute Orte: Gelaende reicht naeher heran
    let rd = 1e9; for (const [ax, ay, dx, dy] of roads) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); rd = Math.min(rd, Math.hypot(x - ax - t * dx, y - ay - t * dy)); }
    base[j * (M + 1) + i] = num / den; const s = (v, a, b) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    let stadt = inC(x, y) ? 0 : 1; if (stadt) for (const [ox, oy] of [[60, 0], [-60, 0], [0, 60], [0, -60]]) if (inC(x + ox, y + oy)) stadt = 0;
    const q = j * (M + 1) + i; mask[q] = s(near, 170, 420) * s(rd, 60, 260) * stadt;
    // Gebirge waechst mit der Landeshoehe aus den Daten; Wege laufen als Taeler hindurch, auch dort bleibt der Boden leicht bewegt
    berg[q] = s(near, 190, 520) * s(rd, 45, 330) * stadt * Math.max(200 * s(base[q], 55, 310), 185 * hang); sanft[q] = s(near, 150, 260) * stadt;
    let dk = 1e9; for (let a = 0, b = K.length - 1; a < K.length; b = a++) { const [ax, ay] = K[b], dx = K[a][0] - ax, dy = K[a][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); dk = Math.min(dk, Math.hypot(x - ax - t * dx, y - ay - t * dy)); }
    ufer[q] = 1 - (1 - s(dk, 15, 150 + 260 * vnoise(x / 420, y / 420))) * mask[q]; // flache Straende wechseln mit Steilkueste
  }
  const bil = (F, x, y) => { const u = Math.min(M - 0.001, Math.max(0, x / 50)), v = Math.min(M - 0.001, Math.max(0, y / 50)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (M + 1) + i; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + M + 1] * (1 - a) + F[k + M + 2] * a) * b; };
  // Bauplatz: um jeden Ort eben, damit Haeuser und Mauern nicht am Hang haengen
  const platz = D.locations.filter((l) => l.type !== 'interior').map((l) => [l.x_m, l.y_m, bil(base, l.x_m, l.y_m) + Math.max(-11, Math.min(11, l.z_m - bil(base, l.x_m, l.y_m))), /village|farm|camp|hq/.test(l.type) || /barbaren|village/.test(l.id) ? 1 : 0, /wild|road/.test(l.type) ? 45 : 105]);
  const hafen = L('harbor'), H = new Float32Array((N + 1) ** 2), W = new Float32Array((N + 1) ** 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = i * G, y = j * G, m = bil(mask, x, y); let h = bil(base, x, y);
    let gw = 0, sw = 0, sz = 0, dorf = 0; for (const [px, py, pz, dz, eben] of platz) { const dx = px - x, dy = py - y; if (dx > 190 || dx < -190 || dy > 190 || dy < -190) continue; const d = Math.hypot(dx, dy); if (dz && d < 95) dorf = 0.5; const t = 1 - Math.max(0, Math.min(1, (d - eben) / 80)); if (t > 0) { const w = t * t * (3 - 2 * t); gw = Math.max(gw, w); sw += w; sz += w * pz; } }
    if (gw > 0) h += (sz / sw - h) * gw;
    const sa = bil(sanft, x, y); if (sa > 0) h += sa * ((vnoise(x / 150 + 3, y / 150) - 0.5) * 9 + (vnoise(x / 52, y / 52 + 9) - 0.5) * 2.6);
    const bg = bil(berg, x, y); if (bg > 0.5) { // Grate: gefaltetes Rauschen, Oberwellen nur auf den Graten, dazwischen Rinnen
      const wx = x + (vnoise(x / 300, y / 300) - 0.5) * 150, wy = y + (vnoise(x / 300 + 40, y / 300) - 0.5) * 150, f = (k, o) => { const v = 1 - Math.abs(2 * vnoise(wx / k + o, wy / k - o) - 1); return v * v; }, g1 = f(430, 11), g2 = f(170, 5), g3 = f(64, 2); h += bg * (g1 * 0.72 + g2 * 0.26 * (0.35 + g1) + g3 * 0.085 * (0.3 + g2));
      const st = Math.min(1, bg / 60) * Math.max(0, Math.min(1, (vnoise(x / 340 + 20, y / 340) - 0.42) * 5)); if (st > 0) { const S = 26, t = h / S, k = Math.floor(t), u = Math.max(0, Math.min(1, (t - k - 0.55) / 0.4)); h += ((k + u * u * (3 - 2 * u)) * S - h) * st * 0.8; } } // Felsstufen
    if (m > 0) h += m * (vnoise(x / 260, y / 260) * 34 + vnoise(x / 90 + 7, y / 90) * 11 + vnoise(x / 34, y / 34 + 3) * 2.4 - 9);
    if (hafen && x > hafen.x_m + 20 && x <= hafen.x_m + 57 && Math.abs(y - hafen.y_m) <= 80) h = hafen.z_m; // Kaiflaeche bis an die Mauer
    else if (!inside(x, y)) h = Math.min(h, -4); else if (m > 0) { const u = bil(ufer, x, y); h = Math.max(1.2, 1.2 + (h - 1.2) * u); }
    H[j * (N + 1) + i] = h; W[j * (N + 1) + i] = inC(x, y) ? 1 : dorf;
  }
  // gleiche Dreiecksaufteilung wie das Netz, damit Fuesse und Boden uebereinstimmen
  const at = (x, y) => { const u = Math.min(N - 0.0001, Math.max(0, x / G)), v = Math.min(N - 0.0001, Math.max(0, y / G)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (N + 1) + i, h00 = H[k], h10 = H[k + 1], h01 = H[k + N + 1], h11 = H[k + N + 2]; return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b); };
  // Wegebau: Laengsprofil auf hoechstens 28 % begrenzen; wo ein Weg der Karte eine Bucht quert, traegt ihn ein Damm
  const damm = []; let bruecke = null; for (const [ax, ay, dx, dy] of roads) {
    const L = Math.hypot(dx, dy), n = Math.max(2, Math.ceil(L / G)), hs = new Float32Array(n + 1), frei = new Uint8Array(n + 1), land = new Uint8Array(n + 1); let wild = false;
    for (let i = 0; i <= n; i++) { const x = ax + dx * i / n, y = ay + dy * i / n; land[i] = inside(x, y) ? 1 : 0; frei[i] = inC(x, y) ? 0 : 1; if (frei[i]) wild = true; hs[i] = land[i] ? at(x, y) : 2.8; } if (!wild) continue;
    const st = 0.28 * L / n, up = hs.slice(), lo = hs.slice(); for (let i = 1; i <= n; i++) { up[i] = Math.min(up[i], up[i - 1] + st); lo[i] = Math.max(lo[i], lo[i - 1] - st); } for (let i = n - 1; i >= 0; i--) { up[i] = Math.min(up[i], up[i + 1] + st); lo[i] = Math.max(lo[i], lo[i + 1] - st); }
    const nass = []; for (let i = 0; i <= n; i++) if (!land[i]) nass.push([ax + dx * i / n, ay + dy * i / n]); damm.push(...nass);
    // Fahrrinne: der Damm ist in der Mitte offen, eine Bogenbruecke traegt den Weg
    if (nass.length > 20) { const e = nass[0], f = nass[nass.length - 1]; bruecke = { x: (e[0] + f[0]) / 2, y: (e[1] + f[1]) / 2, dx: dx / L, dy: dy / L, halb: 48, breit: 3.3, h0: 2.75, hoch: 3.4 }; }
    const i0 = Math.max(0, Math.floor((Math.min(ax, ax + dx) - 60) / G)), i1 = Math.min(N, Math.ceil((Math.max(ax, ax + dx) + 60) / G)), j0 = Math.max(0, Math.floor((Math.min(ay, ay + dy) - 60) / G)), j1 = Math.min(N, Math.ceil((Math.max(ay, ay + dy) + 60) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * G, y = j * G, t = ((x - ax) * dx + (y - ay) * dy) / (L * L); if (t < 0 || t > 1) continue; const d = Math.abs((x - ax) * dy - (y - ay) * dx) / L; if (d > 58) continue; const k = j * (N + 1) + i; if (W[k] === 1) continue;
      const u = t * n, a = Math.min(n - 1, Math.floor(u)), q = u - a, p = ((up[a] + lo[a]) * (1 - q) + (up[a + 1] + lo[a + 1]) * q) / 2, e = Math.min(t, 1 - t) * L, ew = Math.max(0, Math.min(1, (e - 95) / 40));
      if (!inside(x, y)) { if (bruecke && Math.abs((x - bruecke.x) * bruecke.dx + (y - bruecke.y) * bruecke.dy) < bruecke.halb - 18) continue; /* der Damm reicht bis unter die Endbogen */ H[k] = Math.max(H[k], p - Math.max(0, d - 13) * 0.6); continue; } const w = (1 - Math.max(0, Math.min(1, (d - 14) / 44))) * ew; H[k] += (p - H[k]) * w * w * (3 - 2 * w);
    }
  }
  /** Steigung (Hoehe je Meter) */
  const steil = (x, y) => Math.hypot(at(x + 4, y) - at(x - 4, y), at(x, y + 4) - at(x, y - 4)) / 8;
  return { H, W, at, steil, damm, bruecke };
}

// Fels ohne Kachelraster: drei gegeneinander verdrehte Massstaebe, fleckweise gemischt; je weiter weg, desto groesser der sichtbare Massstab
const WANDF = `
  vec4 wandF(vec2 p, float d){ float z = n2(p*0.061+13.0), y = n2(p*0.017+41.0); vec2 q = vec2(0.809*p.x-0.588*p.y, 0.588*p.x+0.809*p.y), r = vec2(0.454*p.x+0.891*p.y, -0.891*p.x+0.454*p.y);
    vec4 nah = mix(texture2D(tF, p/7.0), texture2D(tF, q/17.3), smoothstep(0.35,0.65,z)), fern = mix(texture2D(tF, q/61.0), texture2D(tF, r/139.0), smoothstep(0.3,0.7,y)); float k = smoothstep(0.02,0.16,d);
    vec4 c = mix(mix(nah, fern, 0.30), fern, k); c.rgb *= mix(1.0, 0.72+0.42*n2(r*0.043)+0.20*n2(q*0.13), 0.35+0.65*k); return c; }\n`;

export function bodenMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, map: tex('tex/wiese_d.jpg', true), normalMap: tex('tex/wiese_n.jpg') });
  const u = { tS: { value: tex('tex/schlamm_d.jpg', true) }, tP: { value: tex('tex/pflaster_d.jpg', true) }, tF: { value: tex('tex/fels_d.jpg', true) }, tL: { value: tex('tex/laub_d.jpg', true) }, nS: { value: tex('tex/schlamm_n.jpg') }, nP: { value: tex('tex/pflaster_n.jpg') }, nF: { value: tex('tex/fels_n.jpg') }, uNass: { value: 0 }, tW: { value: waldBild() } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 erde; varying vec2 vErde; varying vec3 vW; varying float vHang;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvErde=erde; vW=position; vHang=1.0-normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tS,tP,tF,tL,nS,nP,nF,tW; uniform float uNass; varying vec2 vErde; varying vec3 vW; varying float vHang; vec4 gG; float gN, gD, pf, gS;\n' + NOISE + WANDF)
      .replace('#include <map_fragment>', `
        vec2 w = vW.xz; float a = n2(w*0.045), b = n2(w*0.21+9.0), c = n2(w*0.9);
        float stadt = smoothstep(0.35,0.65,vErde.x + (b-0.5)*0.5);
        float wald = smoothstep(0.52,0.68, a*0.75 + b*0.25) * (1.0-stadt);
        float forst = smoothstep(0.16,0.62, texture2D(tW, vec2(w.x,-w.y)/8000.0).r*(0.7+0.6*b) + (c-0.5)*0.10) * (1.0-stadt); wald = max(wald*0.55, forst); // Laubstreu unter Baeumen
        float fels = smoothstep(0.16,0.30, vHang + (b-0.5)*0.10);
        float matsch = clamp(smoothstep(0.55,0.72, n2(w*0.075+31.0)*0.7 + b*0.3), 0.0, 1.0);
        float pfl = stadt * smoothstep(0.40,0.56, n2(w*0.041+5.0)*0.55+b*0.33+c*0.12); float dreh = smoothstep(0.47,0.53, n2(w*0.024+17.0)+(b-0.5)*0.06); gD = dreh; // Pflaster liegt in Feldern mit wechselnder Richtung, dazwischen festgetretener Lehm
        float lehm = stadt*(1.0-pfl); matsch *= 1.0-forst*0.75; matsch = max(matsch*(1.0-0.9*smoothstep(0.03,0.12,vHang)), stadt*(1.0-pfl)); // am Hang bleibt kein Schlamm liegen
        vec4 g = mix(texture2D(map, w/3.1), texture2D(map, w.yx/11.3), 0.4); g.rgb *= mix(vec3(0.165,0.205,0.125), vec3(0.265,0.26,0.165), a)*(1.0 - vErde.y*vec3(-0.15,0.06,0.3));
        { float hang = smoothstep(70.0,200.0,vW.y+(b-0.5)*40.0)*(1.0-stadt), fein = n2(w*0.09+27.0)*0.5+n2(w*0.37+4.0)*0.3+c*0.2, hd = smoothstep(0.30,0.72, n2(w*0.0071+3.0)*0.45+a*0.2+fein*0.35); g.rgb = mix(g.rgb, mix(vec3(dot(g.rgb,vec3(0.33))),g.rgb,0.62)*mix(vec3(0.86,0.84,0.78),vec3(0.62,0.52,0.42),hd)*(0.68+0.64*fein), hang); fels = max(fels, hang*smoothstep(0.58,0.70, fein*0.6+n2(w*0.021+70.0)*0.4+vHang*0.55)*0.85); } // Bergwiesen: kurzes, fahles Gras und braune Heide
        g = mix(g, mix(texture2D(tL, w/2.7),texture2D(tL, w.yx/7.9),0.35)*vec4(vec3(mix(0.9,0.76,forst)),1.0), wald*0.88); g.rgb = mix(g.rgb, g.rgb*vec3(0.62,0.80,0.40), forst*smoothstep(0.45,0.75,n2(w*0.55+21.0))*0.85); g.rgb *= 1.0-0.30*forst*smoothstep(0.4,0.7,n2(w*0.23+61.0));
        g = mix(g, mix(texture2D(tS, w/3.2), texture2D(tS, w.yx/9.0), 0.35)*1.15, matsch*0.92);
        { float kraut = smoothstep(0.60,0.76, n2(w*0.33+40.0)*0.6+c*0.4)*lehm; vec3 er = texture2D(tS, w/2.3).rgb*mix(vec3(0.86,0.74,0.60),vec3(1.05,0.96,0.84),b); g.rgb = mix(g.rgb, er*(0.62+0.34*a), lehm*0.85); g.rgb = mix(g.rgb, texture2D(map, w/2.1).rgb*vec3(0.24,0.29,0.13), kraut*0.8); }
        float pv = n2(w*0.31+60.0)*0.8+b*0.12+c*0.08, ph; vec4 pfB = mix(texture2D(tP, w/1.9), texture2D(tP, w.yx/2.05), dreh); ph = dot(pfB.rgb, vec3(0.33)); pf = stadt*smoothstep(0.796,0.816, pv + (n2(w*2.7)-0.5)*0.035 - pfl*smoothstep(0.05,0.30,ph)*0.055)*(1.0-fels); float pr = stadt*smoothstep(0.70,0.80,pv)*(1.0-fels); // Steinkoepfe ragen am Rand aus der Pfuetze, ringsum ist der Boden nass
        g = mix(g, pfB*mix(0.30,0.52,b)*mix(1.0,0.62,smoothstep(0.55,0.8,n2(w*0.11+77.0)))*vec4(mix(vec3(0.86,0.9,1.0),vec3(1.0,0.95,0.88),n2(w*0.031+3.0)),1.0), pfl);
        float strand = (1.0-smoothstep(2.6,5.5,vW.y+b*1.6))*(1.0-stadt); g = mix(g, texture2D(tS, w/4.1)*vec4(1.25,1.12,0.92,1.0)*(0.75+0.5*c), strand); // Ufersaum
        vec3 gnR = cross(dFdx(vW),dFdy(vW)); float fwR = fwidth(vW.y), dW = max(max(fwidth(vW.x),fwidth(vW.y)),fwidth(vW.z)); if (fels > 0.004) { vec3 gn = abs(normalize(gnR)); vec4 seite = wandF(gn.x>gn.z ? vW.zy : vW.xy, dW), obenF = wandF(w, dW); /* nur wo Fels liegt */ float fw = fwR, lage = 0.80+0.34*mix(n2(vec2(vW.y*0.42+a*3.0+b, 4.0)),0.5,smoothstep(0.35,1.1,fw)) + 0.22*(n2(vec2(vW.y*0.045+a*2.0, 9.0))-0.5); seite.rgb = mix(vec3(dot(seite.rgb,vec3(0.33))), seite.rgb, 0.55)*vec3(0.97,0.99,1.0); // Gestein von der Seite, mit Schichten; fern ohne Streifen
          g = mix(g, mix(vec4(mix(vec3(dot(obenF.rgb,vec3(0.33))),obenF.rgb,0.55),1.0), seite, smoothstep(0.25,0.5,vHang))*vec4(vec3(lage*0.86),1.0), fels); }
        { float schnee = smoothstep(395.0,470.0, vW.y+(a-0.5)*60.0+(b-0.5)*60.0+(c-0.5)*40.0)*(1.0-smoothstep(0.16,0.42,vHang+(b-0.5)*0.10)); g.rgb = mix(g.rgb, vec3(0.60,0.64,0.70)*(0.94+0.08*b), schnee); gS = schnee; }
        g.rgb *= 0.82 + 0.36*n2(w*0.013); g.rgb *= (1.0-0.55*pf)*(1.0-0.38*pr*(1.0-pf)); gG = vec4(matsch,pfl,fels,wald); gN = c; g.rgb *= 1.0 - 0.32*uNass; diffuseColor *= g;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mN = mix(texture2D(normalMap, vW.xz/3.1).xyz, texture2D(nS, vW.xz/3.2).xyz, gG.x); mN = mix(mN, mix(texture2D(nP, vW.xz/1.9).xyz, texture2D(nP, vW.zx/2.05).yxz, gD), gG.y); mN = mix(mN, texture2D(nF, vW.xz/6.0).xyz, gG.z*0.9); mN = mN*2.0-1.0; mN.xy *= (1.25+gG.z*0.9)*mix(0.45,1.0,max(max(gG.x,gG.y),max(gG.z,gG.w)))*(1.0-0.94*pf)*(1.0-0.7*gS);
        normal = perturbNormal2Arb(-vViewPosition, normal, mN, faceDirection);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.97, 0.86, gG.y); roughnessFactor = mix(roughnessFactor, mix(0.42,0.24,smoothstep(0.45,0.7,gN)*max(gG.x,gG.y)), uNass*max(gG.x,gG.y*0.8)); roughnessFactor = mix(roughnessFactor, 0.16, pf);')
      .replace('#include <output_fragment>', '#ifdef USE_FOG\n{ float fr = 0.04+0.96*pow(1.0-clamp(dot(normalize(vViewPosition),normal),0.0,1.0),4.6); outgoingLight = mix(outgoingLight, fogColor*vec3(0.98,0.93,0.86), pf*fr*0.8); }\n#endif\n#include <output_fragment>')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = 1.0 - pf*0.9;'); // Pfuetzen spiegeln den Himmel; der Alphakanal meldet sie der Nachbearbeitung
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
    const rand = []; for (let i = 0; i <= n; i++) rand.push(i); const kante = (idx, rev) => { const b0 = P.length / 3; idx.forEach((v) => { P.push(P[v * 3], P[v * 3 + 1] - 16, P[v * 3 + 2]); NN.push(NN[v * 3], NN[v * 3 + 1], NN[v * 3 + 2]); E.push(E[v * 2], E[v * 2 + 1]); }); for (let i = 0; i < idx.length - 1; i++) { const a = idx[i], b = idx[i + 1], c = b0 + i, d = b0 + i + 1; rev ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); } };
    kante(rand, false); kante(rand.map((i) => n * (n + 1) + i), true); kante(rand.map((i) => i * (n + 1)), true); kante(rand.map((i) => i * (n + 1) + n), false);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('erde', new THREE.Float32BufferAttribute(E, 2)); const uv = new Float32Array(P.length / 3 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = P[i * 3]; uv[i * 2 + 1] = P[i * 3 + 2]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
  };
  for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) { let nass = true; for (let j = 0; j <= S && nass; j += 4) for (let i = 0; i <= S; i += 4) if (F.H[(tj * S + j) * (N + 1) + ti * S + i] > -3.5) { nass = false; break; } if (nass) continue; const o = new THREE.Mesh(mk(ti, tj, 2), m); o.receiveShadow = true; scene.add(o); tiles.push({ o, ti, tj, fern: o.geometry, nah: null, x: (ti + 0.5) * 500, y: (tj + 0.5) * 500 }); }
  return { m, update(px, py) { for (const t of tiles) { const d = Math.max(Math.abs(t.x - px), Math.abs(t.y - py)), nah = d < 620; if (nah && !t.nah) t.nah = mk(t.ti, t.tj, 1); const g = nah ? t.nah : t.fern; if (t.o.geometry !== g) t.o.geometry = g; if (!nah && t.nah && d > 1300) { t.nah.dispose(); t.nah = null; } } } };
}
/** Platz, an dem Wege zusammenlaufen: runder Fleck mit weichem Rand, verdeckt die geraden Enden */
export function wegfleck(T, x0, y0, r) {
  const P = [x0, T.height(x0, y0) + 0.075, -y0], U = [x0 / 3, y0 / 3], C = [1, 1, 1, 1], I = [], n = 20; for (const [q, al] of [[0.45, 1], [0.8, 0.8], [1.15, 0]]) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, d = r * q * (0.85 + 0.3 * vnoise(i * 0.7, q * 9)), x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d; P.push(x, T.height(x, y) + 0.075, -y); U.push(x / 3, y / 3); C.push(1, 1, 1, al); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(0, 1 + i, 1 + j); for (const k of [1, 1 + n]) I.push(k + i, k + n + i, k + j, k + j, k + n + i, k + n + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals(); return g;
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
  const m = new THREE.MeshStandardMaterial({ color: 0x05090a, roughness: 0.15, envMapIntensity: 0.62, metalness: 0.0, normalMap: tex('tex/wiese_n.jpg') });
  m.onBeforeCompile = (s) => { s.uniforms.uT = ZEIT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vW;\n' + NOISE).replace('#include <normal_fragment_maps>', `{ vec2 p=vW.xz; float e=0.35; float fern=clamp(1.0-length(vViewPosition)/900.0,0.05,1.0);
      #define WH(q) (n2((q)*0.13+uT*0.35)*1.1+n2((q)*0.37-uT*0.5)*0.45+n2((q)*1.3+uT*0.9)*0.12)
      float h0=WH(p),hx=WH(p+vec2(e,0.0)),hz=WH(p+vec2(0.0,e)); vec3 nw=normalize(vec3(-(hx-h0)/e*0.55*fern,1.0,-(hz-h0)/e*0.55*fern)); normal=normalize((viewMatrix*vec4(nw,0.0)).xyz); }`); };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), m); o.rotation.x = -Math.PI / 2; o.position.set(4000, 0, -4000); scene.add(o); return o;
}

// ---------------------------------------------------------------- Baeume
// Blattwerk: Normalen beidseitig gleich (keine schwarzen Rueckseiten), etwas Gegenlicht
/* Blaetter und Halme leuchten im Gegenlicht: directLight traegt nach dem Einbinden die Sonne samt Schatten */
const DURCHLICHT = `#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
 { float ge = max(0.0, dot(-geometry.viewDir, directLight.direction)); reflectedLight.directDiffuse += directLight.color*diffuseColor.rgb*vec3(1.0,0.95,0.55)*(0.05 + 0.34*ge*ge*ge); }
#endif`;
/** Blattwerk mit weichen Kanten: Deckung statt Ja/Nein. Die Bibliothek setzt Alpha sonst auf 1 und schaltet die Deckung damit aus;
    eigene Mischung laesst die Farbe wie sie ist und den Alphakanal des Bildes unberuehrt (er meldet Pfuetzen). Randfarbe kommt aus vormultiplizierten Bildern */
const kanten = (m) => {
  m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.map.premultiplyAlpha = true;
  const alt = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { alt(s, r); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '{ vec4 bl = texture2D(map, vUv); bl.rgb /= max(bl.a, 0.04); diffuseColor *= bl; }')
    .replace('#include <alphatest_fragment>', '{ vec2 tg = vec2(textureSize(map, 0)), ux = dFdx(vUv)*tg, uy = dFdy(vUv)*tg; float stufe = max(0.0, 0.5*log2(max(dot(ux,ux), dot(uy,uy)))), al = diffuseColor.a*(1.0 + stufe*0.22); /* ferne Stufen duennen sonst aus */ diffuseColor.a = clamp((al - alphaTest)/max(fwidth(al), 0.02) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.06) discard; }'); };
  return m;
};
const wind = (m, k) => { if (m.alphaTest) kanten(m); const alt = m.onBeforeCompile; m.customProgramCacheKey = () => 'wind' + k; /* sonst teilen sich alle Pflanzen die zuerst gebaute Windstaerke */ m.onBeforeCompile = (s, r) => { if (alt) alt(s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;').replace('#include <lights_fragment_begin>', DURCHLICHT); if (k < 0.02) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ float nahK = length(vViewPosition); if (nahK < 3.4 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))) > smoothstep(1.0,3.4,nahK)) discard; }'); /* Laub zwischen Kamera und Figur loest sich auf */ s.uniforms.uT = ZEIT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n vec3 ip=instanceMatrix[3].xyz; float wk=${k.toFixed(3)}*max(0.0,position.y); transformed.x+=sin(uT*1.3+ip.x*0.15+position.y*0.4)*wk; transformed.z+=cos(uT*1.05+ip.z*0.17+position.x*0.5)*wk*0.7;\n#endif`); }; return m; };
const nadel = [null, null];
/** Blattwerk; fern: Kartenbild, das dunkler gemalt ist als die Zweige und darum heller getoent wird */
export function nadelMaterial(fern = false) { const i = fern ? 1 : 0; if (nadel[i]) return nadel[i]; const m = nadel[i] = wind(new THREE.MeshStandardMaterial({ map: tex('tex/tanne.webp', true, false), alphaTest: fern ? 0.56 : 0.42, side: THREE.DoubleSide, roughness: 0.95, color: fern ? 0x4d5844 : 0x525d46 }), 0.006); m.map.anisotropy = 4; m.shadowSide = THREE.DoubleSide; if (!fern) { const alt = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { alt(s, r); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if (vUv.x > 0.5) diffuseColor.rgb *= mix(0.34, 1.12, smoothstep(0.02, 0.44, vUv.y));'); }; } /* am Stamm liegt die Krone im Dunkeln */ return m; }
/** Tanne aus Zweigkarten: Stamm + Quirle; Normalen zeigen nach aussen, damit die Krone als Koerper schattiert */
export function tanne(seed, fern = false) {
  let r = seed * 7919 + 13; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 4; i++) R();
  const H = 11 + R() * 4, P = [], Nn = [], U = [], I = [];
  /* nah: Zweig als flaches Dach mit haengenden Seiten; die Zweige im Bild liegen unten rechts */
  const dach = (y, a, l, neig, b, reihen) => { const c = Math.cos(a), s = Math.sin(a), k = P.length / 3; reihen.forEach((t, i) => { const dy = -neig * Math.pow(t, 1.5); for (const e of [-1, 0, 1]) { const ox = c * l * t - s * e * b * l, oz = s * l * t + c * e * b * l; P.push(ox, y + dy * l - Math.abs(e) * b * l * (0.34 + 0.2 * t), oz); const n = new THREE.Vector3(c * (0.55 + t * 0.3) - s * e * 0.75, 0.8, s * (0.55 + t * 0.3) + c * e * 0.75).normalize(); Nn.push(n.x, n.y, n.z); U.push(0.75 + e * 0.244, 0.008 + t * 0.482); } if (i) for (const j of [0, 1]) { const v = k + (i - 1) * 3 + j; I.push(v, v + 1, v + 3, v + 1, v + 4, v + 3); } }); };
  const karte = (y, a, l, neig, b, weg = false) => { if (weg) return; if (fern) { b *= 1.75; l *= 1.03; } const c = Math.cos(a), s = Math.sin(a), k = P.length / 3; const q = fern ? [[0, 0], [1, -neig]] : [[0, 0], [0.55, -neig * 0.35], [1, -neig]]; q.forEach(([t, dy], i) => { for (const e of [-1, 1]) { const ox = c * l * t - s * e * b * l, oz = s * l * t + c * e * b * l; P.push(ox, y + dy * l - Math.abs(e) * 0.03, oz); const n = new THREE.Vector3(ox, 0.7 * l + 0.2, oz).normalize(); Nn.push(n.x, n.y, n.z); U.push(e < 0 ? 0.506 : 0.994, 0.008 + t * 0.482); } if (i) { const v = k + (i - 1) * 2; I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }); };
  const q = 15; for (let i = 0; i < q; i++) { const t = i / (q - 1), y = H * (0.14 + 0.84 * Math.pow(t, 0.92)), l = (1 - Math.pow(t, 1.15)) * (2.9 + R() * 0.7) + 0.35, n = t > 0.85 ? 3 : 5; for (let j = 0; j < n; j++) { const y1 = y + (R() - 0.5) * 0.4, a1 = j / n * 6.283 + i * 1.1 + R() * 0.5, l1 = l * (0.8 + R() * 0.35), nn = 0.28 + (1 - t) * 0.22 - (t > 0.8 ? 0.5 : 0); if (fern) { karte(y1, a1, l1, nn, 0.46, n > 3 && (j + i) % 5 > 2); continue; }
    // nah: ungleich hohe, schmalere Zweige und kurze Zwischentriebe statt sauberer Etagen (eigene Streuung, die Zufallsfolge bleibt gleich)
    const u = Math.sin(i * 12.9 + j * 78.2 + seed) * 43758.5 % 1, v = Math.sin(i * 39.3 + j * 11.1 + seed) * 24634.6 % 1; dach(y1 + u * 0.42, a1, l1 * (0.98 + 0.16 * v), nn + 0.12 * u, 0.46, n > 3 ? [0, 0.5, 1] : [0, 1]); if (n > 3 && (i + j) % 2) dach(y1 + H * 0.032 + v * 0.2, a1 + 0.62, l1 * 0.7, nn - 0.1 + 0.15 * v, 0.47, [0, 1]); } }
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
export function kahl(seed, tiefe = 5, enden = null) {
  let r = seed * 6271 + 3; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 4; i++) R(); const s = new Satz(), m = {}; const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const ast = (p, d, l, w, t) => { const e = p.clone().addScaledVector(d, l); if (t <= tiefe) { const dick = tiefe < 5 && t === tiefe ? 1.5 : 1, g = new THREE.CylinderGeometry(w * 0.62 * dick, w * dick, l * 1.04, tiefe < 5 ? 3 : t < 2 ? 6 : 4, 1, true); { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (t < 2 ? 1 : 0.4), uv.getY(i) * l / 2.4); } s.roh(g, m, new THREE.Matrix4().compose(p.clone().addScaledVector(d, l / 2), q.setFromUnitVectors(up, d), new THREE.Vector3(1, 1, 1))); } if (enden && t >= 3) enden.push([e.x, e.y, e.z, t]); if (t >= 5) return; const n = t === 0 ? 3 : 2 + (R() < 0.35 ? 1 : 0); for (let i = 0; i < n; i++) { const a = R() * 6.28, k = 0.45 + R() * 0.55, v = d.clone().add(new THREE.Vector3(Math.cos(a) * k, 0.12 + R() * 0.15, Math.sin(a) * k)).normalize(); ast(e, v, l * (0.62 + R() * 0.24), w * 0.6, t + 1); } };
  ast(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((R() - 0.5) * 0.2, 1, (R() - 0.5) * 0.2).normalize(), 2.6 + R(), 0.3, 0); return s.bauen()[0][1];
}
/** Blattwerk als gemalte Karte: Zweig mit rund 90 Blaettern, Raender ausgefranst */
function laubBild() {
  const W = 512, c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d'); let r = 90001; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647), Q = [];
  g.strokeStyle = '#3a2c1c'; g.lineCap = 'round'; for (let i = 0; i < 13; i++) { const a = -Math.PI / 2 + (i - 6) * 0.36, l = 150 + R() * 70; g.lineWidth = 4 - Math.abs(i - 6) * 0.35; const x1 = W / 2 + Math.cos(a) * l, y1 = W * 0.52 + Math.sin(a) * l; g.beginPath(); g.moveTo(W / 2, W * 0.9); g.quadraticCurveTo(W / 2 + Math.cos(a) * 70, W * 0.6, x1, y1); g.stroke(); for (let k = 0; k < 5; k++) { const t = 0.35 + k * 0.16; Q.push([W / 2 + (x1 - W / 2) * t, W * 0.6 + (y1 - W * 0.6) * t]); } }
  // Blaetter sitzen in Bueschel um die Zweige; dazwischen bleibt Luft
  for (let i = 0; i < 760; i++) { const q = Q[Math.floor(R() * Q.length)], a = R() * 6.283, d = Math.sqrt(R()) * 46, x = Math.max(16, Math.min(W - 16, q[0] + Math.cos(a) * d)), y = Math.max(16, Math.min(W - 16, q[1] + Math.sin(a) * d)), l = 8 + R() * 6, h = (0.42 + 0.62 * i / 760) * (0.82 + R() * 0.36); g.save(); g.translate(x, y); g.rotate(R() * 6.283); const f = (k) => `rgb(${150 * h * k | 0},${158 * h * k | 0},${90 * h * k | 0})`; g.fillStyle = f(1.08); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, -l * 0.8, l, 0); g.quadraticCurveTo(-l * 0.1, l * 0.8, -l, 0); g.fill(); g.fillStyle = f(0.8); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, l * 0.8, l, 0); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
let laubM = null;
export function laubMaterial() { if (laubM) return laubM; laubM = wind(new THREE.MeshStandardMaterial({ map: laubBild(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, color: 0x6c6e62 }), 0.008); laubM.shadowSide = THREE.DoubleSide; return laubM; }
/** Krone eines Laubbaums: Blattkarten an den Zweigenden von kahl(seed). stufe 0 nah, 1 mittel, 2 fern: weniger, dafuer groessere Karten */
export function laub(seed, stufe = 0) {
  const E = []; kahl(seed, 0, E); let r = seed * 3331 + 7; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 4; i++) R();
  const L = E.filter((e, i) => stufe === 0 ? e[3] >= 3 : stufe === 1 ? e[3] === 4 : e[3] === 3), g0 = [2.1, 3.3, 4.6][stufe], M = [0, 0, 0], P = [], Nn = [], U = [], I = []; for (const e of L) for (let k = 0; k < 3; k++) M[k] += e[k] / L.length;
  // Krone voller und runder als das Geruest: nach aussen gestreckt, die unteren Zweige haengen
  for (const e of L) { const rund = 1.28; e[0] = M[0] + (e[0] - M[0]) * rund; e[2] = M[2] + (e[2] - M[2]) * rund; const d = Math.hypot(e[0] - M[0], e[2] - M[2]); e[1] = M[1] + (e[1] - M[1]) * 1.25 - d * d * 0.09 - (e[3] === 3 ? 0.9 : 0); }
  for (const e of L) for (let j = 0; j < 2; j++) {
    const a = R() * 3.1416 + j * 1.57, n = (R() - 0.5) * 1.5, b = g0 * (0.8 + R() * 0.45) / 2, c = Math.cos(a), s = Math.sin(a), cn = Math.cos(n), sn = Math.sin(n), v = P.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = e[0] + (c * x - s * sn * y) * b, py = e[1] + cn * y * b, pz = e[2] + (s * x + c * sn * y) * b; P.push(px, py, pz); const q = new THREE.Vector3(px - M[0], (py - M[1]) * 1.1 + 1.2, pz - M[2]).normalize(); Nn.push(q.x, q.y, q.z); U.push((x + 1) / 2, (y + 1) / 2); } I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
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
    if (alt && R() < 0.4) { g.fillStyle = f(0.35); g.beginPath(); g.ellipse(x + bieg, H - h, 1.4, 8, bieg * 0.012, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export function grasMaterial() { const m = new THREE.MeshStandardMaterial({ map: grasBild(), alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, color: 0x848e7a }); return wind(m, 0.1); }
/** Gekreuzte Karten; oben leicht nach aussen geneigt, damit das Bueschel auch von oben Fuelle hat */
export function grasBueschel(karten = 3, breite = 0.95, hoehe = 0.5) {
  const P = [], U = [], N = [], I = [];
  for (let k = 0; k < karten; k++) { const a = k / karten * Math.PI + 0.3, c = Math.cos(a), s = Math.sin(a), nx = -s * 0.16, nz = c * 0.16, v = P.length / 3, w = breite / 2, o = (k - (karten - 1) / 2) * 0.24; for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { P.push(c * x * w - s * o + nx * y, y * hoehe, s * x * w + c * o + nz * y); U.push(x < 0 ? 0 : 1, y); N.push(0, 1, 0); } I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
/** Wildkraeuter, vier Bilder nebeneinander: Dolden, blaue Glocken, trockene hohe Halme, breite Blattstaude */
function krautBild() {
  const Z = 256, c = document.createElement('canvas'); c.width = Z * 8; c.height = Z * 2; const g = c.getContext('2d'); g.scale(2, 2); let r = 31337; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); g.lineCap = 'round';
  const stiel = (x0, x1, h, w, f) => { g.strokeStyle = f; g.lineWidth = w; g.beginPath(); g.moveTo(x0, Z); g.quadraticCurveTo(x0, Z - h * 0.6, x1, Z - h); g.stroke(); };
  const blatt = (x, y, l, a, f, b = 0.25) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -l * b, l, 0); g.quadraticCurveTo(l * 0.5, l * b, 0, 0); g.fill(); g.restore(); };
  for (let i = 0; i < 11; i++) { const x0 = 100 + R() * 56, x1 = 30 + R() * 196, h = 120 + R() * 115; stiel(x0, x1, h, 2.2, '#5c6836'); for (let k = 0; k < 4; k++) { const t = 0.15 + k * 0.17; blatt(x0 + (x1 - x0) * t * t, Z - h * t, 26 - k * 3, (R() < 0.5 ? 0 : 3.14) + (R() - 0.5), '#55632f', 0.16); } for (let k = 0; k < 26; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * 14; g.fillStyle = `rgba(${150 + R() * 45 | 0},${146 + R() * 42 | 0},${122 + R() * 36 | 0},1)`; g.beginPath(); g.arc(x1 + Math.cos(a) * d, Z - h + Math.sin(a) * d * 0.4, 1.5, 0, 7); g.fill(); } }
  for (let i = 0; i < 15; i++) { const x0 = Z + 90 + R() * 76, x1 = Z + 26 + R() * 204, h = 90 + R() * 125; stiel(x0, x1, h, 2, '#4e5e34'); blatt(x0, Z - 8, 40 + R() * 24, -1.57 + (R() - 0.5) * 2.2, '#4a5a30', 0.13); for (let k = 0; k < 8; k++) { const t = 0.62 + k * 0.052; g.fillStyle = k % 2 ? '#5b5f96' : '#6c6aa6'; g.beginPath(); g.ellipse(x0 + (x1 - x0) * t * t + (k % 2 ? 4 : -4), Z - h * t, 3.6, 5.2, k % 2 ? 0.5 : -0.5, 0, 7); g.fill(); } }
for (let i = 0; i < 64; i++) { const x0 = Z * 2 + 84 + R() * 88, x1 = Z * 2 + 16 + R() * 224, h = 96 + R() * 146, l = 0.5 + 0.5 * i / 64 + R() * 0.12, f = `rgb(${158 * l | 0},${142 * l | 0},${104 * l | 0})`; stiel(x0, x1, h, 0.9 + R() * 0.5, f); if (i % 3 === 0) for (let k = 0; k < 7; k++) blatt(x1 - (x1 - x0) * k * 0.012, Z - h + k * 4.2, 8, -1.57 + (k % 2 ? 0.45 : -0.45) + (x1 - x0) * 0.004, f, 0.24); else if (i % 3 === 1) blatt(x0 + (x1 - x0) * 0.2, Z - h * 0.5, 44, -1.57 + (R() - 0.5) * 1.6, f, 0.05); }
  for (let i = 0; i < 22; i++) { const a = -1.57 + (R() - 0.5) * 2.5, l = 70 + R() * 95, h = 0.6 + R() * 0.5; blatt(Z * 3.5 + (R() - 0.5) * 30, Z - 4, l, a, `rgb(${84 * h | 0},${104 * h | 0},${52 * h | 0})`, 0.2); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
}
let krautM = null; export function krautMaterial() { return krautM || (krautM = wind(new THREE.MeshStandardMaterial({ map: krautBild(), alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, color: 0x8b8f84 }), 0.09)); }
/** Zwei gekreuzte Karten mit Bild art (0 bis 3) der Krauttextur */
export function krautKarten(art, breite = 0.8, hoehe = 0.85) {
  const g = grasBueschel(2, breite, hoehe), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, (art + 0.01 + u.getX(i) * 0.98) / 4); return g;
}
/** Acker: gewoelbte Furchen laengs z auf unebenem Boden; hoehe(x, z) liefert die Bodenhoehe relativ zur Mitte */
/** Gepfluegte Erde, dunkler als die Aufnahme; liegt knapp ueber der Wiese und gewinnt gegen sie */
let ackerM = null; export function ackerboden() { if (ackerM) return ackerM; const v = pbr('acker', 0x33271c); ackerM = v.clone(); ackerM.onBeforeCompile = v.onBeforeCompile; ackerM.customProgramCacheKey = v.customProgramCacheKey; ackerM.color.setRGB(0.50, 0.42, 0.35); ackerM.polygonOffset = true; ackerM.polygonOffsetFactor = -2; ackerM.polygonOffsetUnits = -4; return ackerM; }
let tuempelM = null; export function tuempelMat() {
  if (tuempelM) return tuempelM; const m = tuempelM = new THREE.MeshStandardMaterial({ color: 0x11130c, roughness: 0.14, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.32, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.userData.sammel = 'tuempel';
  m.onBeforeCompile = (s) => { s.uniforms.uT = ZEIT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp; varying vec2 vTu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTp=(modelMatrix*vec4(position,1.0)).xyz; vTu=uv;').replace('#include <uv_vertex>', '#include <uv_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vTp; varying vec2 vTu;\n' + NOISE).replace('#include <map_fragment>', 'float rd=length(vTu-0.5)*2.0, zn=n2(vTp.xz*0.55)*0.6+n2(vTp.xz*2.1)*0.28+n2(vTp.xz*7.0)*0.12, tief=1.0-smoothstep(0.52,0.98,rd+(zn-0.5)*0.85); float grn=smoothstep(0.55,0.68,n2(vTp.xz*1.3+9.0)*0.6+n2(vTp.xz*6.0)*0.4)*(1.0-smoothstep(0.35,0.9,tief)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.055,0.075,0.018),grn); diffuseColor.a=smoothstep(0.02,0.30,tief)*mix(0.86,0.97,tief);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,0.85,grn);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 q=vTp.xz*2.2+vec2(uT*0.12,uT*0.09); normal=normalize(normal+(viewMatrix*vec4(n2(q)-0.5,0.0,n2(q+17.0)-0.5,0.0)).xyz*0.05); }'); };
  m.customProgramCacheKey = () => 'tuempel1'; return m;
}
export function acker(b, l, hoehe) {
  const nx = Math.round(b / 0.19), nz = Math.round(l / 1.5), P = [], U = [], I = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * b, z = (j / nz - 0.5) * l, rand = Math.min(1, (b / 2 - Math.abs(x)) / 0.5, (l / 2 - Math.abs(z)) / 0.8), v = vnoise(x * 1.7 + 50, z * 1.3 + 50); P.push(x + (v - 0.5) * 0.1, hoehe(x, z) - 0.06 + rand * (0.145 + 0.06 * Math.cos(x / 0.76 * 6.283) + (v - 0.5) * 0.035), z + (rand <= 0 ? (vnoise(x * 0.8, z * 0.8) - 0.5) * 0.9 : 0)); U.push(x / 2.4, z / 2.4); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, c = a + nx + 1; I.push(a, c, a + 1, c, c + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// ---------------------------------------------------------------- Unterholz
/** Walddichte als Bild ueber die Welt (512 x 512, 0..255): faerbt den Boden und steuert Farn, Buschwerk und Gras */
export const WALD = { n: 512, d: new Uint8Array(512 * 512), t: null };
export function waldBild() { if (!WALD.t) { WALD.t = new THREE.DataTexture(WALD.d, WALD.n, WALD.n, THREE.RedFormat, THREE.UnsignedByteType); WALD.t.magFilter = WALD.t.minFilter = THREE.LinearFilter; WALD.t.needsUpdate = true; } return WALD.t; }
export function waldDichte(baeume) {
  const n = WALD.n, s = 8000 / n, F = new Float32Array(n * n); for (const [x, y, k] of baeume) { const cx = x / s - 0.5, cy = y / s - 0.5; for (let j = Math.floor(cy) - 1; j <= cy + 2; j++) for (let i = Math.floor(cx) - 1; i <= cx + 2; i++) if (i >= 0 && j >= 0 && i < n && j < n) F[j * n + i] += k * 0.42 * Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / 0.9); }
  for (let i = 0; i < F.length; i++) WALD.d[i] = Math.min(255, F[i] * 255); waldBild().needsUpdate = true;
}
export function waldAt(x, y) { const n = WALD.n, u = Math.max(0, Math.min(n - 1.001, x / 8000 * n - 0.5)), v = Math.max(0, Math.min(n - 1.001, y / 8000 * n - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, D = WALD.d, k = j * n + i; return ((D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + n] * (1 - a) + D[k + n + 1] * a) * b) / 255; }
/** Vier Bilder nebeneinander: Farn, belaubter Busch, Brombeerranken, duerres Reisig */
function holzBild() {
  const Z = 256, c = document.createElement('canvas'); c.width = Z * 8; c.height = Z * 2; const g = c.getContext('2d'); g.scale(2, 2); let r = 77003; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647); g.lineCap = 'round';
  // Blatt mit Schlagschatten, zwei verschieden hellen Haelften, dunklem Rand und Rippe
  const form = (l, b1, b2) => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.42, -l * b1, l, 0); g.quadraticCurveTo(l * 0.42, l * b2, 0, 0); };
  const blatt = (x, y, l, a, f, b) => { const [R0, G0, B0] = f.match(/\d+/g).map(Number), ton = (h, o = 1, k = h * 1.3) => `rgba(${R0 * k | 0},${G0 * k | 0},${B0 * k | 0},${o})`, oben = Math.cos(a) > 0 ? 1.16 : 0.78, w = (R() - 0.5) * 0.24; g.save(); g.translate(x, y); if (l > 9) { g.save(); g.globalCompositeOperation = 'source-atop'; g.translate(1.2, 2.2); g.rotate(a); form(l, b, b); g.fillStyle = ton(0.35, 0.5); g.fill(); g.restore(); } g.rotate(a); form(l, b, b); g.fillStyle = ton(oben + w); g.fill(); if (l > 9) { form(l, 0, b); g.fillStyle = ton(1.94 - oben + w); g.fill(); form(l, b, b); g.strokeStyle = ton(0.5, 0.7); g.lineWidth = 0.55; g.stroke(); g.strokeStyle = ton(1.45, 0.6); g.lineWidth = 0.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); } g.restore(); };
  // Farn: Wedel aus einem Punkt, jeder mit Fiederblaettern, die zur Spitze kuerzer werden
  for (let i = 0; i < 17; i++) { const rel = (i * 7 % 17) / 16, a = -Math.PI / 2 + (rel - 0.5) * 2.5, L = 150 + R() * 70 - Math.abs(rel - 0.5) * 40, h = 0.55 + 0.5 * (i / 17), alt = R() < 0.1, f = alt ? `rgb(${96 * h | 0},${78 * h | 0},${50 * h | 0})` : `rgb(${86 * h | 0},${95 * h | 0},${56 * h | 0})`; let x = Z / 2 + (rel - 0.5) * 26, y = Z - 3, w = a; for (let k = 0; k < 26; k++) { const t = k / 26, st = L / 26; w += (a > -Math.PI / 2 ? 1 : -1) * 0.028 * (0.4 + t * 1.6); const nx = x + Math.cos(w) * st, ny = y + Math.sin(w) * st; g.strokeStyle = f; g.lineWidth = 2.2 * (1 - t) + 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); if (k > 3 && k % 2 === 0) { const l = 32 * Math.pow(1 - t, 0.75) * Math.min(1, k / 7) + 3; for (const v of [1.02, -1.02]) { blatt(nx, ny, l, w + v, f, 0.13); for (let q = 1; q < 6; q++) { const e = q / 6 * l * 0.9, X = nx + Math.cos(w + v) * e, Y = ny + Math.sin(w + v) * e; blatt(X, Y, l * 0.24 * (1.12 - q / 7), w + v + 0.8, f, 0.34); blatt(X, Y, l * 0.24 * (1.12 - q / 7), w + v - 0.8, f, 0.34); } } } x = nx; y = ny; } }
  // Busch: Astwerk mit dichtem Laub, unten dunkel
  g.strokeStyle = '#3b2d1e'; for (let i = 0; i < 12; i++) { g.lineWidth = 3.2 - i * 0.12; g.beginPath(); g.moveTo(Z * 1.5 + (R() - 0.5) * 24, Z); g.quadraticCurveTo(Z * 1.5 + (i - 6) * 10, Z * 0.6, Z * 1.5 + (i - 6) * 17, Z * (0.2 + Math.abs(i - 6) * 0.06)); g.stroke(); }
  for (let i = 0; i < 2600; i++) { const a = R() * 6.283, d = Math.pow(R(), 0.55), rand = 1 + 0.09 * Math.sin(a * 5 + 1) + 0.06 * Math.sin(a * 9), x = Z * 1.5 + Math.cos(a) * d * 106 * rand, y = Z * 0.50 + Math.sin(a) * d * 102 * rand, bueschel = 0.80 + 0.26 * Math.sin(x * 0.11 + Math.sin(y * 0.07) * 2) * Math.sin(y * 0.13 + 1), h = (0.40 + 0.6 * i / 2600) * (0.72 + 0.4 * (1 - y / Z)) * bueschel, gelb = R() < 0.07; blatt(x, y, 5 + R() * 5, R() * 6.283, gelb ? `rgb(${124 * h | 0},${112 * h | 0},${64 * h | 0})` : `rgb(${92 * h | 0},${102 * h | 0},${58 * h | 0})`, 0.36); }
  // Ranken: ueberhaengende Boegen mit Dreiblaettern
  for (let i = 0; i < 38; i++) { const s = R() < 0.5 ? -1 : 1, x0 = Z * 2.5 + (R() - 0.5) * 90, w = s * (40 + R() * 70), h = 60 + R() * 130, X = (t) => Math.max(Z * 2 + 14, Math.min(Z * 3 - 14, x0 + w * t)), Y = (t) => Z - h * 4 * t * (1 - t * 0.72) * 0.72; g.strokeStyle = R() < 0.4 ? '#6a3a2c' : '#4b4a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), Y(0)); for (let k = 1; k <= 14; k++) g.lineTo(X(k / 14), Y(k / 14)); g.stroke(); const m = 0.55 + 0.5 * i / 38; for (let k = 2; k < 15; k++) { const t = k / 14, rot = R() < 0.15; for (const a of [-0.9, 0, 0.9]) blatt(X(t), Y(t), 9 + R() * 5, a + R() * 6.28 * 0.2 + (k % 2 ? 0.6 : 2.6), rot ? `rgb(${108 * m | 0},${84 * m | 0},${54 * m | 0})` : `rgb(${80 * m | 0},${91 * m | 0},${54 * m | 0})`, 0.36); } }
  // Reisig: trockene, verzweigte Ruten
  const ast = (x, y, a, l, w, t) => { const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l; g.strokeStyle = t < 2 ? '#4c3d2c' : '#6a5740'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); if (t < 4) for (let i = 0; i < 2 + (R() < 0.4 ? 1 : 0); i++) ast(x1, y1, a + (R() - 0.5) * 1.3, l * (0.6 + R() * 0.2), w * 0.66, t + 1); }; for (let i = 0; i < 8; i++) ast(Z * 3.5 + (R() - 0.5) * 60, Z, -1.57 + (R() - 0.5) * 1.5, 52 + R() * 22, 3.4, 0);
  { const v = g.createLinearGradient(0, 0, 0, Z); v.addColorStop(0.25, 'rgba(14,14,8,0)'); v.addColorStop(1, 'rgba(14,14,8,0.4)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = v; g.fillRect(0, 0, Z * 4, Z); } // am Boden liegt das Laub im Dunkeln
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
}
let holzM = null; export function holzMaterial() { return holzM || (holzM = wind(new THREE.MeshStandardMaterial({ map: holzBild(), alphaTest: 0.38, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, color: 0x747a6c }), 0.035)); }
/** Drei gekreuzte Karten; Normalen zeigen von der Mitte nach aussen und oben, damit der Busch als Koerper schattiert */
export function holzKarten(art, breite, hoehe) {
  const g = grasBueschel(3, breite, hoehe), u = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < u.count; i++) { u.setX(i, (art + 0.01 + u.getX(i) * 0.98) / 4); v.set(p.getX(i) / breite, 0.45 + p.getY(i) / hoehe * 0.6, p.getZ(i) / breite).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g;
}
