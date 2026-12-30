#!/bin/sh
# Baut das eigenstaendige Programm. Aufruf: build_desktop.sh <entpackte Electron-Laufzeit> <win|linux> <zielordner>
# Die Laufzeit (45.5.0) stammt von conda-forge (Paket "electron") und liegt nicht im Repository.
set -e
L="$1"; A="$2"; Z="$3/StadtDerVerlorenen"; cd "$(dirname "$0")/.."
[ -d "$L" ] && [ ! -e "$Z" ] || { echo "Laufzeit fehlt oder Ziel existiert schon: $Z"; exit 1; }
mkdir -p "$Z" && cp -r "$L"/. "$Z"/ && rm -f "$Z/resources/default_app.asar"
mkdir -p "$Z/resources/app/spiel" && cp desktop/main.js desktop/package.json "$Z/resources/app/" && cp -r index.html src data assets "$Z/resources/app/spiel/" && cp -r desktop/hd "$Z/resources/app/spiel/assets/hd"
find "$Z/locales" -type f ! -name "de*" ! -name "en-US*" -delete # nur deutsche und englische Laufzeittexte
if [ "$A" = win ]; then mv "$Z/electron.exe" "$Z/StadtDerVerlorenen.exe"; else mv "$Z/electron" "$Z/StadtDerVerlorenen"; fi
mv "$Z/LICENSE" "$Z/LICENSE.electron.txt"
cat > "$Z/LIESMICH.txt" <<'B'
Stadt der Verlorenen: Asche und Blut (v17), eigenstaendiges Programm

Start: ZIP vollstaendig entpacken, dann StadtDerVerlorenen.exe doppelklicken.
F11 oder Alt+Eingabe: Vollbild an/aus. Beenden: im Hauptmenue oder Alt+F4.
Das Spiel braucht kein Internet und keine Installation.
Die Datei ist nicht signiert; Windows SmartScreen kann deshalb beim ersten Start warnen.
Spielstaende und protokoll.txt liegen in %APPDATA%\Stadt der Verlorenen (getrennt von der Browser-Fassung).
Lizenzen: LICENSE.electron.txt, LICENSES.chromium.html; three.js r149 (MIT); Modelle und Klaenge siehe resources/app/spiel/assets/QUELLEN.md.
B
du -sh "$Z"
