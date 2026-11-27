@echo off
title Fraud Detection - Full Launcher
echo ============================================
echo  Fraud Detection System - Full Launcher
echo ============================================
echo.
echo Starting Backend in new window...
start "Fraud Backend" cmd /k "%~dp0START_BACKEND.bat"

ping 127.0.0.1 -n 4 >nul

echo Starting Frontend in new window...
start "Fraud Frontend" cmd /k "%~dp0START_FRONTEND.bat"

ping 127.0.0.1 -n 4 >nul

echo Opening browser tabs...
start "" "http://localhost:3000/transactor"
ping 127.0.0.1 -n 2 >nul
start "" "http://localhost:3000/admin"
ping 127.0.0.1 -n 2 >nul
start "" "http://localhost:3000/banker"
ping 127.0.0.1 -n 2 >nul
start "" "http://localhost:3000/dashboard"
ping 127.0.0.1 -n 2 >nul
start "" "http://localhost:3000/batch"

echo.
echo Done! Two terminal windows are running the servers.
pause
