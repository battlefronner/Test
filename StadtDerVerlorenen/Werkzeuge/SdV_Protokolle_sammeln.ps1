# Packt Sitzungsprotokolle, Unreal-Logs, Absturzberichte und das Build-Log
# in eine ZIP-Datei auf dem Desktop. UNGETESTET (kein Windows in der Entwicklungsumgebung).
$root  = Split-Path -Parent $PSScriptRoot
$saved = Join-Path $root 'Unreal\Saved'
$items = @()
foreach ($d in 'SdVLogs', 'Logs', 'Crashes') {
    $p = Join-Path $saved $d
    if (Test-Path $p) { $items += $p }
}
$build = Join-Path $root 'build_log.txt'
if (Test-Path $build) { $items += $build }
if ($items.Count -eq 0) {
    Write-Host 'Keine Protokolle gefunden. Wurde das Spiel schon einmal gestartet?'
    Read-Host 'Enter zum Schliessen'
    exit 1
}
$desktop = [Environment]::GetFolderPath('Desktop')
$zip = Join-Path $desktop 'SdV_Protokolle.zip'
Compress-Archive -Path $items -DestinationPath $zip -Force
Write-Host "Erstellt: $zip"
Write-Host 'Diese Datei bitte an Claude schicken.'
explorer.exe /select,"$zip"
Read-Host 'Enter zum Schliessen'
