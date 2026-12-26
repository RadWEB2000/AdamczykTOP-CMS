@echo off
cd /d "%~dp0"
if not exist node_modules (call npm.cmd ci || exit /b 1)
if not exist dist\index.html (call npm.cmd run build || exit /b 1)
node server/index.mjs
