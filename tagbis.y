%code requires {
/* A Tagbis value: a whole number or a single character */
typedef struct {
    int  is_char;    /* 1 = character, 0 = integer       */
    long n;          /* the number, or the character code */
} Value;
}

%code {
/* tagbis.y - Yacc file for the Tagbis programming language
   Each rule below is one production from the Tagbis CFG. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int yylex(void);
void yyerror(const char *msg);

int line_no  = 1;   /* line being processed (kept by the lexer)  */
int line_err = 0;   /* 1 = this line already reported an error   */
int seen_sugod = 0, seen_tapos = 0;   /* set by the lexer           */

/* ---- variable table: name, type, value ---- */
#define MAX_VARS 256
static char *var_name[MAX_VARS];
static Value var_value[MAX_VARS];
static int   var_count = 0;

static int find_var(const char *name) {
    int i;
    for (i = 0; i < var_count; i++)
        if (strcmp(var_name[i], name) == 0) return i;
    return -1;
}

/* print an error once per line, then mark the line as failed */
static void report(const char *fmt, const char *arg) {
    if (line_err) return;
    printf("LINE %d: Sayop (", line_no);
    printf(fmt, arg);
    printf(")\n");
    line_err = 1;
}

void lex_error(const char *msg) { report("%s", msg); }

static Value make_num(long n)  { Value v; v.is_char = 0; v.n = n; return v; }
static Value make_char(char c) { Value v; v.is_char = 1; v.n = (unsigned char)c; return v; }

static void show(Value v) {
    if (line_err) return;
    if (v.is_char) printf("%c\n", (char)v.n);
    else           printf("%ld\n", v.n);
}

/* + - * / work on integers only */
static Value arith(Value a, char op, Value b) {
    if (a.is_char || b.is_char) {
        report("%s", "Cannot do arithmetic with a character");
        return make_num(0);
    }
    switch (op) {
        case '+': return make_num(a.n + b.n);
        case '-': return make_num(a.n - b.n);
        case '*': return make_num(a.n * b.n);
        default:
            if (b.n == 0) { report("%s", "Division by zero"); return make_num(0); }
            return make_num(a.n / b.n);      /* C rounds toward zero: 7 / 2 = 3 */
    }
}

static void declare(char *name, Value v) {
    if (line_err) return;
    if (find_var(name) >= 0)         { report("%s already declared", name); return; }
    if (var_count >= MAX_VARS)       { report("%s", "Too many variables"); return; }
    var_name[var_count]  = name;
    var_value[var_count] = v;
    var_count++;
}

static void assign(char *name, Value v) {
    int i;
    if (line_err) return;
    i = find_var(name);
    if (i < 0) { report("Undeclared variable %s", name); return; }
    if (var_value[i].is_char != v.is_char) {
        report(var_value[i].is_char ? "%s holds a character, not a number"
                                    : "%s holds a number, not a character", name);
        return;
    }
    var_value[i] = v;
}
}

%union {
    long  num;
    char *str;
    char  ch;
    Value val;
}

/* ---- terminals (tokens), written in CAPS ---- */
%token SUGOD TAPOS HIMO IPAKITA
%token ASSIGN PLUS MINUS MUL DIV LPAREN RPAREN NEWLINE
%token <num> NUM
%token <str> ID STRING
%token <ch>  CHAR_LIT
%token BAD                      /* bad input found by the lexer */

%type <val> expression term factor

%%

/* <program> -> sugod <newline> <body> tapos
   (end_lines lets the file end with extra Enter presses after tapos) */
program
    : SUGOD NEWLINE body TAPOS end_lines
    ;

end_lines
    : NEWLINE end_lines
    | /* empty */
    ;

/* <body> -> <line> <body> | empty */
body
    : line body
    | /* empty */
    ;

/* <line> -> <statement> <newline> | <newline> */
line
    : statement NEWLINE          { line_err = 0; }
    | NEWLINE
    | error NEWLINE              { yyerrok; line_err = 0; }   /* skip a bad line */
    ;

/* <statement> -> <var_declaration> | <assignment> | <print_statement> | <expression> */
statement
    : var_declaration
    | assignment
    | print_statement
    | expression                 { show($1); }
    ;

/* <var_declaration> -> himo <identifier> = <expression>
                      | himo <identifier> = <character_literal> */
var_declaration
    : HIMO ID ASSIGN expression  { declare($2, $4); }
    | HIMO ID ASSIGN CHAR_LIT    { declare($2, make_char($4)); }
    ;

/* <assignment> -> <identifier> = <expression>
                 | <identifier> = <character_literal> */
assignment
    : ID ASSIGN expression       { assign($1, $3); }
    | ID ASSIGN CHAR_LIT         { assign($1, make_char($3)); }
    ;

/* <print_statement> -> ipakita <print_value> */
print_statement
    : IPAKITA print_value
    ;

/* <print_value> -> <string_literal> | <character_literal> | <expression> */
print_value
    : STRING
        {   /* show the text without its quotes */
            if (!line_err) printf("%.*s\n", (int)strlen($1) - 2, $1 + 1);
        }
    | CHAR_LIT                   { show(make_char($1)); }
    | expression                 { show($1); }
    ;

/* <expression> -> <expression> + <term> | <expression> - <term> | <term> */
expression
    : expression PLUS term       { $$ = arith($1, '+', $3); }
    | expression MINUS term      { $$ = arith($1, '-', $3); }
    | term                       { $$ = $1; }
    ;

/* <term> -> <term> * <factor> | <term> / <factor> | <factor> */
term
    : term MUL factor            { $$ = arith($1, '*', $3); }
    | term DIV factor            { $$ = arith($1, '/', $3); }
    | factor                     { $$ = $1; }
    ;

/* <factor> -> <integer> | <identifier> | ( <expression> ) */
factor
    : NUM                        { $$ = make_num($1); }
    | ID
        {
            int i = find_var($1);
            if (i < 0) { report("Undeclared variable %s", $1); $$ = make_num(0); }
            else       { $$ = var_value[i]; }
        }
    | LPAREN expression RPAREN   { $$ = $2; }
    ;

%%

extern int yychar;

void yyerror(const char *msg) {
    (void)msg;
    if (!seen_sugod)       report("%s", "Program must start with sugod");
    else if (seen_tapos)   report("%s", "Code after tapos");
    else if (yychar == 0)  report("%s", "Missing tapos");      /* reached end of file */
    else                   report("%s", "Invalid syntax");
}

int main(void) {
    yyparse();
    return 0;
}
