// Gewaender und Kopfbedeckungen: aus dem Koerpernetz abgetastet und mitgeskinnt, gleiche Form wie die geladenen Teile (FIG.teile).
// Schnitte und Farben sind Umsetzungsentscheidungen (Decision Log D-214), keine Canon-Aussage, keine Wirkung auf Kampfwerte.
// Zonen fuer den Figurenshader: 8 Leinen, 9 Stroh, 10 Stoff der Person, 11 Zweitfarbe, 12 Leder
const THREE = window.THREE, PI = Math.PI, gl = (v, a, b) => { const q = Math.max(0, Math.min(1, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
/** Rock: oben, unten (Hoehe im Ruheraum), weit = Ausstellung am Saum, offen = halber Winkel des Schlitzes vorn, zone, falten, tiefe */
const SCHNITT = {
  rock: { oben: 1.015, unten: 0.085, weit: 0.115, zone: 11, falten: 13, tiefe: 0.075 },
  robe: { oben: 0.985, unten: 0.075, weit: 0.095, zone: 10, falten: 11, tiefe: 0.065 },
  kittel: { oben: 0.985, unten: 0.50, weit: 0.055, zone: 10, falten: 9, tiefe: 0.05 },
  schoss: { oben: 0.985, unten: 0.36, weit: 0.10, zone: 10, falten: 7, tiefe: 0.05, offen: 0.30 },
};
export const GEWAND = /_(rock|robe|kittel|schoss|schuerze|lederschurz|haube|strohhut|kappe)$/;
/** Alle Teile, die gestalt.js vergibt; werden beim Laden gebaut */
export const ZIVIL = ['f_rock', 'f_robe', 'm_robe', 'm_kittel', 'm_schoss', 'f_schuerze', 'm_schuerze', 'f_lederschurz', 'm_lederschurz', 'f_haube', 'f_strohhut', 'm_strohhut', 'm_kappe'];
/** Saumhoehe, unter der Beine sichtbar bleiben; darueber faellt das Koerpernetz weg */
export const saumVon = (teile) => { for (const k of teile) { const s = SCHNITT[k.slice(2)]; if (s && !s.offen) return s.unten; } return null; };

/** Aeusserer Halbmesser eines Netzes je Hoehe und Richtung um die Koerperachse; Dreiecke werden abgetastet, damit grobe Flaechen zaehlen */
function huelle(netze, y0, y1, zc, NA = 36, NH = 48) {
  const R = new Float32Array(NA * NH); for (const t of netze) for (let i = 0; i < t.idx.length; i += 3) for (let p = 0; p <= 4; p++) for (let q = 0; q <= 4 - p; q++) {
    const f = p / 4, g = q / 4, e = 1 - f - g, m = (o) => t.pos[t.idx[i] * 3 + o] * e + t.pos[t.idx[i + 1] * 3 + o] * f + t.pos[t.idx[i + 2] * 3 + o] * g, x = m(0), y = m(1), z = m(2) - zc, h = Math.round((y - y0) / (y1 - y0) * (NH - 1)); if (h < 0 || h >= NH) continue;
    const a = Math.round((Math.atan2(x, z) / (2 * PI) + 1) * NA) % NA, k = h * NA + a; R[k] = Math.max(R[k], Math.hypot(x, z)); }
  /** groesster Wert im Umkreis; streuA in Radiant, streuY in Metern */
  return (a, y, streuA = 0.3, streuY = 0.04) => { const h0 = (y - y0) / (y1 - y0) * (NH - 1), dh = Math.ceil(streuY / (y1 - y0) * NH), a0 = Math.round((a / (2 * PI) + 2) * NA), da = Math.ceil(streuA / (2 * PI) * NA); let r = 0; for (let h = Math.max(0, Math.floor(h0) - dh); h <= Math.min(NH - 1, Math.ceil(h0) + dh); h++) for (let k = -da; k <= da; k++) r = Math.max(r, R[h * NA + (a0 + k) % NA] * Math.cos(k / NA * 2 * PI)); return r; };
}
/** Gitter aus (S+1) x (H+1) Punkten in das Teileformat; punkt(i/S, j/H) -> {p, uv, w: [[Knochen, Anteil]...], z} */
function gitter(S, H, namen, punkt, zu, grobS, grobH) {
  const n = (S + 1) * (H + 1), t = { n, pos: new Float32Array(n * 3), nor: new Int8Array(n * 3), uv: new Uint16Array(n * 2), j: new Uint8Array(n * 4), w: new Uint8Array(n * 4), z: new Uint8Array(n), kiefer: new Uint8Array(n), saum: new Uint8Array(n).fill(255) };
  for (let j = 0; j <= H; j++) for (let i = 0; i <= S; i++) { const v = j * (S + 1) + i, q = punkt(i / S, j / H); t.pos.set(q.p, v * 3); t.uv.set(q.uv.map((x) => Math.max(0, Math.min(1, x)) * 65535), v * 2); t.z[v] = q.z; if (q.s !== undefined) t.saum[v] = Math.max(0, Math.min(255, q.s * 255));
    const L = q.w.filter((x) => x[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), s = L.reduce((x, y) => x + y[1], 0); let rest = 255; L.forEach(([k, w], c) => { const e = c ? Math.round(w / s * 255) : 0; t.j[v * 4 + c] = namen.indexOf(k); t.w[v * 4 + c] = e; rest -= e; }); t.w[v * 4] = rest; }
  const netz = (a, b) => { const I = []; for (let j = 0; j < H; j += b) for (let i = 0; i < S; i += a) { const p = j * (S + 1) + i, q = p + a, r = p + b * (S + 1), s = r + a; I.push(p, r, q, q, r, s); } return Uint16Array.from(I); };
  t.idx = netz(1, 1); t.fern = netz(grobS, grobH);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(t.pos, 3)); g.setIndex(new THREE.BufferAttribute(t.idx, 1)); g.computeVertexNormals(); const N = g.attributes.normal.array;
  if (zu) for (let j = 0; j <= H; j++) { const a = j * (S + 1) * 3, b = a + S * 3; for (let k = 0; k < 3; k++) N[a + k] = N[b + k] = N[a + k] + N[b + k]; }
  for (let v = 0; v < n; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; for (let k = 0; k < 3; k++) t.nor[v * 3 + k] = Math.round(N[v * 3 + k] / l * 127); }
  return t;
}
const BECKEN = [['pelvis', 1]];
const ZC = -0.02, UV = 0.42;
const nahtA = (w0) => w0 || PI; // geschlossene Roecke haben die Naht hinten
function rock(FIG, form, s) {
  const K = [FIG.teile[form + (form === 'f' && s === SCHNITT.robe ? '_jaeger' : '_bauer')]], H = huelle(K, 0.0, 1.1, ZC), S = 60, Z = 16, w0 = s.offen || 0, bahn = []; let vor = null;
  for (let j = 0; j <= Z; j++) { const v = j / Z, y = s.oben + (s.unten - s.oben) * v, r = []; for (let i = 0; i <= S; i++) { const a = nahtA(w0) + (i / S) * (2 * PI - 2 * w0), eng = H(a, y, 0.35, 0.035) + 0.010, unterBund = gl(y, 0.85, 0.97); r.push(Math.max(eng * (1 - (s === SCHNITT.rock ? 0.06 : 0.24) * unterBund), vor ? vor[i] : 0)); } vor = r; bahn.push(r); } // nach unten nie enger
  for (const r of bahn) { const c = r.slice(), n = S; for (let i = 0; i <= n; i++) { let q = 0, g = 0; for (let k = -4; k <= 4; k++) { const e = w0 ? Math.max(0, Math.min(n, i + k)) : (i + k + n) % n, m = 5 - Math.abs(k); q += c[e] * m; g += m; } r[i] = Math.max(c[i] * 0.985, q / g); } }
  return gitter(S, Z, FIG.names, (u, v) => { const a = nahtA(w0) + u * (2 * PI - 2 * w0), i = Math.round(u * S), j = Math.round(v * Z), y = s.oben + (s.unten - s.oben) * v, f = Math.pow(v, 0.8), wurf = Math.sin(a * s.falten + 0.9 * Math.sin(a * 2 + 1)) * 0.62 + Math.sin(a * (s.falten * 1.9 | 0) + 2 + v * 1.4) * 0.38, r = bahn[j][i] + s.weit * Math.pow(v, 1.15) + s.tiefe * f * (0.35 + 0.42 * wurf), x = Math.sin(a) * r, z = Math.cos(a) * r; return { p: [x, y + 0.012 * v * Math.sin(a * 3 + 1), ZC + z], uv: [u * 1.7 * UV, y * UV], w: BECKEN, z: s.zone, s: 0.5 + 0.5 * wurf * Math.min(1, v * 3) }; }, !w0, 3, 4);
}
/** Schuerze: Latz ueber der Brust, unten breiter, liegt auf Rock und Kittel auf */
function schuerze(FIG, form, zone, latz) {
  const T = FIG.teile, unter = [T[form + '_bauer'], T[form + '_jaeger'], ...(form === 'f' ? [teil(FIG, 'f_rock')] : [teil(FIG, 'm_kittel')])], H = huelle(unter, 0.2, 1.42, ZC), oben = latz ? (form === 'f' ? 1.21 : 1.30) : 1.03, unten = zone === 12 ? 0.46 : 0.34, S = 20, Z = 18;
  return gitter(S, Z, FIG.names, (u, v) => { const y = oben + (unten - oben) * v, b = y > 1.05 ? 0.52 + 0.26 * (1 - gl(y, 1.05, 1.16)) : 0.78 + 0.14 * (1 - gl(y, 0.5, 1.0)), a = (u - 0.5) * 2 * b, r = H(a, y, 0.22, 0.05) + 0.011 + 0.006 * Math.sin(a * 13) * (1 - gl(y, 0.6, 1.0)), x = Math.sin(a) * r, g = gl(y, 1.0, 1.12), w = y < 0.97 ? BECKEN : [['pelvis', (1 - g) * 0.8], ['spine_01', (1 - g) * 0.2 + g * (1 - gl(y, 1.1, 1.22))], ['spine_02', g * gl(y, 1.1, 1.22)]]; return { p: [x, y, ZC + Math.cos(a) * r], uv: [u * 0.7 * UV, y * UV], w, z: zone }; }, false, 4, 3);
}
/** Kopfbedeckung um das Haarnetz: Profil [Hoehe, Zugabe] ueber der Huelle, danach Krempe */
function hut(FIG, form, art) {
  const T = FIG.teile, K = [T[form + '_kopf'], T[form + '_kurz']], tief = form === 'f' ? 0.043 : 0, zk = 0.0, y0 = 1.60 - tief, sch = 1.86 - tief, H = huelle(K, y0, sch, zk, 36, 40), S = 36, kopf = [['Head', 1]];
  let gipfel = 0; for (const t of K) for (let v = 0; v < t.n; v++) gipfel = Math.max(gipfel, t.pos[v * 3 + 1]);
  if (art === 'haube') { // Kopftuch: vorn am Haaransatz, seitlich ueber die Ohren, hinten in den Nacken
    const Z = 14, rand = (a) => { const c = Math.cos(a); return 1.700 - tief + 0.058 * gl(c, 0.15, 0.85) - 0.045 * gl(-c, -0.1, 0.5) - 0.085 * Math.pow(Math.max(0, -c), 6); }; // vorn am Haaransatz, ueber den Ohren, hinten faellt der Zipfel in den Nacken
    const kante = 1.715 - tief, first = gipfel + 0.008, B = (a) => Math.max(H(a, kante, 0.35, 0.03), H(a, kante - 0.04, 0.3, 0.02) * 0.98) + 0.008;
    return gitter(S, Z, FIG.names, (u, v) => { const a = u * 2 * PI, unten = rand(a), th = v * PI / 2, y = unten + (first - unten) * Math.sin(th), q = Math.max(0, (y - kante) / (first - kante)), hinten = gl(-Math.cos(a), 0.3, 1), r = v === 1 ? 0 : B(a) * Math.pow(Math.max(0, 1 - Math.pow(q, 2.25)), 0.52) + (0.0016 * Math.sin(v * 26 + Math.cos(a) * 7) + 0.014 * hinten * gl(v, 0, 0.12) * (1 - gl(v, 0.12, 0.5))) * (1 - v); return { p: [Math.sin(a) * r, y, zk + Math.cos(a) * r], uv: [u * 0.6 * UV, v * 0.2 * UV], w: kopf, z: 8, s: v < 0.10 ? 0.12 : 0.62 + 0.16 * Math.sin(v * 26 + Math.cos(a) * 7) }; }, true, 3, 2);
  }
  const stroh = art === 'strohhut', band = (stroh ? 1.757 : 1.748) - tief, Z = 18, krempe = stroh ? 0.125 : 0, hoch = gipfel + (stroh ? 0.022 : 0.012);
  const ring = (a) => H(a, band, 0.4, 0.03) + 0.007;
  return gitter(S, Z, FIG.names, (u, v) => { const a = u * 2 * PI, nk = Math.max(0, -Math.cos(a)); let r, y; const B = ring(a);
    if (v < 0.36) { const q = 1 - v / 0.36; if (stroh) { r = B + krempe * q * (1 + 0.05 * Math.sin(a * 2 + 0.6)); y = band - 0.022 * q * q + 0.016 * Math.sin(a * 2 + 1) * q - 0.012 * nk * q; } else { r = B + 0.004 + 0.013 * gl(q, 0.35, 0.65); y = band + 0.030 * (1 - Math.abs(q - 0.5) * 2) - 0.018 * nk; } } // Krempe oder Umschlag
    else { const q = (v - 0.36) / 0.64, th = q * PI / 2; r = B * (stroh ? Math.pow(Math.max(0, 1 - Math.pow(q, 2.9)), 0.55) : Math.pow(Math.max(0, 1 - Math.pow(q, 2.4)), 0.6)); y = band + (stroh ? 0 : 0.012 - 0.018 * nk * (1 - q)) + (hoch - band) * Math.sin(th) + (stroh ? 0 : 0.012 * Math.sin(a + 1) * q * (1 - q)); }
    return { p: [Math.sin(a) * r, y, zk + Math.cos(a) * r], uv: [u * 0.7 * UV, v * 0.3 * UV], w: kopf, z: stroh ? 9 : 11 }; }, true, 3, 3);
}
/** Teil bei Bedarf bauen und bei den geladenen ablegen */
export function teil(FIG, k) {
  if (FIG.teile[k]) return FIG.teile[k]; const form = k[0], art = k.slice(2);
  return (FIG.teile[k] = SCHNITT[art] ? rock(FIG, form, SCHNITT[art]) : art === 'schuerze' ? schuerze(FIG, form, 8, form === 'f' ? false : true) : art === 'lederschurz' ? schuerze(FIG, form, 12, true) : hut(FIG, form, art));
}
/** Hosenbeine unter dem Stoff schmaler machen: Punkte [v0, v0+n) des Gesamtnetzes zur Beinachse ziehen, damit nichts durchsticht */
export function beineSchmal(P, v0, n, saum) { for (let i = v0 * 3; i < (v0 + n) * 3; i += 3) { const y = P[i + 1], w = 0.30 * gl(y, saum + 0.02, saum + 0.14) * (1 - gl(y, 0.93, 1.0)); if (w <= 0) continue; const x = Math.sign(P[i]) * 0.095; P[i] = x + (P[i] - x) * (1 - w); P[i + 2] = -0.04 + (P[i + 2] + 0.04) * (1 - w); } }
/** Koerperdreiecke, die ganz unter dem Stoff liegen, weglassen: spart Flaeche und nichts sticht beim Schritt durch */
export const ohneBeine = (t, I, saum) => { const o = [], in_ = (v) => { const y = t.pos[v * 3 + 1]; return y < 0.96 && y > saum + 0.09; }; for (let i = 0; i < I.length; i += 3) if (!(in_(I[i]) && in_(I[i + 1]) && in_(I[i + 2]))) o.push(I[i], I[i + 1], I[i + 2]); return I.constructor.from(o); };

/** Vertexshader: Stoff im Ruheraum des Beckens. uBein = Huefte, Knie, Knoechel links und rechts; uHang = Lot und Nachschwingen (waagrechter Versatz je Meter Tiefe) */
export const STOFF = `
uniform vec3 uBein[6]; uniform vec2 uHang;
float druckE(vec2 p, vec2 o, vec2 q, float r) { vec2 d = q-p; float quer = abs(d.x*o.y-d.y*o.x); return max(0.0,dot(d,o)+sqrt(max(0.0,r*r-quer*quer*0.55)))*(1.0-smoothstep(r*0.75,r*2.3,quer)); }
/* Bein als Kapselkette; unter dem Knie faellt der Stoff mindestens so weit aussen wie am Knie, nach unten nachlassend */
float druck(vec3 p, vec2 o, vec3 a, vec3 b, vec3 c, float dick) { if (p.y > b.y) { float t = clamp((p.y-b.y)/max(a.y-b.y,0.02),0.0,1.0); return druckE(p.xz,o,mix(b,a,t).xz,mix(0.104,mix(0.150,0.104,clamp((a.y-b.y)/0.40,0.0,1.0)),t)+dick); }
 float t = clamp((b.y-p.y)/max(b.y-c.y,0.02),0.0,1.0); return max(druckE(p.xz,o,mix(b,c,t).xz,mix(0.112,0.104,t)+dick), druckE(p.xz,o,b.xz,0.112+dick)-(b.y-p.y)*0.60); }
vec3 stoffF(vec3 p, float dick) { float beugt = 1.0-clamp((min(uBein[0].y-uBein[1].y,uBein[3].y-uBein[4].y)-0.05)/0.33,0.0,1.0), t = 1.0-smoothstep(mix(0.78,0.90,beugt),mix(0.965,0.985,beugt),p.y); /* gebeugte Huefte: der Stoff muss schon am Bund ueber den Schenkel */ if (t <= 0.0) return p; vec2 o = normalize(p.xz-vec2(0.0,-0.02)); vec3 q = p; q.xz += uHang*(0.97-p.y)*(0.4+0.6*(0.97-p.y));
 float grenz = mix(0.21,0.75,smoothstep(-0.55,0.25,o.y)); /* nach hinten gibt der Stoff kaum nach, der angehobene Fuss bleibt darunter verborgen */
 float s = max(druck(q,o,uBein[0],uBein[1],uBein[2],dick), druck(q,o,uBein[3],uBein[4],uBein[5],dick)); s = min(s,grenz); q.y += min(s*0.45,(0.97-q.y)*0.45); /* ueber das Bein gelegter Stoff fehlt unten */
 s = max(s*0.9, min(grenz, max(druck(q,o,uBein[0],uBein[1],uBein[2],dick), druck(q,o,uBein[3],uBein[4],uBein[5],dick)))); q.xz += o*s; q.y += (dick-0.012)*min(1.0,s*6.0); return mix(p,q,t); }
`;
