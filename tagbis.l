
%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tagbis.tab.h"

/* defined in parser file */
extern int line_no, seen_sugod, seen_tapos;
extern int ide_mode, token_count;
void lex_error(const char *message);

/* Bison reads one token ahead, so a new line is counted when the next token starts. */
static int pending_nl = 0;
#define YY_USER_ACTION if (pending_nl) { line_no++; pending_nl = 0; }

/* the name of a token type, for the TOKEN lines: one case for each %token in tagbis.y */
static const char *token_name(int type) {
    switch (type) {
    case SUGOD:    return "SUGOD";
    case TAPOS:    return "TAPOS";
    case HIMO:     return "HIMO";
    case IPAKITA:  return "IPAKITA";
    case ASSIGN:   return "ASSIGN";
    case PLUS:     return "PLUS";
    case MINUS:    return "MINUS";
    case MUL:      return "MUL";
    case DIV:      return "DIV";
    case LPAREN:   return "LPAREN";
    case RPAREN:   return "RPAREN";
    case NEWLINE:  return "NEWLINE";
    case NUM:      return "NUM";
    case ID:       return "ID";
    case STRING:   return "STRING";
    case CHAR_LIT: return "CHAR_LIT";
    case BAD:      return "BAD";
    }
    return "?";
}


static int token(int type) {
    const char *text = yytext;
    if (type == NEWLINE) text = "";
    token_count++;
    if (ide_mode) printf("TOKEN\t%d\t%s\t%s\n", line_no, token_name(type), text);
    return type;
}
%}

%option noyywrap nounput noinput

%%

[ \t\r]+                ;
\n                      { pending_nl = 1; return token(NEWLINE); }

"sugod"                 { seen_sugod = 1; return token(SUGOD); }
"tapos"                 { seen_tapos = 1; return token(TAPOS); }
"himo"                  { return token(HIMO); }
"ipakita"               { return token(IPAKITA); }

[0-9]+\.[0-9]+          { lex_error("Decimals not allowed"); return token(BAD); }
[0-9]+                  { /* at most 32767, so DADDIU can load it; strtol stops at its own limit if the number is very long */
                          if (strtol(yytext, NULL, 10) > 32767) { lex_error("Number too big"); return token(BAD); }
                          yylval.num = atoi(yytext); return token(NUM); }
[a-zA-Z][a-zA-Z0-9]*    { yylval.str = strdup(yytext); return token(ID); }

\"[^"\n]*\"             { yylval.str = strdup(yytext + 1); yylval.str[yyleng - 2] = '\0'; return token(STRING); }
\"[^"\n]*               { lex_error("Missing closing \""); return token(BAD); }
\'[^'\n]\'              { yylval.ch = yytext[1]; return token(CHAR_LIT); }
\'[^'\n]*\'?            { lex_error("A character literal holds exactly one character"); return token(BAD); }

"="                     { return token(ASSIGN); }
"+"                     { return token(PLUS); }
"-"                     { return token(MINUS); }
"*"                     { return token(MUL); }
"/"                     { return token(DIV); }
"("                     { return token(LPAREN); }
")"                     { return token(RPAREN); }

.                       { lex_error("Invalid Character"); return token(BAD); }

%%
