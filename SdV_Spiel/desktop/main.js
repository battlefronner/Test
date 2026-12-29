// Desktop-Huelle: zeigt das Spiel in einem eigenen Fenster, liefert die Dateien aus dem Programmordner und braucht kein Internet.
const { app, BrowserWindow, protocol, session, dialog, Menu } = require('electron');
const fs = require('fs'), path = require('path');
const WURZEL = path.join(__dirname, 'spiel'), TEST = process.argv.includes('--pruefen');
const ART = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8' };
const protokoll = (t) => { try { const f = path.join(app.getPath('userData'), 'protokoll.txt'); if (fs.existsSync(f) && fs.statSync(f).size > 1e6) fs.unlinkSync(f); fs.appendFileSync(f, new Date().toISOString() + ' ' + t + '\n'); } catch { /* Protokoll ist nicht spielentscheidend */ } };

app.setName('Stadt der Verlorenen');
app.commandLine.appendSwitch('force_high_performance_gpu'); // Laptops: starke statt sparsame Grafikkarte
for (const k of ['disable-background-networking', 'disable-component-update', 'disable-domain-reliability']) app.commandLine.appendSwitch(k); // die Laufzeit selbst soll auch nichts laden
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'spiel', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

/** Datei im Spielordner zu einer Adresse; null bei allem ausserhalb */
function datei(url) { let p; try { p = decodeURIComponent(new URL(url).pathname); } catch { return null; } const f = path.resolve(WURZEL, '.' + (p === '/' ? '/index.html' : p)); return f.startsWith(WURZEL + path.sep) ? f : null; }

app.whenReady().then(() => {
  protocol.handle('spiel', async (r) => { const f = datei(r.url); if (!f) return new Response('', { status: 403 }); try { return new Response(await fs.promises.readFile(f), { headers: { 'content-type': ART[path.extname(f).toLowerCase()] || 'application/octet-stream' } }); } catch { return new Response('', { status: 404 }); } });
  session.defaultSession.webRequest.onBeforeRequest((d, ok) => ok({ cancel: !/^(spiel|blob|data|devtools):/.test(d.url) })); // kein Netzverkehr
  session.defaultSession.setSpellCheckerDictionaryDownloadURL('spiel://welt/kein-woerterbuch/'); session.defaultSession.setSpellCheckerLanguages([]); session.defaultSession.setSpellCheckerEnabled(false); // sonst laedt die Laufzeit ein Woerterbuch aus dem Netz
  session.defaultSession.setPermissionRequestHandler((w, recht, ok) => ok(recht === 'pointerLock' || recht === 'fullscreen'));
  Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ width: 1600, height: 900, minWidth: 960, minHeight: 540, show: false, fullscreen: !TEST && !process.argv.includes('--fenster'), backgroundColor: '#000000', title: 'Stadt der Verlorenen: Asche und Blut', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false } });
  // Spielstaende sofort auf die Platte: sonst schreibt Chromium verzoegert und ein Absturz kostet den letzten Stand
  const sichern = () => session.defaultSession.flushStorageData(); setInterval(sichern, 5000); let bereit = false;
  w.on('close', (e) => { if (bereit) return; e.preventDefault(); bereit = true; sichern(); setTimeout(() => w.destroy(), 700); });
  w.once('ready-to-show', () => w.show());
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('spiel://')) e.preventDefault(); });
  w.webContents.on('before-input-event', (e, i) => { if (i.type !== 'keyDown') return; if (i.key === 'F11' || (i.alt && i.key === 'Enter')) { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); } });
  w.webContents.on('console-message', (e) => { if (e.level === 'error') protokoll('Spiel: ' + e.message); });
  w.webContents.on('render-process-gone', (e, d) => { protokoll('Absturz: ' + d.reason); if (d.reason === 'clean-exit') return; const n = dialog.showMessageBoxSync({ type: 'error', message: 'Das Spiel wurde unerwartet beendet (' + d.reason + ').', detail: 'Der letzte Spielstand ist erhalten.', buttons: ['Neu starten', 'Beenden'] }); if (n === 0) w.reload(); else app.quit(); });
  app.on('child-process-gone', (e, d) => protokoll('Hilfsprozess ' + d.type + ' beendet: ' + d.reason));
  protokoll('Start ' + app.getVersion() + ' ' + process.platform);
  w.loadURL('spiel://welt/index.html');
});
app.on('window-all-closed', () => app.quit());
