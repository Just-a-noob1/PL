%code requires {
typedef struct {
    int is_char;   
    int n;         
    int reg;      
    int var;       /* 0, or the variable's place in the table + 1 if the value is just a variable */
} Value;
}

%code {
#include <stdio.h>
#include <string.h>
#include <limits.h>
#include "codegen.h"

int yylex(void);                  
void yyerror(const char *msg);    

int line_no = 1;                  
int error_line = 0;               
int seen_sugod = 0, seen_tapos = 0;   
int ide_mode = 0;                
int token_count = 0, lines_parsed = 0, lines_checked = 0, lines_executed = 0;   
static const char *error_phase = "";   

#define MAX_VARS 256              
char *var_name[MAX_VARS];
Value var_value[MAX_VARS];
int var_address[MAX_VARS];        /* where each variable is in memory */
int var_count = 0;

/* prints an error as LINE n: Sayop (message), but only the first error of a line */
static void report(const char *phase, const char *message) {
    if (error_line == line_no) return;
    if (ide_mode) printf("ERROR\t%d\t%s\t%s\n", line_no, phase, message);
    else          printf("LINE %d: Sayop (%s)\n", line_no, message);
    error_line = line_no;
    error_phase = phase;
}

/* a semantic error with a variable's name in it: the %s in format becomes the name */
static void report_name(const char *format, const char *name) {
    char message[100];
    snprintf(message, sizeof message, format, name);
    report("semantic", message);
}

/* a lexical error (tagbis.l calls this) */
void lex_error(const char *message) {
    report("lexical", message);
}

/* prints one line of program output (the web page needs OUT in front of it) */
static void print_output(const char *text) {
    if (ide_mode) printf("OUT\t");
    printf("%s\n", text);
}

/* prints a value, unless its line had an error */
static void show(Value v) {
    char text[20];
    if (error_line == line_no) return;
    if (v.var > 0)   /* just a variable: LD loads it into its own register */
        gen_load_variable(v.reg, var_name[v.var - 1], var_address[v.var - 1]);
    if (v.is_char) sprintf(text, "%c", v.n);
    else           sprintf(text, "%d", v.n);
    print_output(text);
}

/* the end of a statement line: count it, then give its code to codegen.c */
static void finish_line(void) {
    lines_parsed++;
    if (error_line != line_no) {                          
        lines_checked++;
        lines_executed++;
    } else if (strcmp(error_phase, "execution") == 0) {   
        lines_checked++;
    }
    gen_end_line(line_no, error_line == line_no);
}

/* a number value, loaded into a new register */
static Value make_num(int n) {
    Value v = { 0, n, gen_load_number(n), 0 };
    return v;
}

/* a character value (its code, 0 to 255), loaded into a new register */
static Value make_char(char c) {
    int code = (unsigned char)c;
    Value v = { 1, code, gen_load_number(code), 0 };
    return v;
}

/* the place of a variable in the table, or -1 if it is not there */
static int find_var(const char *name) {
    for (int i = 0; i < var_count; i++)
        if (strcmp(var_name[i], name) == 0) return i;
    return -1;
}

/* a variable's value: it must be declared first; its register already holds the value, so no LD */
static Value lookup(const char *name) {
    int i = find_var(name);
    if (i < 0) {
        report_name("Undeclared variable %s", name);
        return make_num(0);
    }
    Value v = var_value[i];
    v.var = i + 1;   /* show needs to know which variable this is */
    return v;
}

/* + - * / : no characters, no division by zero, and the answer must fit in 32 bits */
static Value arith(Value a, char op, Value b) {
    long long x = a.n, y = b.n, result = 0;   /* 64 bits, so a too-big answer can still be checked */
    a.reg = gen_arith(op, a.reg, b.reg);   /* the answer's new register */
    a.var = 0;                             /* the answer is not a variable */
    if (a.is_char || b.is_char)   report("semantic", "Cannot do arithmetic with a character");
    else if (op == '/' && y == 0) report("execution", "Division by zero");
    else if (op == '+') result = x + y;
    else if (op == '-') result = x - y;
    else if (op == '*') result = x * y;
    else                result = x / y;   /* rounds toward zero: 7 / 2 = 3 */
    if (result < INT_MIN || result > INT_MAX) {
        report("execution", "Number too big");
        result = 0;
    }
    a.is_char = 0;   /* the answer is a number */
    a.n = result;
    return a;
}

/* himo: the name must be new and the table must have room; then the value is stored (SD) */
static void declare(char *name, Value v) {
    if (error_line == line_no) return;   /* the value already had an error */
    if (find_var(name) >= 0) {
        report_name("%s already declared", name);
    } else if (var_count >= MAX_VARS) {
        report("semantic", "Too many variables");
    } else {
        var_name[var_count] = name;
        var_value[var_count] = v;   /* the value's register becomes the variable's register */
        var_address[var_count] = gen_add_variable(name);   /* the next free address */
        gen_store(v.reg, name, var_address[var_count]);
        var_count++;
    }
}

/* =: the variable must exist and keep its type; then the value is stored (SD) */
static void assign(char *name, Value v) {
    if (error_line == line_no) return;   /* the value already had an error */
    int i = find_var(name);
    if (i < 0) {
        report_name("Undeclared variable %s", name);
    } else if (var_value[i].is_char && !v.is_char) {
        report_name("%s holds a character, not a number", name);
    } else if (!var_value[i].is_char && v.is_char) {
        report_name("%s holds a number, not a character", name);
    } else {
        var_value[i] = v;   /* the variable moves to the new value's register */
        gen_store(v.reg, name, var_address[i]);
    }
}
}

/* what each token or rule carries */
%union { int num; char *str; char ch; Value val; }

%token SUGOD TAPOS HIMO IPAKITA ASSIGN PLUS MINUS MUL DIV LPAREN RPAREN NEWLINE
%token <num> NUM
%token <str> ID STRING
%token <ch>  CHAR_LIT
%token BAD                        /* bad input: the lexer already reported it */
%type  <val> expression term factor

%%

/* <program> -> sugod <newline> <body> tapos <end_lines> */
program : SUGOD NEWLINE body TAPOS end_lines ;

/* <end_lines> -> <newline> <end_lines> | empty   (blank lines allowed after tapos) */
end_lines : NEWLINE end_lines
          | /* empty */
          ;

/* <body> -> <line> <body> | empty */
body : line body
     | /* empty */
     ;

/* <line> -> <statement> <newline> | <newline> */
line : statement NEWLINE   { finish_line(); }
     | NEWLINE
     | error NEWLINE       { yyerrok; gen_end_line(line_no, 1); }   /* a bad line: skip it */
     ;

/* <statement> -> <var_declaration> | <assignment> | <print_statement> | <expression> */
statement : var_declaration
          | assignment
          | print_statement
          | expression     { show($1); }   /* a line with only an expression prints it */
          ;

/* <var_declaration> -> himo <identifier> = <expression> | himo <identifier> = <character_literal> */
var_declaration : HIMO ID ASSIGN expression   { declare($2, $4); }
                | HIMO ID ASSIGN CHAR_LIT     { declare($2, make_char($4)); }
                ;

/* <assignment> -> <identifier> = <expression> | <identifier> = <character_literal> */
assignment : ID ASSIGN expression   { assign($1, $3); }
           | ID ASSIGN CHAR_LIT     { assign($1, make_char($3)); }
           ;

/* <print_statement> -> ipakita <print_value> */
print_statement : IPAKITA print_value ;

/* <print_value> -> <string_literal> | <character_literal> | <expression> */
print_value : STRING       { print_output($1); gen_load_text($1); }   /* the lexer already removed the quotes */
            | CHAR_LIT     { show(make_char($1)); }
            | expression   { show($1); }
            ;

/* <expression> -> <expression> + <term> | <expression> - <term> | <term> */
expression : expression PLUS term    { $$ = arith($1, '+', $3); }
           | expression MINUS term   { $$ = arith($1, '-', $3); }
           | term                    { $$ = $1; }
           ;

/* <term> -> <term> * <factor> | <term> / <factor> | <factor> */
term : term MUL factor   { $$ = arith($1, '*', $3); }
     | term DIV factor   { $$ = arith($1, '/', $3); }
     | factor            { $$ = $1; }
     ;

/* <factor> -> <integer> | <identifier> | ( <expression> ) */
factor : NUM                        { $$ = make_num($1); }
       | ID                         { $$ = lookup($1); }
       | LPAREN expression RPAREN   { $$ = $2; }
       ;

%%

/* a syntax error: Bison calls this, and we print a clearer message than Bison's own */
void yyerror(const char *msg) {
    if (!seen_sugod)      report("syntax", "Magsugod ang program sa sugod");
    else if (seen_tapos)  report("syntax", "naay code human sa tapos");
    else if (yychar == 0) report("syntax", "Walay tapos");   /* yychar 0 = the file has ended */
    else                  report("syntax", "Mali ang syntax");
}
