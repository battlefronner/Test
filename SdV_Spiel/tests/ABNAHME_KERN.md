# Abnahmetests v17 – Kern-Ebene (Browser-Projekt)

Befehl: `node tests/acceptance.mjs` · Node v22.23.5 · 2026-11-27T21:42:55.937Z

**24 PASS · 0 FAIL · 16 NOT_RUN** (von 40)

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
| T020 | M3 | Property | NOT_RUN | 0 | M3 Besitz/Betriebe noch nicht implementiert |
| T021 | M3 | Law | NOT_RUN | 0 | M3 Recht/Zeugen noch nicht implementiert |
| T022 | M3 | Craft | PASS | 4 |  |
| T023 | M4 | Tactics | NOT_RUN | 0 | M4 Taktik folgt |
| T024 | M4 | Battle | NOT_RUN | 0 | M4 Schlacht folgt |
| T025 | M4 | Diplomacy | PASS | 4 |  |
| T026 | M4 | Succession | NOT_RUN | 0 | M4 Nachfolge folgt |
| T027 | M4 | Siege | NOT_RUN | 0 | M4 Belagerung folgt |
| T028 | M5 | Content | NOT_RUN | 0 | M5 Fraktionsinhalte folgen |
| T029 | M5 | Ecology | NOT_RUN | 0 | M5 Oekologie folgt |
| T030 | M5 | Events | NOT_RUN | 0 | M5 Ereignisse folgen |
| T031 | M5 | Boss | NOT_RUN | 0 | M5 Bossvergleich braucht Spieltests |
| T032 | M6 | Story | NOT_RUN | 0 | M6 vollstaendige Hauptstory im Spiel folgt |
| T033 | M6 | Endgame | PASS | 4 |  |
| T034 | M6 | Endgame | PASS | 4 |  |
| T035 | M6 | Endgame | PASS | 3 |  |
| T036 | M6 | Ritual | NOT_RUN | 0 | M6 Ritual folgt |
| T037 | M7 | Performance | NOT_RUN | 0 | M7 Leistungsmessung im Browser folgt |
| T038 | M7 | Release | NOT_RUN | 0 | M7 Release-Paket folgt |
| T039 | M7 | Regression | NOT_RUN | 0 | M7 Migration ueber Inhaltsupdate folgt |
| T040 | M7 | Access | NOT_RUN | 0 | M7 Tastenbelegung/Zugaenglichkeit folgt |
