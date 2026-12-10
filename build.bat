@echo off
REM build.bat - builds and runs the Tagbis interpreter
REM Usage: double-click, or type  build  in Command Prompt inside this folder
REM Works with Flex Windows (Lex and Yacc), WinFlexBison, or any flex/bison on PATH.

set LEX=
where win_flex >nul 2>&1 && set LEX=win_flex
if not defined LEX where flex >nul 2>&1 && set LEX=flex
if not defined LEX where lex >nul 2>&1 && set LEX=lex
if not defined LEX (echo Cannot find flex / lex. Check that it is installed and on PATH. & goto failed)

set YACC=
where win_bison >nul 2>&1 && set YACC=win_bison
if not defined YACC where bison >nul 2>&1 && set YACC=bison
if not defined YACC where yacc >nul 2>&1 && set YACC=yacc
if not defined YACC (echo Cannot find bison / yacc. Check that it is installed and on PATH. & goto failed)

where gcc >nul 2>&1 || (echo Cannot find gcc. Check that it is installed and on PATH. & goto failed)

echo Using: %LEX%, %YACC%, gcc
echo.
echo [1/3] Lex:  tagbis.l  -^>  lex.yy.c
%LEX% tagbis.l
if errorlevel 1 goto failed

echo [2/3] Yacc: tagbis.y  -^>  tagbis.tab.c + tagbis.tab.h
%YACC% -d tagbis.y
if errorlevel 1 goto failed

echo [3/3] gcc:  compiling tagbis.exe
gcc lex.yy.c tagbis.tab.c -o tagbis.exe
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
