@echo off
title DnD Combat Tracker - zum Beenden dieses Fenster schliessen
cd /d "%~dp0"
if not exist node_modules call npm.cmd install
call npm.cmd run build || goto end
call npm.cmd run preview -- --host --open --port 5173 --strictPort
:end
pause
