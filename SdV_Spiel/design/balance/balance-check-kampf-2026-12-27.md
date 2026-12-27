# Balance Check: Kampf (27.12.2026)

## Data Sources Analyzed
`data/items.json`, `combat_rules.json`, `spells.json`, `unit_runtime_profiles.json`, `quests.json`; `docs/spezifikation_v17/03`, `04`; `src/core/combat.js`, `rules.js`, `interact.js`, `src/game/actors.js`. Kein GDD und keine Registry vorhanden; Maßstab ist die v17-Spezifikation.
Messung: `node tools/balance.mjs` (100 Duelle je Paarung), Rohwerte in `kampf-messwerte.txt`.

## Health Summary: CRITICAL ISSUES (gefunden) → nach Korrektur CONCERNS

## Outliers Detected (Soll laut Spec, behoben)
| Wert | Soll | Ist vorher | Folge |
|---|---|---|---|
| Magie-Fertigkeit des Spielers | beim Lehrer trainierbar (04) | auf keinem Weg steigerbar, bleibt 5 | alle Zauber außer Flamme kaufbar, aber nie wirkbar |
| Heilung lernen | 1 LP, 30 Kupfer, Magie 15 (04) | 2 LP, 100 Kupfer, ohne Prüfung | wirkungsloser Kauf möglich |
| Gelernter Zauber | sofort nutzbar | erst nach Laden/Zeitsprung | „unbekannter Zauber“ |
| Training | 1 LP, 15+2×Skill Kupfer, 2 h (03) | bis 4 LP, 10+2×Skill, keine Zeit | hohe Fertigkeiten zu teuer |
| `mobility_penalty` | 2–37 % je Rüstung (items.json) | ohne Wirkung | schwere Rüstung ohne Tempo-Nachteil |
| Haltung nach Rüstungswechsel | 30 + 0,7×Panzerung (03) | alter Wert bis zum Laden | Rüstung schützt nicht vor Taumeln |

## Degenerate Strategies Found (offen: Werte stehen so in der Spec)
- **Rapier schlägt alle Spielerwaffen im Nahkampf-DPS** in jeder Rüstungsklasse (Stoff 36,1 / mittel 29,6 / Elite 23,2) und bei Schaden je Ausdauer (1,77), bei 90 Kupfer und geringstem Gewicht der Klingen. Einhand-Alternativen sind nur billiger. Gegen den Legionär 95 % Siege, Schwert 33 %, Großschwert 80 %.

## Progression Analysis
- Gegnerstufen steigen sauber an: Start schlägt Zombies, frühe Ausrüstung Miliz/Söldner, mittlere den Legionär, späte Garde und Präfekt. Blut-Berserker und Torwächter-Golem bleiben ohne Ausweichen unbesiegbar (Spec: außergewöhnlich schwer).
- Lücke zwischen Stufe 5,65 (Legionär) und 7 (Gardist): mittlere Ausrüstung gewinnt 0–8 %.
- Hauptgeschichte allein: 5050 XP = Stufe 12. Alle Aufträge: 25 760 XP = Stufe 30. Stufe 40 braucht 42 900 XP und ist ohne wiederholbare Quellen nicht erreichbar.
- Endgegner mit Stufe-12-Werten: 10–97 % mit Schwert, 36–100 % mit Rapier, je nach Taktik und Rüstung.

## Recommendations
| Prio | Punkt | Vorschlag | Wirkung |
|---|---|---|---|
| 1 | Rapier dominiert | Schaden 25 → 21 | DPS mittel ca. 25, auf Schwert-Niveau; Vorteil bleibt Tempo und Durchdringung |
| 2 | Stufe 40 unerreichbar | wiederholbare Aufträge (Spec 07: Kopfgeld, Eskorte, Lieferung) mit XP | Langzeitziel |
| 3 | Sprung 5,65 → 7 | erst nach Spieltest entscheiden | Mittelteil |

## NOT ASSESSED
- Fernkampf, Ausweichen, NPC-Zauber, Gruppenkämpfe: im Modell nicht enthalten (Duell in Reichweite).
- Spielgefühl: braucht echte Spieler. Die Taktik-Bots sind einfach; Siegquoten sind Vergleichswerte, keine Vorhersage. Die Spielerstufen (Start/Früh/Mitte/Spät) sind Annahmen.
- Trainingsschwellen 25/50/75/90 (03: „passende Lehrer/Freigaben“) sind nicht umgesetzt.
