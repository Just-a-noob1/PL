/* tagbis.l - turns characters into tokens for the parser.
   Phase 1: lexical analysis
   CFG rules: <newline>, keywords, <integer>, <identifier>, <string_literal>, <character_literal>, operators */
%{
#include <stdlib.h>
#include <string.h>
#include "tagbis.tab.h"

extern int line_no, seen_sugod, seen_tapos;   /* defined in tagbis.y */
void lex_error(const char *message);          /* defined in tagbis.y */

/* Bison reads one token ahead, so a new line is counted when the next token starts. */
static int pending_nl = 0;
#define YY_USER_ACTION if (pending_nl) { line_no++; pending_nl = 0; }
%}

%option noyywrap nounput noinput

%%

[ \t\r]+                ;
\n                      { pending_nl = 1; return NEWLINE; }

"sugod"                 { seen_sugod = 1; return SUGOD; }
"tapos"                 { seen_tapos = 1; return TAPOS; }
"himo"                  { return HIMO; }
"ipakita"               { return IPAKITA; }

[0-9]+\.[0-9]+          { lex_error("Decimals not allowed"); return BAD; }
[0-9]+                  { if (yyleng > 10 || atoll(yytext) > 2147483647) { lex_error("Number too big"); return BAD; }
                          yylval.num = atoi(yytext); return NUM; }
[a-zA-Z][a-zA-Z0-9]*    { yylval.str = strdup(yytext); return ID; }

\"[^"\n]*\"             { yylval.str = strdup(yytext + 1); yylval.str[yyleng - 2] = '\0'; return STRING; }
\"[^"\n]*               { lex_error("Missing closing \""); return BAD; }
\'[^'\n]\'              { yylval.ch = yytext[1]; return CHAR_LIT; }
\'[^'\n]*\'?            { lex_error("A character literal holds exactly one character"); return BAD; }

"="                     { return ASSIGN; }
"+"                     { return PLUS; }
"-"                     { return MINUS; }
"*"                     { return MUL; }
"/"                     { return DIV; }
"("                     { return LPAREN; }
")"                     { return RPAREN; }

.                       { lex_error("Invalid Character"); return BAD; }

%%
