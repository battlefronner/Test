# Stadt der Verlorenen – Browser-Slice

Spielbarer Prototyp des Vertical Slice im Browser (Three.js). **Getrennt** vom Unreal-Projekt in `../StadtDerVerlorenen/`:
eigener Ordner, eigenes Spielstand-Format, Spielstände nur im Browser (localStorage).

| Datei | Inhalt |
|---|---|
| `sdv-core.js` | JavaScript-Portierung des getesteten C++-Kerns (gleiche Regeln) |
| `game.js` | Darstellung, Steuerung, NPC-Verhalten, Anzeige |
| `index.html` | Seite mit Startbildschirm und HUD |
| `data/` | Kopie der Canon-Daten (unverändert) |
| `tests/core.test.js` | `node tests/core.test.js` – 48 Prüfungen, inkl. ID-Abgleich mit der C++-Sperrdatei |

**Status:** Kern-Tests bestehen; ein automatischer Browser-Spieltest (Chromium) durchläuft Start, Bewegung,
Perspektivwechsel, Gefangennahme, Ausbruch, Gefecht mit Befehl und Botennachricht ohne Konsolenfehler.
Grafik aus Grundformen mit einfachen Bewegungen, prozeduralen Geräuschen, Tageszeit und Regen (Platzhalter). Zahlenwerte sind Platzhalter, kein Canon.

**Steuerung:** WASD · Maus · Leertaste · Linksklick zuschlagen · V Perspektive · T taktische Übersicht · 1–4 Befehle ·
H Verband · E Ausbruch · J Journal · B Bestiarium · M Ton · K/L speichern/laden · Tab Hilfe.
Auf Tablet und Handy: Touch-Stick links, Tasten rechts, Wischen zum Umsehen.

Zusätzlich: Bestiarium mit allen 279 Registerpositionen (Suche, Filter), Einstellungen für Mausempfindlichkeit und Invertierung.
