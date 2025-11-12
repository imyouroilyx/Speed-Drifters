@echo off
REM Sets the title of the Command Prompt window
title Speed Drifters Bot Manager

REM Clears the screen for a clean look
cls

echo ===================================================
echo      Starting Speed Drifters Bot Service
echo ===================================================
echo.

echo [STEP 1 of 2] Registering and updating slash commands with Discord...
echo Please wait...
echo.

REM Runs the command deployment script
node deploy-commands.js

echo.
echo ---------------------------------------------------
echo.
echo [STEP 2 of 2] Commands updated. Starting the main bot process...
echo.

REM Runs the main bot script
node index.js

echo.
echo The bot process has stopped. Press any key to close this window.
pause >nul