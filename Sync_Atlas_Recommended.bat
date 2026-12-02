@echo off
cd /d "%~dp0"
echo ============================================================
echo Atlas recommended sync
echo  - Transfers SLA.xlsx = ONLY SLA authority
echo  - KB Ashry = knowledge / SOP only (never overrides SLA)
echo  - Macros .xlsx = Macro Library master (additions/updates)
echo ============================================================
echo.
echo [1/4] Syncing Macro Library from Downloads\Macros .xlsx ...
set "MACROS_XLSX_PATH=C:\Users\gasser.elashry\Downloads\Macros .xlsx"
python _sync_macros_from_xlsx.py
if errorlevel 1 goto fail
echo.
echo [2/4] Running ops sync...
python _ops_sync_recommended.py
if errorlevel 1 goto fail
echo.
echo [3/4] Embedding into index.html...
python _embed_store.py
if errorlevel 1 goto fail
echo.
echo [4/4] Patching ops UI + revision badge...
python _patch_ops_ui.py
if errorlevel 1 goto fail
echo.
echo DONE locally.
echo Next: run Publish_For_Agents.bat to push to agents.
echo Reports: _ops_sync_recommended_report.json
echo          _ops_kb_transfers_mismatch.json
echo.
pause
exit /b 0
:fail
echo FAILED. See Python errors above.
pause
exit /b 1
