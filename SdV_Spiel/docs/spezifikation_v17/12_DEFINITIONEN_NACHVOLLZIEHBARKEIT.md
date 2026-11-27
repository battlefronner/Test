# Abgleich der offenen Punkte – Arbeitsdefaults statt neue Grundsatzfragen
Dieses Dokument ersetzt alte allgemeine Blocker-Listen dort, wo v17 eine konkrete Arbeitsdefinition enthält. Alles Folgende ist eine **Produktionsdefinition**, nicht eine Behauptung über alte historische Lore.

| Ehemalige Lücke | Jetzt maßgeblich |
|---|---|
| Exakte Welt-/HQ-Lage | world.json + world_map.svg + 01_WELTKARTE (40 Orte, Koordinaten, Wege, Gebäude, Zugang) |
| Figurenidentität | Bestehende Titel, faction leader role, runtime_profiles, keine ungesicherten persönlichen Namen |
| Fraktionsstruktur | factions.json, 02_FRAKTIONEN, Rang-/Beitritts-/Nachfolgeregeln |
| Story und Hauptquests | quests.json, dialogue_facts.json, 05_STORY; erste Quest vollständig; 11 Haupt-, 57 Fraktions-, 2 Endgame-Quests |
| Kampfregeln/Steuerung | combat_rules.json + items.json + 03_KAMPF; beide Kameras, Ausdauer, Parade, Block, Ausweichen |
| Magie | spells.json + 04_MAGIE; 9 Funktionszauber, Kosten/Timing/Effekte, Ritual/Endgame |
| Alle Bestiarium-Einträge | unit_runtime_profiles.json; 279 Quellpositionen mit Runtime-Daten und Parent/Asset-Prinzip |
| Wildnis | ecology.json + 09_WELTJOURNAL; ausschließlich belegte 9+10 zusätzliche Arten/Einträge |
| Gesellschaft/Quests/Journal | 05 + 09, Infofluss und generische Nebenquestregeln |
| Wirtschaft und Besitz | 07_WIRTSCHAFT, recipes, Ressourcen, Produktions-/Handelsformeln |
| Militär und Politik | 02 + 08, Einheitendaten, Orders, Moral, Belagerung, diplomatische Matrix |
| Fernsimulation | 06_NPC + simulation_rules, 19 Fraktionen, Seed/Initialzustände |
| Niederlage, Gefangenschaft, Tod | 08, eindeutige Wasted- und Wiederaufnahme-Regeln |
| Technik, Assets, Build, Tests | 10_ART + 11_UE5 + tests.json, milestone sequence |

## Bewusst nicht als „fertige Assets“ bezeichnet
Keine vollständige historische Originalkarte, keine wiedergefundenen kompletten Originaldialoge, keine vollständigen persönlichen Biografien, keine fertigen 3D-Modelle/Animationen/Tonspuren, keine kompilierte Engine-Implementierung, kein nachweislich laufender UE5-Build. Neues Detaildesign ist ausreichend als Arbeitsdefault, aber echte Levelproduktion, Content-Scripting, Code, Assetproduktion, Balancing, QA und Iterationen sind noch Arbeit. Claude darf konkrete nicht-lore-relevante Umsetzungsdetails (z.B. Animationsassets, technische Funktionsnamen, UI-Abstände, Pfade, Vertexzahlen) selbst sinnvoll festlegen und dokumentieren; nicht jede Variable ist eine Rückfrage. Er darf keine neue Hauptfraktion, neue Kreaturenart, neue Magieschule, moderne Waffentechnik oder nicht bestätigten handgeschriebenen Eigennamen einführen.

## Abnahmedokumentation
Jede Milestone-Abnahme protokolliert: Engine-Version, Commit, Test-ID, tatsächlich ausgeführter Befehl, Ergebnis, Artefaktpfad/Log, bekannte Mängel. DATA_VALIDATED ist nicht BUILD_VALIDATED. Die v17-Datenprüfung kann offline durchgeführt werden; UE-Tests bleiben bis zur tatsächlichen Ausführung NOT_RUN_IN_UE.
