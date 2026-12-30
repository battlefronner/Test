// Prozedurale Optik ohne Fremd-Assets (10_ART als Platzhalter): Texturen aus Canvas, Himmel, Regen, Fackeln, Blut.
// Alles generisch (Stein, Holz, Erde) - keine Logos, keine Marken, keine neuen Lore-Elemente.
const THREE = window.THREE;

function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  t.encoding = THREE.sRGBEncoding;
  return t;
}
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Grauwert-Texturen: Farbe kommt weiterhin aus dem Material (multipliziert)
export const TEX = {};
export function makeTextures() {
  seed = 7;
  TEX.stone = canvasTex(256, (g, s) => {
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, s, s);
    const rows = 8;
    for (let r = 0; r < rows; r++) {
      const y = r * s / rows, off = (r % 2) * s / 8;
      for (let x = -s / 8 + off; x < s; x += s / 4) {
        const v = 170 + Math.floor(rnd() * 60);
        g.fillStyle = `rgb(${v},${v},${v - 4})`; g.fillRect(x + 2, y + 2, s / 4 - 4, s / rows - 4);
      }
    }
    for (let i = 0; i < 2500; i++) { const v = Math.floor(rnd() * 255); g.fillStyle = `rgba(${v},${v},${v},0.08)`; g.fillRect(rnd() * s, rnd() * s, 2, 2); }
  });
  TEX.plaster = canvasTex(256, (g, s) => {
    g.fillStyle = '#d0ccc4'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 6000; i++) { const v = 150 + Math.floor(rnd() * 100); g.fillStyle = `rgba(${v},${v},${v},0.15)`; g.fillRect(rnd() * s, rnd() * s, 3, 3); }
    g.strokeStyle = 'rgba(60,50,40,0.35)'; g.lineWidth = 6; // Fachwerk-Balken
    g.strokeRect(0, 0, s, s);
  });
  TEX.wood = canvasTex(256, (g, s) => {
    g.fillStyle = '#b0a090'; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += s / 8) { const v = 140 + Math.floor(rnd() * 70); g.fillStyle = `rgb(${v},${v - 8},${v - 18})`; g.fillRect(x, 0, s / 8 - 2, s); }
    for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(40,30,20,0.15)'; g.fillRect(rnd() * s, rnd() * s, 1, 18); }
  });
  TEX.roof = canvasTex(256, (g, s) => {
    g.fillStyle = '#b8a8a0'; g.fillRect(0, 0, s, s);
    for (let r = 0; r < 12; r++) for (let x = 0; x < 16; x++) { const v = 130 + Math.floor(rnd() * 70); g.fillStyle = `rgb(${v},${v - 10},${v - 14})`; g.beginPath(); g.arc(x * s / 16 + (r % 2) * 8, r * s / 12, s / 30, 0, Math.PI); g.fill(); }
  });
  TEX.ground = canvasTex(512, (g, s) => {
    g.fillStyle = '#a8a8a8'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 30000; i++) { const v = 110 + Math.floor(rnd() * 140); g.fillStyle = `rgba(${v},${v},${v},0.25)`; const r = 1 + rnd() * 3; g.fillRect(rnd() * s, rnd() * s, r, r); }
    for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(60,60,50,0.12)'; g.beginPath(); g.arc(rnd() * s, rnd() * s, 6 + rnd() * 20, 0, 7); g.fill(); }
  });
  TEX.cobble = canvasTex(256, (g, s) => {
    g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) { const v = 150 + Math.floor(rnd() * 80); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 7 + rnd() * 6, 6 + rnd() * 5, rnd() * 3, 0, 7); g.fill(); }
  });
  TEX.cloth = canvasTex(64, (g, s) => {
    g.fillStyle = '#cccccc'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, y, s, 1); }
    for (let i = 0; i < 200; i++) { g.fillStyle = 'rgba(70,40,30,0.08)'; g.fillRect(rnd() * s, rnd() * s, 3, 2); } // Schmutz
  });
  return TEX;
}

// Weltbezogene UVs fuer Quader: 1 Wiederholung je 'unit' Meter, damit grosse Mauern nicht verschwimmen
export function worldUV(geo, w, h, d, unit = 3) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x -x +y -y +z -z
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / unit, uv.getY(i) * dims[f][1] / unit); }
  uv.needsUpdate = true;
}

// Materialwahl nach Farbe/Verwendung (Heuristik: dunkle Brauntoene = Holz, Rot-Braun = Dach, Rest = Stein/Putz)
export function texFor(color, role) {
  if (role === 'roof') return TEX.roof;
  if (role === 'field') return TEX.ground;
  const r = (color >> 16) & 255, gg = (color >> 8) & 255, b = color & 255;
  if (r > gg + 18 && gg > b && r < 140) return TEX.wood;
  if (r >= 118 && gg >= 108 && b >= 92) return TEX.plaster;
  return TEX.stone;
}

// Himmel: Verlauf + Sterne, folgt der Kamera
export function makeSky(scene) {
  const geo = new THREE.SphereGeometry(2500, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3a4a60) }, bottom: { value: new THREE.Color(0x8a7a6a) }, night: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform float night; uniform vec3 sunDir; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      void main(){ float t = clamp(vP.y*1.4+0.2, 0.0, 1.0); vec3 c = mix(bottom, top, t);
        float s = max(0.0, dot(vP, normalize(sunDir))); c += vec3(1.0,0.75,0.45) * pow(s, 64.0) * (1.0-night) + vec3(0.9,0.5,0.3)*pow(s,6.0)*0.25*(1.0-night);
        vec3 q = floor(vP*400.0); float st = step(0.9975, h(q)) * night * smoothstep(0.0,0.3,vP.y); c += vec3(st);
        gl_FragColor = vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = -1; m.frustumCulled = false;
  scene.add(m);
  return m;
}

// Regen: schmale Streifen in einem mitwandernden Kasten, dazu Aufschlaege am Boden. Bewegung ganz im Shader; die Tropfen haengen an der Welt, nicht an der Kamera.
const WASSER = { zeit: { value: 0 }, auge: { value: new THREE.Vector3() }, licht: { value: new THREE.Color(0.5, 0.55, 0.62) }, staerke: { value: 0 } };
export function makeRain(scene) {
  const N = 7000, M = 260, q = new Float32Array(N * 12), e = new Float32Array(N * 8), I = new Uint16Array(N * 6);
  for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); for (let k = 0; k < 4; k++) { q.set([x, y, z], (i * 4 + k) * 3); e.set([k & 1 ? 1 : -1, k >> 1], (i * 4 + k) * 2); } const b = i * 4; I.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q, 3)); g.setAttribute('ecke', new THREE.BufferAttribute(e, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const m = new THREE.ShaderMaterial({ uniforms: WASSER, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec2 ecke; uniform float zeit, staerke; uniform vec3 auge; varying float vA; varying vec2 vE;
    void main(){ const vec3 K=vec3(26.0,18.0,26.0); vec3 fall=vec3(2.2,-19.0-4.0*fract(position.x*37.0),1.1), w=position*K+fall*zeit; w=mod(w-auge+K*0.5,K)-K*0.5+auge+vec3(0.0,3.0,0.0); vec3 r=normalize(fall), s=normalize(cross(r,w-auge)); float d=length(w-auge);
      w+=r*(ecke.y-0.5)*0.55+s*ecke.x*max(0.0022,d*0.0008); vE=ecke; vA=smoothstep(0.6,2.2,d)*(1.0-smoothstep(8.0,13.0,d))*staerke*step(position.z*0.999,staerke); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`,
  fragmentShader: `uniform vec3 licht; varying float vA; varying vec2 vE; void main(){ float a=vA*(1.0-vE.x*vE.x)*sin(vE.y*3.1416)*0.55; if(a<0.004) discard; gl_FragColor=vec4(licht,a); }` });
  const l = new THREE.Mesh(g, m); l.frustumCulled = false; l.visible = false; l.renderOrder = 6; scene.add(l);
  // Aufschlaege: flache Ringe, die in 0,35 s auseinanderlaufen
  const R = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); R.index = pl.index; R.setAttribute('position', pl.attributes.position); R.setAttribute('uv', pl.attributes.uv); const ort = new THREE.InstancedBufferAttribute(new Float32Array(M * 4), 4); ort.setUsage(THREE.DynamicDrawUsage); R.setAttribute('ort', ort); R.instanceCount = M;
  const r = new THREE.Mesh(R, new THREE.ShaderMaterial({ uniforms: WASSER, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: `attribute vec4 ort; uniform float zeit, staerke; varying vec2 vU; varying float vT; void main(){ vT=(zeit-ort.w)/0.35; vU=uv*2.0-1.0; vec3 p=position*(0.03+0.17*vT)*step(vT,1.0)*step(0.0,vT)+ort.xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `uniform vec3 licht; uniform float staerke; varying vec2 vU; varying float vT; void main(){ float d=length(vU), a=smoothstep(0.55,0.80,d)*(1.0-smoothstep(0.82,1.0,d))+(1.0-smoothstep(0.0,0.35,d))*(1.0-vT)*0.8; a*=(1.0-vT)*0.42*staerke; if(a<0.004) discard; gl_FragColor=vec4(licht,a); }` }));
  r.frustumCulled = false; r.visible = false; r.renderOrder = 5; scene.add(r); l.userData.ringe = r; l.userData.i = 0; return l;
}
/** on: null = unter Dach, sofort aus; hoehe(x, y) liefert die Bodenhoehe in Weltkoordinaten (Ost, Nord); licht: Farbe des Himmels am Horizont */
export function updateRain(rain, cam, dt, on, hoehe, licht) {
  const s = WASSER.staerke; if (on === null) s.value = 0; else s.value += ((on ? 1 : 0) - s.value) * Math.min(1, dt * 1.5); const r = rain.userData.ringe; rain.visible = r.visible = s.value > 0.02; if (!rain.visible) return;
  WASSER.zeit.value += dt; WASSER.auge.value.copy(cam.position); if (licht) WASSER.licht.value.copy(licht).multiplyScalar(2.6);
  if (!hoehe) return; const o = r.geometry.attributes.ort, M = o.count, n = Math.min(M, Math.ceil(dt * M / 0.35)), t = WASSER.zeit.value; for (let k = 0; k < n; k++) { const i = rain.userData.i = (rain.userData.i + 1) % M, a = Math.random() * 6.283, d = 1.2 + Math.sqrt(Math.random()) * 12, x = cam.position.x + Math.cos(a) * d, z = cam.position.z + Math.sin(a) * d; o.setXYZW(i, x, hoehe(x, -z) + 0.02, z, t - Math.random() * dt); } o.needsUpdate = true;
}

// Fackeln: Pool aus Punktlichtern, nachts an den naechsten Orten
export function makeTorches(scene, n = 6) {
  const pool = [];
  for (let i = 0; i < n; i++) {
    const light = new THREE.PointLight(0xff9a40, 0, 28, 1.6);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 6), new THREE.MeshBasicMaterial({ color: 0xffb050 }));
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), new THREE.MeshStandardMaterial({ color: 0x3a2a1a }));
    const g = new THREE.Group(); pole.position.y = 1.1; flame.position.y = 2.4; light.position.y = 2.5; g.add(pole, flame, light);
    g.visible = false; scene.add(g); pool.push({ g, light, flame });
  }
  return pool;
}

// Blutspritzer als flache Scheiben am Boden (begrenzte Anzahl)
export function makeBlood(scene, max = 60) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x4a0606, transparent: true, opacity: 0.75, depthWrite: false });
  const geo = new THREE.CircleGeometry(0.35, 10); geo.rotateX(-Math.PI / 2);
  const list = [];
  return {
    add(pos, size = 1) {
      const m = new THREE.Mesh(geo, mat); m.position.copy(pos); m.position.y += 0.03; m.scale.setScalar(size * (0.6 + Math.random() * 0.8)); m.rotation.y = Math.random() * 6;
      scene.add(m); list.push(m);
      if (list.length > max) scene.remove(list.shift());
    },
  };
}
