@echo off
cd /d "%~dp0"
echo Syncing Macro Library from Downloads\Macros .xlsx ...
set "MACROS_XLSX_PATH=C:\Users\gasser.elashry\Downloads\Macros .xlsx"
python _sync_macros_from_xlsx.py
if errorlevel 1 goto fail
echo Embedding into index.html ...
python _embed_store.py
if errorlevel 1 goto fail
if exist _scrub_filenames_from_ui.py python _scrub_filenames_from_ui.py
echo.
echo DONE. Refresh Atlas / publish when ready.
echo Source: %MACROS_XLSX_PATH%
pause
exit /b 0
:fail
echo FAILED. Check Python errors above.
pause
exit /b 1
