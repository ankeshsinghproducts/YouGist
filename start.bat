@echo off
rem Double-click to start YouGist and open it in your browser.
cd /d "%~dp0"
set URL=http://127.0.0.1:8765

curl -s -o nul -m 3 %URL%/api/videos && (
  echo YouGist is already running. Opening it in your browser.
  start "" %URL%
  exit /b 0
)

where python >nul 2>nul || (
  echo Python was not found. Install it from https://www.python.org/downloads/
  pause
  exit /b 1
)

python -c "import youtube_transcript_api" >nul 2>nul || python -m pip install -r requirements.txt || (
  echo The install failed. Check your internet connection and try again.
  pause
  exit /b 1
)

echo Keep this window open while you use YouGist. Close it to stop.
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & start %URL%"
python agent\server.py
pause
