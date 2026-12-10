/* codegen.h - the code generation functions that tagbis.y and main.c call (they are written in codegen.c).
   Phase 5: code generation (MIPS64 Release 6 for EduMIPS64).
   CFG rules: <var_declaration> and <assignment> (SD), <expression>, <term>, <factor> (computed in registers). */

extern int instruction_count;   /* phase 5 count: instructions kept in output.s */

int gen_load_number(int n);                               /* DADDIU, or LUI + ORI; returns the register */
int gen_load_variable(const char *name, int address);     /* LD; returns the register */
void gen_arith(char op, int a, int b);                    /* a = a op b; frees register b */
void gen_store(int reg, const char *name, int address);   /* SD */
void gen_end_line(int line, const char *source_line, int had_error);
void gen_end_program(int line);
void gen_print_output_s(char *names[], int count);        /* IDE mode: output.s as ASM lines */
void little_endian_bytes(int value, char *out);           /* out needs room for 25 characters */
