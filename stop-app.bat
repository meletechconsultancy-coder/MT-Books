@echo off
setlocal EnableDelayedExpansion
title MT Books - Stop Server
color 0C
cls

echo.
echo  ================================================
echo    MT Books - Stopping Server
echo  ================================================
echo.

cd /d "%~dp0"

set STOPPED=0

:: Kill only the process listening on port 5000
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":5000 " ^| findstr "LISTENING"') do (
    echo  Stopping process on port 5000 (PID %%a)...
    taskkill /F /PID %%a >nul 2>&1
    if !errorlevel! EQU 0 set STOPPED=1
)

if "!STOPPED!"=="1" (
    echo  [OK] Server stopped.
) else (
    echo  [INFO] No server was running on port 5000.
)

echo.
echo  Run start-app.bat to start again.
echo.
pause
endlocal
