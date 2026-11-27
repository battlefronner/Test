# CLAUDE – VERBINDLICHER BAUSTART-AUFTRAG

Du arbeitest am Spiel **Stadt der Verlorenen: Asche und Blut**. Die Nutzerfestlegungen zu Handlung, Welt, 19 Fraktionen, Bestiarium und Gameplay sind verbindlich.

## Beachte unbedingt die Quellenhierarchie
1. Neueste ausdrückliche Entscheidung: **Präfekt der Eisenwacht ist Oberhaupt der Eisernen Garde** (Gardist Stufe 7, Kommandant Stufe 8, Präfekt 8,8–9).
2. Verbindliche Abschlussentscheidungen v16.2–16.6 und alle explizit bestätigten Planungsfragen 3–10 sowie Bestiarium-Auswahlen.
3. Original-Bestiarium/ältere Schildflinte. Der Eintrag „Goldritter / Hofgardist (optional)“ bleibt optional.
4. Assistenzentwürfe/-beispiele sind **keine Lore**. Die Spalten `produktions_klassifikation_UNVERBINDLICH` und `umsetzungshinweis_UNVERBINDLICH` sind **nur Vorschläge zur technischen Vereinfachung**.

## Beginne nicht mit dem ganzen AAA-Spiel
**Ziel:** ein in UE5 tatsächlich baubarer, begrenzter Vertical Slice. Führe diesen Auftrag in nachvollziehbaren, kleinen PR-/Commit-Schritten aus. Wenn du nicht über ein UE5-Projekt und Build-/Editorzugriff verfügst, beginne mit einem sauber getesteten Datenmodell und Einheitenimport sowie Projektskelett und markiere den Buildstatus ehrlich.

## Erste Arbeitsaufträge, in Reihenfolge
1. Bestandsaufnahme: Verzeichnisse, vorhandene `.uproject`, UE-Version, IDE/Compiler, Assets, Build-Anleitungen. Nichts über Engine-Installation behaupten, ohne sie zu prüfen.
2. Importiere das Produktionsregister als **Datenquelle**, nicht als 279 zu erzeugende einzelne Unreal-Klassen. Erhalte sämtliche Originalfelder; gewählte Namen/Stufen unverändert.
3. Implementiere ein validierbares Entity-/Role-/Equipment-/Faction-Schema mit **stabilen IDs**, eindeutigen Statusfeldern und belastbaren Tests für optionale sowie nicht-numerische Stufen (z. B. soziale Machtwerte).
4. Implementiere nur die minimal notwendigen Spielersteuerungs-, Begegnungs- und Savegame-Grundlagen. Beide Perspektiven müssen langfristig vollwertig sein.
5. Simuliere wenigstens ein persistentes, spielerfernes Fraktionsereignis, das glaubwürdig über eine In-World-Nachricht ins Journal gelangt.
6. Integriere danach persönliche Auseinandersetzung, ein kleines taktisches Befehlsinterface und situationsabhängigen Wasted-Zustand.
7. Schreibe bei jedem Schritt ein ausführbares Test-/Buildprotokoll und liste echte Blocker auf.

## Verbotene Eigenmächtigkeit
- Keine weiteren Fraktionen, Figuren, Wesen, Flora/Fauna, Technologien oder Magieschulen als Canon hinzufügen.
- Keine Ablehnungen oder unentschiedenen Vorschläge als Canon verwenden.
- Keine neuen Rangstufen, automatisch andere Hauptquartiere, Geschichtsereignisse oder Dialoge als verbindliche Lore behaupten.
- Keine Einsatzvarianten als komplett neue Arten behandeln.
- Keine Level-Scaling-Regeln einführen.
- Keine allwissende Weltübersicht (nur wissensgebundenes Journal, daneben bekannte taktische Übersicht/Feldzugskarte).
- Keine Fertigmeldung ohne nachprüfbares Ausführen und Testen.

## Was du liefern sollst
Ein kleines, mit realem UE5 validiertes inkrementelles Projekt oder, bei fehlendem Editorzugriff, einen eindeutig als ungetestet markierten Codestand mit lokaler Buildanleitung; dazu Datenimport-Test, Beispiel-Entities, Persistenztest, Testresultate, bekannte Risiken und nächste minimalistische Arbeitsaufgaben.
