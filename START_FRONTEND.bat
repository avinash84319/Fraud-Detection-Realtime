@echo off
title Fraud Detection - Frontend (Port 3000)
echo ============================================
echo  Fraud Detection Frontend - React/Vite
echo  Transactor: http://localhost:3000/transactor
echo  Admin:      http://localhost:3000/admin
echo  Banker:     http://localhost:3000/banker
echo ============================================
echo.
cd /d "%~dp0frontend"
set PATH=C:\Program Files\nodejs;%PATH%
npm run dev
pause
