@echo off
setlocal EnableExtensions
chcp 65001 >nul

set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
set "HOST_NAME=com.lumi.quicklogin.updater"
set "HOST_MANIFEST=%APP_DIR%\%HOST_NAME%.json"
set "HOST_BAT=%APP_DIR%\updater-host.bat"

echo ==================================================
echo   Cai dat Native Messaging Updater (1 lan duy nhat)
echo ==================================================
echo.
set /p "EXT_ID=Nhap Extension ID (copy tu chrome://extensions): "
if "%EXT_ID%"=="" (
    echo [LOI] Extension ID khong duoc de trong!
    pause
    exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$manifest = @{ name = '%HOST_NAME%'; description = 'Lumi QuickLogin ERP Updater Host'; path = '%HOST_BAT%'; type = 'stdio'; allowed_origins = @('chrome-extension://%EXT_ID%/') };" ^
    "$manifest | ConvertTo-Json -Depth 4 | Set-Content -Path '%HOST_MANIFEST%' -Encoding UTF8"

reg add "HKCU\Software\Google\Chrome\NativeMessagingHosts\%HOST_NAME%" /ve /t REG_SZ /d "%HOST_MANIFEST%" /f >nul
reg add "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\%HOST_NAME%" /ve /t REG_SZ /d "%HOST_MANIFEST%" /f >nul

echo.
echo [OK] Da dang ky Native Messaging Host cho Chrome va Edge!
echo Tu nay ban co the bam nut "Cap nhat ngay" ngay trong Popup Extension.
pause
