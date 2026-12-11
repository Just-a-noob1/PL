#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "codegen.h"

extern int ide_mode;   

/* the table of instructions: name, opcode, rs, funct (for R-type) */
static const char *TABLE[10][4] = {
    { "daddiu",  "011001", "",      ""       },
    { "lui",     "001111", "",      ""       },
    { "ori",     "001101", "",      ""       },
    { "ld",      "110111", "",      ""       },
    { "sd",      "111111", "",      ""       },
    { "daddu",   "000000", "00000", "101101" },
    { "dsubu",   "000000", "00000", "101111" },
    { "dmul",    "000000", "00010", "011100" },
    { "ddiv",    "000000", "00010", "011110" },
    { "syscall", "000000", "00000", "001100" },
};
enum { DADDIU, LUI, ORI, LD, SD, DADDU, DSUBU, DMUL, DDIV, SYSCALL };  

static char **line_text;            
static char **line_info;            
static int line_count = 0;
static char **code_lines;           
static int code_count = 0;
int instruction_count = 0;          

static int next_register = 1;      
static int highest_register = 0;   
static int line_has_store = 0;      

/* adds text to the end of a list, realloc makes room for one more */
static char **add_to_list(char **list, int count, char *text) {
    list = realloc(list, (count + 1) * sizeof(char *));
    list[count] = text;
    return list;
}

/* adds a line to the .code section */
static void add_code_line(char *text) {
    code_lines = add_to_list(code_lines, code_count, text);
    code_count++;
}

/* converts value to a string of width bits, e.g. 2 in 5 bits = "00010" */
static void to_bits(int value, int width, char *bits) {
    for (int i = width - 1; i >= 0; i--) {
        bits[i] = '0' + value % 2;
        value = value / 2;
    }
    bits[width] = '\0';
}

/* converts the bit string back to a 32-bit number (skips the spaces) */
static unsigned int bits_to_number(const char *fields) {
    unsigned int number = 0;
    for (int i = 0; fields[i] != '\0'; i++)
        if (fields[i] != ' ') number = number * 2 + (fields[i] - '0');
    return number;
}

/* holds an instruction until the line ends, since we don't know yet if the line gets translated */
static void add_instruction(char *text, char type, const char *fields) {
    char *indented = malloc(strlen(text) + 5);
    char *info = malloc(strlen(text) + 60);
    sprintf(indented, "    %s", text);
    sprintf(info, "0x%08X\t%c\t%s\t%s", bits_to_number(fields), type, fields, text);
    free(text);   
    line_text = add_to_list(line_text, line_count, indented);
    line_info = add_to_list(line_info, line_count, info);
    line_count++;
}


static void add_i_type(int op, int rs, int rt, int immediate, const char *label) {
    char *text = malloc(strlen(label) + 40);
    if (op == LD || op == SD) sprintf(text, "%s r%d, %s(r0)", TABLE[op][0], rt, label);
    else if (op == LUI)       sprintf(text, "%s r%d, %d", TABLE[op][0], rt, immediate);
    else                      sprintf(text, "%s r%d, r%d, %d", TABLE[op][0], rt, rs, immediate);
    char rs_bits[6], rt_bits[6], immediate_bits[17], fields[40];
    to_bits(rs, 5, rs_bits);
    to_bits(rt, 5, rt_bits);
    to_bits(immediate & 0xFFFF, 16, immediate_bits);   
    sprintf(fields, "%s %s %s %s", TABLE[op][1], rs_bits, rt_bits, immediate_bits);
    add_instruction(text, 'I', fields);
}

/* builds an R-type instruction */
static void add_r_type(int op, int rd, int rs, int rt) {
    char *text = malloc(40);
    if (op == SYSCALL) sprintf(text, "%s 0", TABLE[op][0]);
    else               sprintf(text, "%s r%d, r%d, r%d", TABLE[op][0], rd, rs, rt);
    char rs_bits[6], rt_bits[6], rd_bits[6], fields[40];
    to_bits(rs, 5, rs_bits);
    to_bits(rt, 5, rt_bits);
    to_bits(rd, 5, rd_bits);
    sprintf(fields, "%s %s %s %s %s %s", TABLE[op][1], rs_bits, rt_bits, rd_bits, TABLE[op][2], TABLE[op][3]);
    add_instruction(text, 'R', fields);
}

/* gets the next free register and keeps track of the highest one */
static int take_register(void) {
    int reg = next_register;
    next_register++;
    if (reg > highest_register) highest_register = reg;
    return reg;
}

/* loads a number into a new register: daddiu for small numbers (up to 32767),
   bigger ones need lui (upper 16 bits) then ori (lower 16 bits) */
int gen_load_number(int n) {
    int reg = take_register();
    if (n <= 32767) {
        add_i_type(DADDIU, 0, reg, n, "");
    } else {
        add_i_type(LUI, 0, reg, n / 65536, "");
        add_i_type(ORI, reg, reg, n % 65536, "");
    }
    return reg;
}

/* ld: loads a variable from memory into a new register */
int gen_load_variable(const char *name, int address) {
    int reg = take_register();
    add_i_type(LD, 0, reg, address, name);
    return reg;
}

/* a = a op b, the result stays in a so b is free again */
void gen_arith(char op, int a, int b) {
    if (op == '+') add_r_type(DADDU, a, a, b);
    if (op == '-') add_r_type(DSUBU, a, a, b);
    if (op == '*') add_r_type(DMUL, a, a, b);
    if (op == '/') add_r_type(DDIV, a, a, b);
    next_register--;
}

/* sd: saves the register into the variable's 8 bytes in memory */
void gen_store(int reg, const char *name, int address) {
    add_i_type(SD, 0, reg, address, name);
    line_has_store = 1;
}

/* space, tab, or \r (from Windows line endings) */
static int is_blank(char c) {
    return c == ' ' || c == '\t' || c == '\r';
}

/* adds the "; LINE n: ..." comment to output.s, with the source line trimmed */
static void add_heading(int line, const char *source_line, const char *note) {
    int start = 0, end = strlen(source_line);
    while (is_blank(source_line[start])) start++;
    while (end > start && is_blank(source_line[end - 1])) end--;
    char *heading = malloc(strlen(source_line) + strlen(note) + 30);
    sprintf(heading, "; LINE %d: ", line);
    strncat(heading, source_line + start, end - start);   
    strcat(heading, note);
    add_code_line(heading);
}

/* moves the line's instructions into output.s, and prints them as INS lines in IDE mode */
static void keep_line_code(int line) {
    for (int i = 0; i < line_count; i++) {
        add_code_line(line_text[i]);
        if (ide_mode) printf("INS\t%d\t%s\n", line, line_info[i]);
        instruction_count++;
    }
}

/* ends the current line */
void gen_end_line(int line, const char *source_line, int had_error) {
    if (had_error == 0) {
        if (line_has_store == 0) {
            add_heading(line, source_line, "  (printing is not translated)");
        } else if (highest_register > 25) {
            add_heading(line, source_line, "  (needs more than 25 registers; not translated)");
        } else {
            add_heading(line, source_line, "");
            keep_line_code(line);
        }
    }
    line_count = 0;
    next_register = 1;
    highest_register = 0;
    line_has_store = 0;
}

/* end of program: adds an end comment and syscall 0 so EduMIPS64 stops */
void gen_end_program(int line) {
    line_count = 0;  
    add_code_line("; end of program");
    add_r_type(SYSCALL, 0, 0, 0);
    keep_line_code(line);
}

/* IDE mode: prints output.s as ASM lines (header, .data with 8 bytes per variable, then .code) */
void gen_print_output_s(char *names[], int count) {
    printf("ASM\t; Tagbis -> MIPS64, generated for EduMIPS64\n");
    printf("ASM\t.data\n");
    for (int i = 0; i < count; i++) {
        printf("ASM\t%s: .space 8", names[i]);
        for (int k = strlen(names[i]) + 10; k < 20; k++) printf(" ");   /* pad so the comments line up */
        printf(" ; address %d\n", i * 8);
    }
    printf("ASM\t\n");
    printf("ASM\t.code\n");
    for (int i = 0; i < code_count; i++) printf("ASM\t%s\n", code_lines[i]);
}

/* converts a 32-bit integer to 8 bytes in little-endian order */
void little_endian_bytes(int value, char *out) {
    unsigned long long number = value;   
    for (int i = 0; i < 8; i++) {
        sprintf(out + i * 3, "%02X ", (int)(number % 256));  
        number = number / 256;
    }
    out[23] = '\0';  
}
