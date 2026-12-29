// Aufteilung der grossen Hallen in Bereiche, abgeleitet aus dem Feld `layout` in data/world.json (Decision Log D-143).
// Eintrag: [Teil, a, t, Drehung, [Masse], Hoehe]; a quer zur Tuerachse, t Tiefe ab der Tuerwand, Drehung 0 = Vorderseite zur Tuer.
const PI = Math.PI, R = PI / 2;
const paar = (n, a, t, d = 0, m = []) => [[n, -a, t, d, m], [n, a, t, -d, m]];
const reihe = (n, a, ts, d = 0, m = []) => ts.map((t) => [n, a, t, d, m]);
export const BEREICHE = {
  // Grosse Tore, Esse, Erz- und Kohlelager
  'forge:schmiede': (B, T) => [['hochofen', 0, 19.6], ['gussrinne', 0, 15.4], ['barren', -2.6, 14.6], ['barren', 2.6, 14.6], ['kran', 5.2, 18.6], ['essefrei', -9, 20.5], ['amboss', -9, 17.6], ['essefrei', -9, 12.8], ['amboss', -9, 10], ['essefrei', 9, 12.8], ['amboss', 9, 10], ['trog', -4.9, 11.6], ['trog', 4.9, 11.6],
    ['schranke', -14.6, 8.4, 0, [6]], ['erz', -15.8, 2.2], ['kohle', -15.8, 5.9], ['erz', -11.6, 2.2], ['karren', -11, 6.2], ['lagerregal', 9.6, 3.6], ['lagerregal', 14.6, 3.6], ['lagerregal', 9.6, 6.3], ['lagerregal', 14.6, 6.3], ['barren', 6.4, 8.6], ...paar('luster', 5.5, 9), ...paar('luster', 12.5, 15)],
  // Werkstatt, Kassettenlager, Maschinenhof
  'machine:schmiede': (B, T) => [['raederwerk', 0, 12.6], ['kessel', -7.4, 18.8], ['kessel', 7.4, 18.8], ['wand', -11.6, 19, R, [8.6]], ...[16, 18.7, 21.4].flatMap((t) => [['lagerregal', -15.2, t], ['lagerregal', -19.6, t]]), ...[6.6, 10, 13.4].flatMap((t) => [['werkbank', 12, t], ['werkbank', 16.8, t]]), ['werkbank', -10, 7], ['werkbank', -10, 10.4], ['essefrei', -16.5, 8.6], ['amboss', -16.5, 5.8], ['kohle', -19.9, 11.6], ['barren', 14.4, 17.2], ['barren', 17.4, 17.2], ['karren', 12.6, 20.6, R], ...paar('luster', 6, 7), ...paar('luster', 14, 12)],
  // Kassenhalle, Tresor, Archive
  'conclave:rat': (B, T) => [['laeufer', 0, 5.6, 0, [3, 9]], ...paar('schalter', 3.6, 10.8, 0, [4.4]), ...paar('schalter', 8.1, 10.8, 0, [4.4]), ...paar('wand', 14, 10.8, 0, [7.2]), ['gitter', -15.65, 13.1, 0, [3.9]], ['gitter', -10.1, 13.1, 0, [4]], ['gitter', -8, 16.2, R, [6.3]], ['truhen', -16.2, 18.9], ['truhen', -13.4, 18.9], ['truhen', -10.6, 18.9], ['muenzen', -16.6, 15.4], ['muenzen', -14.8, 16.2], ['muenzen', -10, 16.6], ['kisten', -16, 14.2],
    ['regalinsel', 7.8, 14], ['regalinsel', 13.2, 14], ['regalinsel', 7.8, 17], ['regalinsel', 13.2, 17], ['schreibtisch', 16.6, 18.2], ['schreibtisch', -4.4, 14.6], ['kaminwand', 0, T - 0.72], ['kartentisch', 0, 15], ...paar('bankreihe', 6.6, 4.4, PI), ...paar('bankreihe', 11.6, 4.4, PI), ...paar('leuchter', 2.4, 7.4), ...paar('pult', 5.8, 7.4), ...paar('luster', 6, 7), ...paar('luster', 8, 15)],
  // Gerichtshalle, Kaserne, Zellen
  'court:rat': (B, T) => [['laeufer', 0, 7, 0, [2.2, 12]], ['podest', 0, T - 1.9, 0, [11, 3.7]], ['richtertisch', 0, T - 1.75, 0, [7]  , 0.48], ['wandtuch', 0, T - 0.08, 0, [9]], ...paar('schranke', 5, 13.4, 0, [7.4]), ['anklagestand', 0, 15.6], ...paar('schreibtisch', 5, 16.4), ...[4.8, 6.8, 8.8, 10.8].flatMap((t) => paar('bankreihe', 4.4, t, PI)), ...[6.8, 8.8, 10.8].flatMap((t) => paar('bankreihe', 9.2, t, PI)), ...paar('leuchter', 3, 18.6),
    ['gitter', 14.1, 15.2, 0, [5.1]], ['gitter', 14.1, 19.2, 0, [5.1]], ['gitter', 11.5, 16.5, R, [2.6]], ['gitter', 11.5, 21.95, R, [2.7]], ['pritsche', 15.3, 16], ['pritsche', 15.3, 20],
    ['wand', -14.9, 15.2, 0, [3.6]], ['wand', -11.5, 20.6, R, [5.4]], ['schlafplatz', -15.4, 16.7, R], ['schlafplatz', -15.4, 19.3, R], ['schlafplatz', -15.4, 21.9, R], ...paar('luster', 5, 8), ['luster', 0, 16.5]],
  // Kommandoraum, Wohntrakt, Audienz
  'graf:thron': (B, T) => [['laeufer', 0, 8, 0, [2.6, 14.5]], ['podest', 0, T - 1.8, 0, [7.4, 3.5]], ['thronsitz', 0, T - 1.1, 0, [], 0.48], ['wandtuch', 0, T - 0.08, 0, [7.4]], ...[4.2, 7.6, 11].flatMap((t) => paar('tafel', 5.6, t, R)), ...paar('leuchter', 2.4, 14.6),
    ['wand', 10.6, 15.6, R, [7.4]], ['wand', 16.85, 11.8, 0, [5.5]], ['kartentisch', 15.2, 15.2], ['regalwand', 15.2, T - 0.42], ['waffen', 19.1, 15, -R], ['wand', -10.6, 15.6, R, [7.4]], ['wand', -16.85, 11.8, 0, [5.5]], ['schlafplatz', -18.2, 18], ['schreibtisch', -14, 14.6], ['kaminwand', -14.4, T - 0.72], ...paar('luster', 5.6, 8), ...paar('luster', 15, 6)],
  'castle:thron': (B, T) => [['laeufer', 0, T * 0.42, 0, [2.6, T * 0.7]], ['podest', 0, T - 1.8, 0, [6.8, 3.5]], ['thronsitz', 0, T - 1.1, 0, [], 0.48], ['wandtuch', 0, T - 0.08, 0, [4.6, 3.8]], ...[4.4, 7.8].flatMap((t) => paar('tafel', 5.2, t, R)), ...paar('bankreihe', 2.6, T - 6, R), ...paar('leuchter', 4.4, T - 1.2), ...paar('luster', B * 0.24, T * 0.45)],
  // Karawanserei, Basar, Unterkunft
  'durnach:schank': (B, T) => [['stand', -17.4, 11.4], ['stand', -12.9, 11.4], ['stand', -17.4, 2, PI], ['stand', -12.9, 2, PI], ['kisten', -8.8, 12.6], ['saecke', -9, 1.2, PI], ['theke', 0, T - 1.3], ['feuerrund', 0, 6.8], ...paar('stammtisch', 4.4, 9.2), ...paar('stammtisch', 4.4, 4.4), ['wand', 9.6, 10, R, [6.6]], ['wand', 9.6, 2.4, R, [4.6]], ['schlafplatz', 11.4, T - 1.3], ['schlafplatz', 14.4, T - 1.3], ['schlafplatz', 17.4, T - 1.3], ['schlafplatz', 11.4, 1.3, PI], ['schlafplatz', 14.4, 1.3, PI], ['schlafplatz', 17.4, 1.3, PI], ...paar('luster', 7, 6.8), ['luster', -15, 6.8]],
  // Schankraum, Schlafsaal
  'merc_hq:schank': (B, T) => [['theke', -2, T - 1.3], ['feuerrund', 0, 9.4], ['stammtisch', -5, 6], ['stammtisch', 5, 6], ['stammtisch', -5, 12.4], ['stammtisch', 5, 12.4], ['tafel', -11.6, 5, R], ['tafel', -11.6, 9, R], ['tafel', -11.6, 13, R], ['wand', 9.6, 14.2, R, [10.2]], ['wand', 14, 8.4, 0, [5]], ['schlafplatz', 15.2, 10.2, -R], ['schlafplatz', 15.2, 12.8, -R], ['schlafplatz', 15.2, 15.4, -R], ['schlafplatz', 15.2, 18, -R], ['kaminwand', -14, T - 0.72], ...paar('luster', 6, 9.5)],
  // Halle mit Chor
  'order:kirche': (B, T) => [...[20, 22, 24, 26, 28].flatMap((t) => paar('bankreihe', 4.2, t, PI)), ...paar('schranke', 5.1, 31.6, 0, [7.4]), ...paar('bankreihe', 5.4, 35, R), ...paar('bankreihe', 5.4, 39.4, R), ['wandtuch', 0, T - 0.08, 0, [9, 6]], ...paar('leuchter', 2.2, 33), ...paar('leuchter', 2.2, 38), ...[8, 15, 22, 29].flatMap((t) => paar('sarkophag', 9.6, t, R)), ['laeufer', 0, 24, 0, [2, 30]], ['luster', 0, 9], ['luster', 0, 17], ['luster', 0, 25], ['luster', 0, 37]],
  // Oeffentliche Halle, Arena, Nebenraeume
  'aetherdom:kirche': (B, T) => [['arena', -11.6, 8.6], ['waffen', -11.6, 1.2, PI], ['wand', 7.6, 11, R, [8.6]], ['wand', 13.1, 6.6, 0, [6.8]], ['schreibtisch', 11.6, 10.6], ['regalwand', 11.8, T - 0.42], ['schlafplatz', 15.2, 11, -R], ['kartentisch', 12.4, 3.2], ['wandtuch', 0, T - 0.34, 0, [6]], ['luster', -11.6, 8.6], ['luster', 12, 10]],
  // Lehrsaal, Labor
  'arkaneum:bibliothek': (B, T) => [['pult', -7.6, 15.8], ['bankreihe', -7.6, 13.4, PI], ['bankreihe', -7.6, 11.6, PI], ['labortisch', 8, 15.4], ['labortisch', 8, 12.6], ['laeufer', 0, 6, 0, [2.4, 9]]],
  // Werkstatt, Ritualkammer
  'crypt:gruft': (B, T) => [['ritual', -6.2, 14.4], ['labortisch', 6.6, 14.8], ['labortisch', 6.6, 17.4]],
};
