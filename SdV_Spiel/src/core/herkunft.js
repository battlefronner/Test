// Vorgeschichte des Reisenden in Etappen (D-192). Ausdruecklicher Wunsch des Auftraggebers; ersetzt "keine Klassenwahl" und Startgeld 0 aus 03.
// Alle Werte sind technischer Vorschlag: nur vorhandene Fertigkeiten, Gegenstaende, Zauber und Fraktionen; keine neuen Figuren.
// Regeln: Fertigkeitspunkte je Etappe gleich (PUNKTE), keine Fertigkeit ueber 25, Leben/Ausdauer/Mana je Wahl in Summe 0, Ruf insgesamt hoechstens ±14 (Aufnahme ab 15).
export const PUNKTE = { eltern: 8, kindheit: 8, jugend: 10, leben: 14 };
const o = (id, name, text, rest) => ({ id, name, text, skills: {}, werte: {}, habe: {}, ruf: {}, ...rest });
export const ETAPPEN = [
  { id: 'eltern', name: 'Elternhaus', frage: 'In welches Haus wurdest du geboren?', wahl: [
    o('bauern', 'Bauern', 'Deine Eltern bestellten ein Feld, das ihnen nie gehörte. Du lerntest früh, dass Hunger pünktlicher ist als der Regen.', { skills: { polearm: 3, craft: 3, trade: 2 }, werte: { hp: 5, mana: -5 } }),
    o('schmiede', 'Handwerker', 'Dein Vater schlug Eisen, deine Mutter führte die Bücher. Im Haus roch es nach Kohle, und jeder Fehler hatte einen Preis.', { skills: { craft: 3, twohand: 3, trade: 2 }, werte: { hp: 5, mana: -5 } }),
    o('haendler', 'Händler', 'Bei euch wurde am Tisch gerechnet, nicht gebetet. Du konntest feilschen, bevor du schreiben konntest.', { skills: { trade: 3, crossbow: 3, command: 2 }, werte: { hp: -5, mana: 5 } }),
    o('soldaten', 'Soldaten', 'Dein Vater kam selten heim und irgendwann gar nicht mehr. Seine Kameraden brachten dir bei, wie man einen Schild hält.', { skills: { onehand: 3, shield: 3, command: 2 }, werte: { hp: 5, mana: -5 } }),
    o('jaeger', 'Jäger', 'Ihr lebtet am Waldrand, weit weg von den Mauern. Wer laut war, aß an dem Tag nichts.', { skills: { bow: 3, stealth: 3, craft: 2 }, werte: { stamina: 5, mana: -5 } }),
    o('schreiber', 'Schreiber', 'Deine Eltern kopierten Bücher, die sie nicht lesen sollten. Du hast mitgelesen.', { skills: { magic: 3, trade: 3, command: 2 }, werte: { hp: -5, stamina: -5, mana: 10 } }),
  ] },
  { id: 'kindheit', name: 'Kindheit', frage: 'Wofür warst du als Kind bekannt?', wahl: [
    o('kraft', 'Für deine Kraft', 'Du hast Säcke getragen, unter denen Erwachsene ächzten, und dich nie zweimal schubsen lassen.', { skills: { twohand: 3, polearm: 3, shield: 2 }, werte: { hp: 10, stamina: -5, mana: -5 } }),
    o('flink', 'Für deine flinken Finger', 'Äpfel, Münzen, einmal ein ganzer Schinken. Erwischt wurden immer die anderen.', { skills: { stealth: 3, onehand: 3, trade: 2 }, werte: { hp: -5, stamina: 5 } }),
    o('auge', 'Für dein scharfes Auge', 'Du hast den Reiter gesehen, wenn andere nur Staub sahen, und mit der Schleuder jeden Krug getroffen.', { skills: { bow: 3, crossbow: 3, firearm: 2 }, werte: { stamina: 5, mana: -5 } }),
    o('klug', 'Für deine Fragen', 'Warum brennt Kohle? Warum lügen Erwachsene? Irgendwann gab dir jemand ein Buch, damit du still bist.', { skills: { magic: 3, craft: 3, trade: 2 }, werte: { hp: -5, stamina: -5, mana: 10 } }),
    o('anfuehrer', 'Für dein Mundwerk', 'Die Bande aus deiner Straße hörte auf dich. Nicht, weil du der Stärkste warst.', { skills: { command: 3, trade: 3, onehand: 2 }, werte: { hp: 5, stamina: -5 } }),
    o('zaeh', 'Dafür, dass du überlebt hast', 'Das Fieber nahm in jenem Winter die halbe Gasse. Dich hat es nur mager gemacht.', { skills: { shield: 3, stealth: 3, polearm: 2 }, werte: { hp: 5, mana: -5 } }),
  ] },
  { id: 'jugend', name: 'Jugend', frage: 'Womit hast du dein erstes Brot verdient?', wahl: [
    o('knappe', 'Als Waffenknecht', 'Du hast fremde Klingen geschliffen, bis dir jemand eine eigene gab.', { skills: { onehand: 4, shield: 4, command: 2 }, werte: { hp: 5, mana: -5 }, waffe: 'club', schild: 'buckler' }),
    o('lehrling', 'In der Werkstatt', 'Blasebalg, Hammer, Hiebe. Nach drei Jahren durftest du die erste eigene Arbeit behalten.', { skills: { craft: 4, twohand: 4, trade: 2 }, werte: { hp: 5, stamina: -5 }, waffe: 'knife', habe: { iron: 1, coal: 1, leather: 1 } }),
    o('treiber', 'Als Treiber bei der Jagd', 'Du hast das Wild vor die Bögen anderer gescheucht. Abends hast du selbst geübt.', { skills: { bow: 4, polearm: 4, stealth: 2 }, werte: { stamina: 5, mana: -5 }, waffe: 'sling', habe: { stone: 6, meat: 2, leather: 1 } }),
    o('strasse', 'Auf der Straße', 'Niemand gab dir Arbeit, also hast du dir welche gesucht. Meist nachts, meist in fremden Taschen.', { skills: { stealth: 4, onehand: 4, trade: 2 }, werte: { hp: -5, stamina: 5 }, waffe: 'knife', geld: 25 }),
    o('kontor', 'Im Kontor', 'Zahlen, Siegel, Ausreden. Du weißt, was Dinge kosten und was Menschen dafür tun.', { skills: { trade: 4, crossbow: 4, command: 2 }, werte: { hp: -5, mana: 5 }, waffe: 'knife', geld: 30 }),
    o('siechen', 'Im Siechenhaus', 'Du hast Verbände gekocht und Tote getragen. Vom alten Heiler hast du mehr gelernt, als er zugab.', { skills: { magic: 4, craft: 4, polearm: 2 }, werte: { stamina: -5, mana: 5 }, waffe: 'staff', habe: { herbs: 2, bandage: 1 } }),
    o('pulver', 'Bei den Pulverfässern', 'Tragen, stopfen, Ohren zuhalten. Wer dort alt wird, hat Glück oder Verstand.', { skills: { firearm: 4, craft: 4, shield: 2 }, werte: { hp: 5, mana: -5 }, waffe: 'knife', habe: { shot: 5 } }),
  ] },
  { id: 'leben', name: 'Erwachsenenleben', frage: 'Was ist aus dir geworden?', wahl: [
    o('miliz', 'Milizsoldat', 'Du hast auf der Mauer gestanden, bis der Sold ausblieb. Schwert und Schild durftest du statt des Geldes behalten.', { skills: { onehand: 10, shield: 4 }, werte: { hp: 5, mana: -5 }, waffe: 'sword', schild: 'buckler', ruestung: 'gambeson', ruf: { 17: 6 }, farbe: 0x5a4a44 }),
    o('legionaer', 'Legionär', 'In der Grauen Legion lernt man gehorchen. Bis zu jenem Dorf hast du es gekonnt. Seitdem giltst du als Deserteur.', { skills: { polearm: 10, shield: 4 }, werte: { hp: 5, mana: -5 }, waffe: 'spear', schild: 'shield', ruestung: 'gambeson', ruf: { 4: -8, 18: 4 }, farbe: 0x4c5158 }),
    o('soeldner', 'Söldner', 'Du hast für jeden gekämpft, der zahlte. Der Zweihänder gehörte einem Mann, der nicht zahlen wollte.', { skills: { twohand: 10, command: 4 }, werte: { hp: 10, stamina: -5, mana: -5 }, waffe: 'greatsword', ruf: { 12: 6, 18: -4 }, farbe: 0x4a3226 }),
    o('wilderer', 'Wilderer', 'Das Wild gehörte dem König, der Hunger dir. Als sie deine Fallen fanden, warst du schon im Wald verschwunden.', { skills: { bow: 10, stealth: 4 }, werte: { hp: -5, stamina: 10, mana: -5 }, waffe: 'bow', ruestung: 'gambeson', habe: { arrow: 25 }, ruf: { 1: -6, 18: 4 }, farbe: 0x4a5236 }),
    o('dieb', 'Einbrecher', 'Du kennst die Dächer der Stadt besser als ihre Straßen. Das Rapier war das Schönste, was du je gestohlen hast.', { skills: { stealth: 10, onehand: 4 }, werte: { hp: -10, stamina: 10 }, waffe: 'rapier', geld: 30, ruf: { 13: 8, 17: -4 }, farbe: 0x3a3a40 }),
    o('fernhaendler', 'Fernhändler', 'Drei Wagen, vier Knechte, ein Überfall. Geblieben sind dir die Armbrust unter dem Kutschbock und ein Beutel Kupfer.', { skills: { trade: 10, crossbow: 4 }, werte: { hp: -5, mana: 5 }, waffe: 'crossbow', geld: 50, habe: { bolt: 12 }, ruf: { 11: 4 }, farbe: 0x5a3f52 }),
    o('schmied', 'Schmied', 'Du hattest eine eigene Werkstatt, bis sie brannte. Den Hammer hat das Feuer nicht genommen, die Kraft in den Armen auch nicht.', { skills: { craft: 10, twohand: 4 }, werte: { hp: 10, mana: -10 }, waffe: 'hammer', habe: { iron: 2, coal: 2 }, ruf: { 16: 6 }, farbe: 0x4a3a30 }),
    o('schuetze', 'Arkebusier', 'Laden, zielen, beten. Du hast auf den Wehrgängen des Königs gedient und die Büchse beim Abschied vergessen abzugeben.', { skills: { firearm: 10, command: 4 }, werte: { stamina: 5, mana: -5 }, waffe: 'arquebus', habe: { shot: 5 }, ruf: { 1: -4 }, farbe: 0x3e4658 }),
    o('novize', 'Novize des Ordens', 'Der Orden gab dir Brot, ein Bett und die Worte der Heilung. Dann hast du gefragt, was hinter der verschlossenen Tür liegt.', { skills: { magic: 10, polearm: 4 }, werte: { hp: -10, mana: 10 }, waffe: 'staff', ruestung: 'gambeson', zauber: ['heal'], habe: { herbs: 3, bandage: 2 }, ruf: { 2: -6, 15: 4 }, farbe: 0x6a6660 }),
    o('arkan', 'Gehilfe der Arkanisten', 'Du hast Gläser gespült und Kreise nachgezogen. Zwei Formeln hast du dir gemerkt, bevor man dich vor die Tür setzte.', { skills: { magic: 10, craft: 4 }, werte: { hp: -5, stamina: -5, mana: 10 }, waffe: 'staff', zauber: ['flame', 'ward'], geld: 20, ruf: { 7: 4 }, farbe: 0x3c3a5a }),
  ] },
  { id: 'aufbruch', name: 'Aufbruch', frage: 'Warum stehst du heute vor der Metropole?', wahl: [
    o('plage', 'Die Plage nahm dein Zuhause', 'Von deinem Dorf ist Rauch geblieben. Die Überlebenden gaben dir mit, was sie hatten.', { habe: { food: 4, water: 2, bandage: 2, herbs: 1 }, geld: 15, ruf: { 18: 5 } }),
    o('schulden', 'Du hast Schulden', 'Die Goldene Konklave hat dir Geld geliehen. Sie weiß, wo du bist. Du hoffst, sie weiß nicht, wo du morgen bist.', { habe: { food: 1 }, geld: 110, ruf: { 14: -10 } }),
    o('erbe', 'Ein Erbe', 'Ein Brief, ein Siegel, ein Beutel Silber. Von wem er stammt, stand nicht darin.', { habe: { food: 2 }, geld: 65 }),
    o('arbeit', 'Du suchst Arbeit', 'In der Stadt braucht man Hände, heißt es. Es heißt auch, warum die alten Hände fehlen.', { habe: { food: 3, water: 1 }, geld: 35, ruf: { 17: 3, 12: 3 } }),
    o('flucht', 'Du bist auf der Flucht', 'Jemand sucht dich. In der Menge findet man schlechter, und in der Unterstadt fragt keiner.', { habe: { food: 1, bandage: 3 }, geld: 20, ruf: { 13: 5, 1: -3 } }),
    o('ruhm', 'Du willst einen Namen', 'Lieder handeln nie von denen, die zu Hause blieben. Von denen, die nicht zurückkamen, allerdings oft.', { habe: { food: 2, meat: 2, bandage: 1 }, geld: 35 }),
  ] },
  { id: 'talent', name: 'Talent', frage: 'Was konntest du schon immer besser als andere?', wahl: [
    o('zaeh', 'Zähes Fleisch', 'Verbände und Mahlzeiten heilen dich um ein Viertel stärker.'),
    o('atem', 'Langer Atem', 'Deine Ausdauer kehrt um 15 % schneller zurück.'),
    o('leise', 'Leise Sohlen', 'Man entdeckt dich um ein Viertel langsamer.'),
    o('geist', 'Wacher Geist', 'Dein Mana kehrt um ein Viertel schneller zurück.'),
    o('feilscher', 'Feilscher', 'Händler schlagen bei dir 5 Prozentpunkte weniger auf.'),
    o('packesel', 'Breiter Rücken', 'Du trägst 10 kg mehr.'),
    o('gelehrig', 'Gelehrig', 'Du brauchst ein Fünftel weniger Praxis, um eine Fertigkeit zu steigern.'),
  ] },
];
const SCHUTZ = ['cloth', 'gambeson', 'light'], SCHILDE = ['none', 'buckler', 'shield'], leer = () => ({ wahlen: [], skills: {}, werte: { hp: 0, stamina: 0, mana: 0 }, habe: {}, ruf: {}, zauber: [], geld: 0, waffe: null, schild: null, ruestung: null, farbe: 0, talent: null });
export const wahlVon = (i, id) => (ETAPPEN[i] ? ETAPPEN[i].wahl.find((w) => w.id === id) : null) || null;
/** Prueft einen Weg: genau eine gueltige Wahl je Etappe */
export const wegGueltig = (weg) => Array.isArray(weg) && weg.length === ETAPPEN.length && weg.every((id, i) => !!wahlVon(i, id));

/** Summe der bisherigen Wahlen; dieselbe Rechnung fuer Anzeige und Spielstart */
export function ergebnis(weg) {
  const E = leer(), dazu = (a, b) => { for (const [k, n] of Object.entries(b)) a[k] = (a[k] || 0) + n; };
  weg.forEach((id, i) => {
    const w = wahlVon(i, id); if (!w) return; E.wahlen.push(w); dazu(E.skills, w.skills); dazu(E.werte, w.werte); dazu(E.habe, w.habe); dazu(E.ruf, w.ruf); E.geld += w.geld || 0;
    if (w.waffe) { E.habe[w.waffe] = 1; E.waffe = w.waffe; } /* die spaetere Waffe wird gefuehrt, die fruehere bleibt im Gepaeck */
    if (w.schild) { E.habe[w.schild] = 1; if (SCHILDE.indexOf(w.schild) > SCHILDE.indexOf(E.schild || 'none')) E.schild = w.schild; }
    if (w.ruestung) { E.habe[w.ruestung] = 1; if (SCHUTZ.indexOf(w.ruestung) > SCHUTZ.indexOf(E.ruestung || 'cloth')) E.ruestung = w.ruestung; }
    for (const z of w.zauber || []) if (!E.zauber.includes(z)) E.zauber.push(z);
    if (w.farbe) E.farbe = w.farbe; if (ETAPPEN[i].id === 'talent') E.talent = w.id;
  });
  return E;
}
export const farbeVon = (weg) => (wegGueltig(weg) ? ergebnis(weg).farbe : 0);

/** Name fuer die eigene Figur: ohne Steuer- und Auszeichnungszeichen, hoechstens 24 Zeichen; leer bleibt "Reisender" */
export const reinerName = (t) => String(t || '').replace(/[\u0000-\u001f<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Reisender';

/** Einmal nach createWorld anwenden. Ohne gueltigen Weg bleibt der Start nach 03, nur der Name wird gesetzt */
export function setzeHerkunft(D, W, weg, name) {
  const P = W.player, C = D.combat; P.name = reinerName(name); if (!wegGueltig(weg)) return null;
  const E = ergebnis(weg); P.herkunft = weg.slice(); P.talent = E.talent;
  for (const [k, n] of Object.entries(E.skills)) P.skills[k] = Math.min(25, P.skills[k] + n);
  P.hpMax = P.hp = Math.min(C.max_player_health, P.hpMax + E.werte.hp); P.staminaMax = P.stamina = Math.min(C.max_player_stamina, P.staminaMax + E.werte.stamina); P.manaMax = P.mana = Math.min(C.max_player_mana, P.manaMax + E.werte.mana);
  for (const [k, n] of Object.entries(E.habe)) P.inventory[k] = (P.inventory[k] || 0) + n;
  if (E.waffe) P.weapon = E.waffe; if (E.schild) P.shield = E.schild; if (E.ruestung) P.armor = E.ruestung;
  for (const z of E.zauber) if (!P.spells.includes(z)) P.spells.push(z);
  for (const [f, n] of Object.entries(E.ruf)) P.rep[f] = (P.rep[f] || 0) + n;
  P.cash += E.geld;
  return E;
}
/** Wirkung eines Talents: Faktor oder Zuschlag, sonst der neutrale Wert */
export const talent = (P, id, wert, sonst = 1) => (P && P.talent === id ? wert : sonst);
