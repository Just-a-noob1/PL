/* tagbis.y - the Tagbis parser: one Bison rule for each rule of the Tagbis CFG.
   Phases 2, 3 and 4: syntax analysis, semantic checks and execution all happen while parsing.
   CFG rules: <program>, <body>, <line>, <statement> and every rule below it, down to <factor>. */

%code requires {
/* A Tagbis value: a number or a character */
typedef struct {
    int is_char;   /* 1 = character, 0 = number           */
    int n;         /* the number, or the character's code */
} Value;
}

%code {
#include <stdio.h>
#include <string.h>
#include <limits.h>

int yylex(void);
void yyerror(const char *msg);

int line_no = 1;      /* the line being read (counted by the lexer)      */
int error_line = 0;   /* the line of the last error: one error per line  */
int seen_sugod = 0;   /* 1 after the lexer has read sugod                */
int seen_tapos = 0;   /* 1 after the lexer has read tapos                */

/* the variable table: at most 256 variables, each with a name and a value */
#define MAX_VARS 256
static char *var_name[MAX_VARS];
static Value var_value[MAX_VARS];
static int var_count = 0;

/* every error: prints LINE n: Sayop (message), but only the first error of a line */
static void report(const char *message) {
    if (error_line == line_no) return;
    printf("LINE %d: Sayop (%s)\n", line_no, message);
    error_line = line_no;
}

/* an error about a variable: the %s in format is replaced by the variable's name */
static void report_name(const char *format, const char *name) {
    char message[100];
    snprintf(message, sizeof message, format, name);
    report(message);
}

/* lexical error: called by the lexer (tagbis.l) */
void lex_error(const char *message) {
    report(message);
}

/* the position of a variable in the table, or -1 if there is none */
static int find_var(const char *name) {
    for (int i = 0; i < var_count; i++)
        if (strcmp(var_name[i], name) == 0) return i;
    return -1;
}

/* a number value */
static Value make_num(int n) {
    Value v = { 0, n };                    /* is_char = 0 */
    return v;
}

/* a character value: n holds the character's code */
static Value make_char(char c) {
    Value v = { 1, (unsigned char)c };     /* is_char = 1 */
    return v;
}

/* execution: print a value (a character as itself), unless this line had an error */
static void show(Value v) {
    if (error_line == line_no) return;
    if (v.is_char) printf("%c\n", v.n);
    else           printf("%d\n", v.n);
}

/* semantic error: a variable must be declared before it is used */
static Value lookup(const char *name) {
    int i = find_var(name);
    if (i >= 0) return var_value[i];
    report_name("Undeclared variable %s", name);
    return make_num(0);
}

/* + - * / : semantic error for characters; execution errors for division by zero and overflow */
static Value arith(Value a, char op, Value b) {
    long long result;   /* 64 bits, so the true result always fits before the range check */
    if (a.is_char || b.is_char) { report("Cannot do arithmetic with a character"); return make_num(0); }
    if (op == '/' && b.n == 0)  { report("Division by zero"); return make_num(0); }
    if (op == '+')      result = (long long)a.n + b.n;
    else if (op == '-') result = (long long)a.n - b.n;
    else if (op == '*') result = (long long)a.n * b.n;
    else                result = (long long)a.n / b.n;   /* C rounds toward zero: 7 / 2 = 3 */
    if (result < INT_MIN || result > INT_MAX) { report("Number too big"); return make_num(0); }
    return make_num((int)result);
}

/* himo: semantic checks (the name must be new, the table must have room), then store it */
static void declare(char *name, Value v) {
    if (error_line == line_no) return;
    if (find_var(name) >= 0)
        report_name("%s already declared", name);
    else if (var_count >= MAX_VARS)
        report("Too many variables");
    else {
        var_name[var_count] = name;
        var_value[var_count] = v;
        var_count++;
    }
}

/* =: semantic checks (the variable must exist and keep its type), then change it */
static void assign(char *name, Value v) {
    int i = find_var(name);
    if (error_line == line_no) return;
    if (i < 0)
        report_name("Undeclared variable %s", name);
    else if (var_value[i].is_char && !v.is_char)
        report_name("%s holds a character, not a number", name);
    else if (!var_value[i].is_char && v.is_char)
        report_name("%s holds a number, not a character", name);
    else
        var_value[i] = v;
}
}

%union {
    int   num;    /* NUM: the number                        */
    char *str;    /* ID: the name; STRING: the text         */
    char  ch;     /* CHAR_LIT: the character                */
    Value val;    /* expression, term, factor: their value  */
}

/* terminals (tokens from the lexer), written in CAPS */
%token SUGOD TAPOS HIMO IPAKITA
%token ASSIGN PLUS MINUS MUL DIV LPAREN RPAREN NEWLINE
%token <num> NUM
%token <str> ID STRING
%token <ch>  CHAR_LIT
%token BAD                      /* bad input: the lexer has already reported it */

%type <val> expression term factor

%%

/* <program> -> sugod <newline> <body> tapos */
program
    : SUGOD NEWLINE body TAPOS end_lines
    ;

/* not in the CFG: lets the file end with extra blank lines after tapos */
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
    : statement NEWLINE
    | NEWLINE
    | error NEWLINE              { yyerrok; }   /* if a line is bad, skip to the end of the line and carry on */
    ;

/* <statement> -> <var_declaration> | <assignment> | <print_statement> | <expression> */
statement
    : var_declaration
    | assignment
    | print_statement
    | expression                 { show($1); }   /* a line with only an expression prints it */
    ;

/* <var_declaration> -> himo <identifier> = <expression>
                      | himo <identifier> = <character_literal> */
var_declaration
    : HIMO ID ASSIGN expression  { declare($2, $4); }
    | HIMO ID ASSIGN CHAR_LIT    { declare($2, make_char($4)); }
    ;

/* <assignment> -> <identifier> = <expression> | <identifier> = <character_literal> */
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
    : STRING                     { printf("%s\n", $1); }   /* the lexer already removed the quotes */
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
    | ID                         { $$ = lookup($1); }
    | LPAREN expression RPAREN   { $$ = $2; }
    ;

%%

/* syntax error: Bison calls this; its own message is not used, I choose a clearer one */
void yyerror(const char *msg) {
    if (!seen_sugod)      report("Program must start with sugod");
    else if (seen_tapos)  report("Code after tapos");
    else if (yychar == 0) report("Missing tapos");       /* yychar 0 means end of file */
    else                  report("Invalid syntax");
}

/* start the parser; it reads the program from the keyboard or from a file given with < */
int main(void) {
    yyparse();
    return 0;
}
