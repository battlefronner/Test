// Aussehen der eigenen Figur: nur Optik, keine Wirkung auf Werte. Steht als W.player.aussehen im Spielstand; alte Staende ohne Eintrag behalten die bisherige Gestalt.
export const HAUT = [0xffffff, 0xf2dccb, 0xe0c0a8, 0xc79a7c, 0xa87c60, 0x7c5640];
export const HAARFARBE = [0x1c1512, 0x2a1e16, 0x5c4028, 0x7a4a2a, 0x8a3e1c, 0xa8854e, 0x8a8078, 0xc8c4bc];
export const KLEIDUNG = [0, 0x5a5048, 0x4a3a2c, 0x4a5a3c, 0x5a2a26, 0x34424e, 0x6e5c40, 0x2a2826];
export const FRISUR = { m: [['scheitel', 'Scheitel'], ['kurz', 'Kurz'], ['', 'Kahl']], f: [['lang', 'Lang'], ['knoten', 'Knoten'], ['kurz', 'Kurz'], ['', 'Kahl']] };
/** Regler: Schluessel, Name, Stelle in kopf, kleinster und groesster Wert (Rohwert der Kopfform) */
export const REGLER = [['breit', 'Kopfbreite', 0, -1, 1], ['kiefer', 'Kiefer', 1, -1, 1], ['nase', 'Nase', 2, -1, 1], ['wangen', 'Wangen', 3, -1.4, 1], ['brauen', 'Brauen', 4, 0, 1], ['kinn', 'Kinn', 5, -1, 1], ['bauch', 'Körperbau', 6, -0.4, 1]];
export const NARBE = ['Keine', 'Wange', 'Auge'];
const ganz = (x, n, sonst) => (Number.isInteger(x) && x >= 0 && x < n ? x : sonst), zahl = (x, a, b, sonst) => (Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : sonst);
/** Gueltiges Aussehen aus beliebiger Eingabe (Spielstand, Menue) */
export function sauber(a) {
  a = a && typeof a === 'object' ? a : {}; const form = a.form === 'f' ? 'f' : 'm', k = Array.isArray(a.kopf) ? a.kopf : [], frisur = FRISUR[form].some(([x]) => x === a.frisur) ? a.frisur : FRISUR[form][0][0];
  return { form, haut: ganz(a.haut, HAUT.length, 1), haar: ganz(a.haar, HAARFARBE.length, 1), frisur, bart: form === 'm' && a.bart !== false, stoff: ganz(a.stoff, KLEIDUNG.length, 0), alter: zahl(a.alter, 0, 1, 0.3), kopf: [...REGLER.map(([, , i, u, o]) => zahl(k[i], u, o, 0)), ganz(k[7], NARBE.length, 0)] };
}
export function gewuerfelt(z = Math.random) {
  const form = z() < 0.5 ? 'f' : 'm', w = (n) => Math.floor(z() * n), a = { form, haut: w(HAUT.length), haar: w(HAARFARBE.length), frisur: FRISUR[form][w(FRISUR[form].length - 1)][0], bart: z() < 0.6, stoff: w(KLEIDUNG.length), alter: z() * 0.8, kopf: REGLER.map(([, , , u, o]) => u + z() * (o - u)) };
  a.kopf[6] *= 0.5; a.kopf.push(z() < 0.25 ? 1 + w(2) : 0); return sauber(a);
}
