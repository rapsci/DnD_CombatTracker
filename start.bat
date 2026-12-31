@echo off
title DnD Combat Tracker - zum Beenden dieses Fenster schliessen
cd /d "%~dp0"
if not exist node_modules call npm.cmd install
call npm.cmd run dev -- --open 
pause
