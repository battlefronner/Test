# Finanzwächter-Website: Übergabe

> **Hinweis vom 23.12.2026:** Dieses Dokument beschreibt den Stand vom 04.11.2026.
> Die Live-Seite läuft inzwischen unter **https://www.finanz-waechter.de** (Strato) und
> ist deutlich weiter: 19 Seiten, Themenseiten, Bewertungen, Beratung per Video,
> E-Mail fw@finanz-waechter.de. Ihr Quellordner liegt **nicht** in diesem Repository,
> sondern dort, wo die Upload-Pakete gebaut werden. Was am 23.12.2026 an der
> Live-Seite korrigiert wurde, steht in `live-korrektur-2026-12-23/AENDERUNGEN.md`.

Stand: 04.11.2026. Dieses Dokument fasst alles zusammen, was jemand braucht, der
an der Website weiterarbeitet: einen Claude-Chat, Claude Code oder eine
Agentur. Ausführliche Technik steht in `README.md`.

## 1. Auf einen Blick

| | |
| --- | --- |
| Marke | **Finanzwächter**, Claim „Klartext für Versicherungen, Vorsorge & Vermögen.“ |
| Inhaber | Florian Wächter, Dieselstraße 7, 45770 Marl |
| Status | gebundener Versicherungsvertreter nach § 34d Abs. 7 Satz 1 Nr. 1 GewO, für die WWK Lebensversicherung a. G., München |
| Register | D-DA0S-YEH7R-71 (IHK Nord Westfalen) |
| Domain (eingetragen) | https://www.finanzwaechter.de |
| Quellcode | GitHub `battlefronner/test`, Zweig `claude/finanzwaechter-website-nzmz06` |
| Klickbare Vorschau | https://claude.ai/artifact/DhXp8tUymbfWWMA3oQhHSh (alle 16 Seiten, privat) |
| Live? | **Nein.** Veröffentlichen ist gesperrt, solange Pflichtangaben fehlen (Abschnitt 6) |

Maßgeblich ist der Stand im Repository und in der Vorschau oben. Andere
Website-Entwürfe in anderen Chats sind nicht abgeglichen.

## 2. Was die Website ist

- 11 Marketing- und Funktionsseiten plus 5 Rechtstexte (16 Seiten):
  Start, Leistungen, Ablauf, Über uns, Kontakt, Erstgespräch (Assistent),
  Strategie-Selbsttest, Empfehlung, Danke-/Fehler-/404-Seite sowie Impressum,
  Datenschutz, Erstinformation (§ 15 VersVermV), Beschwerde, Barrierefreiheit.
- Statisches HTML, CSS, JavaScript ohne Fremdbibliotheken. PHP 8.1+ für Kontaktformular und Verwaltung.
- Schwarz-Gold, Schriften Sora / IBM Plex (selbst ausgeliefert, keine Google-Verbindung).
- Animationen: 3D-Signet (eigene Canvas-Projektion), Knotennetz, Einblendungen,
  Kartenneigung, Zähler. Schalter für Animationen und für hell/dunkel im Kopfbereich.
- Erstgespräch-Assistent: Einstiegsfrage, drei Fragen, Prioritätenliste der
  vier Säulen (Schutz, Vorsorge, Vermögen, Unternehmen), Terminwunsch.
- Verwaltung unter `/verwaltung/` (Abschnitt 4).

## 3. Feste Regeln des Inhabers

Diese Entscheidungen gelten für jede weitere Arbeit:

1. **Name „Florian Wächter“ nur im Team-Bereich** auf „Über uns“ und dort, wo das
   Gesetz ihn verlangt (Impressum, Erstinformation, Barrierefreiheit). Die Marke trägt ihn nicht.
2. **WWK so wenig wie möglich** auf der eigenen Seite, nur in Pflichtangaben.
3. **Texte menschlich**: kurze Sätze, ruhig und sachlich, keine Wiederholungen,
   keine defensiven Formulierungen, keine Paragraphen auf Marketingseiten.
   Nur sagen, was angeboten wird.
4. **Keine erfundenen Belege**: keine künstliche Verknappung, keine Countdowns, keine
   ausgedachten Bewertungen oder Kundenzahlen (§ 5 UWG). Keine Formulierung, die eine
   Marktauswahl wie bei einem Makler andeutet (§ 5a UWG), da gebundener Vertreter.
5. **Animationen sind gewollt** und bleiben. Wer „Bewegung reduzieren“ am Gerät
   eingestellt hat, kann sie per Schalter trotzdem einschalten.
6. **Franchise-fähig**: weitere Standorte und Personen ohne Textumbau, über die Verwaltung.
7. **Sicherheit**: strenge Content-Security-Policy (keine Inline-Skripte, keine
   `style`-Attribute, keine fremden Hosts). Neue Funktionen müssen das einhalten.
8. **Rechtstexte sind Vorlagen**, keine Rechtsberatung. Vor dem Livegang anwaltlich prüfen lassen.

## 4. Pflege über die Verwaltung

`https://www.finanzwaechter.de/verwaltung/` (nach dem Hochladen). Bereiche:
Kontakt & Recht, Texte (alle Seiten außer Rechtstexten, dazu Google-Titel und
-Beschreibung), Team & Fotos, Standorte, Sicherungen.

Ablauf: ändern → Vorschau → **Veröffentlichen**. Vorher entsteht eine Sicherung.
Veröffentlichen ist gesperrt, solange Pflichtangaben fehlen.

Einrichtung: Beim ersten Aufruf erzeugt die Seite aus einem Passwort (ab 12 Zeichen)
eine Zeile für `api/config.php`. Das Passwort selbst wird nicht gespeichert.

## 5. Aufbau des Quellcodes

| Ort | Inhalt |
| --- | --- |
| `build/site.json` | Alle Stammdaten: Firma, Kontakt, Register, Standorte, Team, Rechtsangaben, Behördenanschriften |
| `build/pages/*.html`, `build/pages/recht/*.html` | Seitenvorlagen mit Platzhaltern |
| `build/partials/` | Kopf, Navigation, Fuß |
| `build/extra/` | Seitenbezogene Skript-Einbindungen, strukturierte Daten (JSON-LD) |
| `build/build.py` | Baut die Seiten lokal (`--live` für den Livegang) |
| `api/lib/Baukasten.php` | Dasselbe in PHP für die Verwaltung, Byte für Byte identisch (`tools/baukasten-vergleich.sh`) |
| `*.html`, `recht/*.html` im Hauptordner | **Erzeugte Seiten, nie von Hand ändern** |
| `assets/css/style.css`, `assets/js/*.js` | Gestaltung und Animationen |
| `api/kontakt.php`, `api/token.php`, `api/lib/` | Kontaktformular (CSRF, Herkunftsprüfung, Anfragebegrenzung, Honeypot) |
| `verwaltung/` | Oberfläche der Verwaltung |
| `tools/paket.sh` | Upload-Paket bauen; bricht ab, solange Pflichtangaben fehlen |

Platzhalter in den Vorlagen: `{{feld}}`, `{{feld|Ersatztext}}`, `{{@feld}}` in
Attributen, `{{#liste}}…{{.x}}…{{/liste}}`, `{{?feld}}…{{/?}}` (nur wenn gefüllt),
`{{!feld}}…{{/!}}` (nur wenn leer), `<!--editor-->…<!--/editor-->` (Hinweis nur im Entwurf).

Der Satz in `register.grundlage` steuert den gesamten Rechtsteil: Beginnt er mit
„gebunden“, erscheinen die Texte für gebundene Vertreter, sonst die für eigene Erlaubnis.

## 6. Offen vor dem Livegang

**Pflichtangaben, die noch fehlen** (in der Verwaltung unter „Kontakt & Recht“):

| Feld | Was hinein muss |
| --- | --- |
| `recht.hoster` | Name und Anschrift des Hosters |
| `recht.logfile_tage` | Speicherdauer der Server-Logfiles beim Hoster |
| `recht.weitere_auftragsverarbeiter` | z. B. Maklerverwaltungsprogramm, E-Mail-Dienst, oder „keine“ |
| `recht.vsbg` | Angabe zur Verbraucherschlichtung nach § 36 VSBG (vorher rechtlich klären) |
| `recht.empfehlung_verguetung` | Ob Empfehlungsgeber eine Gegenleistung bekommen, wahrheitsgemäß |
| `recht.stand` | Stand der Rechtstexte (Monat/Jahr) |
| `recht.bf_status` | Ergebnis der Barrierefreiheitsprüfung |
| `recht.bf_datum` | Datum der Barrierefreiheitserklärung |

**Weitere offene Punkte**

- **Foto des Inhabers** fehlt. Hochladen über „Team & Fotos“. Bisher kam nur eine
  Windows-Verknüpfung (`.lnk`) an, nicht die Bilddatei.
- **Kurzprofil** im Team-Bereich ist leer (freiwillig, aber empfehlenswert).
- **Hosting** auswählen: PHP 8.1+, Apache mit `.htaccess` (oder nginx nach
  `nginx.conf.example`), SSL, Auftragsverarbeitungsvertrag, E-Mail mit SPF/DKIM/DMARC.
- `api/config.php` aus `api/config.example.php` anlegen (Empfänger, Absender,
  `ip_pepper`, Passwort-Hash der Verwaltung). **Gehört nie ins Repository.**
- **Anwaltliche Prüfung** von Impressum, Datenschutz und Erstinformation.
- Nach einer Woche stabilem HTTPS: HSTS in `.htaccess` einschalten.
- Die Behördenanschriften wurden am 05.09.2026 recherchiert. Vor dem Livegang einmal gegenprüfen.

Die Schritt-für-Schritt-Anleitung zum Hochladen steht in `README.md`, Abschnitt „Livegang“.

## 7. Hinweise für die Weiterarbeit

- **Inhalte** (Texte, Kontakt, Team, Standorte): über die Verwaltung, nicht im Code.
- **Code-Änderungen**: immer an den Quellen in `build/`, `assets/`, `api/`, `verwaltung/`.
  Danach `python3 build/build.py`. Wer `build.py` ändert, ändert `api/lib/Baukasten.php`
  genauso und prüft mit `tools/baukasten-vergleich.sh`.
- **CSS/JS** werden ein Jahr im Browser zwischengespeichert. Nach Änderungen den
  Dateinamen versionieren (README, „Pflege“).
- **Achtung beim erneuten Hochladen eines Pakets**: Es überschreibt `build/` auf dem
  Server und damit alles, was in der Verwaltung geändert wurde. Vorher `build/` vom
  Server herunterladen und übernehmen.
- Ein Claude-Chat kann den Code lesen und Änderungen vorschlagen, aber nicht ausführen
  oder hochladen. Umsetzen lassen sich Code-Änderungen mit Claude Code auf dem
  Repository. Inhalte pflegt man direkt in der Verwaltung.
