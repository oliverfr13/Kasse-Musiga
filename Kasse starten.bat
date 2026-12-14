@echo off
chcp 65001 >nul
title Musiga La Val - Kasse
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js ist nicht installiert.
  echo  Bitte von https://nodejs.org die LTS-Version installieren und diese Datei erneut starten.
  echo.
  pause
  exit /b 1
)
node server.js --oeffnen
echo.
echo  Die Kasse wurde beendet.
pause
