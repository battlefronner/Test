# Stadt der Verlorenen: Asche und Blut – Vertical Slice

> **Buildstatus (ehrlich):**
> - **Datenkern getestet:** 604 automatische Prüfungen bestehen, gebaut mit GCC 13, Clang 18 und GCC mit Address-/UB-Sanitizer. Ein Test spielt den gesamten Slice-Ablauf am Stück durch.
> - **Unreal-Spielcode geprüft, aber nicht mit der Engine gebaut:** Er besteht eine Syntax- und Typprüfung gegen nachgebildete Unreal-Schnittstellen. **Mit echter Unreal Engine wurde er noch nie kompiliert oder gestartet.** Abweichungen in den echten Unreal-Schnittstellen sind möglich.
> - Details: [`Docs/BUILD_STATUS.md`](Docs/BUILD_STATUS.md)

## Spielen – Schritt für Schritt (Windows)

**Voraussetzungen**
- Unreal Engine **5.3 oder neuer** (Epic Games Launcher)
- **Visual Studio 2022** mit dem Workload „Spieleentwicklung mit C++“

**Starten**
1. Den Branch dieses Repos herunterladen, z. B. als ZIP von GitHub, und entpacken.
2. Im Ordner `StadtDerVerlorenen/Unreal` mit der rechten Maustaste auf `StadtDerVerlorenen.uproject` klicken → **„Switch Unreal Engine version…“** → deine Version wählen → OK. Das erzeugt die Projektmappe `StadtDerVerlorenen.sln` (bei Visual Studio 2026 heißt sie `StadtDerVerlorenen.slnx`).
3. Doppelklick auf `StadtDerVerlorenen.uproject`. Bei der Frage „Missing modules … rebuild now?“ **„Ja“** wählen. Der Editor kompiliert dann selbst; das dauert einige Minuten.
   - Bricht das ab: die Projektmappe (`.sln` bzw. `.slnx`) in Visual Studio öffnen, oben **Development Editor / Win64** wählen, *Erstellen → Projektmappe erstellen*. Danach erneut die `.uproject` öffnen.
4. Im Editor oben auf **▶ Play** klicken, dann einmal ins Spielfenster klicken, damit Maus und Tastatur dort ankommen. **Tab** zeigt die Steuerung.

Du brauchst kein Level anzulegen und keine Assets zu importieren. Der Spielmodus baut die ganze Slice-Welt beim Start aus Code auf.

**Doppelklick-Helfer** (Ordner `Werkzeuge`, ungetestet):
- `SdV_Bauen_und_Starten.bat` baut das Projekt mit UE 5.8 und öffnet danach den Editor. Bei Fehlern öffnet sich `build_log.txt`.
- `SdV_Protokolle_sammeln.bat` packt Sitzungsprotokolle, Logs, Absturzberichte und das Build-Log in `SdV_Protokolle.zip` auf deinem Desktop.

**Falls etwas nicht klappt**
- Schick mir das **Fehlerprotokoll**: in Visual Studio das Fenster „Ausgabe“ bzw. „Fehlerliste“, im Editor *Window → Output Log*.
- Im Output-Log sollte unter `LogSdV` stehen: `Register: 279 Positionen, 0 Fehler`.
- **Sitzungsprotokoll:** Jede Spielsitzung schreibt `Unreal/Saved/SdVLogs/Sitzung_<Datum>.txt` (Niederlagen, Gefechte, Befehle, Journal, Speichern/Laden, alle 30 s ein Zustandsbericht mit Bildrate). Diese Datei hilft mir am meisten bei der Fehlersuche.
- **Absturz:** zusätzlich den neuesten Ordner in `Unreal/Saved/Crashes/` bzw. `Unreal/Saved/Logs/StadtDerVerlorenen.log` schicken.

## Was du im Slice spielen kannst

| Bereich | Was passiert |
|---|---|
| **Stadtzone** (westlich der Mauer) | Häuser, Markt, Tor mit Fackeln, ein Gewahrsam. **Stadtwachen** sind neutral. Greifst du eine an, werden alle Wachen der Zone feindselig. |
| **Niederlage ohne Game Over** | Besiegen dich die Wachen, landest du **im Gewahrsam** und kannst mit **E** ausbrechen. Besiegen dich Untote, während die Miliz kämpft, **rettet dich die Miliz** ins Lager. Sonst schleppst du dich **verwundet** zum Sammelpunkt. Die Welt läuft in der Zwischenzeit weiter. |
| **Rivalen** | Eine Wache, die du niederschlägst, ist nur kampfunfähig. Nach etwa einer Minute steht sie wieder auf, erinnert sich an dich und jagt dich als **Rivale**. Das siehst du, wenn du sie anvisierst. |
| **Umland** (östlich des Tors) | **Milizlager** mit Lagerfeuer, Wald und Ruinen mit Gräbern. Dort lauern **Untote**. Kommst du ihnen nahe, beginnt ein **Gefecht**. |
| **Taktische Übersicht** | Im Gefecht öffnet **T** die Übersicht. Die Zeit läuft dann langsamer, und mit **1–4** befiehlst du der Miliz Halten, Folgen, Angreifen oder Rückzug. **T** bringt dich zurück in den persönlichen Kampf. |
| **Ferne Welt + Journal** | In einer fernen Region, die du nie betrittst, verliert die Miliz die Kontrolle an die Untoten. Davon erfährst du **erst, wenn ein Bote im Umland ankommt und du dort bist**. **J** zeigt das Journal; es enthält nur, was du erfahren hast. |
| **Perspektive** | **V** wechselt zwischen erster und dritter Person. Leben, Inventar und Status bleiben dabei gleich. |
| **Speichern** | **K** speichert, **L** lädt. Gespeichert werden Positionen, NPC-Gedächtnis, Gefecht, Gefangenschaft und Journal. |

**Steuerung:** WASD laufen · Maus umsehen · Leertaste springen · **Linke Maustaste** zuschlagen · **H** Verband · **E** Ausbruch · **T** taktische Übersicht · **1–4** Befehle · **J** Journal · **V** Perspektive · **K/L** speichern/laden · **Tab** Hilfe.

**Hinweis:** F1–F5 und F9 sind in Unreal-Testbuilds fest mit Debug-Ansichten belegt (F1 = Drahtgitter). Sieht alles lila aus: **F3** drückt die normale Ansicht zurück.

**Damit du weißt, was dich erwartet:** Die Grafik besteht aus **Platzhalter-Grundformen** (Quader, Zylinder, Kegel). Es gibt noch keine Figurenmodelle, Animationen, Sounds oder Musik. Lebenspunkte, Schaden, Zeiten und Tastenbelegung sind **technische Platzhalter und kein Canon**.

## Aufbau

```
StadtDerVerlorenen/
├─ Data/
│  ├─ Canon/                         Quelldaten, UNVERÄNDERT aus dem Übergabepaket (+ SHA-256)
│  ├─ fraktionen.csv                 19 Fraktionen + 3 Gruppen; Zuordnung der Register-Schreibweisen (technisch)
│  ├─ canon_entscheidungen.csv       neueste ausdrückliche Entscheidungen (Präfekt = Oberhaupt)
│  ├─ entity_ids.lock.csv            eingefrorene stabile IDs (Schutz für Savegames)
│  └─ Generated/DT_SdVEntities.csv   Export für einen Unreal-DataTable-Import
├─ Docs/Canon/                       Canon-Bibel, Nachträge, Auftrag (Kopien)
├─ Unreal/                           UE5-Projekt
│  ├─ StadtDerVerlorenen.uproject
│  └─ Source/
│     ├─ SdVCore/                    engine-unabhängiger Kern (Spiellogik) – GETESTET
│     └─ SdVGame/                    Unreal-Teil: Spielmodus + Weltaufbau, Spieler, NPCs, HUD
├─ Tests/sdv_tests.cpp               automatische Tests des Kerns
├─ Tools/sdv_tool.cpp                validate / export-datatable / write-lock
└─ CMakeLists.txt                    Test-Build des Kerns ohne Unreal
```

**Prinzip:** Die Spiellogik steckt im Kern `SdVCore`: Register, Stufen, NPC-Gedächtnis, Feindseligkeit, Niederlage, Gefecht, Fernsimulation, Journal und Savegame. Das ist reines C++20 und hier getestet. Unreal übernimmt nur Darstellung, Eingabe, Bewegung und Kollision.

## Canon vs. Technik

| Art | Wo | Verbindlich? |
|---|---|---|
| Register (279 Positionen), Stufentexte, Beschreibungen | `Data/Canon/` | **Canon**, wird nie verändert |
| Präfekt der Eisenwacht = Oberhaupt der Eisernen Garde, Stufe 8,8–9 | `Data/canon_entscheidungen.csv` | **Canon** (Entscheidung 26.11.2026) |
| 19 Fraktionen | `Data/fraktionen.csv` | Namen sind Canon. `register_kategorien` ist eine technische Zuordnung |
| Im Slice genutzte Einheiten: Stadtwache (01), Milizsoldat (17), Zombie (19) | Register | **Canon-Einheiten**; ihre Auswahl und Platzierung ist ein **Prototyp-Vorschlag** |
| Stadtzone, Umland, ferne Region A (`proto.*`), Gebäude, Lager, Ruinen | Code | **Prototyp-Geometrie, keine Canon-Orte** |
| Leben, Schaden, Erholungszeit, Botenlaufzeit, Befehlsarten, Ausbruch per Taste, „Untote nehmen keine Gefangenen“ | Code | **technische Platzhalter, kein Canon** |

## Kern bauen und testen (ohne Unreal)

```bash
cmake -S . -B build
cmake --build build
./build/sdv_tests                     # Windows: build\Debug\sdv_tests.exe
./build/sdv_tool validate Data
```
