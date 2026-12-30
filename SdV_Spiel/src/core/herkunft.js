// Vorgeschichte des Reisenden (D-192). Ausdruecklicher Wunsch des Auftraggebers, ersetzt "keine Klassenwahl" aus 03.
// Alle Werte sind technischer Vorschlag: nur vorhandene Fertigkeiten, Gegenstaende, Zauber und Fraktionen; keine neuen Figuren.
// Regeln: je +30 Fertigkeitspunkte, keine Fertigkeit ueber 20 (Lehrerschwelle 25), Leben/Ausdauer/Mana in Summe 0, Ruf hoechstens ±10 (Aufnahme ab 15), Geld bleibt 0.
export const HERKUNFT = [
  { id: 'reisender', name: 'Ohne Vorgeschichte', kurz: 'Der ursprüngliche Start: keine Vorteile, keine Lasten', text: 'Woher du kommst, geht niemanden etwas an. Du hast nichts gelernt, was hier zählt, und schuldest keinem etwas.', skills: {}, werte: {}, gegenstaende: {}, ruf: {} },
  { id: 'bauer', name: 'Hofkind', kurz: 'Zäh, ausdauernd, an schwere Arbeit gewöhnt', text: 'Auf dem Hof gab es Arbeit vor Sonnenaufgang und Suppe danach. Dann blieb die Ernte aus. Du hast den Speer genommen, der gegen Wölfe über der Tür hing, und bist gegangen.', skills: { polearm: 15, craft: 10, trade: 5 }, werte: { hp: 5, stamina: 10, mana: -15 }, waffe: 'spear', gegenstaende: { food: 3 }, ruf: { 18: 10 }, farbe: 0x6b5a3a },
  { id: 'miliz', name: 'Entlassener Milizsoldat', kurz: 'Schwertarm und Schild, bei der Miliz bekannt', text: 'Du hast auf der Mauer gestanden, bis der Sold ausblieb und man dich nach Hause schickte. Das Schwert behielten sie. Den alten Schild wollte keiner mehr.', skills: { onehand: 10, shield: 15, command: 5 }, werte: { hp: 10, stamina: 0, mana: -10 }, waffe: 'club', schild: 'buckler', gegenstaende: { bandage: 1 }, ruf: { 17: 10 }, farbe: 0x5a4a44 },
  { id: 'jaeger', name: 'Wilderer', kurz: 'Bogen und leiser Schritt, dem König ein Dorn', text: 'Das Wild gehörte dem König, der Hunger dir. Als sie deine Fallen fanden, warst du schon im Wald verschwunden. Nur der Bogen kam mit.', skills: { bow: 15, stealth: 10, onehand: 5 }, werte: { hp: -5, stamina: 15, mana: -10 }, waffe: 'bow', gegenstaende: { arrow: 15, meat: 2 }, ruf: { 1: -10, 18: 5 }, farbe: 0x4a5236 },
  { id: 'dieb', name: 'Taschendieb', kurz: 'Schnelle Finger, kennt die Unterstadt', text: 'Du bist in Gassen groß geworden, in die keine Wache geht. Ein Griff in die falsche Tasche, und du musstest fort. Jetzt bist du zurück, und manche erinnern sich.', skills: { stealth: 15, onehand: 10, trade: 5 }, werte: { hp: -10, stamina: 15, mana: -5 }, waffe: 'knife', gegenstaende: {}, ruf: { 13: 10, 17: -5 }, farbe: 0x3a3a40 },
  { id: 'schmied', name: 'Schmiedegeselle', kurz: 'Starke Arme, geschickte Hände', text: 'Sieben Jahre am Amboss, dann brannte die Werkstatt. Den Hammer hat das Feuer nicht genommen, die Kraft in den Armen auch nicht.', skills: { craft: 15, twohand: 10, onehand: 5 }, werte: { hp: 10, stamina: 5, mana: -15 }, waffe: 'club', gegenstaende: { iron: 2, coal: 2 }, ruf: { 16: 10 }, farbe: 0x4a3a30 },
  { id: 'haendler', name: 'Ruinierter Händler', kurz: 'Gute Preise, gute Worte, schlechter Name', text: 'Drei Wagen, vier Knechte, ein Überfall. Die Konklave wollte ihr Geld trotzdem. Geblieben sind dir die Armbrust unter dem Kutschbock und das Gespür für einen Handel.', skills: { trade: 15, crossbow: 10, command: 5 }, werte: { hp: -5, stamina: 0, mana: 5 }, waffe: 'crossbow', gegenstaende: { bolt: 10, cloth: 1 }, ruf: { 14: -10, 18: 5 }, farbe: 0x5a3f52 },
  { id: 'novize', name: 'Entlaufener Novize', kurz: 'Kennt die Heilung, vom Orden gesucht', text: 'Der Orden gab dir Brot, ein Bett und die ersten Worte der Heilung. Dann hast du gefragt, was hinter der verschlossenen Tür liegt. Seitdem läufst du.', skills: { magic: 10, polearm: 10, trade: 10 }, werte: { hp: -10, stamina: -10, mana: 20 }, waffe: 'staff', zauber: ['heal'], gegenstaende: { herbs: 2 }, ruf: { 2: -10, 15: 5 }, farbe: 0x6a6660 },
  { id: 'deserteur', name: 'Deserteur', kurz: 'Gedrillt und gerüstet, von der Legion verachtet', text: 'In der Grauen Legion lernt man gehorchen. Bis zu jenem Dorf hast du es gekonnt. Den Gambeson trägst du noch, das Abzeichen liegt im Fluss.', skills: { onehand: 10, polearm: 10, firearm: 10 }, werte: { hp: 5, stamina: 5, mana: -10 }, waffe: 'knife', ruestung: 'gambeson', gegenstaende: {}, ruf: { 4: -10, 18: 5 }, farbe: 0x4c5158 },
];
export const herkunftVon = (id) => HERKUNFT.find((h) => h.id === id) || HERKUNFT[0];

/** Name fuer die eigene Figur: ohne Steuer- und Auszeichnungszeichen, hoechstens 24 Zeichen; leer bleibt "Reisender" */
export const reinerName = (t) => String(t || '').replace(/[\u0000-\u001f<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Reisender';

/** Einmal nach createWorld anwenden */
export function setzeHerkunft(D, W, id, name) {
  const h = herkunftVon(id), P = W.player, C = D.combat, dazu = (k, n) => { P.inventory[k] = (P.inventory[k] || 0) + n; };
  P.name = reinerName(name); P.herkunft = h.id;
  for (const [k, n] of Object.entries(h.skills)) P.skills[k] += n;
  P.hpMax = P.hp = Math.min(C.max_player_health, P.hpMax + (h.werte.hp || 0)); P.staminaMax = P.stamina = Math.min(C.max_player_stamina, P.staminaMax + (h.werte.stamina || 0)); P.manaMax = P.mana = Math.min(C.max_player_mana, P.manaMax + (h.werte.mana || 0));
  for (const [k, n] of Object.entries(h.gegenstaende)) dazu(k, n);
  if (h.waffe) { dazu(h.waffe, 1); P.weapon = h.waffe; } if (h.schild) { dazu(h.schild, 1); P.shield = h.schild; } if (h.ruestung) { dazu(h.ruestung, 1); P.armor = h.ruestung; }
  for (const z of h.zauber || []) if (!P.spells.includes(z)) P.spells.push(z);
  for (const [f, n] of Object.entries(h.ruf)) P.rep[f] += n;
  return h;
}
