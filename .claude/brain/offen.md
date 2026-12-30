# Offen

Fragen, die nur ein Mensch klären kann, und Arbeiten, die bewusst liegen geblieben sind. Erledigtes streichen. Stand 30.12.2026. Fehlende Pflichtangaben und Livegang-Punkte stehen in UEBERGABE.md, Abschnitt 6.

## Entscheidung des Inhabers nötig
1. **Animationen:** Am 15.12.2026 wurden Knotennetz, Kartenneigung, magnetische Knöpfe, Zähler und Signet-Verschiebung entfernt. Regel 5 sagt, Animationen bleiben. Entweder die Regel anpassen oder die Effekte zurückholen (stehen im Commit vor 6519d53).
2. **Leistungsumfang:** Die Leistungsseite nennt Sach, Gewerbe, Rechtsschutz und Cyber; die Erstinformation nennt nur die WWK Lebensversicherung a. G. Welche Sparten und Versicherer darf Flo vermitteln?
3. **Dauer und Rückmeldezeit:** „45 bis 60 Minuten“ und „1 Werktag“ sind Annahmen.
4. **Empfehlung:** Bekommt der Empfehlungsgeber etwas? Die Antwort gehört in die FAQ der Empfehlungsseite (§ 5a UWG, § 48b VAG).
5. **Anrede und Kanäle:** Der Regelcheck verlangt Du-Form und nur Google Meet; die Website nutzt Sie-Form und bietet Telefon und vor Ort an.
6. **WWK-Adresse:** Die sichtbare E-Mail endet auf `@wwk.de`; Regel 2 will WWK nur in Pflichtangaben.
7. **Strategie-Werkzeug:** Strategienamen, „Steuerlich stark“ und „passt zu Ihnen“ gegenüber „keine Empfehlung“. Steuerliche Aussagen gehören zu Flo oder einem Anwalt.
8. **Abends:** Das Empfehlungsformular bietet „Abends“ an; die Bürozeiten enden um 18 Uhr.
9. **Beschwerdeseite** nennt die IHK als Beschwerdestelle; mit der Erstinformation abgleichen.

## Liegen geblieben
- Kontaktseite, Befund vom 30.12.2026: „Ihre Daten sind unterwegs verschlüsselt“ verspricht zu viel, weil der Server die Anfrage per E-Mail weiterschickt (`api/lib/Mailer.php`). „Keine Weitergabe ohne Ihre Zustimmung“ (auch auf der Empfehlungsseite) widerspricht der Datenschutzerklärung, die Hoster und Dienstleister nennt.
- README („Gestaltung“, „Bewegung“) und UEBERGABE.md (Abschnitt 2) beschreiben noch die entfernten Effekte. Erst nach Punkt 1 anpassen.
- `network()` in `assets/js/hero-scene.js` wird nicht mehr aufgerufen. Erst nach Punkt 1 löschen oder wieder einbinden.
- „Über uns“: einzelne Standort-Karte in breiter Zeile, „Gründer“ doppelt in der Karte, kein Foto.
- Nach den Änderungen vom 15.12.2026 nicht im Bild geprüft: helles Design und mobile Ansicht der Unterseiten; Impressum, Datenschutz, Erstinformation, Barrierefreiheit, Danke- und Fehlerseite.
- Formularversand und Server-Teil wurden nie in dieser Umgebung getestet (keine `api/config.php`).
