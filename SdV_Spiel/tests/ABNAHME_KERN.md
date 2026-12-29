# Abnahmetests v17 – Kern-Ebene (Browser-Projekt)

Befehl: `node tests/acceptance.mjs` · Node v22.24.0 · 2026-12-29T18:31:28.202Z

**48 PASS · 5 PARTIAL · 0 FAIL · 0 NOT_RUN** (von 53)

Kern-Ebene bedeutet: Spiellogik ohne Darstellung. Darstellungsbezogene Teile (z. B. Kamera-Sichtlinie) werden im Browser-Spieltest geprueft.

| Test | M | Bereich | Ergebnis | Pruefungen | Hinweis |
|---|---|---|---|---|---|
| T001 | M0 | Data | PASS | 6 |  |
| T002 | M0 | Map | PASS | 5 |  |
| T003 | M0 | Save | PASS | 3 |  |
| T004 | M1 | Camera | PASS | 2 |  |
| T005 | M1 | Combat | PASS | 7 |  |
| T006 | M1 | Combat | PASS | 43 |  |
| T007 | M1 | Ranged | PASS | 6 |  |
| T008 | M1 | Magic | PASS | 7 |  |
| T009 | M1 | AI | PASS | 4 |  |
| T010 | M2 | Quest | PASS | 13 |  |
| T011 | M2 | Quest | PASS | 4 |  |
| T012 | M2 | Quest | PASS | 15 |  |
| T013 | M2 | World | PASS | 8 |  |
| T014 | M2 | Knowledge | PASS | 4 |  |
| T015 | M2 | Persistence | PASS | 4 |  |
| T016 | M2 | Defeat | PASS | 8 |  |
| T017 | M2 | Capture | PASS | 5 |  |
| T018 | M3 | Economy | PASS | 3 |  |
| T019 | M3 | Trade | PASS | 2 |  |
| T020 | M3 | Property | PASS | 9 |  |
| T021 | M3 | Law | PASS | 6 |  |
| T022 | M3 | Craft | PASS | 4 |  |
| T023 | M4 | Tactics | PASS | 7 |  |
| T024 | M4 | Battle | PASS | 7 |  |
| T025 | M4 | Diplomacy | PASS | 4 |  |
| T026 | M4 | Succession | PASS | 4 |  |
| T027 | M4 | Siege | PASS | 6 |  |
| T028 | M5 | Content | PARTIAL | 12 | alle 57 im Browser automatisch durchgespielt (tests/browser/quests.cjs, Ortswechsel zu unbekannten Orten und die Wegsicherung in Q08 abgekuerzt); Durchspielen durch einen Menschen steht aus |
| T029 | M5 | Ecology | PASS | 4 |  |
| T030 | M5 | Events | PASS | 7 |  |
| T031 | M5 | Boss | PARTIAL | 6 | nur Bot-Vergleich; echte Spielerversuche sind ein manueller Test |
| T032 | M6 | Story | PASS | 9 |  |
| T033 | M6 | Endgame | PASS | 4 |  |
| T034 | M6 | Endgame | PASS | 4 |  |
| T035 | M6 | Endgame | PASS | 3 |  |
| T036 | M6 | Ritual | PASS | 8 |  |
| T037 | M7 | Performance | PARTIAL | 4 | gemessen nur mit Software-Rendering im Container; Messung auf echter Hardware steht aus |
| T038 | M7 | Release | PARTIAL | 5 | Browser-Paket und Windows-Exe gebaut, laufen ohne fremde Server; Desktop-Fassung nur unter Linux gestartet, Start auf echtem Windows steht aus |
| T039 | M7 | Regression | PASS | 6 |  |
| T040 | M7 | Access | PARTIAL | 3 | Gamepad mit simuliertem Geraet geprueft (tests/browser/gamepad.cjs), echtes Geraet steht aus; Schriftgroesse/Untertitel in Einstellungen |
| T050 | Zusatz | Reisen | PASS | 4 |  |
| T051 | Zusatz | Laufbahn | PASS | 9 |  |
| T052 | Zusatz | Handwerk/Heiler | PASS | 7 |  |
| T053 | Zusatz | Training/Ruestung | PASS | 9 |  |
| T054 | Zusatz | Dynamische Auftraege | PASS | 25 |  |
| T055 | Zusatz | Beziehungen/Rivalen | PASS | 5 |  |
| T056 | Zusatz | Krieg/Kopfbilanz | PASS | 8 |  |
| T057 | Zusatz | Kredit/Reparatur/Rezepte | PASS | 7 |  |
| T058 | Zusatz | Zutritt/Diebstahl/Spionage | PASS | 6 |  |
| T059 | Zusatz | Prolog/Besitz/Unterstuetzung | PASS | 6 |  |
| T060 | Zusatz | Komprimierung | PASS | 6 |  |
| T061 | Zusatz | Geleitverlust/Vertretung | PASS | 7 |  |
| T062 | Zusatz | Besucher | PASS | 5 |  |
