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

// Regen: Liniensegmente um die Kamera
export function makeRain(scene) {
  const N = 2500, pos = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60; pos.set([x, y, z, x + 0.05, y - 0.7, z], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9aa8b8, transparent: true, opacity: 0.35 }));
  l.frustumCulled = false; l.visible = false; scene.add(l);
  return l;
}
export function updateRain(rain, cam, dt, on) {
  rain.visible = on;
  if (!on) return;
  const p = rain.geometry.attributes.position;
  for (let i = 0; i < p.count; i += 2) {
    let y = p.getY(i) - 22 * dt;
    if (y < -2) y += 32;
    p.setY(i, y); p.setY(i + 1, y - 0.7);
  }
  p.needsUpdate = true;
  rain.position.set(cam.position.x, cam.position.y - 10, cam.position.z);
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
