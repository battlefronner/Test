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

## Spielebene (Browser) – Stand Interaktionskern

| ID | Entscheidung | Begründung | Canon-Bezug |
|---|---|---|---|
| D-040 | Dialog-, Questobjekt- und Ortslogik als reiner Kern `src/core/interact.js`; Optionen werden aus `quests.json`/`dialogue_facts.json` generiert (Angebot, Abgabe, Wahl, Fakt, Kontakt, Übungskampf, Geleit, Dienste). | Alle 70 Aufträge headless prüfbar, keine handgeschriebenen Einzeldialoge pro Auftrag. | Nur vorhandene Rollen/Orte; Fakten nur bei aktivem zugehörigem Auftrag. |
| D-041 | Getötete feindliche/untote Gegner erhöhen die Sicherheit der nächsten Wegverbindung um 4 und des Ortes um 1. | Spec nennt Routenstabilisierung (Q08) ohne Formel; technischer Platzhalter. | Keine neue Mechanik-Lore. |
| D-042 | Wahloptionen eines Auftrags werden beim Questgeber oder bei der Rolle des folgenden Abgabeschritts angeboten. | Q01: Rückgabe/Bericht beim Hauptmann im HQ, wo auch die Abgabe erfolgt. | – |
| D-043 | Q01 „assist“: Option „Bergungstrupp anfordern“ beim Milizsoldaten/Hauptmann; Ankunft nach 1 Spielstunde, wirksam bei Anwesenheit am Westhof. | Bedingung `militia_recovery_arrived` braucht eine Auslöserquelle; Spec nennt Recovery-Trupp. | Bestehende Miliz-Rollen. |
| D-044 | Lieferaufträge: Questcontainer am Ursprung wird beim Aufnehmen zum Questgegenstand (ohne Gewicht), Abgabe automatisch beim Betreten des Zielorts. | `delivery_complete` + `required_fixtures` geben Ursprung/Ziel vor. | Virtuelle Missionsobjekte laut `quest_object_rule`. |
| D-045 | Geleit: Questgeber folgt dem Spieler; ab >30 m Abstand wird er nachgezogen (Abstraktion). Überleben = Entität lebt bei Ankunft. | Keine Wegfindung im Greybox-Stand. | Bestehende Rolle (`spawn_from_existing_role`). |
| D-046 | Training: Übungskampf mit dem Questgeber (nicht tödlich); gezählt werden geblockte/parierte Treffer des Trainers und eigene Treffer. Niederlage im Übungskampf = Outcome `recovered`. | 08: nonlethal arena/training → safe recovery. | – |
| D-047 | Unterstützungsverträge (Q07/Q10): Zusage bei Ruf ≥ 0 gegenüber der Fraktion; Laufzeit 30 Tage. | Spec fordert Verträge, nennt keine Annahmeregel. | Nur bestehende Fraktionen. |
| D-048 | Zauberlehre: 2 Lernpunkte + (40 + 4·Mindestmagie) Kupfer; Lehrerrollen aus `spells.json` (`order_teacher` → Lichtpriester usw.). Kampfunterricht +5 je Stufe, Kosten 1+⌊Wert/30⌋ LP und 10+2·Wert Kupfer. | Spec nennt Lehrer, aber keine Preise. | Keine neuen Magieschulen. |
| D-049 | Bedienung: Zauber wirken mit X, wählen mit Q; Schnellspeichern K, Schnellladen L (F-Tasten bleiben dem Browser). | Browser belegt F5/F11. | – |
| D-050 | Schnellreise nur zwischen bekannten Orten über `world.connections`; Dauer = Weglänge / 1,4 m/s × Wetterfaktor (simulation_rules.weather); je Wegstück Überfallrisiko (100 − Sicherheit)/100 × 0,25; Überfall beendet die Reise auf halber Strecke, bei aktiver Plage mit 2 Zombies aus dem bestehenden Profil. Teilzone „workshop“ = ≤ 15 m um den Ortsmittelpunkt. | 8×8-km-Insel ohne Reisesystem nicht spielbar; Spec nennt Reisekosten-Faktoren, aber keine Schnellreise-Formel. | Keine neue Kreatur, nur vorhandene Profile. |
| D-051 | Kaufbare Gebäude je Ortstyp: HQ (Wohnung, Werkstatt, Handel), Markt (Wohnung, Handel, Taverne), Dorf (Wohnung, Werkstatt, Taverne), Hof (Wohnung); Preise aus 07. Werkstatt fertigt mit Verwalter 1 Werkzeug/Tag; Taverne/Handel Ertrag × Ortssicherheit/100. Zugang verweigert bei Ruf < −20 bei der Kontrolle oder Sicherheit < 15 → Betrieb pausiert. | 07 nennt Preise/Regeln, keine Ertragszahlen. | Eigentum ≠ Kontrolle. |
| D-052 | Recht: Zeuge = lebende, nicht untote Person in Nahbereich (< 4 m) oder mit Sicht auf den Spieler (ai.canSee), Opfer zählt bei Körperverletzung. Fahndung („gesucht“) bei bekannter Körperverletzung/Tötung oder offener Summe ≥ 100 Kupfer; dann greifen Wachen der Ortskontrolle an (Verhaftungsversuch → Niederlage → Gefangenschaft). | 02 verlangt Zeugen und lokale Zuständigkeit, nennt keine Fahndungsschwelle. | – |
| D-053 | Nachfolge: höchster Rang, dann Erfolge, dann stabile ID; sonst Offiziersrolle aus dem Bestand des HQ. HQ-Verlegung bevorzugt eigene Orte vom Typ hq > castle > market > village > gate > farm. | 08 fordert gültigen Nachfolger und Verlegung an bestehenden Ort ohne Reihenfolge. | Keine neuen Figuren/Orte. |
| D-060 | Ökologie: Bestand je Ort mit passendem Habitat (Region oder Ortstyp, ohne Stadt/Burgkern) = per_square_km_budget (Annahme: Ort ≈ 1 km²); täglich +10 % (mind. 1) bis zur Grenze, am Ort ausgerottete Art kehrt nicht zurück; Sammeln/Jagen als abstrahierte 30-Minuten-Tätigkeit (Taste H); territoriale Tiere wehren sich mit 30 % (−8 Leben). | 09 nennt Budgets/Nachwachsen, keine Flächen. | Nur Arten aus ecology.json. |
| D-061 | Händlerzahl für Marktereignis = Profile mit ai_role „merchant“ oder Versorgungsrollen (Quartiermeister, Vorratsmeister, Schuldbuchführer, Schwarzmarkt-Träger). | Datensatz enthält kaum Rollen mit „Händler“ im Namen; sonst fiele jeder Markt aus. | Bestehende Rollen. |
| D-062 | `materialize` verteilt reihum über alle Profile eines Ortes statt profilweise. | Vorher bestanden nahe Orte fast nur aus der ersten Profil-ID (z. B. nur Bürger). | – |
| D-063 | Blut-Berserker-Sonderform als technischer Rüstungswert `berserker_form` (Rüstung 45) zur Laufzeit; Modell ×1,3, Kamera skaliert mit. | 04 nennt Armor 45; keine passende Rüstung im Katalog. Kein Gegenstand, nicht handelbar. | Werte aus 04 (temporäre Implementierungswerte). |
| D-064 | Gefolge: Anwerbung nicht-einzigartiger, nicht pflichtgebundener Kämpfer bei Ruf ≥ recruit_rep; Tageslohn 5 + 2,5 × Stufe (5–30); max. 8. Befehle Folgen/Halten/Angreifen/Rückzug über die Taktikpause (Tab) mit Verzögerung aus military.issueOrder. | 06/08 nennen Lohnspanne/Verzögerung, keine Formel. | – |
| D-065 | Bot-Duell (T031): beide Seiten greifen mit 8 %/Takt an (20 % schwer), 25 % Block; Schwellen: niedrigere Stufe verliert ≥ 60 %, Stufe 10 gewinnt ≥ 75 %. | Spec fordert qualitative Reihenfolge, keine Quoten. | Stufen unverändert. |
| D-066 | Release: Browser-Paket (zip mit Startskripten für lokalen Server) statt Win64-Exe. | Nutzervorgabe „Browser statt UE5“. | – |
