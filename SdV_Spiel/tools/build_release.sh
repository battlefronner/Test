#!/bin/sh
# Baut das Browser-Release-Paket dist/StadtDerVerlorenen_v17_browser.zip (statische Dateien + Startskripte).
set -e
cd "$(dirname "$0")/.."
rm -rf dist/pkg && mkdir -p dist/pkg/StadtDerVerlorenen
cp -r index.html src data assets dist/pkg/StadtDerVerlorenen/
rm -f dist/pkg/StadtDerVerlorenen/data/tests.json
cat > dist/pkg/StadtDerVerlorenen/START_WINDOWS.bat <<'B'
@echo off
cd /d "%~dp0"
echo Stadt der Verlorenen - lokaler Start. Browser oeffnet http://localhost:8017
start "" http://localhost:8017/index.html
python -m http.server 8017 || py -m http.server 8017
B
cat > dist/pkg/StadtDerVerlorenen/START_LINUX_MAC.sh <<'B'
#!/bin/sh
cd "$(dirname "$0")"
echo "Oeffne http://localhost:8017/index.html"
python3 -m http.server 8017
B
chmod +x dist/pkg/StadtDerVerlorenen/START_LINUX_MAC.sh
cat > dist/pkg/StadtDerVerlorenen/LIESMICH.txt <<'B'
Stadt der Verlorenen: Asche und Blut - Browser-Fassung (v17)
Start: START_WINDOWS.bat (benoetigt Python 3) oder START_LINUX_MAC.sh, dann http://localhost:8017/index.html.
Direktes Oeffnen von index.html per Doppelklick funktioniert nicht (Browser blockieren Module/Daten von file://).
three.js wird beim Start von cdn.jsdelivr.net geladen (Internet noetig).
Spielstaende liegen im Browser-Speicher (localStorage) dieses Browsers. Absturzprotokoll: localStorage-Schluessel sdv17:crashlog.
Modelle, Oberflaechen und Geraeusche stammen aus CC0-Quellen, siehe assets/QUELLEN.md; die Musik ist eigens errechnet.
B
(cd dist/pkg && python3 -c "import shutil; shutil.make_archive('../StadtDerVerlorenen_v17_browser', 'zip', '.', 'StadtDerVerlorenen')")
rm -rf dist/pkg
ls -la dist/
