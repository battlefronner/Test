# Leistungs- und Release-Messung (Browser)

Gemessen im Testcontainer: Chromium headless mit **Software-Rendering (SwiftShader)**, keine echte Grafikkarte. Die Zahlen sind deshalb kein Zielwert und sagen nichts über die Leistung auf einem Spiele-PC aus.

- Renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- Draw Calls: 288, Dreiecke: 63394
- Bildzeit (Simulation + Darstellung inkl. GPU-Abschluss per gl.finish, 60 Bilder, Miliz-HQ): p50 1.7 ms, p95 3.9 ms, p99 6.7 ms
- KI-Aktualisierung 80 Akteure: p50 0.2 ms, p95 1.5 ms
- KI-Aktualisierung 160 Akteure: p50 0.3 ms, p95 1.3 ms
- Speichern: p50 3.5 ms, max 6.2 ms, Größe 235 KB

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
- PASS Egoperspektive funktioniert in Sonderform {"vis":true,"blend":0.9999998282013082,"paused":false,"panel":"gather","hasPanel":false}
- PASS Arena-Termin aktiv
- PASS KI-Last mit 80/160 Akteuren gemessen
- PASS keine fehlenden Dateien
- PASS keine Browserfehler
- PASS Absturzprotokoll leer
- PASS alle Menuepfade vorhanden
