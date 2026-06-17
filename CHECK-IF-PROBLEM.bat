@echo off
setlocal EnableDelayedExpansion
title MT Books - Diagnostics
cls

echo.
echo  ================================================
echo    MT Books - System Diagnostics
echo  ================================================
echo.

cd /d "%~dp0"
set PASS=1

:: Check 1 - Node.js
set "NODE_EXE="
where node >nul 2>&1 && set "NODE_EXE=node"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"

if defined NODE_EXE (
    for /f "tokens=*" %%v in ('"%NODE_EXE%" --version 2^>nul') do echo  [OK]  Node.js %%v is installed
) else (
    echo  [FAIL] Node.js is NOT installed
    echo         Fix: Download from https://nodejs.org ^(LTS version^)
    echo         Tick "Add to PATH" during install, then run start-app.bat again
    set PASS=0
)

echo.

:: Check 2 - node_modules
if exist "node_modules\express\index.js" (
    echo  [OK]  node_modules are present
) else (
    echo  [FAIL] node_modules missing
    echo         Fix: Run start-app.bat ^(it will install automatically^)
    set PASS=0
)

echo.

:: Check 3 - server.js
if exist "server.js" (
    echo  [OK]  server.js found
) else (
    echo  [FAIL] server.js not found - wrong folder?
    set PASS=0
)

:: Check 4 - Is server running?
echo.
netstat -ano 2>nul | findstr ":5000 " | findstr "LISTENING" >nul
if !errorlevel! EQU 0 (
    echo  [OK]  Server IS running on port 5000
    echo         Open: http://localhost:5000
) else (
    echo  [INFO] Server is NOT running on port 5000
    echo         Run start-app.bat to start it
)

echo.
echo  ================================================

if "!PASS!"=="1" (
    echo   All checks passed! Run start-app.bat
) else (
    echo   Fix the issues above then run start-app.bat
)

echo  ================================================
echo.
pause
endlocal
