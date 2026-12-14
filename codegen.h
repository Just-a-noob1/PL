#define MAX_REGISTER 31   /* MIPS64 has R0 to R31, and R0 is always 0 */

extern int instruction_count;   

int gen_load_number(int n);                               
int gen_add_variable(const char *name);                   
void gen_load_variable(int reg, const char *name, int address);
int gen_arith(char op, int a, int b);                     
void gen_store(int reg, const char *name, int address);   
void gen_load_text(const char *text);                     
void gen_end_line(int line, int had_error);
void gen_end_program(int line);
void gen_print_output_s(void);                           
void little_endian_bytes(int value, char *out);           
