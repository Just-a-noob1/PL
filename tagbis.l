/* tagbis.l - turns characters into tokens for the parser (and lists each token for the web page).
   Phase 1: lexical analysis
   CFG rules: <newline>, keywords, <integer>, <identifier>, <string_literal>, <character_literal>, operators */
%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tagbis.tab.h"

extern int line_no, seen_sugod, seen_tapos;   /* defined in tagbis.y */
extern int ide_mode, token_count;             /* defined in tagbis.y */
void lex_error(const char *message);          /* defined in tagbis.y */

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
    return "?";   /* only if a token is added to %token but not here */
}

/* every token passes through here on its way to the parser: it is counted, and in IDE mode
   printed as TOKEN, line, type, text. If the parser stops early, the rest is never read or listed. */
static int token(int type) {
    const char *text = yytext;
    if (type == NEWLINE) text = "";   /* the text of a NEWLINE is the line break itself */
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
[0-9]+                  { if (yyleng > 10 || atoll(yytext) > 2147483647) { lex_error("Number too big"); return token(BAD); }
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
