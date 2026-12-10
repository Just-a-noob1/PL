@echo off
REM build.bat - builds tagbis.exe from tagbis.l and tagbis.y, then runs input.tbs. Double-click it.
REM Phase: none itself; it builds phase 1 (tagbis.l) and phases 2 to 4 (tagbis.y).
REM CFG rules: none here; they are in tagbis.l and tagbis.y.

where win_flex >nul 2>&1 || (echo Cannot find win_flex. Check that WinFlexBison is installed and on PATH. & goto failed)
where win_bison >nul 2>&1 || (echo Cannot find win_bison. Check that WinFlexBison is installed and on PATH. & goto failed)
where gcc >nul 2>&1 || (echo Cannot find gcc. Check that it is installed and on PATH. & goto failed)

echo [1/3] Lex:  tagbis.l  -^>  lex.yy.c
win_flex tagbis.l
if errorlevel 1 goto failed

echo [2/3] Yacc: tagbis.y  -^>  tagbis.tab.c + tagbis.tab.h
win_bison -d tagbis.y
if errorlevel 1 goto failed

echo [3/3] gcc:  lex.yy.c + tagbis.tab.c  -^>  tagbis.exe
gcc -Wall lex.yy.c tagbis.tab.c -o tagbis.exe
if errorlevel 1 goto failed

echo.
echo Build OK. Running input.tbs:
echo ------------------------------------------
tagbis.exe < input.tbs
echo ------------------------------------------
pause
goto :eof

:failed
echo.
echo Build FAILED - read the message above.
pause
