/* tagbis.l - the Tagbis lexer: turns the characters of a program into tokens for the parser.
   Phase 1: lexical analysis (lexical errors are reported here).
   CFG rules: <newline>, keywords, <integer>, <identifier>, <string_literal>, <character_literal>, operators. */
%{
#include <stdlib.h>
#include <string.h>
#include <limits.h>
#include "tagbis.tab.h"

extern int line_no;                    /* the line being read (defined in tagbis.y)  */
extern int seen_sugod, seen_tapos;     /* used by yyerror for clearer messages        */
void lex_error(const char *message);   /* prints a lexical error (defined in tagbis.y) */

/* Bison reads one token ahead, so I count a new line only when the next token
   arrives; otherwise error line numbers would be one too high.
   pending_nl = 1 means: a newline was read, move to the next line at the next token. */
static int pending_nl = 0;
#define YY_USER_ACTION if (pending_nl) { line_no++; pending_nl = 0; }
%}

%option noyywrap nounput noinput

%%

    /* spaces, tabs and \r (Windows line endings) only separate tokens */
[ \t\r]+                ;

    /* <newline> */
\n                      { pending_nl = 1; return NEWLINE; }

    /* keywords. Flex always takes the longest match; when two rules match the same
       text, the first rule wins. So "sugod" is a keyword, but "sugodx" is a name. */
"sugod"                 { seen_sugod = 1; return SUGOD; }
"tapos"                 { seen_tapos = 1; return TAPOS; }
"himo"                  { return HIMO; }
"ipakita"               { return IPAKITA; }

    /* a number with a decimal point, like 3.5: Tagbis has whole numbers only */
[0-9]+\.[0-9]+          { lex_error("Decimals not allowed"); return BAD; }

    /* <integer> -> one or more digits; it must fit in 32 bits (INT_MAX = 2147483647) */
[0-9]+                  {
                            long long value = atoll(yytext);
                            if (yyleng > 10 || value > INT_MAX) { lex_error("Number too big"); return BAD; }
                            yylval.num = (int)value;
                            return NUM;
                        }

    /* <identifier> -> a letter, then letters or digits */
[a-zA-Z][a-zA-Z0-9]*    { yylval.str = strdup(yytext); return ID; }

    /* <string_literal> -> " any characters except " and newline "
       The two quote marks are removed here, so the parser can print the text as it is. */
\"[^"\n]*\"             { yylval.str = strdup(yytext + 1); yylval.str[yyleng - 2] = '\0'; return STRING; }

    /* a string with no closing quote on its line */
\"[^"\n]*               { lex_error("Missing closing \""); return BAD; }

    /* <character_literal> -> ' exactly one character (not ' and not newline) ' */
\'[^'\n]\'              { yylval.ch = yytext[1]; return CHAR_LIT; }

    /* '' or 'AB' or a ' with no closing quote */
\'[^'\n]*\'?            { lex_error("A character literal holds exactly one character"); return BAD; }

    /* operators and parentheses used by <assignment>, <expression>, <term> and <factor> */
"="                     { return ASSIGN; }
"+"                     { return PLUS; }
"-"                     { return MINUS; }
"*"                     { return MUL; }
"/"                     { return DIV; }
"("                     { return LPAREN; }
")"                     { return RPAREN; }

    /* any other character is not part of Tagbis */
.                       { lex_error("Invalid Character"); return BAD; }

%%

