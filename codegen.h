extern int instruction_count;   

int gen_load_number(int n);                               
int gen_load_variable(const char *name, int address);     
void gen_arith(char op, int a, int b);                    
void gen_store(int reg, const char *name, int address);   
void gen_end_line(int line, const char *source_line, int had_error);
void gen_end_program(int line);
void gen_print_output_s(char *names[], int count);       
void little_endian_bytes(int value, char *out);           
