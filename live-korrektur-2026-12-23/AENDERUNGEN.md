# Korrekturen an der Live-Seite www.finanz-waechter.de

Stand der Live-Seite: 23.12.2026. Grundlage sind die öffentlich ausgelieferten
Dateien, nicht der Quellordner. `original/` enthält die zehn betroffenen Dateien,
wie sie am 23.12.2026 online standen, `hochladen/` die korrigierten Fassungen,
`korrektur.diff` jeden Unterschied zeilengenau.

## Hochladen

Den Inhalt von `hochladen/` per FileZilla in das Startverzeichnis der Domain
kopieren und die zehn Dateien überschreiben. Die Ordner `assets/css` und
`assets/js` bleiben, es werden nur drei Dateien darin ersetzt.

**Wichtig:** Die HTML-Dateien entstehen auf dem Server aus `build/`. Solange
dieselben Änderungen nicht auch im Quellordner stehen, macht das nächste
„Veröffentlichen“ in der Verwaltung oder das nächste Paket die Textkorrekturen
wieder rückgängig. Die Liste unten deshalb an die Stelle geben, die das Paket baut.

## Was geändert wurde

| Nr. | Datei im Quellordner | Vorher | Nachher |
| --- | --- | --- | --- |
| 1 | `assets/js/funnel.js` | Die Seite sprang beim Aufruf zur Fragenkarte, die Überschrift war abgeschnitten | Beim ersten Aufruf ohne gespeicherte Antworten bleibt die Seite oben (`show(i, back, still)`) |
| 2 | `assets/css/style.css`, `build/pages/index.html` | Balken im Muster-Protokoll über `style="--w:…"`; die Sicherheitsregel sperrt das, alle Balken gleich lang, 8 Konsolenfehler | Breiten stehen im Stylesheet (92 %, letzte Zeile 60 %), die `style`-Attribute sind entfernt |
| 3 | `assets/css/style.css` | „FRAGE 1 VON 4“ und „ETWA 90 SEKUNDEN“ brachen am Handy mitten im Text um | `.funnel__meta` bricht zeilenweise um, jeder Teil bleibt einzeilig |
| 4 | `build/pages/erstgespraech.html`, `build/pages/empfehlung.html` | Auswahl „Telefon / Video / Vor Ort in Marl“ | Fester Wert `kontaktweg=video` (verstecktes, vorgewähltes Feld) und der Hinweis „Das Gespräch findet per Video statt (Google Meet).“ |
| 5 | `build/pages/altersvorsorgedepot-marl.html` | „Seit 2027 …“, „seit dem 1. Januar 2027“, „Seit wann gibt es …?“, „Stand Januar 2027“ (auch in Beschreibung und FAQ-Daten) | „Ab 2027 …“, „ab dem 1. Januar 2027“, „Ab wann gibt es …?“, „Stand Dezember 2026“ |
| 6 | `build/pages/altersvorsorge-marl.html` | „Seit dem 1. Januar 2027 gibt es zusätzlich das Altersvorsorgedepot.“ | „Ab dem 1. Januar 2027 gibt es zusätzlich das Altersvorsorgedepot.“ |
| 7 | `build/pages/zahnzusatz-marl.html` | „(Stand: Januar 2027, § 55 SGB V)“ | „(Stand: Dezember 2026, § 55 SGB V)“ |
| 8 | `build/pages/index.html` | „Ihre Antworten verlassen Ihren Browser nicht.“ | „Ihre Antworten bleiben in Ihrem Browser, bis Sie eine Anfrage abschicken.“ |
| 9 | `build/pages/erstgespraech.html` | „Eine knappe Stunde — per Video.“ | „45 Minuten — per Video.“ (wie auf den übrigen Seiten) |
| 10 | `assets/js/empfehlung.js` | „… wie wir zu neuen Mandaten kommen“ | „… wie wir zu neuen Kunden kommen“ (wie im Seitentext) |
| 11 | Seitenkopf bzw. Einbindungen | `style.css?v=20261225`, `funnel.js?v=20261109`, `empfehlung.js?v=20261105c` | `style.css?v=20261226` (Start, Erstgespräch, Strategie), `funnel.js?v=20261223`, `empfehlung.js?v=20261223`, damit Browser die neuen Dateien laden |

„video“ war schon bisher einer der drei Werte, die das Formular an den Server schickt.

## Geprüft

Im Browser gegen eine Kopie der Live-Seite mit den korrigierten Dateien und der
Sicherheitsregel (CSP) der Live-Seite, in Handy- und Desktopbreite: 45 von 45
Prüfungen bestanden, keine Konsolenfehler. Der Assistent läuft bis zur
Bestätigung durch, beide Formulare senden `kontaktweg=video`.

Nicht geprüft: der echte Versand über den Strato-Server (hier nur nachgestellt)
und die Zustellung in HubSpot.

## Bewusst nicht geändert (Entscheidung des Inhabers oder Anwalts)

- Umfang des Angebots: Die Erstinformation nennt nur die WWK Lebensversicherung,
  die Leistungsseite auch Haftpflicht, Hausrat, Rechtsschutz, Cyber, D&O, Zahnzusatz.
- Strategie-Einordnung und „Wo stehe ich?“ geben automatisch ein Ergebnis aus.
- „Steuerlich stark“ bei der Basisrente.
- Bewertungen aus 2023 aus früherer Tätigkeit.
- „Das Gesetz wurde im Dezember 2026 verkündet“ (Frühstart-Rente) ist nicht nachgeprüft.
