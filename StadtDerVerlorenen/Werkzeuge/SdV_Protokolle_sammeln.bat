@echo off
REM Startet das PowerShell-Skript daneben (ohne Ausfuehrungsrichtlinie aendern zu muessen).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0SdV_Protokolle_sammeln.ps1"
