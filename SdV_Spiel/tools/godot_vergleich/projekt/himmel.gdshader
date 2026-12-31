shader_type sky;
uniform sampler2D tA : source_color, filter_linear, repeat_enable; uniform sampler2D tB : source_color, filter_linear, repeat_enable;
uniform float mixB; uniform float hell; uniform float nacht; uniform float sonneK; uniform float dreh; uniform float dunst; uniform vec3 farbe; uniform vec3 horizont; uniform vec3 sonne; uniform float kraft = 1.0;
float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
void sky() {
  vec3 d = EYEDIR; float el = asin(clamp(d.y,-1.0,1.0))/1.5708; vec2 uv = vec2(fract(atan(d.z,d.x)/6.28318+0.5+dreh), 1.0-clamp(0.0588+el*0.9412,0.004,0.996));
  vec3 c = mix(textureLod(tA,uv,0.0).rgb, textureLod(tB,uv,0.0).rgb, mixB); c = pow(c,vec3(1.12))*1.12*farbe*hell;
  if (!AT_CUBEMAP_PASS) { vec3 q = floor(d*380.0); c += vec3(0.8,0.85,1.0)*step(0.9982,h(q))*nacht*smoothstep(0.05,0.35,d.y)*0.6; }
  float s = max(0.0,dot(d,normalize(sonne))); c += farbe*sonneK*((AT_CUBEMAP_PASS ? 0.0 : pow(s,3500.0)*9.0) + pow(s,60.0)*0.16 + pow(s,6.0)*0.10);
  c = mix(horizont*(1.0+farbe*sonneK*pow(s,8.0)*0.9), c, smoothstep(-0.02+0.10*dunst,0.24+0.66*dunst,d.y)); if (d.y < 0.0) c = mix(horizont, horizont*0.32, smoothstep(0.0,-0.25,d.y));
  COLOR = c*kraft;
}
