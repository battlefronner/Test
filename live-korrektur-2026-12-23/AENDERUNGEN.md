# Live-Seite www.finanz-waechter.de: noch offene Korrekturen

Stand der Live-Seite: 23.12.2026, 04:17 Uhr (03:17 UTC).

Die Seite wurde an diesem Morgen zweimal neu hochgeladen (04:01 und 04:17 Uhr),
offenbar aus dem Quellordner. Dabei sind bereits behoben worden: der Sprung auf
der Erstgespräch-Seite, die Balken im Muster-Protokoll, der Satz zu den Antworten
im Browser und fast alle Zeitangaben zum Altersvorsorgedepot.

Damit sich zwei Stellen nicht gegenseitig überschreiben, gibt es hier **kein
Upload-Paket**, sondern nur die Liste dessen, was um 04:17 Uhr noch offen war.
Sie gehört in den Quellordner, aus dem die Pakete gebaut werden.

## Offen

**1. Kontaktweg nur Video** (Entscheidung des Inhabers vom 23.12.2026)
In `build/pages/erstgespraech.html` und `build/pages/empfehlung.html` steht noch
die Auswahl „Telefon / Video / Vor Ort in Marl“. Die Seite sagt sonst überall
„Beratung per Video“. Den ganzen `<fieldset>` mit `name="kontaktweg"` ersetzen durch:

```html
<input type="radio" name="kontaktweg" value="video" checked hidden>
<p class="hint">Das Gespräch findet per Video statt (Google Meet).</p>
<p class="field__error" id="kontaktweg-error" aria-live="polite"></p>
```

Das vorgewählte, versteckte Feld hält `funnel.js`, `empfehlung.js` und die
Serverprüfung unverändert lauffähig; gesendet wird `kontaktweg=video`.

**2. Dauer einheitlich**
`build/pages/erstgespraech.html`: „Eine knappe Stunde — per Video.“ →
„45 Minuten — per Video.“ Alle anderen Seiten nennen 45 Minuten.

**3. „Mandaten“**
`assets/js/empfehlung.js`: „… wie wir zu neuen Mandaten kommen“ →
„… wie wir zu neuen Kunden kommen“, wie im Seitentext. Versionsnummer der
Einbindung in `empfehlung.html` erhöhen.

**4. Fortschrittszeile am Handy**
„FRAGE 1 VON 4“ und „ETWA 90 SEKUNDEN“ brechen bei 390 px Breite mitten im Text
um (Erstgespräch und Strategie). In `assets/css/style.css`:

```css
.funnel__meta span { white-space: nowrap; }
.funnel__meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--s1) var(--s4); /* Rest wie bisher */ }
```

Danach die Versionsnummer von `style.css` in den Seiten erhöhen.

**5. Eine Zeitangabe**
`build/pages/altersvorsorgedepot-marl.html`: Die Frage „Seit wann gibt es das
Altersvorsorgedepot?“ steht noch zweimal da (FAQ und FAQ-Daten für Google). Die
Antwort sagt schon „ab dem 1. Januar 2027“. Frage angleichen: „Ab wann gibt es
das Altersvorsorgedepot?“

## Geprüft

Punkte 1 bis 4 im Browser an einer Kopie des Live-Stands von 04:01 Uhr mit der
Sicherheitsregel (CSP) der Live-Seite, Handy und Desktop: Assistent läuft bis
zur Bestätigung, beide Formulare senden `kontaktweg=video`, Fortschrittszeile
einzeilig, keine Konsolenfehler. Nicht erneut geprüft am Stand von 04:17 Uhr,
nicht geprüft der echte Versand über den Server.

## Für den Inhaber oder Anwalt

- Umfang des Angebots: Die Erstinformation nennt nur die WWK Lebensversicherung,
  die Leistungsseite auch Haftpflicht, Hausrat, Rechtsschutz, Cyber, D&O, Zahnzusatz.
- Strategie-Einordnung und „Wo stehe ich?“ geben automatisch ein Ergebnis aus.
- „Steuerlich stark“ bei der Basisrente.
- Bewertungen aus 2023 aus früherer Tätigkeit.
- „Das Gesetz wurde im Dezember 2026 verkündet“ (Frühstart-Rente) ist nicht nachgeprüft.
