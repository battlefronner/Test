# Spielbarer Vertical Slice – Umsetzungsvorschlag und Abnahmekriterien

**Nicht neuer Canon.** Dieser Teil ist ein technisch sinnvoller, begrenzter Testausschnitt der bereits bestätigten Systeme. Die genaue Auswahl von Straßen, Gebäuden, Fraktionen und NPCs im Slice kann Claude anhand vorhandener Canon-Orte als **Prototypvorschlag** treffen, ohne einen neuen Schauplatz zur Lore zu erklären.

## Enthaltener Spielumfang für den ersten integrierten Nachweis
- Kleine begehbare Stadtzone und angrenzendes Außengelände, zunächst mit Platzhaltergeometrie.
- Spieler kann flüssig zwischen First Person und Third Person wechseln; dieselbe Interaktion, Waffenführung und Fortschrittsdaten bleiben konsistent.
- Wenige vorhandene Archetypen aus dem bestätigten Bestand (etwa Stadtwache, Milizsoldat, Legionär, Blechmännchen als **Testauswahl**, keine automatische Lore-Versetzung).
- Ein reproduzierbarer persönlicher Konflikt und ein NPC-Rivale mit persistentem Gedächtnis; keine neuen benannten Figuren.
- Ein autonomer, ferner Ereignisprozess verändert einen bestehenden Fraktionszustand, obwohl der Spieler nicht vor Ort ist.
- Eine kleine militärische Konfrontation mit eigenem Kampf, optionaler taktischer Ansicht und wenigen Befehlen. Keine ganze 19-Fraktionen-Weltsimulation nötig.
- Eine harmlose soziale/economische Veränderung, die sich über Gerücht/Boten oder Beobachtung später ins Journal einträgt (nicht allwissend).
- Ein beispielhafter situativer Niederlagenpfad (verletzen/retten/gefänglich als technisch testbarer Zustand, keine automatische permanente Tötung des Spielercharakters).

## Prüfkriterien (ausführbar, nicht lediglich erzählerisch)
1. First/Third Person umschalten; Lebenspunkte/Inventar/Queststatus ändern sich dabei nicht.
2. NPC erhält eine stabile ID; eine Begegnung verändert Relationship/Memory; nach Gebietswechsel und neuem Laden sind beide Werte gleich.
3. Ein Ereignis in ungeladener Region wird simuliert und im Log mit Quelle/Zeit festgehalten; Weltstatus nach Laden bleibt korrekt.
4. Journal übernimmt ein fernes Ereignis erst, nachdem eine In-World-Informationsquelle es vermittelt.
5. Spieler kann in kleinem Gefecht taktische Übersicht öffnen, Auftrag erteilen und wieder persönlich kämpfen.
6. Niederlage wird ohne Game Over in einen gültigen Fortsetzungszustand überführt.
7. Akzeptierte Einheiten-IDs und ursprüngliche Stufen werden aus Datensätzen geladen; ein abgelehnter Vorschlag taucht nicht als registrierter Canon-Typ auf.
8. Der Präfekt ist in den Fraktionsdaten als **Oberhaupt der Eisernen Garde** erkennbar, mit Kampfstufe 8,8–9; keine zusätzliche Fraktion/Klasse entsteht.
9. Ein automatisierter Persistenztest prüft eventuelle Rang-/Gebietsänderungen nach Save/Load.
10. Keine Szene wird als vollständig oder AAA-fertig markiert, bevor Art/Animation/Audio/Performance tatsächlich implementiert und geprüft sind.

## Reihenfolge
**Phase 0**: Projekt kompiliert/öffnet, Datenmodell + importvalidierte Canon-IDs.
**Phase 1**: Steuerung beider Perspektiven, einfache Interaktion, minimaler Kampf.
**Phase 2**: Persistente NPCs, Erinnerung, Fraktionszustand.
**Phase 3**: Fernsimulation und Informations-Journal.
**Phase 4**: taktische Übersicht, kleiner Kampf, Niederlagenkonsequenz.
**Phase 5**: Integrationstests, Savegames, Performance-Messung, Dokumentation.
