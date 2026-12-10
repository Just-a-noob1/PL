%{
/* tagbis.l - Lex file for the Tagbis programming language
   Turns characters into the CAPS tokens used by the grammar.
   Matches "Production for string literals", "character literals",
   "identifiers and integers" and "letters, digits and newline". */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tagbis.tab.h"

extern int line_no;                  /* line of the current token        */
extern void lex_error(const char *msg);
extern int seen_sugod, seen_tapos;   /* used for clearer error messages  */
static int pending_nl = 0;           /* move to the next line on next token */

#define YY_USER_ACTION if (pending_nl) { line_no++; pending_nl = 0; }
%}

%option noyywrap

%%

[ \t\r]+                ;   /* spaces and tabs are skipped */

\n                      { pending_nl = 1; return NEWLINE; }

"sugod"                 { seen_sugod = 1; return SUGOD; }
"tapos"                 { seen_tapos = 1; return TAPOS; }
"himo"                  { return HIMO; }
"ipakita"               { return IPAKITA; }

[0-9]+\.[0-9]+          { lex_error("Decimals not allowed"); return BAD; }
[0-9]+                  { yylval.num = atol(yytext); return NUM; }
[a-zA-Z][a-zA-Z0-9]*    { yylval.str = strdup(yytext); return ID; }

\"[^"\n]*\"             { yylval.str = strdup(yytext); return STRING; }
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
