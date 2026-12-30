# Finanzwächter-Website

## Second Brain
Kurzgedächtnis für Claude. Höchstens 40 Zeilen. Pflege: Skill `second-brain`. Ausführlich: `UEBERGABE.md` (Regeln, Aufbau, Offenes), `README.md` (Technik, Livegang).

**Projekt:** Website von Finanzwächter (Florian „Flo“ Wächter, Marl), gebundener Versicherungsvertreter nach § 34d Abs. 7 GewO für die WWK Lebensversicherung a. G. Statisches HTML/CSS/JS ohne Fremdbibliotheken, PHP 8.1+ für Formular und Verwaltung. Nicht live.

**Befehle**
- Bauen: `python3 build/build.py` (Entwurf), mit `--live` für den Livegang. Die Liste leerer Pflichtfelder am Ende ist normal, solange Flo sie nicht geliefert hat.
- Python und PHP gleich: `bash tools/baukasten-vergleich.sh`, erwartet „bauen identisch“.
- Vorab-Prüfung: `bash tools/pruefen.sh`. Ohne `api/config.php` normal: 1 Fehler, 5 Hinweise.
- JavaScript: `node --check assets/js/<datei>.js`. Upload-Paket: `tools/paket.sh`.

**Lageplan**
- Quellen: `build/pages/`, `build/partials/`, `build/extra/`, Stammdaten in `build/site.json`, dazu `assets/css/style.css` und `assets/js/`.
- Erzeugt, nie von Hand ändern: `*.html` im Hauptordner und `recht/*.html`.
- `build/build.py` und `api/lib/Baukasten.php` müssen dasselbe erzeugen.

**Feste Regeln des Inhabers (UEBERGABE.md, Abschnitt 3)**
1. Name „Florian Wächter“ nur im Team-Bereich und in Pflichtangaben.
2. WWK nur in Pflichtangaben.
3. Texte: kurze Sätze, sachlich, keine Paragraphen auf Marketingseiten.
4. Keine erfundenen Belege, keine Verknappung, nichts, was nach Makler oder Marktauswahl klingt.
5. Animationen sind gewollt und bleiben.
6. Franchise-fähig: „Standorte“ und „alle, die unter diesem Namen arbeiten“ sind Absicht.
7. Strenge CSP: keine Inline-Skripte, keine `style`-Attribute, keine fremden Hosts.
8. Rechtstexte sind Vorlagen, keine Rechtsberatung.

Dazu: Jeder Text für Kunden oder Öffentlichkeit geht vorher durch `finanzwaechter-regelcheck`. Nie „Versicherungsberater“, „Makler“ oder „unabhängig“. Was nur Flo wissen kann, nicht raten.

**Arbeitszweig:** `claude/intelligent-gauss-opd2uf` (enthält `claude/finanzwaechter-website-nzmz06`). Kein Pull Request ohne Auftrag.

**Details, nur bei Bedarf lesen**
- `.claude/brain/fallstricke.md`: vor Änderungen an CSS, JS oder Vorlagen und vor Bildschirmfotos.
- `.claude/brain/entscheidungen.md`: bevor Gestaltung, Bewegung oder Wortlaut grundsätzlich geändert werden.
- `.claude/brain/offen.md`: bevor etwas veröffentlicht oder als fertig gemeldet wird.
