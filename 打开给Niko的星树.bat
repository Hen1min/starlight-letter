@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PORT=8099
set "SITE=%~dp0Aurora-Noel\dist"

if not exist "%SITE%\index.html" (
  echo.
  echo 还没有构建页面。请先在 Aurora-Noel 文件夹里运行 npm run build。
  pause
  exit /b 1
)

where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo 没有找到 Python。请在 Aurora-Noel 文件夹里运行 npm run preview。
  pause
  exit /b 1
)

echo.
echo 正在点亮给 Niko 的星树：http://127.0.0.1:%PORT%/
echo 关闭这个窗口就会停止本地预览。
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 1200; Start-Process 'http://127.0.0.1:%PORT%/'"
python -m http.server %PORT% --bind 127.0.0.1 --directory "%SITE%"
