# Decision Log – Browser-Umsetzung v17

Technische Detailentscheidungen, die die Spezifikation v17 offenlässt (CLAUDE.md: „nicht-lore-relevante Implementierungsentscheidungen selbst treffen und dokumentieren“). Keine dieser Entscheidungen ist Canon.

| ID | Entscheidung | Begründung |
|---|---|---|
| D-001 | Zielplattform **Browser** (Three.js, ES-Module) statt UE5 | ausdrückliche Nutzervorgabe „browser statt ue5“ (27.11.2026) |
| D-002 | Kern (Regeln, Welt, Quests, Simulation, Speichern) als reines JavaScript ohne Darstellung; Darstellung getrennt | Abnahmetests ohne Grafik ausführbar; entspricht „Pure far sim and unit tests independently of Actor/Renderer“ |
| D-003 | Welteinheit = 1 m (world.json-Koordinaten unverändert, +X Ost, +Y Nord) | world.json ist maßgeblich |
| D-004 | „An einem Ort“ = innerhalb eines Radius je Ortstyp (hq 85 m, gate 45 m, market 70 m, road 40 m, farm 70 m, village 90 m, castle 160 m, interior 14 m, entrance 18 m) | Greybox-Festlegung für enter_location / Questorte |
| D-010 | Quest-Wahlbedingungen und -wirkungen als explizite Handler je ChoiceID (`src/core/quests.js` CHOICES) | Spezifikation verbietet String-eval |
| D-011 | Q01 ist bei Spielstart aktiv (Schritt „Erreiche das Westtor“) | „Q01 bei Spawn automatisch als Offered aktivieren“; erster Schritt ist ein Ortsereignis |
| D-012 | Belohnungs-Ledger je Quest (`flags.applied`), Endgame-Quests je Abschluss/Invasion | „Belohnung genau einmal“, E01/E02 wiederholbar je InvasionID |
| D-020 | Siedlungen erzeugen Wasser = Bevölkerung/Tag (Brunnen/Flüsse) | Spezifikation nennt Wasser als Wirtschaftsgut, aber keine Quelle; ohne Quelle verdursten alle Orte nach dem Startpuffer |
| D-021 | Karawanen-Überfallrisiko je 10-Minuten-Takt = (100 − Wegsicherheit)/100 × 0,08, Verlust 50 % der Ladung | Spezifikation verlangt Verluste nach tatsächlichem Ereignis, nennt aber keine Rate |
| D-022 | Plage-Ausbreitung täglich in Orten mit Sicherheit < 45 vom Typ Ruinen/Sumpf/Krypta/Wald, je Region max. 8, Budget 220 | simulation_rules.world_events |
| D-030 | Spielstände im Browser-Speicher (localStorage), Schlüssel `sdv17:<slot>`, temp → prüfen → umbenennen, `.bak` | „Atomic temp file → checksum → rename, old slot backup“ |
| D-031 | Prüfsumme FNV-1a 32 Bit | ausreichend gegen Beschädigung, kein Sicherheitszweck |
