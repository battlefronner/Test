// Fotografiert Zweigbueschel und ganze Baeume aus Scan-Modellen (Poly Haven, CC0) als Bilder mit Deckung.
// Aufruf: node laubkarten.cjs <http-Wurzel mit /lib und Modellordnern> <Zielordner> <Auftrag.json>; Auftrag: [{ datei, gltf, teile: [[mx,my,mz,r,winkel]...] | 'ganz', knoten?: Namensmuster (je Teil ein Bild), px, schwarz?: schwarzer Grund ist Luft, ohne?: Muster ausgeblendeter Materialien }]
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [U, Z, A] = process.argv.slice(2), auftrag = JSON.parse(fs.readFileSync(A)), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  p.on('console', (m) => console.log(m.text())); p.on('pageerror', (e) => console.log('FEHLER', e.message)); await p.goto(U + 'lib/LICENSE_three.txt');
  await p.addScriptTag({ url: U + 'lib/three.min.js' });
  for (const a of auftrag) {
    const bilder = await p.evaluate(async ([U, a]) => {
      const { GLTFLoader } = await import(U + 'lib/GLTFLoader.js'), g = await new Promise((ok, no) => new GLTFLoader().load(U + a.gltf, ok, undefined, no)), S = new THREE.Scene(); S.add(g.scene);
      g.scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g.scene), px = a.px || 1024, r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(px, px); r.setClearColor(0, 0); r.outputEncoding = THREE.sRGBEncoding;
      const u = { uM: { value: new THREE.Vector3() }, uR: { value: 1e9 }, uA: { value: new THREE.Vector3(0, 0, 1) }, uD: { value: 1 } };
      g.scene.traverse((o) => { if (!o.isMesh) return; if (a.ohne && new RegExp(a.ohne).test(o.material.name)) { o.visible = false; return; } const m = o.material, blatt = /leaves|twig/.test(m.name); o.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...u, t: { value: m.map }, uB: { value: blatt ? 1 : 0 }, uK: { value: a.schwarz ? 0.045 : -1 } },
        vertexShader: 'varying vec2 v; varying vec3 w, n; void main(){ v=uv; vec4 q=modelMatrix*vec4(position,1.0); w=q.xyz; n=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*q; }',
        fragmentShader: `uniform sampler2D t; uniform vec3 uM, uA; uniform float uR, uD, uB, uK; varying vec2 v; varying vec3 w, n;
          void main(){ vec4 c=texture2D(t,v); if(c.a<0.4||max(c.r,max(c.g,c.b))<uK) discard; vec3 d=w-uM; float l=length(d), rau=0.86+0.14*sin(w.x*9.0+sin(w.y*7.0)*2.0)*sin(w.z*8.0+1.0); if(l>uR*rau) discard;
            float tief=dot(d,uA)/uD, oben=0.5+0.5*normalize(n).y*(uB>0.5?0.5:1.0); c.rgb*=mix(0.34,1.12,smoothstep(-0.9,0.8,tief))*mix(0.78,1.12,oben); gl_FragColor=vec4(c.rgb,1.0); gl_FragColor=linearToOutputTexel(gl_FragColor); }` }); });
      if (a.knoten) { const re = new RegExp(a.knoten), aus = []; for (const o of g.scene.children) o.visible = false; for (const o of g.scene.children) { if (!re.test(o.name)) continue; o.visible = true; o.position.set(0, 0, 0); g.scene.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), m = b.getCenter(new THREE.Vector3()), h = Math.max(s.x, s.y, s.z) / 2 * 1.02, c = new THREE.OrthographicCamera(-h, h, h, -h, 0.01, 400); u.uM.value.copy(m); u.uD.value = h; const el = a.neig || 0; c.position.set(m.x, m.y + 200 * Math.sin(el), m.z + 200 * Math.cos(el)); c.lookAt(m); r.render(S, c); console.log(a.datei, aus.length, o.name, s.toArray().map((x) => x.toFixed(2)).join(' ')); aus.push(r.domElement.toDataURL('image/png')); o.visible = false; } return aus; }
      const s = box.getSize(new THREE.Vector3()), mi = box.getCenter(new THREE.Vector3()), aus = []; console.log(a.gltf, 'Groesse', s.toArray().map((x) => x.toFixed(2)).join(' '), 'unten', box.min.y.toFixed(2));
      const teile = a.teile === 'ganz' ? [0, 1].map((k) => [mi.x, mi.y, mi.z, 0, k * 1.5708]) : a.teile.map((t) => [mi.x + t[0] * s.x, box.min.y + t[1] * s.y, mi.z + t[2] * s.z, t[3], t[4]]);
      for (const [x, y, z, R, w] of teile) { const h = R ? R * 1.02 : Math.max(s.x, s.y, s.z) / 2 * 1.02, c = new THREE.OrthographicCamera(-h, h, h, -h, 0.01, 400); u.uM.value.set(x, y, z); u.uR.value = R || 1e9; u.uD.value = R || h * 0.7; u.uA.value.set(Math.sin(w), 0, Math.cos(w)); c.position.copy(u.uM.value).addScaledVector(u.uA.value, 200); c.lookAt(u.uM.value); c.updateMatrixWorld(); r.render(S, c); aus.push(r.domElement.toDataURL('image/png')); }
      r.dispose(); r.forceContextLoss(); return aus;
    }, [U, a]);
    bilder.forEach((d, i) => fs.writeFileSync(`${Z}/${a.datei}_${i}.png`, Buffer.from(d.split(',')[1], 'base64')));
  }
  await b.close();
})();
