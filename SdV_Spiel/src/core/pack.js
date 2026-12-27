// Verlustfreie Textkompression (LZW, 15 Bit je Zeichen) fuer localStorage. Eingabe: beliebiger Text.
const MAX = 32000, OFF = 32;
const ascii = (t) => t.replace(/[\u007f-\uffff]/g, (c) => '\u0001' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const plain = (t) => t.replace(/\u0001([0-9a-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
export function pack(text) {
  const s = ascii(text), out = []; let dict = new Map(), next = 129, w = -1;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i); if (w < 0) { w = c; continue; }
    const k = w * 128 + c, v = dict.get(k);
    if (v !== undefined) { w = v; continue; }
    out.push(w + OFF); if (next < MAX) dict.set(k, next++); else { out.push(128 + OFF); dict = new Map(); next = 129; }
    w = c;
  }
  if (w >= 0) out.push(w + OFF);
  let r = ''; for (let i = 0; i < out.length; i += 8192) r += String.fromCharCode(...out.slice(i, i + 8192)); return r;
}
export function unpack(p) {
  const base = Array.from({ length: 129 }, (_, i) => (i < 128 ? String.fromCharCode(i) : '')), out = []; let dict = base.slice(), prev = null;
  for (let i = 0; i < p.length; i++) {
    const c = p.charCodeAt(i) - OFF; if (c === 128) { dict = base.slice(); prev = null; continue; }
    let e = dict[c]; if (e === undefined) { if (prev === null || c !== dict.length) throw new Error('Komprimierte Daten beschädigt'); e = prev + prev[0]; }
    out.push(e); if (prev !== null && dict.length < MAX) dict.push(prev + e[0]); prev = e;
  }
  return plain(out.join(''));
}
