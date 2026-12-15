@echo off
title Publish Tamara Hub for Agents (free permanent link)
cd /d "%~dp0"
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Publish_For_Agents.ps1"
if errorlevel 1 (
  echo.
  echo PUBLISH FAILED — see messages above.
  pause
  exit /b 1
)
echo.
pause
