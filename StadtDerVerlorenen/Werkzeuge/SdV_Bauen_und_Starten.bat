@echo off
REM Baut das Projekt mit Unreal 5.8 und startet danach den Editor.
REM UNGETESTET (in der Entwicklungsumgebung gibt es kein Windows).
setlocal
set "UE=C:\Program Files\Epic Games\UE_5.8"
set "ROOT=%~dp0.."
set "PROJ=%ROOT%\Unreal\StadtDerVerlorenen.uproject"
set "LOG=%ROOT%\build_log.txt"

if not exist "%UE%\Engine\Build\BatchFiles\Build.bat" (
  echo Unreal 5.8 nicht gefunden unter: %UE%
  echo Bitte den Pfad oben in dieser Datei anpassen.
  pause
  exit /b 1
)

echo Baue Stadt der Verlorenen ... das dauert ein paar Minuten.
call "%UE%\Engine\Build\BatchFiles\Build.bat" StadtDerVerlorenenEditor Win64 Development -Project="%PROJ%" -WaitMutex > "%LOG%" 2>&1
if errorlevel 1 (
  echo.
  echo BUILD FEHLGESCHLAGEN. Bitte die Datei build_log.txt an Claude schicken.
  start "" notepad "%LOG%"
  pause
  exit /b 1
)

echo BUILD ERFOLGREICH - starte den Editor ...
start "" "%UE%\Engine\Binaries\Win64\UnrealEditor.exe" "%PROJ%"
