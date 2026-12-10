/* encoding-test.c - builds three R-type instructions with codegen.c and prints them; run-tests.js checks the lines.
   Phase 5: code generation. It includes codegen.c itself to reach add_r_type, which codegen.c keeps private.
   CFG rules: <expression> and <term> (DSUBU for -, DMUL for *, DDIV for /). */
#include "../../codegen.c"

int ide_mode = 1;   /* codegen.c prints an INS line (hex, type, bits, text) for each instruction only in IDE mode */

/* the result register differs from the first source register here, which no Tagbis line makes */
int main(void) {
    add_r_type(DSUBU, 3, 1, 2);   /* dsubu r3, r1, r2 */
    add_r_type(DMUL, 6, 5, 3);    /* dmul r6, r5, r3  */
    add_r_type(DDIV, 8, 7, 2);    /* ddiv r8, r7, r2  */
    keep_line_code(1);            /* prints the three INS lines */
    return 0;
}
