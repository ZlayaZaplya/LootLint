@echo off
cd /d "%~dp0"
set "PYTHON_CMD=py"
where py >nul 2>&1 || set "PYTHON_CMD=python"
echo Broken data - expect 5 errors
%PYTHON_CMD% lootlint.py examples/broken/items.json examples/broken/tables.json
echo Corrected data - expect OK
%PYTHON_CMD% lootlint.py examples/good/items.json examples/good/tables.json
echo Simulating 100000 garage openings
%PYTHON_CMD% lootlint.py examples/good/items.json examples/good/tables.json --simulate 100000 --seed 42
pause
