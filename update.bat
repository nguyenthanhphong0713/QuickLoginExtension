@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul

set "REPO=nguyenthanhphong0713/QuickLoginExtension"
set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
set "SILENT=0"
if /I "%~1"=="--silent" set "SILENT=1"

echo ==================================================
echo   Lumi QuickLogin ERP - GitHub Release Updater
echo ==================================================
echo Thu muc: "%APP_DIR%"
echo.

if exist "%APP_DIR%\.git" (
    where git >nul 2>&1
    if !errorlevel! equ 0 (
        echo [1/2] Dang kiem tra va cap nhat qua Git...
        pushd "%APP_DIR%"
        git pull origin main --ff-only
        set "GIT_EXIT=!errorlevel!"
        popd
        if !GIT_EXIT! equ 0 (
            echo [2/2] Cap nhat thanh cong qua Git!
            goto :done_ok
        )
        echo [!] Git pull khong thanh cong, chuyen sang tai ZIP tu GitHub Release...
    )
)

echo [1/3] Dang lay thong tin Release moi nhat tu GitHub...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ErrorActionPreference = 'Stop';" ^
    "$repo = '%REPO%';" ^
    "$appDir = '%APP_DIR%';" ^
    "$headers = @{ 'User-Agent' = 'LumiQuickLoginUpdater/1.0' };" ^
    "$rel = Invoke-RestMethod -Uri ('https://api.github.com/repos/' + $repo + '/releases/latest') -Headers $headers;" ^
    "$tag = $rel.tag_name;" ^
    "$zipUrl = $null;" ^
    "if ($rel.assets -and $rel.assets.Count -gt 0) { $zipAsset = $rel.assets | Where-Object { $_.name -like '*.zip' } | Select-Object -First 1; if ($zipAsset) { $zipUrl = $zipAsset.browser_download_url } }" ^
    "if (-not $zipUrl) { $zipUrl = $rel.zipball_url }" ^
    "Write-Host ('Phien ban Release moi nhat: ' + $tag);" ^
    "$tmpRoot = Join-Path $env:TEMP ('ql_update_' + [Guid]::NewGuid().ToString('N'));" ^
    "$zipPath = Join-Path $tmpRoot 'release.zip';" ^
    "$extractDir = Join-Path $tmpRoot 'extract';" ^
    "New-Item -ItemType Directory -Path $extractDir -Force | Out-Null;" ^
    "Write-Host '[2/3] Dang tai goi cap nhat...';" ^
    "Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -Headers $headers;" ^
    "Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force;" ^
    "$srcDir = $extractDir;" ^
    "$manifestHere = Test-Path (Join-Path $extractDir 'manifest.json');" ^
    "if (-not $manifestHere) { $sub = Get-ChildItem -Path $extractDir -Directory | Select-Object -First 1; if ($sub) { $srcDir = $sub.FullName } }" ^
    "Write-Host '[3/3] Dang ghi de tep moi (giu lai config.json hien tai)...';" ^
    "$hasConfig = Test-Path (Join-Path $appDir 'config.json');" ^
    "Get-ChildItem -Path $srcDir -Force | ForEach-Object {" ^
    "  if ($_.Name -eq 'config.json' -and $hasConfig) { return }" ^
    "  if ($_.Name -eq '.git') { return }" ^
    "  $dest = Join-Path $appDir $_.Name;" ^
    "  if ($_.PSIsContainer) { Copy-Item -Path $_.FullName -Destination $appDir -Recurse -Force } else { Copy-Item -Path $_.FullName -Destination $dest -Force }" ^
    "};" ^
    "Remove-Item -Path $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue;" ^
    "Write-Host ('Hoan tat cap nhat len ' + $tag + '!')"

if !errorlevel! neq 0 (
    echo.
    echo [LOI] Khong the cap nhat tu GitHub Release. Vui long kiem tra ket noi mang hoac thu lai.
    if "%SILENT%"=="0" pause
    exit /b 1
)

:done_ok
echo.
echo Vui long bam Reload tai chrome://extensions/ de ap dung phien ban moi.
if "%SILENT%"=="0" pause
exit /b 0
