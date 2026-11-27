# Aufgaben für die lokale Unreal-Sitzung (Windows, UE 5.8.4)

Die Browser-Version (`../SdV_Browser/`) ist dem Unreal-Projekt inzwischen voraus. Diese Liste beschreibt,
was im Unreal-Teil nachzuziehen ist. Alle Punkte sind **technische Umsetzung**, kein neuer Canon.
Vorlage ist jeweils die genannte Stelle in `SdV_Browser/game.js` (dort getestet).

Regeln bleiben: keine neuen Fraktionen, Figuren, Kreaturen, Technologien oder Magieschulen; Stufen unverändert;
Platzhalterwerte als solche kennzeichnen; nichts als funktionierend melden, was nicht gebaut und gestartet wurde.

## 0. Zuerst
- [ ] Projekt bauen (`Werkzeuge/SdV_Bauen_und_Starten.bat`) und den Stand nach dem Fix für die Niederlagen-Endlosschleife testen.
- [ ] Nach einer Spielrunde `Unreal/Saved/SdVLogs/` auswerten.
- [ ] Kern-Tests ausführen (CMake, `Tests/sdv_tests.cpp`), erwartet: 612 Prüfungen, 0 fehlgeschlagen.

## 1. Figuren statt Zylindern (`makeHumanoid`, `animateHumanoid`)
- [ ] Menschenfigur aus Engine-Grundformen: Rumpf, Kopf, Arme und Beine an Gelenkpunkten.
- [ ] Ausrüstung **nur laut Registerbeschreibung**: Stadtwache Speer + Schild, Milizsoldat improvisierte Waffe (Knüppel),
      Zombie gebückt mit vorgestreckten Armen, langsam. Farben sind Platzhalter.
- [ ] Laufbewegung (Beine/Arme pendeln), Angriffsbewegung (rechter Arm), Kampfunfähig = liegend.
- [ ] Spielerfigur ebenso (Schwert als Platzhalter), im First Person ausgeblendet.

## 2. Tageszeit und Regen (`updateEnvironment`)
- [ ] Ein Tag = 360 Welt-Takte, Start bei 0.64 (später Nachmittag); Sonnenwinkel und Intensität, Himmel-/Nebelfarbe.
- [ ] Regen in deterministischen Abschnitten von 90 Takten: `(((floor(tick/90)+1) * 2654435761) >>> 0) % 3 == 0`.
- [ ] Nacht ×0,7 und Regen ×0,8 auf die Wahrnehmungsreichweite der NPCs (Platzhalter).
- [ ] HUD zeigt Tageszeit und Regen.

## 3. Rückmeldung
- [ ] Roter Bildrand bei eigenem Schaden, rotes Aufblinken getroffener NPCs.
- [ ] Einfache Geräusche (Treffer, Fall, Schaden, Gefechtsbeginn), Taste M = Ton aus.

## 4. Bestiarium im Spiel (Taste B)
- [ ] Liste aller 279 Registerpositionen mit Suche und Filter (Fraktion, Herkunft), Rohstufe und Originalbeschreibung,
      Markierung OBERHAUPT und optional. Spalten `*_UNVERBINDLICH` nicht anzeigen.

## 5. Einstellungen
- [ ] Mausempfindlichkeit und invertierte Maus, gespeichert in den Benutzereinstellungen.

## Bereits übereinstimmend (nicht erneut umsetzen)
Kernregeln, Savegame v4, Leine der NPC-Verfolgung, Schonfrist nach Niederlage, Sitzungsprotokoll,
Tastenbelegung (Tab/K/L), Sammelpunkt Umland neben dem Lagerfeuer.
