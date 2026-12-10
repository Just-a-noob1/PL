/* main.c - starts a Tagbis program: main for tagbis.exe (a file or the keyboard), tagbis_run for the web page.
   Phase: none itself; yyparse runs phases 1 to 5, then in IDE mode this file prints the VAR, ASM and COUNT lines.
   CFG rules: none here; yyparse (made by Bison from tagbis.y) parses <program>. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tagbis.tab.h"   /* yyparse, and the Value type */
#include "codegen.h"

struct yy_buffer_state *yy_scan_string(const char *text);   /* made by flex: the lexer reads this text */

extern int line_no, ide_mode, token_count;                /* defined in tagbis.y */
extern int lines_parsed, lines_checked, lines_executed;   /* defined in tagbis.y: the phase 2, 3 and 4 counts */
extern char *var_name[];                                  /* defined in tagbis.y: the variable table */
extern Value var_value[];
extern int var_count;

/* the program's lines (line n is source_lines[n - 1]); tagbis.y uses them for the headings in output.s */
char **source_lines;

/* keeps a copy of the program cut into lines: every newline becomes the end of a string */
static void keep_source_lines(const char *source) {
    char *copy = strdup(source);
    int count = 1;
    for (int i = 0; copy[i] != '\0'; i++)
        if (copy[i] == '\n') count++;
    source_lines = malloc(count * sizeof(char *));
    source_lines[0] = copy;
    count = 1;
    for (int i = 0; copy[i] != '\0'; i++) {
        if (copy[i] == '\n') {
            copy[i] = '\0';
            source_lines[count] = copy + i + 1;
            count++;
        }
    }
}

/* IDE mode, at the end: a VAR line for each variable, output.s as ASM lines, then the five phase counts */
static void print_ide_end(void) {
    char bytes[25];
    for (int i = 0; i < var_count; i++) {
        const char *type = "number";
        if (var_value[i].is_char) type = "character";
        little_endian_bytes(var_value[i].n, bytes);
        printf("VAR\t%s\t%s\t%d\t%d\t%s\n", var_name[i], type, var_value[i].n, i * 8, bytes);
    }
    gen_print_output_s(var_name, var_count);
    printf("COUNT\t%d\t%d\t%d\t%d\t%d\n",
           token_count, lines_parsed, lines_checked, lines_executed, instruction_count);
}

/* runs a whole program from a string: phases 1 to 5 happen together while Bison parses */
static void run_program(const char *source) {
    keep_source_lines(source);
    yy_scan_string(source);   /* the lexer reads this string instead of a file */
    yyparse();
    gen_end_program(line_no);
    if (ide_mode) print_ide_end();
}

/* the web page calls this through WebAssembly: runs a program and prints tagged lines */
void tagbis_run(const char *source) {
    ide_mode = 1;
    run_program(source);
}

/* reads a whole file (or standard input when file_name is NULL) into one string; NULL if it cannot be opened */
static char *read_program(const char *file_name) {
    FILE *file = stdin;
    if (file_name != NULL) file = fopen(file_name, "r");
    if (file == NULL) return NULL;
    int size = 1024, length = 0, c;
    char *text = malloc(size);
    while ((c = getc(file)) != EOF) {
        if (length + 1 == size) {   /* full: make the string twice as big */
            size = size * 2;
            text = realloc(text, size);
        }
        text[length] = c;
        length++;
    }
    text[length] = '\0';
    return text;
}

/* start: tagbis.exe [-ide] [file]; with no file name, the program is read from standard input */
int main(int argc, char *argv[]) {
    const char *file_name = NULL;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "-ide") == 0) ide_mode = 1;
        else file_name = argv[i];
    }
    char *source = read_program(file_name);
    if (source == NULL) {
        printf("Cannot open %s\n", file_name);
        return 1;
    }
    /* PowerShell's pipe can put a UTF-8 BOM (the bytes EF BB BF) in front of the program: skip it */
    if (strncmp(source, "\xEF\xBB\xBF", 3) == 0) source = source + 3;
    run_program(source);
    return 0;
}
