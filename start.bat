@echo off
title MortgageCalc - Local Dev

echo ============================================
echo  MortgageCalc - Starting Local Development
echo ============================================
echo.

echo [1/2] Installing Node dependencies...
cd frontend
call npm install

echo [2/2] Starting development server...
echo.
echo  App will open at: http://localhost:5173
echo.
echo  Press Ctrl+C to stop the server.
echo.

start "" "http://localhost:5173"
call npm run dev

pause
