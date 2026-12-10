/* codegen.c - turns each Tagbis line into MIPS64 Release 6 instructions and builds output.s for EduMIPS64.
   Phase 5: code generation.
   CFG rules: <var_declaration> and <assignment> (SD), <expression>, <term>, <factor> (computed in registers). */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "codegen.h"

extern int ide_mode;   /* defined in tagbis.y: 1 = print tagged lines for the web page */

/* one row of the instruction table: shamt and funct are only used by R-type instructions */
typedef struct {
    const char *name;     /* as written in output.s */
    char type;            /* 'I' or 'R' */
    const char *opcode;
    const char *shamt;
    const char *funct;
} InstructionInfo;

/* the instructions Tagbis uses, in the same order as the table below */
enum { DADDIU, LUI, ORI, LD, SD, DADDU, DSUBU, DMUL, DDIV, SYSCALL };

/* I-type = opcode(6) rs(5) rt(5) immediate(16); R-type = 000000 rs(5) rt(5) rd(5) shamt(5) funct(6).
   DMUL and DDIV are the MIPS64 Release 6 forms: the answer goes straight into rd (no HI/LO, no MFLO),
   and shamt 00010 picks the low 64 bits of the product (DMUL) or the quotient (DDIV). */
static const InstructionInfo TABLE[] = {
    { "daddiu",  'I', "011001", "",      ""       },
    { "lui",     'I', "001111", "",      ""       },
    { "ori",     'I', "001101", "",      ""       },
    { "ld",      'I', "110111", "",      ""       },
    { "sd",      'I', "111111", "",      ""       },
    { "daddu",   'R', "000000", "00000", "101101" },
    { "dsubu",   'R', "000000", "00000", "101111" },
    { "dmul",    'R', "000000", "00010", "011100" },
    { "ddiv",    'R', "000000", "00010", "011110" },
    { "syscall", 'R', "000000", "00000", "001100" },
};

/* one instruction waiting for the end of its line */
typedef struct {
    char *text;         /* e.g. daddiu r1, r0, 10 */
    char type;          /* 'I' or 'R' */
    char fields[40];    /* its bit fields, separated by spaces */
} Instruction;

#define LAST_REGISTER 25          /* values go in r1 to r25 (the registers above them have special jobs) */
static int next_register = 1;     /* the next free register on the current line */
static int highest_register = 0;  /* the highest register used on the current line */
static int line_has_store = 0;    /* 1 when the current line stores a variable (a himo or = line) */

static Instruction *line_code;    /* the instructions of the current line */
static int line_code_count = 0;
static char **asm_lines;          /* the lines of the .code part of output.s */
static int asm_count = 0;
int instruction_count = 0;

/* writes the lowest width bits of value as a string of 0s and 1s, e.g. 2 in 5 bits is 00010 */
static void to_bits(unsigned int value, int width, char *out) {
    for (int i = 0; i < width; i++)
        out[i] = ((value >> (width - 1 - i)) & 1) ? '1' : '0';
    out[width] = '\0';
}

/* the 32-bit number written by a string of bits (the spaces between the fields are skipped) */
static unsigned int bits_to_number(const char *fields) {
    unsigned int number = 0;
    for (int i = 0; fields[i] != '\0'; i++)
        if (fields[i] != ' ') number = number * 2 + (fields[i] - '0');
    return number;
}

/* adds one line to the .code part of output.s */
static void add_asm_line(char *text) {
    asm_lines = realloc(asm_lines, (asm_count + 1) * sizeof(char *));
    asm_lines[asm_count] = text;
    asm_count++;
}

/* adds one finished instruction to the current line */
static void add_to_line(char *text, char type, const char *fields) {
    line_code = realloc(line_code, (line_code_count + 1) * sizeof(Instruction));
    line_code[line_code_count].text = text;
    line_code[line_code_count].type = type;
    strcpy(line_code[line_code_count].fields, fields);
    line_code_count++;
}

/* adds an I-type instruction: opcode rs rt immediate (label is the variable's name for LD and SD) */
static void add_i_type(int op, int rs, int rt, int immediate, const char *label) {
    char rs_bits[6], rt_bits[6], immediate_bits[17], fields[40];
    char *text = malloc(strlen(label) + 40);
    if (op == LD || op == SD) sprintf(text, "%s r%d, %s(r0)", TABLE[op].name, rt, label);
    else if (op == LUI)       sprintf(text, "%s r%d, %d", TABLE[op].name, rt, immediate);
    else                      sprintf(text, "%s r%d, r%d, %d", TABLE[op].name, rt, rs, immediate);
    to_bits(rs, 5, rs_bits);
    to_bits(rt, 5, rt_bits);
    to_bits(immediate & 0xFFFF, 16, immediate_bits);
    sprintf(fields, "%s %s %s %s", TABLE[op].opcode, rs_bits, rt_bits, immediate_bits);
    add_to_line(text, 'I', fields);
}

/* adds an R-type instruction: 000000 rs rt rd shamt funct */
static void add_r_type(int op, int rd, int rs, int rt) {
    char rs_bits[6], rt_bits[6], rd_bits[6], fields[40];
    char *text = malloc(40);
    if (op == SYSCALL) sprintf(text, "%s 0", TABLE[op].name);
    else               sprintf(text, "%s r%d, r%d, r%d", TABLE[op].name, rd, rs, rt);
    to_bits(rs, 5, rs_bits);
    to_bits(rt, 5, rt_bits);
    to_bits(rd, 5, rd_bits);
    sprintf(fields, "%s %s %s %s %s %s",
            TABLE[op].opcode, rs_bits, rt_bits, rd_bits, TABLE[op].shamt, TABLE[op].funct);
    add_to_line(text, 'R', fields);
}

/* takes the next free register and returns its number */
static int take_register(void) {
    int reg = next_register;
    next_register++;
    if (reg > highest_register) highest_register = reg;
    return reg;
}

/* puts a number (0 to 2147483647) into a new register and returns the register */
int gen_load_number(int n) {
    int reg = take_register();
    if (n <= 32767) {
        add_i_type(DADDIU, 0, reg, n, "");
    } else {   /* LUI loads the top 16 bits, then ORI adds the bottom 16 bits */
        add_i_type(LUI, 0, reg, n >> 16, "");
        add_i_type(ORI, reg, reg, n & 0xFFFF, "");
    }
    return reg;
}

/* loads a variable from memory into a new register and returns the register */
int gen_load_variable(const char *name, int address) {
    int reg = take_register();
    add_i_type(LD, 0, reg, address, name);
    return reg;
}

/* a = a op b in one instruction; register b is free again afterwards */
void gen_arith(char op, int a, int b) {
    if (op == '+') add_r_type(DADDU, a, a, b);
    if (op == '-') add_r_type(DSUBU, a, a, b);
    if (op == '*') add_r_type(DMUL, a, a, b);
    if (op == '/') add_r_type(DDIV, a, a, b);
    next_register--;
}

/* stores a register into a variable's 8 bytes in memory */
void gen_store(int reg, const char *name, int address) {
    add_i_type(SD, 0, reg, address, name);
    line_has_store = 1;
}

/* true for the characters that trim() removes */
static int is_blank(char c) {
    return c == ' ' || c == '\t' || c == '\r';
}

/* adds the comment "; LINE n: <source line>" to output.s, followed by note (which may be "");
   the source line is trimmed: no spaces, tabs or \r at its start or end */
static void add_heading(int line, const char *source_line, const char *note) {
    char *text = strdup(source_line);
    int start = 0, end = strlen(text);
    while (is_blank(text[start])) start++;
    while (end > start && is_blank(text[end - 1])) end--;
    text[end] = '\0';
    char *heading = malloc(strlen(text) + strlen(note) + 30);
    sprintf(heading, "; LINE %d: %s%s", line, text + start, note);
    add_asm_line(heading);
}

/* moves the current line's instructions into output.s; IDE mode also prints each one as an INS line */
static void keep_line_code(int line) {
    for (int i = 0; i < line_code_count; i++) {
        Instruction instruction = line_code[i];
        char *indented = malloc(strlen(instruction.text) + 5);
        sprintf(indented, "    %s", instruction.text);
        add_asm_line(indented);
        if (ide_mode)
            printf("INS\t%d\t0x%08X\t%c\t%s\t%s\n", line, bits_to_number(instruction.fields),
                   instruction.type, instruction.fields, instruction.text);
        instruction_count++;
    }
}

/* a line without errors: its heading and code go into output.s, or only a comment if it is not translated */
static void translate_line(int line, const char *source_line) {
    if (!line_has_store) {
        add_heading(line, source_line, "  (printing is not translated)");
    } else if (highest_register > LAST_REGISTER) {
        add_heading(line, source_line, "  (needs more than 25 registers; not translated)");
    } else {
        add_heading(line, source_line, "");
        keep_line_code(line);
    }
}

/* the end of a source line: a line with an error gets no code; then registers start again at r1 */
void gen_end_line(int line, const char *source_line, int had_error) {
    if (!had_error) translate_line(line, source_line);
    line_code_count = 0;
    next_register = 1;
    highest_register = 0;
    line_has_store = 0;
}

/* the end of every program: a comment and syscall 0, which stops EduMIPS64 */
void gen_end_program(int line) {
    line_code_count = 0;   /* code of an unfinished last line (no newline or no tapos) is dropped */
    add_asm_line("; end of program");
    add_r_type(SYSCALL, 0, 0, 0);
    keep_line_code(line);
}

/* IDE mode: prints output.s as ASM lines: a header, .data (8 bytes for each variable), then .code */
void gen_print_output_s(char *names[], int count) {
    printf("ASM\t; Tagbis -> MIPS64, generated for EduMIPS64\n");
    printf("ASM\t.data\n");
    for (int i = 0; i < count; i++) {
        char *declaration = malloc(strlen(names[i]) + 12);
        sprintf(declaration, "%s: .space 8", names[i]);
        printf("ASM\t%-20s ; address %d\n", declaration, i * 8);
    }
    printf("ASM\t\n");
    printf("ASM\t.code\n");
    for (int i = 0; i < asm_count; i++) printf("ASM\t%s\n", asm_lines[i]);
}

/* the 8 bytes of a value in memory, least significant byte first: 10 is 0A 00 00 00 00 00 00 00 */
void little_endian_bytes(int value, char *out) {
    unsigned long long number = value;   /* 64 bits: a negative value fills the top bytes with FF */
    for (int i = 0; i < 8; i++) {
        sprintf(out + i * 3, "%02X ", (unsigned int)(number & 0xFF));
        number = number >> 8;
    }
    out[23] = '\0';   /* drop the space after the last byte */
}
