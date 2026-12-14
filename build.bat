@echo off
REM build.bat - builds tagbis.exe from tagbis.l, tagbis.y, main.c and codegen.c, then runs input.tbs. Double-click it.
REM Phase: none itself; it builds phase 1 (tagbis.l), phases 2 to 4 (tagbis.y) and phase 5 (codegen.c).
REM CFG rules: none here; they are in tagbis.l and tagbis.y.
REM It also builds tide.exe, the terminal IDE, from terminal_ide.c. tide.exe only runs tagbis.exe.

where win_flex >nul 2>&1 || (echo Cannot find win_flex. Check that WinFlexBison is installed and on PATH. & goto failed)
where win_bison >nul 2>&1 || (echo Cannot find win_bison. Check that WinFlexBison is installed and on PATH. & goto failed)
where gcc >nul 2>&1 || (echo Cannot find gcc. Check that it is installed and on PATH. & goto failed)

echo [1/4] Lex:  tagbis.l  -^>  lex.yy.c
win_flex tagbis.l
if errorlevel 1 goto failed

echo [2/4] Yacc: tagbis.y  -^>  tagbis.tab.c + tagbis.tab.h
win_bison -d tagbis.y
if errorlevel 1 goto failed

echo [3/4] gcc:  lex.yy.c + tagbis.tab.c + main.c + codegen.c  -^>  tagbis.exe
gcc -Wall lex.yy.c tagbis.tab.c main.c codegen.c -o tagbis.exe
if errorlevel 1 goto failed

REM the terminal IDE is its own program: none of the compiler files are in it
echo [4/4] gcc:  terminal_ide.c  -^>  tide.exe
gcc -Wall terminal_ide.c -o tide.exe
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
