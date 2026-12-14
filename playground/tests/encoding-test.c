/* encoding-test.c - makes 3 R-type instructions and prints them; run-tests.js checks the result.
   Phase 5: code generation. It includes codegen.c so it can use add_r_type, which is static.
   CFG rules: <expression> and <term> (DSUBU for -, DMUL for *, DDIV for /). */
#include "../../codegen.c"

int ide_mode = 1;   /* the INS lines are only printed in IDE mode */

/* each answer goes in a new register, like in Tagbis */
int main(void) {
    add_r_type(DSUBU, 3, 1, 2);   /* DSUBU R3, R1, R2 */
    add_r_type(DMUL, 6, 5, 3);    /* DMUL R6, R5, R3  */
    add_r_type(DDIV, 8, 7, 2);    /* DDIV R8, R7, R2  */
    keep_line_code(1);            /* prints the 3 INS lines */
    return 0;
}
