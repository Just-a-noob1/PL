/* tagbis.y - the Tagbis parser: the grammar rules, with the semantic checks and execution in their actions.
   Phases 2, 3 and 4 (and the calls to phase 5, codegen.c): all done while parsing.
   CFG rules: <program>, <body>, <line>, <statement> and every rule below it, down to <factor>. */

%code requires {
/* a Tagbis value: a number or a character */
typedef struct {
    int is_char;   /* 1 = character, 0 = number           */
    int n;         /* the number, or the character's code */
    int reg;       /* phase 5: the register that holds it in the MIPS64 code */
} Value;
}

%code {
#include <stdio.h>
#include <string.h>
#include <limits.h>
#include "codegen.h"

int yylex(void);                 /* the lexer, made by flex from tagbis.l */
void yyerror(const char *msg);   /* syntax errors, at the bottom of this file */

int line_no = 1;      /* the line being read (counted by the lexer)     */
int error_line = 0;   /* the line of the last error: one error per line */
int seen_sugod = 0;   /* set to 1 by the lexer when it reads sugod      */
int seen_tapos = 0;   /* set to 1 by the lexer when it reads tapos      */
int ide_mode = 0;     /* 1 = print tagged lines for the web page (OUT, ERROR, ...); set by main.c */
int token_count = 0;  /* phase 1 count: tokens read (counted by the lexer) */

/* phase 2, 3 and 4 counts: statement lines parsed, checked without a semantic error, run without any error
   (main.c prints them in IDE mode) */
int lines_parsed = 0, lines_checked = 0, lines_executed = 0;
static const char *error_phase = "";   /* the phase of the last error */

/* the program's lines (line n is source_lines[n - 1]), for the headings in output.s */
extern char **source_lines;   /* defined in main.c */

/* the variable table: the name and value of each declared variable (main.c prints it in IDE mode) */
#define MAX_VARS 256
char *var_name[MAX_VARS];
Value var_value[MAX_VARS];
int var_count = 0;

/* any phase: report an error, but only the first error of a line.
   Normal mode: LINE n: Sayop (message). IDE mode: ERROR, line, phase, message. */
static void report(const char *phase, const char *message) {
    if (error_line == line_no) return;
    if (ide_mode) printf("ERROR\t%d\t%s\t%s\n", line_no, phase, message);
    else          printf("LINE %d: Sayop (%s)\n", line_no, message);
    error_line = line_no;
    error_phase = phase;
}

/* semantic error about a variable: the %s in format becomes the variable's name */
static void report_name(const char *format, const char *name) {
    char message[100];
    snprintf(message, sizeof message, format, name);
    report("semantic", message);
}

/* lexical error: called by the lexer (tagbis.l) */
void lex_error(const char *message) {
    report("lexical", message);
}

/* execution: print one line of program output (IDE mode puts OUT and a TAB in front) */
static void print_output(const char *text) {
    if (ide_mode) printf("OUT\t");
    printf("%s\n", text);
}

/* the end of a statement line: count it (checked if it had no semantic error, executed if it had no error),
   then hand its code to code generation */
static void finish_line(void) {
    lines_parsed++;
    if (error_line != line_no) {
        lines_checked++;
        lines_executed++;
    } else if (strcmp(error_phase, "execution") == 0) {
        lines_checked++;
    }
    gen_end_line(line_no, source_lines[line_no - 1], error_line == line_no);
}

/* execution: a number value; code generation: it is loaded into a new register */
static Value make_num(int n) {
    Value v = { 0, n, gen_load_number(n) };
    return v;
}

/* execution: a character value (n is its code, 0 to 255); code generation: it is loaded into a new register */
static Value make_char(char c) {
    int code = (unsigned char)c;
    Value v = { 1, code, gen_load_number(code) };
    return v;
}

/* execution: print a value, unless this line had an error */
static void show(Value v) {
    char text[20];
    if (error_line == line_no) return;
    if (v.is_char) snprintf(text, sizeof text, "%c", v.n);
    else           snprintf(text, sizeof text, "%d", v.n);
    print_output(text);
}

/* semantic: the position of a variable in the table, or -1 if it is not there */
static int find_var(const char *name) {
    for (int i = 0; i < var_count; i++)
        if (strcmp(var_name[i], name) == 0) return i;
    return -1;
}

/* semantic: a variable must be declared before it is used; execution: its value; code generation: LD */
static Value lookup(const char *name) {
    int i = find_var(name);
    if (i < 0) {
        report_name("Undeclared variable %s", name);
        return make_num(0);
    }
    Value v = var_value[i];
    v.reg = gen_load_variable(name, i * 8);   /* variable i lives at address i * 8 */
    return v;
}

/* + - * /: a character is a semantic error; division by zero and overflow are execution errors;
   code generation: one instruction, and the answer stays in a's register */
static Value arith(Value a, char op, Value b) {
    long long x = a.n, y = b.n;   /* 64 bits, so the true result fits before the range check */
    long long result = 0;         /* stays 0 if there is an error */
    gen_arith(op, a.reg, b.reg);
    if (a.is_char || b.is_char)   report("semantic", "Cannot do arithmetic with a character");
    else if (op == '/' && y == 0) report("execution", "Division by zero");
    else if (op == '+') result = x + y;
    else if (op == '-') result = x - y;
    else if (op == '*') result = x * y;
    else                result = x / y;   /* C rounds toward zero: 7 / 2 = 3 */
    if (result < INT_MIN || result > INT_MAX) {
        report("execution", "Number too big");
        result = 0;
    }
    a.is_char = 0;        /* the answer is a number, */
    a.n = (int)result;    /* and a.reg still holds it */
    return a;
}

/* semantic: the name must be new and the table must have room; execution: store it; code generation: SD */
static void declare(char *name, Value v) {
    if (error_line == line_no) return;   /* the value had an error */
    if (find_var(name) >= 0)
        report_name("%s already declared", name);
    else if (var_count >= MAX_VARS)
        report("semantic", "Too many variables");
    else {
        var_name[var_count] = name;
        var_value[var_count] = v;
        gen_store(v.reg, name, var_count * 8);
        var_count++;
    }
}

/* semantic: the variable must exist and keep its type; execution: change its value; code generation: SD */
static void assign(char *name, Value v) {
    if (error_line == line_no) return;   /* the value had an error */
    int i = find_var(name);
    if (i < 0)
        report_name("Undeclared variable %s", name);
    else if (var_value[i].is_char && !v.is_char)
        report_name("%s holds a character, not a number", name);
    else if (!var_value[i].is_char && v.is_char)
        report_name("%s holds a number, not a character", name);
    else {
        var_value[i] = v;
        gen_store(v.reg, name, i * 8);
    }
}
}

/* what a token or a rule carries (see %token and %type below) */
%union {
    int   num;
    char *str;
    char  ch;
    Value val;
}

/* tokens from the lexer */
%token SUGOD TAPOS HIMO IPAKITA
%token ASSIGN PLUS MINUS MUL DIV LPAREN RPAREN NEWLINE
%token <num> NUM
%token <str> ID STRING
%token <ch>  CHAR_LIT
%token BAD                      /* bad input: the lexer has already reported it */

%type <val> expression term factor

%%

/* <program> -> sugod <newline> <body> tapos <end_lines> */
program
    : SUGOD NEWLINE body TAPOS end_lines
    ;

/* <end_lines> -> <newline> <end_lines> | empty (blank lines allowed after tapos) */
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
    : statement NEWLINE          { finish_line(); }
    | NEWLINE
    | error NEWLINE              { yyerrok; gen_end_line(line_no, "", 1); }   /* skip a bad line and its code */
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
    : STRING                     { print_output($1); }   /* the lexer removed the quotes */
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

/* syntax error: Bison calls this; its own message is replaced by a clearer one */
void yyerror(const char *msg) {
    if (!seen_sugod)      report("syntax", "Program must start with sugod");
    else if (seen_tapos)  report("syntax", "Code after tapos");
    else if (yychar == 0) report("syntax", "Missing tapos");   /* yychar 0 means the program has ended */
    else                  report("syntax", "Invalid syntax");
}
