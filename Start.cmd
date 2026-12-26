@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
title Personal Hub
set NEXT_TELEMETRY_DISABLED=1
if not exist "scripts\launch.mjs" (
  echo Extract the entire ZIP before starting.
  goto failed
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if not errorlevel 1 goto run
echo This app needs Node.js 24 or newer.
where.exe winget.exe >nul 2>&1
if errorlevel 1 goto node
choice /C YN /M "Install or upgrade Node.js LTS with Windows Package Manager"
if errorlevel 2 exit /b 1
winget.exe install --id OpenJS.NodeJS.LTS -e --source winget
set "PATH=%ProgramFiles%\nodejs;%PATH%"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto node
:run
node scripts\launch.mjs
if errorlevel 1 goto failed
exit /b 0
:node
echo Install Node.js LTS from https://nodejs.org/ then open Start.cmd again.
:failed
pause
exit /b 1
