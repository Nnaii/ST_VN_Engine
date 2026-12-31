@echo off
chcp 65001 >nul
setlocal EnableExtensions

if "%~1"=="" (
    echo Drag and drop a PNG/JPG sprite onto this .bat file, or run:
    echo Перетащите PNG/JPG-спрайт на этот .bat-файл или запустите:
    echo   cutout_sprite.bat "input.jpg" ["output.png"] [extra PowerShell flags]
    echo.
    echo Example / Пример:
    echo   cutout_sprite.bat "hero.jpg" "hero.png" -Threshold 240 -PadBottom 0 -PreviewDark "hero_dark.png"
    echo.
    pause
    exit /b 1
)

set "SCRIPT_DIR=%~dp0"
set "IN_FILE=%~1"
shift

set "OUT_FILE="
if not "%~1"=="" (
    set "NEXT_ARG=%~1"
    if not "%NEXT_ARG:~0,1%"=="-" (
        set "OUT_FILE=%~1"
        shift
    )
)

if "%OUT_FILE%"=="" (
    set "OUT_FILE=%~dpn1_cutout.png"
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%cutout_sprite.ps1" -InputPath "%IN_FILE%" -OutputPath "%OUT_FILE%" %1 %2 %3 %4 %5 %6 %7 %8 %9
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo Failed with exit code %EXIT_CODE%. / Ошибка с кодом %EXIT_CODE%.
    pause
)
exit /b %EXIT_CODE%
