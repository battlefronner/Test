// Zwei Schattenkarten fuer die Sonne: fein um den Spieler, grob bis 70 m. Licht 1 traegt nur die feine Karte und leuchtet selbst nicht.
const THREE = window.THREE, C = THREE.ShaderChunk, NAH = 15; // halbe Breite in Metern
const A = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', i = C.lights_fragment_begin.indexOf(A), j = C.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
if (i > 0 && j > i) { const alt = C.lights_fragment_begin.slice(i, j); C.lights_fragment_begin = C.lights_fragment_begin.slice(0, i) + `#ifndef LUFT
#define LUFT 0.0
#endif
#if ( NUM_DIR_LIGHTS == 2 ) && defined( RE_Direct ) && defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS == 2 )
 { getDirectionalLightInfo( directionalLights[ 0 ], geometry, directLight );
  if ( directLight.visible && receiveShadow ) { vec3 q = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w; vec2 a = abs( q.xy - 0.5 ); float weit = q.z > 1.0 ? 1.0 : smoothstep( 0.41, 0.485, max( a.x, a.y ) ), s = 1.0;
   if ( weit < 1.0 ) s = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowBias - LUFT, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
   if ( weit > 0.0 ) s = mix( s, getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias - LUFT, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ), weit );
   directLight.color *= s; }
  RE_Direct( directLight, geometry, material, reflectedLight ); }
#else
` + alt + '\n#endif\n' + C.lights_fragment_begin.slice(j); }

export function nahschatten(scene) {
  const l = new THREE.DirectionalLight(0x000000, 1); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.00025; l.shadow.normalBias = NAH * 2 / 2048 * 2.4; Object.assign(l.shadow.camera, { left: -NAH, right: NAH, top: NAH, bottom: -NAH, near: 1, far: 300 }); scene.add(l); scene.add(l.target); return l;
}
/** Kartenmitte in ganze Bildpunkte einrasten, damit nichts flimmert. F: Hilfsvektoren x, y; dir: Richtung zur Sonne */
export function richte(l, mitte, dir, F, breite) {
  const zi = l.target.position, km = breite / l.shadow.mapSize.x, sx = Math.round(mitte.dot(F.x) / km) * km, sy = Math.round(mitte.dot(F.y) / km) * km, sz = mitte.dot(dir);
  zi.set(0, 0, 0).addScaledVector(F.x, sx).addScaledVector(F.y, sy).addScaledVector(dir, sz); l.position.copy(zi).addScaledVector(dir, 200);
}
export const NAHBREITE = NAH * 2;
