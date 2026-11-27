// Deterministischer Zufall (mulberry32). Pro System/Region ein eigener, gespeicherter Strom.
export function hashString(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

export function nextFloat(stream) {
  stream.s = (stream.s + 0x6d2b79f5) >>> 0;
  let t = stream.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Liefert den Strom "name" aus world.rng (legt ihn bei Bedarf deterministisch an).
export function stream(world, name) {
  if (!world.rng[name]) world.rng[name] = { s: (hashString(name) ^ world.seed) >>> 0 };
  return world.rng[name];
}
export const rand = (world, name) => nextFloat(stream(world, name));
export const randInt = (world, name, lo, hi) => lo + Math.floor(rand(world, name) * (hi - lo + 1));

// Pruefsumme fuer Spielstaende (FNV-1a 32 Bit).
export const checksum = (text) => hashString(text).toString(16).padStart(8, '0');
