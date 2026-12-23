#!/usr/bin/env python3
"""Erzeugt Textdateien mit dem kompletten Quellcode fuer das Projektwissen
eines Claude-Chat-Projekts. Aufruf: python3 tools/uebergabe.py <zielordner>"""
import os, sys, glob, shutil, subprocess, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZIEL = sys.argv[1]
os.makedirs(ZIEL, exist_ok=True)
os.chdir(ROOT)
commit = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
heute = datetime.date.today().strftime('%d.%m.%Y')

def g(*muster):
    out = []
    for m in muster:
        out += sorted(glob.glob(m))
    return out

TEILE = [
    ('02-quellen-inhalte.txt', 'Inhalte und Seitenvorlagen: Stammdaten (site.json), alle Seiten, Kopf, Fuss, Einbindungen',
     g('build/site.json', 'build/pages/*.html', 'build/pages/recht/*.html', 'build/partials/*.html', 'build/extra/*.html', 'build/build.py')),
    ('03-quellen-design-animation.txt', 'Gestaltung und Animationen: Stylesheet, JavaScript, Signet',
     g('assets/css/*.css', 'assets/js/*.js', 'assets/img/*.svg', 'favicon.svg', 'site.webmanifest')),
    ('04-quellen-server-verwaltung.txt', 'Server: Kontaktformular, Verwaltung, Werkzeuge, Serverkonfiguration, README',
     g('api/*.php', 'api/lib/*.php', 'verwaltung/*', 'tools/*.sh', 'tools/*.php', 'tools/*.py', '.htaccess', 'nginx.conf.example', 'robots.txt', 'README.md')),
]
# Uebergabe-Dokument und Projektanweisungen unveraendert dazulegen
shutil.copy('UEBERGABE.md', os.path.join(ZIEL, '00-UEBERGABE.md'))
shutil.copy('tools/projektanweisungen.txt', os.path.join(ZIEL, '01-PROJEKTANWEISUNGEN.txt'))

for name, titel, dateien in TEILE:
    with open(os.path.join(ZIEL, name), 'w', encoding='utf-8') as f:
        f.write(f'FINANZWAECHTER-WEBSITE — {titel}\nStand {heute}, Commit {commit}. Erzeugt mit tools/uebergabe.py.\n')
        f.write('Die erzeugten Seiten im Hauptordner (*.html, recht/*.html) fehlen absichtlich: Sie entstehen aus build/.\n')
        f.write('Enthaltene Dateien:\n' + ''.join(f'  - {d}\n' for d in dateien) + '\n')
        for d in dateien:
            if d.endswith('config.php'):
                continue  # Zugangsdaten nie weitergeben
            f.write(f'\n{"=" * 78}\n===== DATEI: {d}\n{"=" * 78}\n')
            f.write(open(d, encoding='utf-8').read())
            f.write('\n')
    print(name, os.path.getsize(os.path.join(ZIEL, name)) // 1024, 'KB')
