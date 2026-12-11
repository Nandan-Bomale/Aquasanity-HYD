@echo off
setlocal EnableExtensions
title AquaSentry HYD - One-Click Launcher
color 0B

echo.
echo  ============================================================
echo   AquaSentry - Hyderabad Water-Loss Intelligence (HMWSSB)
echo  ============================================================
echo.

cd /d "%~dp0"

REM 1. Check Node.js and Python
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    pause
    exit /b 1
)

where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not in PATH.
    pause
    exit /b 1
)

REM 2. Install Backend Dependencies if missing
python -c "import fastapi, uvicorn, sklearn, pandas, numpy" >nul 2>&1
if errorlevel 1 (
    echo [1/4] Installing Python backend dependencies...
    pushd "%~dp0aquasentry-backend"
    pip install -r requirements.txt
    popd
) else (
    echo [1/4] Python backend dependencies already installed.
)

REM 3. Install Frontend Dependencies if missing
if not exist "%~dp0aquasentry\node_modules" (
    echo [2/4] Installing Next.js frontend dependencies...
    pushd "%~dp0aquasentry"
    call npm install
    popd
) else (
    echo [2/4] Frontend node_modules already installed.
)

REM 4. Start FastAPI Backend (Port 8000)
echo [3/4] Starting FastAPI Backend on http://localhost:8000 ...
start "AquaSentry Backend (8000)" cmd /k "cd /d ""%~dp0aquasentry-backend"" && python -m uvicorn main:app --host 0.0.0.0 --port 8000"

timeout /t 3 /nobreak > nul

REM 5. Start Next.js Frontend (Port 3000)
echo [4/4] Starting Next.js Frontend on http://localhost:3000 ...
start "AquaSentry Frontend (3000)" cmd /k "cd /d ""%~dp0aquasentry"" && set NEXT_PUBLIC_API_URL=http://localhost:8000 && npm run dev -- -p 3000"

timeout /t 5 /nobreak > nul

echo.
echo  ============================================================
echo   AQUASENTRY HYD IS RUNNING!
echo  ============================================================
echo   Web Portal: http://localhost:3000
echo   API Docs:   http://localhost:8000/docs
echo   API Health: http://localhost:8000/api/health
echo  ============================================================
echo.

start "" "http://localhost:3000"
pause
