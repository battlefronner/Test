# UE5 – Architekturvorschlag (KEIN zusätzlicher Gameplay-/Lore-Canon)

## Produktionsprinzip
279 Registerpositionen ≠ 279 separate Character-Blueprints. Jede bestätigte Bezeichnung/Stufe bleibt referenzierbar. Der eigentliche Produktionsaufwand reduziert sich durch **gemeinsame Basistypen** und **Datenvarianten**.

1. **EntityDefinition:** stabiler ID-Schlüssel, Anzeigename, Canon-Quellen-ID, Fraktion/Neutralität, Stufentext (auch Intervall/„optional“), Archetyp-Referenz, zulässige Rollen, Ressourcen, Kampf- und Animationsparameter.
2. **ArchetypeDefinition:** Humanoid/Automat/Golem/Untoter/Zyklop/Tier/Pflanze etc. **lediglich eine vorläufige technische Einteilung vorhandener Wesen**, keine neuen Arten. Gemeinsame Animationen/Behavior-Bausteine wo passend.
3. **EquipmentPreset:** bekannte Waffen/Rüstungen, z. B. Blechmännchen-Kassetten, Landsknecht mit Flamberge, seltene königliche Schildflinte. Keine zusätzlichen Technologien.
4. **RoleDefinition:** Torwache, Eskorte, Feldscher, Quartiermeister, Nachtwache etc. Können sowohl Zivilisten als auch Kämpfer beeinflussen.
5. **CombatProfile:** Formation, Angriff/Abwehr, Nah-/Fernkampf, Unterstützung. „Protektor – Leibschutz“ und „Protektor – Schildlinie“ sind kanonische Einsatzzusammenhänge desselben Grundtyps, keine Pflicht zu verschiedenen 3D-Modellen.
6. **UniqueActor/NPCIdentity:** König, Graf, Präfekt, Schwarzer Hauptmann, Torwächter-Golem und andere bedeutende Figuren/Wesen behalten individuelle Identität, Beziehungen und eine persistente Ereignisgeschichte. Konkrete Namensdetails nicht ausdenken.
7. **WorldEvent, KnowledgeRecord, FactionState, UnitHistory, SaveVersion:** örtliche Ereignisse und entfernte Simulation führen zu konsistentem gespeicherten Zustand; ein Journal kennt nur dem Spielercharakter bekanntgewordene Fakten.

## Sinnvolle vorhandene UE5-Bausteine – zu prüfen, nicht zwingend
- Unreal C++ für persistente Daten, Zustandsmaschinen-/Simulationskern und getestete Schnittstellen.
- Blueprints für schnell iterierbare Präsentation und Interaktionen.
- **Data Assets / Data Tables** für Einheiten-Definitionen und Balancing; CSV als Vorstufe, nicht direkt ungeprüft importieren.
- **World Partition** für räumliches Levelstreaming. *Nicht* mit einer eigenständigen überregionalen Weltsimulation verwechseln.
- **StateTree** für lokale NPC-Entscheidungen; **MassEntity/MassGameplay** nur nach Benchmark für große Mengen geeigneter Entities.
- **Gameplay Ability System** als zu prüfende Basis für Fähigkeiten/Magie/Kampf-Effekte. Bestehende magische Regeln aus Canon berücksichtigen.
- SaveGame / serialisierte Zustandsdaten mit stabilen IDs und Versionsmigration, damit NPC-Karrieren, Gefangennahmen, Kämpfe, Siedlungsstatus und Bekanntheitsgrad nicht verloren gehen.

## Nicht aus dem Canon abzuleiten
- 279 komplett unterschiedliche Skelette/Modelle.
- Dass 19 Fraktionen gleichzeitig vollständig und hochauflösend sichtbar in derselben Szene simuliert werden müssen.
- Dass die gesamte Metropole und Insel schon für den ersten Test fertig gebaut sein müssten.
- Dass die Stufen 1–10 direkt einer Schadensformel oder einem Trefferpunktwert entsprechen.
- Dass die Maus-/Tastenbelegung, Zielplattform oder Netzwerk-/Mehrspielerunterstützung schon beschlossen wären.

## Nichtfunktionale Prioritäten
Fehlerfreie Save/Load-Roundtrips, reproduzierbare Weltzustände, Datenvalidierung beim Import, klare Trennung von Simulationszustand und sichtbaren Actors, Profiling/Performance-Budgets erst nach Zielhardware-Bestimmung.

## Bereits bestätigtes Ziel
UE5, modular, **Vertical Slice zuerst**, zwei vollwertige Charakterperspektiven, persönliches RPG als Schwerpunkt, hybride taktische Übersicht/Strategiekarte, 19 vorhandene Fraktionen mit mehrstufiger autonomer Weltsimulation, immersives Wissensjournal.
