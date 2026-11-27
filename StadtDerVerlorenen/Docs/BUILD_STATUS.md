# Bestandsaufnahme, Build- und Testprotokoll

Stand: Schritt 3 – spielbarer Vertical Slice (Kern getestet, Unreal-Teil nicht mit der Engine gebaut)

## 1. Bestandsaufnahme (geprüft, nicht angenommen)

| Punkt | Befund |
|---|---|
| Vorhandenes UE-Projekt im Übergabepaket | keines (nur Dokumente, CSV, JSON) |
| Unreal Engine in der Entwicklungsumgebung | **nicht installiert**: Linux-Container ohne Windows, Visual Studio oder GPU |
| Compiler | GCC 13.3, Clang 18.1.3, CMake 3.28 |
| Assets (Modelle, Animationen, Audio) | keine. Der Slice nutzt ausschließlich Grundformen der Engine |
| Repository | `battlefronner/test`, enthält auch eine Website. Das Spiel liegt isoliert in `StadtDerVerlorenen/`. Das Upload-Skript der Website nimmt den Ordner nicht mit (geprüft) |

## 2. Was getestet ist

| Build | Ergebnis |
|---|---|
| Kern: GCC 13.3, `-Wall -Wextra -Wpedantic -Wshadow -Werror -fno-exceptions -fno-rtti`, C++20 | **604 Prüfungen, 0 fehlgeschlagen** |
| Kern: Clang 18.1.3, gleiche Flags | **604 Prüfungen, 0 fehlgeschlagen** |
| Kern: GCC + AddressSanitizer + UndefinedBehaviorSanitizer | **604 Prüfungen, 0 fehlgeschlagen** |
| Unreal-Spielcode (`SdVGame`): Syntax-/Typprüfung mit GCC und Clang gegen **nachgebildete** Unreal-Schnittstellen | **ohne Fehler** – sagt nur aus, dass der eigene Code in sich stimmig ist, **nicht**, dass er mit der echten Engine kompiliert |

Rohausgabe des Kerntests: [`testlauf_gcc.txt`](testlauf_gcc.txt)

### Abnahmekriterien (`Docs/Canon/04_VERTICAL_SLICE_ABNAHME.md`)

| Nr. | Kriterium | Kern (getestet) | Unreal (gebaut, nicht engine-getestet) |
|---|---|---|---|
| 1 | FP/TP-Wechsel, Zustand bleibt | ✔ | Taste V, Kameras |
| 2 | NPC-ID, Beziehung/Gedächtnis bleiben über Gebietswechsel + Laden | ✔ | Rivalen-Anzeige im HUD |
| 3 | Ereignis in ungeladener Region, mit Quelle/Zeit, korrekt nach Laden | ✔ | Welt-Takt alle 2 s |
| 4 | Journal erst über In-World-Quelle | ✔ (Bote + Anwesenheit) | Taste J, Hinweis „Ein Bote bringt Nachricht“ |
| 5 | Taktische Übersicht, Befehl, persönlich weiterkämpfen | ✔ | Taste T, 1–4, verlangsamte Zeit, Miliz befolgt Befehle |
| 6 | Niederlage ohne Game Over | ✔ (Rettung, Gefangenschaft, verwundet) | Gewahrsam, Ausbruch (E), Rettung ins Lager |
| 7 | Nur akzeptierte IDs und Originalstufen; Abgelehntes nicht registriert | ✔ | Ziel-Anzeige mit Canon-Name + Rohstufe |
| 8 | Präfekt = Oberhaupt, Stufe 8,8–9 | ✔ | – |
| 9 | Persistenztest für Gebiets-/Zustandsänderungen nach Save/Load | ✔ (Savegame v3, Migration v1/v2) | F5/F9, Welt wird aus dem Kern neu aufgebaut |
| 10 | Nichts als AAA-fertig markieren | eingehalten | eingehalten |

Der Test **„Gesamtablauf Vertical Slice“** spielt am Stück durch:
1. Angriff auf eine Wache
2. Gefangennahme
3. Speichern und Laden
4. Ausbruch; der Rivale bleibt feindselig, die übrigen Wachen sind beruhigt
5. Gefecht mit Befehl und Sieg
6. Botennachricht über den fernen Kontrollwechsel
7. Speichern und Laden des Endzustands

## 3. Was NICHT getestet ist

- **Kompilieren des Unreal-Teils mit der echten Engine (UnrealBuildTool/MSVC)** und jeder Spielstart. Wahrscheinliche Fehlerquellen:
  - Abweichungen in Unreal-Schnittstellen zwischen Engine-Versionen, besonders bei Licht-, Nebel- und Enhanced-Input-Aufrufen
  - zusätzliche MSVC-Warnungen, die Unreal als Fehler behandelt
- Ob die Grundform-Materialvorlage der Engine den Farbparameter „Color“ hat. Fehlt er, bleibt alles grau, das Spiel läuft trotzdem.
- Spielgefühl, Balance, Performance.
- Gepackte Builds (`.exe`): `Data/` wird über einen relativen Pfad neben dem Projekt gelesen.

## 4. Bekannte Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| Unreal-Kompilierfehler | Build-Log schicken, ich korrigiere gezielt |
| Platzhalterwerte könnten als Regeln missverstanden werden | im Code und in der README als PLATZHALTER/kein Canon markiert |
| Vorrang bei Niederlage (Rettung > Gefangenschaft > Verletzung), „Untote nehmen keine Gefangenen“, Sofort-Ausbruch | technische Annahmen; bitte bestätigen oder ändern |

## 5. Nächste Schritte

1. **Du:** Projekt bauen und starten (README, Abschnitt „Spielen“). Bei Fehlern das Log schicken.
2. Nach dem ersten erfolgreichen Start: Spielgefühl abstimmen (Tempo, Schaden, Kamera) und Platzhalterwerte durch deine Vorgaben ersetzen.
3. Danach: echte Figurenmodelle und Animationen (z. B. die UE5-Mannequins als Zwischenschritt), Sound, und `Data/` für gepackte Builds einbinden.
