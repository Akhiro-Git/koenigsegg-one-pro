@echo off
title One Pro website
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed to run this site. Get the LTS version from https://nodejs.org
  echo Then double-click this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo First run: installing the site's packages. This takes a minute or two.
  call npm install
  if errorlevel 1 (
    echo The install did not finish. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
echo.
echo The site opens at http://localhost:5173
echo Keep this window open while you use it. Close it to stop the site.
echo.
call npm run dev -- --port 5173 --strictPort --open
pause
