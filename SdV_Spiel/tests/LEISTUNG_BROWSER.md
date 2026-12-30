# Leistungs- und Release-Messung (Browser)

Gemessen im Testcontainer: Chromium headless mit **Software-Rendering (SwiftShader)**, keine echte Grafikkarte. Die Zahlen sind deshalb kein Zielwert und sagen nichts über die Leistung auf einem Spiele-PC aus.

- Renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- Draw Calls: 1089, Dreiecke: 3327051
- Bildzeit (Simulation + Darstellung inkl. erzwungenem Abschluss per readPixels, 15 Bilder, Qualität Mittel, Miliz-HQ): p50 2148.0 ms, p95 11013.9 ms, p99 11013.9 ms
- Hinweis: Frühere Fassungen maßen mit gl.finish, das hier nicht wartet; die dort genannten Bildzeiten unter 10 ms waren falsch.
- KI-Aktualisierung 80 Akteure: p50 1.4 ms, p95 5.2 ms
- KI-Aktualisierung 160 Akteure: p50 2.6 ms, p95 7.5 ms
- Speichern: p50 11.7 ms, max 16.9 ms, Größe 30 KB

## Prüfschritte
- PASS Einstellungen mit Tastenbelegung
- PASS Journal auf O umbelegt und gespeichert
- PASS umbelegte Taste oeffnet Journal
- PASS alte Taste J ist frei
- PASS Kaempfer angeworben (1)
- PASS Tab oeffnet taktische Pause
- PASS waehrend Pause nicht ausgefuehrt
- PASS nach Fortsetzen mit Verzoegerung ausgefuehrt
- PASS Ernte ins Inventar (true)
- PASS Ritual vollzogen (blood_berserker)
- PASS Sonderform sichtbar (Verfolgerkamera), Leben 320
- PASS Egoperspektive funktioniert in Sonderform {"vis":true,"blend":0.9999725122505235,"paused":false,"panel":"gather","hasPanel":false}
- PASS Arena-Termin aktiv
- PASS KI-Last mit 80/160 Akteuren gemessen
- PASS keine fehlenden Dateien
- PASS keine Browserfehler
- PASS Absturzprotokoll leer
- PASS alle Menuepfade vorhanden
