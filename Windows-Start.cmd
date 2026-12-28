@echo off
setlocal
pushd "%~dp0" || exit /b 1
where py.exe >nul 2>nul
if errorlevel 1 goto python
py -3 local_server.py --open
goto done
:python
python local_server.py --open
:done
if errorlevel 1 pause
popd
endlocal
