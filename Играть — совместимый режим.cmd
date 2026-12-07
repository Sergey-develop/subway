@echo off
setlocal
set "chrome=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%chrome%" set "chrome=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%chrome%" set "chrome=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not exist "%chrome%" exit /b 1
start "" "%chrome%" --user-data-dir="%LocalAppData%\KitayGorodRun\HardwareOpenGL" --no-first-run --no-default-browser-check --use-angle=gl --window-size=1280,800 "%~dp0index.html"
