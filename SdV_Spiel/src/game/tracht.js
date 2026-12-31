// Tracht der Anfuehrer: Umhang, Kragen und Stirnreif heben sie von gewoehnlichen Bewaffneten ab.
// Formen und Farben sind Umsetzungsentscheidungen (Decision Log D-147): keine Wappen, keine Canon-Aussage, keine Wirkung auf Kampfwerte.
import { FIG } from './figuren.js';
const THREE = window.THREE, G = {}, PI = Math.PI;
/** Rolle -> [Tuchfarbe, Kragen (Pelz), Reif]; Farben wirken linear, deshalb sehr dunkel */
const TRACHT = [
  [/^Der König$/, 0x1a0404, true, 'krone'], [/^Der Graf$/, 0x0a0c12, true, 'reif'], [/^Schwarzer Hauptmann$/, 0x040405, false], [/^Grauer Richter$/, 0x141518, false],
  [/^Präfekt der Eisenwacht$/, 0x05080f, true], [/^Kommandant der Garde$/, 0x070b14, false], [/^Archon-Lord$/, 0x0a1a22, false], [/^Hoher Abt/, 0x2a2620, false], [/^Miliz-Hauptmann$/, 0x14100a, false], [/^Meister-Nekromant$/, 0x050805, false],
];
/** Reisende tragen schlichte Umhaenge in wechselnden Farben, manche keinen */
const REISE = /^(Fahrender (Händler|Koch)|Wandernder|Freier (Bote|Feldscher)|Karawanen-Feldscher|Landstreicher|Straßenprediger|Konklaven-Kurier)/, REISEFARBE = [0x15100a, 0x0c100a, 0x0b0d11, 0x170b07, 0];
export const trachtFuer = (rolle) => TRACHT.find(([m]) => m.test(rolle || '')) || null;
/** Offener Halbmantel von den Schultern bis zur Wade, Falten nehmen nach unten zu. Koerperrahmen: x links, y hoch, z vorn */
function mantel() {
  if (G.m) return G.m; const S = 20, H = 14, P = [], U = [], I = [];
  for (let j = 0; j <= H; j++) for (let i = 0; i <= S; i++) {
    const v = j / H, a = (i / S - 0.5) * 2 * (1.62 - 0.42 * v), falte = 1 + Math.sin(a * 10.5) * 0.12 * Math.pow(v, 0.7), oben = Math.max(0, 1 - v * 7);
    const rx = (0.235 + 0.13 * v - 0.11 * oben) * falte, rz = (0.165 + 0.15 * v - 0.05 * oben) * falte;
    P.push(Math.sin(a) * rx, 1.515 - 1.2 * v - 0.05 * (1 - oben) * (1 - v), -0.02 - Math.cos(a) * rz); U.push(i / S, v);
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, -0.3), 1.3); return (G.m = g);
}
function tuch(farbe) {
  const m = new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.95, side: THREE.DoubleSide }), u = { uZeit: { value: 0 }, uLauf: { value: 0 }, uLot: { value: new THREE.Matrix4() }, uHang: { value: 0 }, uWeit: { value: 0 }, uMann: { value: 0 }, uArm: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, -9, 0)) } }; m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uZeit, uLauf, uHang, uWeit, uMann; uniform vec3 uArm[4]; vec3 armDruck(vec3 p, vec3 a, vec3 b) { vec3 ab = b-a, d = p-a-ab*clamp(dot(p-a,ab)/max(dot(ab,ab),1e-4),0.0,1.0), n = normalize(vec3(p.x*1.4,0.0,min(p.z,-0.02))); float dn = dot(d,n), dl = length(d-n*dn), r = 0.135; return dl < r ? n*clamp(sqrt(r*r-dl*dl)-dn,0.0,0.20) : vec3(0.0); } uniform mat4 uLot; varying vec2 vT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = uv; { float t = uv.y; float w = t*t*(0.35+uLauf); vec3 q = transformed-vec3(0.0,1.5,-0.1); transformed = mix(transformed, vec3(0.0,1.5,-0.1)+mat3(uLot)*q, uHang*smoothstep(0.0,0.3,t)); float ub = uWeit*smoothstep(0.12,0.75,t); transformed.z -= ub*0.15; transformed.x *= 1.0+ub*0.30; float ob = 1.0-smoothstep(0.12,0.55,t); transformed += vec3(transformed.x*(0.10+0.12*uMann), 0.022*uMann, -0.012-0.022*uMann)*ob; transformed.z -= t*t*uLauf*0.27 + w*0.05*sin(uZeit*(2.2+uLauf*5.0)-t*5.0+uv.x*4.0); transformed.y += t*t*uLauf*0.05; vec3 aL = armDruck(transformed,uArm[0],uArm[1]), aR = armDruck(transformed,uArm[2],uArm[3]); transformed += (dot(aL,aL) > dot(aR,aR) ? aL : aR)*smoothstep(0.0,0.07,t); transformed.x += w*0.03*sin(uZeit*1.7+t*4.0+uv.x*7.0); }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n { float g = 0.82+0.18*sin(vT.x*900.0)*sin(vT.y*1100.0)*(1.0-smoothstep(0.6,1.6,max(fwidth(vT.x)*900.0,fwidth(vT.y)*1100.0))); float saum = smoothstep(0.955,0.965,vT.y); float dreck = smoothstep(0.62,1.0,vT.y+0.07*sin(vT.x*31.0)); diffuseColor.rgb *= g*(gl_FrontFacing?1.0:0.45); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02,0.014,0.009), dreck*0.6); diffuseColor.rgb *= 1.0-saum*0.4; }');
  };
  m.customProgramCacheKey = () => 'umhang6'; return m;
}
const pelz = () => (G.p = G.p || new THREE.MeshStandardMaterial({ color: 0x0c0806, roughness: 1 })), gold = () => (G.g = G.g || new THREE.MeshStandardMaterial({ color: 0x7a5410, roughness: 0.34, metalness: 0.95 })), stahl = () => (G.s = G.s || new THREE.MeshStandardMaterial({ color: 0x6a6c70, roughness: 0.35, metalness: 0.9 }));
function kragen() {
  if (G.k) return G.k; const g = new THREE.TorusGeometry(0.145, 0.052, 12, 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.05 * Math.sin(x * 97 + z * 53) + 0.05 * Math.sin(y * 83 - z * 71); p.setXYZ(i, x * f * 1.18, y * f * 0.92, z * f); } g.rotateX(PI / 2 + 0.24); g.computeVertexNormals(); return (G.k = g);
}
function reif(art) {
  const k = 'r' + art; if (G[k]) return G[k]; const n = 64, zack = art === 'krone' ? 8 : 0, P = [], I = [];
  for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, z = zack ? Math.pow(Math.abs(Math.cos(a * zack / 2)), 3) : 0, h = zack ? 0.03 + 0.045 * z : 0.022; for (const [r, y] of [[0.0965, 0], [0.0985 + 0.006 * z, h], [0.0935 + 0.006 * z, h], [0.0915, 0]]) P.push(Math.sin(a) * r, y, Math.cos(a) * r * 1.19); }
  for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) { const a = i * 4 + q, b = i * 4 + (q + 1) % 4, c = a + 4, d = b + 4; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return (G[k] = g);
}
/** Haengt die Tracht an die Figur; Aufruf nach makeFigure */
export function kleide(h, rolle) {
  const saat = h.mat ? Math.floor(h.mat.userData.u.uSaat.value * 7) % 5 : 0, T = trachtFuer(rolle) || (REISE.test(rolle || '') && REISEFARBE[saat] ? [null, REISEFARBE[saat]] : null); if (!T || !h.body) return false; const [, farbe, pelzig, band] = T, R = FIG.rigs[h.form], S = h.body.skeleton;
  const an = (geo, mat, knochen) => { const i = R.names.indexOf(knochen), o = new THREE.Mesh(geo, mat); o.applyMatrix4(S.boneInverses[i]); o.castShadow = o.receiveShadow = true; S.bones[i].add(o); h.meshes.push(o); return o; };
  h.umhang = an(mantel(), tuch(farbe), 'spine_03'); h.umhang.frustumCulled = false; h.umhang.material.userData.u.uMann.value = h.form === 'm' ? 1 : 0; if (pelzig) { const k = new THREE.Group(), i = R.names.indexOf('spine_03'); k.applyMatrix4(S.boneInverses[i]); S.bones[i].add(k); const o = new THREE.Mesh(kragen(), pelz()); o.position.set(0, 1.535, -0.03); o.castShadow = true; k.add(o); h.meshes.push(o); }
  if (band) { const o = new THREE.Mesh(reif(band), band === 'krone' ? gold() : stahl()); o.position.set(0, 0.158, 0.006); o.rotation.x = -0.16; o.castShadow = true; h.bones.head.add(o); h.meshes.push(o); }
  return true;
}
const ARM = ['upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r'], mA = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
/** Umhang folgt dem Tempo (Vorlauf und Nachschwingen) und haengt auch bei gebeugtem Rumpf nach unten; liegt er mit der Figur am Boden, bleibt er am Ruecken */
export function wehe(h, v, dt, liegt) {
  const u = h.umhang.material.userData.u, z = Math.min(1, v / 6.5), a = h.wehV || 0; h.wehV = a + ((z - (h.weh || 0)) * 26 - a * 6) * Math.min(dt, 0.04); h.weh = Math.max(-0.05, Math.min(1.15, (h.weh || 0) + h.wehV * Math.min(dt, 0.04))); u.uLauf.value = h.weh; u.uZeit.value = h.uhrS || 0;
  if (!h.armB) h.armB = ARM.map((n) => h.body.skeleton.bones[FIG.rigs[h.form].names.indexOf(n)]); mA.copy(h.umhang.matrixWorld).invert(); for (let i = 0; i < 4; i++) u.uArm.value[i].setFromMatrixPosition(h.armB[i].matrixWorld).applyMatrix4(mA);
  h.umhang.matrixWorld.decompose(vA, qA, vB); h.group.matrixWorld.decompose(vA, qB, vB); qA.invert().multiply(qB); if (!liegt) { const w = 2 * Math.acos(Math.min(1, Math.abs(qA.w))); if (w > 0.5) qA.slerp(qC, 1 - 0.5 / w); } /* stark vorgebeugt liegt das Tuch auf dem Ruecken, statt durch den Leib zu haengen */ u.uLot.value.makeRotationFromQuaternion(qA); u.uWeit.value = h.lang ? 1 : h.kittel || h.rock ? 0.6 : 0; u.uHang.value += ((liegt ? 0 : 0.85) - u.uHang.value) * Math.min(1, dt * 6);
}
