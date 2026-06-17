@echo off
setlocal EnableDelayedExpansion
title MT Books - Payroll & Petty Cash
color 0A
cls

echo.
echo  ================================================
echo    MT Books
echo    Payroll & Petty Cash System
echo    Developed by MeleTech Consultancy
echo  ================================================
echo.

cd /d "%~dp0"

:: ── Locate Node.js (PATH or common install folders) ─────
set "NODE_EXE="
set "NPM_CMD="

where node >nul 2>&1
if !errorlevel! EQU 0 (
    set "NODE_EXE=node"
    set "NPM_CMD=npm"
    goto :NODE_FOUND
)

if exist "%ProgramFiles%\nodejs\node.exe" (
    set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
    set "NPM_CMD=%ProgramFiles%\nodejs\npm.cmd"
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
    goto :NODE_FOUND
)

if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
    set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
    set "NPM_CMD=%LOCALAPPDATA%\Programs\nodejs\npm.cmd"
    set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
    goto :NODE_FOUND
)

if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
    set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
    set "NPM_CMD=%ProgramFiles(x86)%\nodejs\npm.cmd"
    set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
    goto :NODE_FOUND
)

color 0C
echo  [ERROR] Node.js is NOT installed or could not be found.
echo.
echo  SOLUTION:
echo    1. Go to https://nodejs.org
echo    2. Download the LTS version
echo    3. Run the installer and tick "Add to PATH"
echo    4. Close this window, then double-click start-app.bat again
echo.
echo  If Node is already installed, try restarting your computer once.
echo.
pause
exit /b 1

:NODE_FOUND
for /f "tokens=*" %%v in ('"%NODE_EXE%" --version 2^>nul') do set NODE_VER=%%v
echo  Node.js : !NODE_VER!   [OK]

:: ── Check if already running ─────────────────────────────
netstat -ano 2>nul | findstr ":5000 " | findstr "LISTENING" >nul
if !errorlevel! EQU 0 (
    echo  Server  : Already running on port 5000
    echo.
    echo  Opening browser...
    timeout /t 2 /nobreak >nul
    start "" "http://localhost:5000"
    echo.
    echo  To stop the server run stop-app.bat
    echo  Press any key to close this window.
    pause >nul
    exit /b 0
)

:: ── Install node_modules if missing ──────────────────────
if not exist "node_modules\express\index.js" (
    echo  Modules : Installing dependencies - please wait...
    call "%NPM_CMD%" install
    if !errorlevel! NEQ 0 (
        color 0C
        echo.
        echo  [ERROR] npm install failed.
        echo  Make sure you have internet access and try again.
        pause
        exit /b 1
    )
    echo  Modules : Installed   [OK]
) else (
    echo  Modules : Found       [OK]
)

:: ── Create folders ───────────────────────────────────────
if not exist "logs" mkdir logs
if not exist "db" mkdir db

:: ── Start the server ─────────────────────────────────────
echo.
echo  Starting server - please wait up to 30 seconds...
echo.

start "MT Books - Server" "%NODE_EXE%" server.js

:: ── Wait for server to respond ───────────────────────────
echo  Waiting for server to be ready...
set ATTEMPTS=0

:WAIT_LOOP
set /a ATTEMPTS+=1
timeout /t 2 /nobreak >nul

powershell -NoProfile -NonInteractive -Command "try { (Invoke-WebRequest -Uri 'http://localhost:5000/api/health' -UseBasicParsing -TimeoutSec 2).StatusCode | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
if !errorlevel! EQU 0 goto :SERVER_READY

if !ATTEMPTS! LSS 15 goto :WAIT_LOOP

color 0E
echo.
echo  [WARNING] Server did not respond after 30 seconds.
echo  Check the "MT Books - Server" window for error messages.
echo  The browser will open anyway - try refreshing after a moment.
echo.
goto :OPEN_BROWSER

:SERVER_READY
echo  Server  : READY          [OK]

:OPEN_BROWSER
echo.
echo  ================================================
echo    URL  : http://localhost:5000
echo    Log  : logs\service.log
echo  ================================================
echo.
echo  The server window must stay open while you use the app.
echo  To stop: close the server window OR run stop-app.bat
echo.
start "" "http://localhost:5000"

echo  Press any key to close this launcher window.
pause >nul
endlocal
