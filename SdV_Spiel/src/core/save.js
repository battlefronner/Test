// Spielstaende v17 (11_UE5_ARCHITEKTUR "Save schema"): Header schemaVersion 17, Pruefsumme,
// atomares Schreiben (temp -> pruefen -> umbenennen), Sicherung des alten Slots, Wiederherstellung bei Defekt.
import { checksum } from './rng.js';
import { pack, unpack } from './pack.js';
import { SCHEMA_VERSION, CONTENT_VERSION } from './world.js';

export const MANUAL_SLOTS = 10, AUTO_SLOTS = 3;

export function serialize(W, settings = {}) {
  const payload = JSON.stringify(W);
  return JSON.stringify({ header: { schemaVersion: SCHEMA_VERSION, contentVersion: CONTENT_VERSION, seed: W.seed, worldTime: W.time,
    player: W.player.name, checksum: checksum(payload), savedAt: Date.now() }, settings, payload });
}

export function deserialize(text) {
  const o = JSON.parse(text);
  if (!o.header || typeof o.payload !== 'string') throw new Error('Kein Spielstand');
  if (checksum(o.payload) !== o.header.checksum) throw new Error('Prüfsumme stimmt nicht (Datei beschädigt)');
  const W = migrate(JSON.parse(o.payload), o.header.schemaVersion);
  return { W, header: o.header, settings: o.settings || {} };
}

// Migration: Felder, die spaetere Inhaltsversionen ergaenzen, bekommen Standardwerte. Quellstufen werden nie veraendert.
export function migrate(W, fromSchema) {
  if (fromSchema !== SCHEMA_VERSION) throw new Error('Nicht unterstützte Schemaversion ' + fromSchema);
  W.flags.unlocks = W.flags.unlocks || {};
  W.flags.applied = W.flags.applied || {};
  W.contracts = W.contracts || [];
  W.properties = W.properties || {};
  W.crimes = W.crimes || [];
  W.recoverable = W.recoverable || [];
  W.units = W.units || {};
  if (W.properties) for (const p of Object.values(W.properties)) if (p.stock && p.stock.tools) { p.stock.parts = (p.stock.parts || 0) + p.stock.tools; delete p.stock.tools; } // 'tools' war kein gueltiges Item
  W.eventState = W.eventState || {};
  W.content = CONTENT_VERSION;
  return W;
}

// storage: { get(k), set(k,v), remove(k), keys() } - z. B. localStorage oder Speicher im Test
// Ablageformat: 'LZ1' + Kopf-JSON + Zeilenumbruch + gepackter Text (aeltere ungepackte Staende bleiben lesbar)
export const encodeSlot = (text) => 'LZ1' + JSON.stringify(JSON.parse(text).header) + '\n' + pack(text);
export const decodeSlot = (t) => (t.startsWith('LZ1') ? unpack(t.slice(t.indexOf('\n') + 1)) : t);
export function writeSlot(storage, slot, W, settings) {
  const text = encodeSlot(serialize(W, settings));
  const key = 'sdv17:' + slot, tmp = key + ':tmp';
  try { storage.set(tmp, text); } catch (e) { // Speicher voll: zuerst alte Sicherungskopien der Autospeicher freigeben
    for (let i = 1; i <= AUTO_SLOTS; i++) storage.remove('sdv17:auto' + i + ':bak');
    storage.set(tmp, text);
  }
  const back = storage.get(tmp);
  deserialize(decodeSlot(back)); // Pruefsumme bestaetigen
  const old = storage.get(key);
  if (old) storage.set(key + ':bak', old);
  storage.set(key, back);
  storage.remove(tmp);
  return { ok: true, bytes: text.length };
}

export function readSlot(storage, slot) {
  const key = 'sdv17:' + slot;
  const text = storage.get(key);
  if (!text) return { ok: false, why: 'leer' };
  try { return Object.assign({ ok: true, recovered: false }, deserialize(decodeSlot(text))); }
  catch (e) {
    const bak = storage.get(key + ':bak');
    if (bak) { try { return Object.assign({ ok: true, recovered: true, warning: 'Spielstand beschädigt, vorherige Sicherung geladen: ' + e.message }, deserialize(decodeSlot(bak))); } catch (e2) { /* weiter */ } }
    return { ok: false, why: e.message };
  }
}

export function autosaveSlot(storage) {
  const n = Number(storage.get('sdv17:autoIndex') || 0);
  storage.set('sdv17:autoIndex', String((n + 1) % AUTO_SLOTS));
  return 'auto' + (n + 1);
}

export function listSlots(storage) {
  const out = [];
  for (const s of [...Array.from({ length: MANUAL_SLOTS }, (_, i) => 'slot' + (i + 1)), 'quick', ...Array.from({ length: AUTO_SLOTS }, (_, i) => 'auto' + (i + 1))]) {
    const t = storage.get('sdv17:' + s);
    if (!t) { out.push({ slot: s, empty: true }); continue; }
    try { const h = t.startsWith('LZ1') ? JSON.parse(t.slice(3, t.indexOf('\n'))) : JSON.parse(t).header; out.push({ slot: s, header: h }); } catch (e) { out.push({ slot: s, broken: true }); }
  }
  return out;
}

export function memoryStorage() {
  const m = new Map();
  return { get: (k) => (m.has(k) ? m.get(k) : null), set: (k, v) => m.set(k, v), remove: (k) => m.delete(k), keys: () => [...m.keys()], _m: m };
}
