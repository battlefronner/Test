# Bestandsaufnahme, Build- und Testprotokoll

Stand: Schritt 2 (Phase 0 plus Kernlogik der Phasen 1–4)

## 1. Bestandsaufnahme (geprüft, nicht angenommen)

| Punkt | Befund |
|---|---|
| Vorhandenes UE-Projekt (`.uproject`) | Im Übergabepaket **keines**. Das Paket enthält nur Dokumente und CSV/JSON |
| Unreal Engine | **nicht installiert** (geprüft: `UnrealEditor` nicht vorhanden, kein Engine-Verzeichnis) |
| Betriebssystem | Linux-Container (Cloud). Kein Windows, kein Visual Studio, keine GPU-Ausgabe |
| Compiler | GCC 13.3, Clang 18.1.3, CMake 3.28 vorhanden |
| Assets (Modelle, Animationen, Audio) | **keine** vorhanden |
| Repository | `battlefronner/test`; enthält außerdem eine Website. Das Spiel liegt isoliert in `StadtDerVerlorenen/`. Das Upload-Skript der Website (`tools/paket.sh`) arbeitet mit einer festen Dateiliste und nimmt diesen Ordner nicht mit (geprüft) |

**Folge:** Gemäß Auftrag gibt es zuerst einen sauber getesteten Datenkern mit Import. Das UE5-Gerüst ist ausdrücklich ungetestet.

## 2. Was getestet ist

Befehl: `cmake -S . -B build && cmake --build build && ./build/sdv_tests`

| Build | Ergebnis |
|---|---|
| GCC 13.3, `-Wall -Wextra -Wpedantic -Wshadow -Werror -fno-exceptions -fno-rtti`, C++20 | 552 Prüfungen, **0 fehlgeschlagen** |
| Clang 18.1.3, gleiche Flags | 552 Prüfungen, **0 fehlgeschlagen** |
| GCC 13.3 + AddressSanitizer + UndefinedBehaviorSanitizer | 552 Prüfungen, **0 fehlgeschlagen** |

Rohausgabe des GCC-Laufs: [`testlauf_gcc.txt`](testlauf_gcc.txt)

### Abdeckung der Abnahmekriterien (`Docs/Canon/04_VERTICAL_SLICE_ABNAHME.md`)

| Nr. | Kriterium | Stand |
|---|---|---|
| 1 | FP/TP-Wechsel ändert Leben/Inventar/Quests nicht | **Kernlogik getestet.** Kamera in UE ungetestet |
| 2 | NPC mit stabiler ID; Begegnung ändert Beziehung/Gedächtnis; nach Gebietswechsel + Laden gleich | **getestet** (Kern) |
| 3 | Ereignis in ungeladener Region wird simuliert, mit Quelle/Zeit protokolliert, Status nach Laden korrekt | **getestet** (Kern) |
| 4 | Journal übernimmt ein fernes Ereignis erst über eine In-World-Quelle | **getestet**: Bote muss angekommen sein **und** der Spieler vor Ort |
| 5 | Taktische Übersicht, Befehl, persönlich weiterkämpfen | **Kernlogik getestet**: Übersicht nur im Gefecht; Befehle nur bei offener Übersicht und nur an eigene Trupps; persönlicher Kampf nur bei geschlossener Übersicht; Gefecht übersteht Save/Load. Taste T in UE ungetestet, eine Anzeige fehlt noch |
| 6 | Niederlage → gültiger Fortsetzungszustand ohne Game Over | **getestet** (Kern): Rettung, Gefangenschaft oder verletzt zurückgelassen, je nach Lage; die Welt läuft weiter; Freilassung; alles übersteht Save/Load |
| 7 | Akzeptierte IDs/Stufen aus Daten; abgelehnte Vorschläge nicht registriert | **getestet**, inkl. Negativtest mit eingeschleustem abgelehntem Eintrag |
| 8 | Präfekt als Oberhaupt der Eisernen Garde, Stufe 8,8–9, keine neue Klasse | **getestet**: genau 3 Garde-Ränge, genau 1 Führungsrolle |
| 9 | Persistenztest für Gebietsänderungen nach Save/Load | **getestet**, auch Speichern mitten in der Simulation |
| 10 | Nichts als AAA-fertig markieren | eingehalten |

### Weitere geprüfte Regeln
- Alle 279 Originalzeilen sind Feld für Feld unverändert, inklusive der Spalten `*_UNVERBINDLICH`.
- 85 Ursprungs- und 194 Erweiterungspositionen; alle 19 Fraktionen und 3 Gruppen sind belegt.
- Münzherr und Schwarzhändler gelten als **soziale Macht**, nicht als Kampfwert. Die Schildflinte hat Stufe **unbekannt**, es wird kein Wert erfunden. Flora und Fauna haben keine Stufe.
- Goldritter/Hofgardist bleibt **optional**.
- Gleiche Namen in verschiedenen Fraktionen werden korrekt getrennt: „Verborgener Bote“ ist bei der Stillen Bruderschaft (15) bestätigt und bei den Nachtschatten (09) abgelehnt.
- Die 4 offenen Vorschläge (Relikthüter, Ordensreitknecht, Fährtenleser, Gassenwächter) sind nicht registriert.
- Canon-Entscheidungen dürfen keine Kampfstufen überschreiben. Ein Versuch erzeugt einen Fehler.
- Savegame: Versionskopf, Endmarke, Referenzprüfung. Fremde, abgeschnittene oder inkonsistente Dateien werden abgelehnt.
- Savegame-Migration: Spielstände im Format v1 werden geladen und als v2 gespeichert. Neue Felder bekommen Standardwerte.
- Niederlage: Das Inventar bleibt unverändert, weil Verlustregeln laut Canon offen sind. Der siegreiche NPC speichert die Erinnerung an den Sieg.
- Gefechtsausgang: steht im Ereignisprotokoll und als selbst erlebte Beobachtung im Journal.

### Befund beim Import (zur Kenntnis)
Die Ablehnungsliste schreibt die Garde als „05 Eiserne Garde“, das Register nur als „Eiserne Garde“. Die Validierung hat das erkannt. Beide Schreibweisen sind jetzt in `fraktionen.csv` der Fraktion f05 zugeordnet.

## 3. Was NICHT getestet ist

- **Gesamtes UE5-Projekt** (`Unreal/`): `.uproject`, Targets, `SdVGame` (Charakter, Kameras, Enhanced Input zur Laufzeit, Subsystem, Savegame-Dateien, DataTable-Struktur).
- Ob `SdVCore` unter MSVC/UnrealBuildTool ohne Warnungen kompiliert. Unter GCC/Clang mit `-Werror` ist das der Fall. MSVC kann weitere Warnungen melden.
- Gepackte Builds. `Data/` wird bisher über einen relativen Pfad neben dem Projekt gelesen.

## 4. Bekannte Risiken / echte Blocker

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Kein UE5-Zugriff hier | UE-Code kann Compile-Fehler enthalten | Du baust lokal und schickst das Log, ich korrigiere |
| Engine-Version unbekannt | API-Unterschiede (z. B. Enhanced Input) | `EngineAssociation` bewusst leer; bitte Version nennen |
| Savegame-Format eigenes Textformat | später Migration nötig | Versionsfeld vorhanden, Migration ab v2 |
| Platzhalterwerte (Beziehung, Kontrolle, Boten, Ausfallzeit nach Niederlage, Verlustmodell im Gefecht, Befehlsarten) | könnten als Regeln missverstanden werden | im Code als PLATZHALTER/kein Canon markiert |
| Reihenfolge der Niederlagen-Auflösung (Rettung vor Gefangenschaft vor Verletzung) | ist eine technische Annahme, keine Canon-Regel | austauschbar; bitte bestätigen oder ändern |

## 5. Nächste minimale Arbeitsschritte

1. **Du:** UE5-Projekt lokal öffnen und bauen, Log zurückmelden (siehe README).
2. ~~Niederlagenpfad im Kern~~ erledigt (Schritt 2)
3. ~~Taktische Übersicht im Kern~~ erledigt (Schritt 2). Offen ist noch die UE-Anzeige (UMG-Widget)
4. Begegnung in UE: Testgegner aus dem Register (z. B. `f01.stadtwache`, `f19.zombie`) als Actor, der `RecordEncounter`, `StartSkirmish` und `ResolvePlayerDefeat` auslöst
5. Integrationstest des kompletten Slice-Ablaufs im Kern (Begegnung → Gefecht → Niederlage → Bote → Journal → Save/Load)
6. `Data/` für gepackte Builds einbinden
