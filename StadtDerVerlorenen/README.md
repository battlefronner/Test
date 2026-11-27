# Stadt der Verlorenen: Asche und Blut – Vertical Slice

> **Buildstatus:** Der Datenkern ist **getestet** (552 automatische Prüfungen, GCC 13 und Clang 18, zusätzlich GCC mit Address-/UB-Sanitizer).
> Das **UE5-Projekt ist UNGETESTET**: In der Entwicklungsumgebung gibt es weder Unreal Engine noch Windows.
> Details: [`Docs/BUILD_STATUS.md`](Docs/BUILD_STATUS.md)

## Aufbau

```
StadtDerVerlorenen/
├─ Data/
│  ├─ Canon/                         Quelldaten, UNVERÄNDERT aus dem Übergabepaket (+ SHA-256)
│  ├─ fraktionen.csv                 19 Fraktionen + 3 Gruppen; Zuordnung der Register-Schreibweisen (technisch)
│  ├─ canon_entscheidungen.csv       neueste ausdrückliche Entscheidungen (Präfekt = Oberhaupt)
│  ├─ entity_ids.lock.csv            eingefrorene stabile IDs (Regressionsschutz für Savegames)
│  └─ Generated/DT_SdVEntities.csv   Export für den Unreal-DataTable-Import
├─ Docs/Canon/                       Canon-Bibel, Nachträge, Auftrag (Kopien)
├─ Unreal/                           UE5-Projekt (UNGETESTET)
│  ├─ StadtDerVerlorenen.uproject
│  └─ Source/
│     ├─ SdVCore/                    engine-unabhängiger Kern – GETESTET
│     └─ SdVGame/                    Unreal-Brücke: Charakter (FP/TP), Subsystem, DataTable-Zeile
├─ Tests/sdv_tests.cpp               automatische Tests des Kerns
├─ Tools/sdv_tool.cpp                validate / export-datatable / write-lock
└─ CMakeLists.txt                    Test-Build des Kerns ohne Unreal
```

**Prinzip:** Die gesamte Spiellogik (Register, Stufen, NPC-Gedächtnis, Fernsimulation, Journal, Savegame) steckt in `SdVCore`. Das ist reines C++20 ohne Exceptions und ohne RTTI. Dieselben Dateien kompilieren im CMake-Test und als UE5-Modul. Unreal übernimmt nur Darstellung, Eingabe und Dateizugriff.

## Canon vs. Technik

| Art | Wo | Verbindlich? |
|---|---|---|
| Register (279 Positionen), Stufentexte, Beschreibungen | `Data/Canon/` | **Canon**, wird nie verändert |
| Präfekt der Eisenwacht = Oberhaupt der Eisernen Garde, Stufe 8,8–9 | `Data/canon_entscheidungen.csv` | **Canon** (Entscheidung 26.11.2026) |
| 19 Fraktionen (Nr. 01–19 laut Canon-Bibel §3) | `Data/fraktionen.csv` | Namen sind Canon. Die Spalte `register_kategorien` ist eine **technische** Zuordnung |
| Stabile IDs, Stufen-Lesart (Min/Max/Domäne) | Kern | **technisch**; der Rohtext bleibt maßgeblich |
| Regionen `proto.*`, Beziehungswerte, Kontrollwerte, Botenlaufzeit, Tasten | Kern/UE | **technische Platzhalter, kein Canon** |
| Spalten `*_UNVERBINDLICH` | Register | werden mitgeführt, aber **nicht** ausgewertet |

## Kern bauen und testen (Linux/macOS/Windows mit CMake)

```bash
cmake -S . -B build
cmake --build build
./build/sdv_tests                     # Windows: build\Debug\sdv_tests.exe
./build/sdv_tool validate Data
./build/sdv_tool export-datatable Data Data/Generated/DT_SdVEntities.csv
```

Wenn sich die Daten ändern, muss `entity_ids.lock.csv` **bewusst** neu geschrieben werden (`sdv_tool write-lock Data Data/entity_ids.lock.csv`). Ohne das schlägt der ID-Test fehl. Genau das soll er auch: Er schützt Savegames vor stillschweigend geänderten IDs.

## UE5-Projekt öffnen (UNGETESTET – Schritte zur Erstprüfung)

1. Voraussetzungen unter Windows: **Unreal Engine 5.3 oder neuer** (C++20 ist erforderlich) und **Visual Studio 2022** mit dem Workload „Spieleentwicklung mit C++“.
2. Rechtsklick auf `Unreal/StadtDerVerlorenen.uproject` → *Switch Unreal Engine version…* → deine installierte Version wählen. Das erzeugt die `.sln`.
3. `.sln` öffnen, Konfiguration **Development Editor**, Build.
4. Editor starten, neues leeres Level anlegen, *Play*. Erwartet:
   - Platzhalter-Zylinder, Steuerung mit WASD und Maus, Leertaste springt
   - **V** wechselt zwischen First und Third Person
   - **T** öffnet bzw. schließt die taktische Übersicht. Das wirkt nur in einem laufenden Gefecht; ein Gefecht lässt sich in UE bisher noch nicht starten
   - **F5**/**F9** speichern bzw. laden nach `Unreal/Saved/SdVSaves/Schnellspeicher.sdvsave`
   - Im Output-Log (Kategorie `LogSdV`): `Register: 279 Positionen, 0 Fehler`
5. Optional DataTable: `Data/Generated/DT_SdVEntities.csv` in den Content Browser ziehen, Zeilenstruktur **SdVEntityRow** wählen.

Schick mir bei Fehlern das **Build-Log aus Visual Studio** bzw. das **Output-Log des Editors**. Dann behebe ich sie gezielt.
