#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "codegen.h"

extern int ide_mode;

/* instruction table: the seven instructions */
static const char *TABLE[7][4] = {

    {
        "DADDIU", "011001", "", ""
    },
    {
        "LD", "110111", "", ""
    },
    {
        "SD", "111111", "", ""
    },
    {
        "DADDU", "000000", "00000", "101101"
    },
    {
        "DSUBU", "000000", "00000", "101111"
    },
    {
        "DMUL", "000000", "00010", "011100"
    },
    {
        "DDIV", "000000", "00010", "011110"
    }
};

/* each instruction's row in TABLE */
#define DADDIU 0
#define LD 1
#define SD 2
#define DADDU 3
#define DSUBU 4
#define DMUL 5
#define DDIV 6

static char **line_text;
static char **line_info;
static char **code_lines;
static char **data_lines;              /* the .data lines: variables and texts, in memory order */
static int line_count = 0;
static int code_count = 0;
static int data_count = 0;
int instruction_count = 0;

static int next_register = 1;          /* one counter for the whole program: it only goes up */
static int highest_register = 0;       /* the highest register used on this line */
static int next_address = 0;           /* the next free address in .data */
static int text_count = 0;             /* how many texts are in .data: str_1, str_2, ... */
static const char *printed_text = NULL;   /* the text of ipakita "..." on this line, or NULL */

static char **add_to_list(char **list, int count, char *text){

    list = realloc(list, (count + 1) * sizeof(char *));
    list[count] = text;

    return list;
}

static void add_code_line(char *text){

    code_lines = add_to_list(code_lines, code_count, text);
    code_count++;
}

/* adds a line to .data; the next free address moves past its bytes */
static void add_data_line(char *text, int bytes){

    data_lines = add_to_list(data_lines, data_count, text);
    data_count++;
    next_address = next_address + bytes;
}

static void to_bits(int value, int width, char *bits){

    for(int i = width - 1; i >= 0; i--){
         if (value % 2 == 1)
            bits[i] = '1';
         else
            bits[i] = '0';

        value = value / 2;
    }

    bits[width] = '\0';
}

/* converts the instruction bits to a number */
static unsigned int bits_to_number(const char *fields){

    unsigned int numbers = 0;

    for(int i = 0; fields[i] != '\0'; i++){
        if(fields[i] != ' ')
            numbers = numbers * 2 + (fields[i] - '0');
    }

    return numbers;
}

static void add_instruction(char *text, char type, const char *fields) {

    char *indented = malloc(strlen(text) + 9);
    char *info = malloc(strlen(text) + 60);
    sprintf(indented, "        %s", text);   /* 8 spaces */
    sprintf(info, "0x%08X\t%c\t%s\t%s",
            bits_to_number(fields), type, fields, text);

    free(text);

    line_text = add_to_list(line_text, line_count, indented);
    line_info = add_to_list(line_info, line_count, info);
    line_count++;
}

/* creates an I-type instruction: LD and SD use a label, DADDIU uses a number */
static void add_i_type(int op, int rs, int rt, int immediate, const char *label){

    char *text = malloc(strlen(label) + 40);

    if(op == LD || op == SD)
        sprintf(text, "%s R%d, %s(R0)", TABLE[op][0], rt, label);
    else
        sprintf(text, "%s R%d, R%d, #%d", TABLE[op][0], rt, rs, immediate);

    char rs_bits[6], rt_bits[6], immediate_bits[17], fields[40];

    to_bits(rs, 5, rs_bits);
    to_bits(rt, 5, rt_bits);
    to_bits(immediate & 0xFFFF, 16, immediate_bits);
    sprintf(fields, "%s %s %s %s", TABLE[op][1], rs_bits, rt_bits, immediate_bits);
    add_instruction(text, 'I', fields);

    if (rt > highest_register)   /* for the R31 limit; rt can also be an old variable's register */
        highest_register = rt;
}

/* creates an R-type instruction */
static void add_r_type(int op, int rd, int rs, int rt){

    char *text = malloc(40);

    sprintf(text, "%s R%d, R%d, R%d", TABLE[op][0], rd, rs, rt);

    char rs_bits[6], rt_bits[6], rd_bits[6], fields[40];

    to_bits(rs, 5, rs_bits);
    to_bits(rt, 5, rt_bits);
    to_bits(rd, 5, rd_bits);
    sprintf(fields, "%s %s %s %s %s %s",
            TABLE[op][1], rs_bits, rt_bits, rd_bits,
            TABLE[op][2], TABLE[op][3]);
    add_instruction(text, 'R', fields);

    if (rd > highest_register)   /* for the R31 limit; rd is always newer than rs and rt */
        highest_register = rd;
}

/* gets the next new register; a register is never given back or used for another value */
static int take_register(void) {

    int reg = next_register;
    next_register++;

    return reg;
}

/* loads a number into a new register; the lexer allows at most 32767, so DADDIU can always hold it */
int gen_load_number(int n) {

    int reg = take_register();

    add_i_type(DADDIU, 0, reg, n, "");

    return reg;
}

/* puts a new variable in .data and returns its address */
int gen_add_variable(const char *name) {

    int address = next_address;
    char *line = malloc(strlen(name) + 30);

    sprintf(line, "        %s: .word64 0", name);
    add_data_line(line, 8);

    return address;
}

/* ipakita x: loads the variable from memory into its own register */
void gen_load_variable(int reg, const char *name, int address) {

    add_i_type(LD, 0, reg, address, name);
}

/* answer = a op b: the answer goes into a new register, so a and b keep their values */
int gen_arith(char op, int a, int b) {

    int answer = take_register();

    if (op == '+')
        add_r_type(DADDU, answer, a, b);
    if (op == '-')
        add_r_type(DSUBU, answer, a, b);
    if (op == '*')
        add_r_type(DMUL, answer, a, b);
    if (op == '/')
        add_r_type(DDIV, answer, a, b);

    return answer;
}

/* stores the value in a register into a variable in memory */
void gen_store(int reg, const char *name, int address) {

    add_i_type(SD, 0, reg, address, name);
}

/* ipakita "text": loads the text's first 8 bytes into a new register; gen_end_line puts the text in .data */
void gen_load_text(const char *text) {

    char label[20];

    sprintf(label, "str_%d", text_count + 1);
    add_i_type(LD, 0, take_register(), next_address, label);
    printed_text = text;
}

/* checks if EduMIPS64's .asciiz would change this text (then it is stored as numbers) */
static int needs_numbers(const char *text) {

    if (text[0] == '\0')                  /* an empty text gets no memory */
        return 1;
    if (strpbrk(text, ";%\\\t") != NULL)   /* ; starts a comment, % is an error, \ and tab change */
        return 1;
    if (strstr(text, "  ") != NULL)       /* two spaces become one */
        return 1;
    if (strstr(text, " ,") != NULL || strstr(text, ", ") != NULL)   /* the space is deleted */
        return 1;

    return 0;
}

/* puts a text in .data, in whole 8-byte cells with room for the ending zero */
static void add_text(const char *text) {

    int length = strlen(text);
    int cells = length / 8 + 1;
    char *line = malloc(length + cells * 20 + 40);

    text_count++;
    if (needs_numbers(text) == 0) {
        sprintf(line, "        str_%d: .asciiz \"%s\"", text_count, text);
    } else {
        int used = sprintf(line, "        str_%d: .word64", text_count);

        /* each number holds 8 letters; the first letter is the lowest byte (little-endian) */
        for (int i = 0; i < cells; i++) {
            unsigned long long number = 0;
            for (int k = i * 8 + 7; k >= i * 8; k--) {
                number = number * 256;
                if (k < length)
                    number = number + (unsigned char)text[k];
            }
            if (i > 0)
                used += sprintf(line + used, ",");
            used += sprintf(line + used, " 0x%llX", number);
        }
    }

    add_data_line(line, cells * 8);
}

/* moves the line's instructions into output.s, and prints them as INS lines in IDE mode */
static void keep_line_code(int line) {

    for (int i = 0; i < line_count; i++) {
        add_code_line(line_text[i]);
        if (ide_mode) printf("INS\t%d\t%s\n", line, line_info[i]);
        instruction_count++;
    }
}

/* ends the current line; its registers stay taken, even if the line is not translated */
void gen_end_line(int line, int had_error) {

    if (had_error == 0) {
        if (printed_text != NULL)   /* no error, so its text goes in .data, even past R31 (like variables) */
            add_text(printed_text);
        if (highest_register > MAX_REGISTER) {
            char *comment = malloc(80);
            sprintf(comment, "        ; LINE %d not translated: R1 to R31 are all used", line);
            add_code_line(comment);
        } else {
            keep_line_code(line);
        }
    }

    line_count = 0;
    highest_register = 0;
    printed_text = NULL;
}

/* end of program: drops an unfinished last line; EduMIPS64 adds the ending instruction itself */
void gen_end_program(int line) {

    line_count = 0;

}

/* prints the generated assembly code */
void gen_print_output_s(void) {

    printf("ASM\t.data\n");
    for (int i = 0; i < data_count; i++)
         printf("ASM\t%s\n", data_lines[i]);

    printf("ASM\t\n");
    printf("ASM\t.code\n");
    for (int i = 0; i < code_count; i++)
         printf("ASM\t%s\n", code_lines[i]);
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
