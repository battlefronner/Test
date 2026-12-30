# Fallstricke

Je Eintrag: was schiefgeht, warum, was hilft. Stand 30.12.2026.

## Bauen und Vorlagen
- Änderungen an den erzeugten `*.html` gehen beim nächsten Bau verloren. Immer die Quelle in `build/` ändern, dann bauen.
- Ein Text kann zusätzlich in JavaScript stehen (`assets/js/empfehlung.js`, `funnel.js`, `check.js`). Nach einer Textänderung in `assets/js/` nach dem alten Wortlaut suchen.
- `register.grundlage` in `build/site.json` steuert den ganzen Rechtsteil (gebundener Vertreter oder eigene Erlaubnis). Sätze über eine IHK-Erlaubnis gehören in `{{?register.eigene_erlaubnis}}…{{/?}}`.
- `tools/paket.sh` baut sofort im Livegang-Modus und überschreibt die erzeugten Seiten, auch bei `--help`. Danach `python3 build/build.py` laufen lassen und `git status` prüfen.
- Ein hochgeladenes Paket überschreibt `build/` auf dem Server und damit Änderungen aus der Verwaltung (UEBERGABE.md, Abschnitt 7).

## CSS und JavaScript
- Kopfbereich der Unterseiten: Die Inhalte stecken in `.page-head > .wrap`. Regeln für direkte Kinder von `.page-head` greifen nicht.
- CSS und JS werden ein Jahr zwischengespeichert. Nach dem Livegang bei jeder Änderung den Dateinamen versionieren (README, „Pflege“). Vor dem Livegang nicht nötig.
- Wer in `motion.js` einen Block entfernt, prüft den Handler `fw:motionchange` am Dateiende: Er greift auf Variablen der Blöcke zu. `node --check` findet das nicht.

## Aussagen über Technik und Datenschutz
Vor jeder Aussage im Text gegen den Code prüfen. Stand des Codes:
- `check.js` und `funnel.js` teilen den Sitzungsspeicher-Schlüssel `fw-funnel`. Die Antworten gehen beim Absenden der Anfrage mit. „Verlässt den Browser nicht“ stimmt nur bis zum Absenden.
- `localStorage` wird genutzt: `fw-theme` und `fw-motion`.
- Bei Formularnutzung setzt der Server das Sitzungs-Cookie `fw_sess`. „Keine Cookies“ ist zu weit.
- HSTS ist in `.htaccess` auskommentiert. Der IP-Hash steht auch in der Benachrichtigungs-Mail (`api/lib/Mailer.php`).
- Das Strategie-Werkzeug sendet nichts. Es gibt keine fremden Ressourcen.

## Bildschirmfotos (Playwright)
- Lokaler Server im Hauptordner: `python3 -m http.server <port>`. Danach nur den eigenen Prozess über seine PID beenden.
- Abschnitte mit `.reveal` erscheinen erst beim Scrollen. Vor einem Ganzseitenfoto mit `page.mouse.wheel` bis ans Ende scrollen, dann `window.scrollTo(0,0)`. `scrollTo` allein blendet nichts ein; ohne den Rücksprung klebt die Kopfzeile mitten im Bild.
- Helles Design: vor dem Laden `localStorage.setItem('fw-theme','light')` per `addInitScript`.
- Zum eigenen Prüfen reicht `deviceScaleFactor: 1`. Der Chat nimmt Bilder bis 8000 Pixel Kantenlänge; Impressum und Datenschutz vorher teilen.
