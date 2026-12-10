# Defense notes: Tagbis (CSC112)

### 1. What is a CFG, and where is it in your code?
A CFG (context-free grammar) is a list of rules, called productions, that say which programs are allowed, for example `<term> -> <term> * <factor> | <term> / <factor> | <factor>`.
In the C version, each grammar rule in `tagbis.y` is one production, with the production written in a comment above it.
In the web version, `parser.js` has one function per production: `parseStatement`, `parseDeclaration`, `parseAssignment`, `parsePrint`, `parsePrintValue`, `parseExpression`, `parseTerm`, `parseFactor`.
Two things in `tagbis.y` are not productions: `end_lines`, which allows blank lines after `tapos`, and `error NEWLINE`, which is Bison's error recovery (skip a bad line and carry on), not part of the language.

### 2. Why does the grammar have expression, term and factor?
They give `*` and `/` a higher precedence than `+` and `-`. A term is factors joined by `*` or `/`, and an expression is terms joined by `+` or `-`.
So in `2 + 3 * 4`, the `3 * 4` is one term and is done first: 2 + 12 = 14. A factor can be `( <expression> )`, so `(2 + 3) * 4` = 20.
The rules are left-recursive (`<expression> -> <expression> - <term>`), so `10 - 3 - 2` means `(10 - 3) - 2` = 5. In `parser.js` this left recursion is a `while` loop.

### 3. What is the difference between the lexer and the parser?
The lexer reads characters and groups them into tokens: `himo x = 10` becomes HIMO, ID, ASSIGN, NUM. It does not care about their order.
The parser reads the tokens and checks that their order follows the grammar: after `himo` must come a name, then `=`, then a value.
Lexer errors: Invalid Character, Decimals not allowed, Missing closing ", A character literal holds exactly one character, Number too big.
Parser errors: Program must start with sugod, Missing tapos, Code after tapos, Invalid syntax.

### 4. What is a token?
A token is the smallest piece of a program that has a meaning, together with its type. `himo x = 10` has the tokens HIMO, ID `x`, ASSIGN, NUM `10`, and then NEWLINE.
In `lexer.js` a token is an object `{ type, text, start, end }`, plus a `value` (for NUM, STRING and CHAR_LIT) or a `message` (for BAD).
The **Tokens** tab shows every line with its tokens. A bad token is red and has the type BAD. The token types are the same in C (`%token` in `tagbis.y`) and JavaScript.

### 5. What does semantic analysis check, and why is it separate from execution?
It checks meaning, not form: every variable is declared before use, no name is declared twice, a variable keeps its type (number or character), there is no arithmetic with a character, and there are at most 256 variables.
It looks only at names and types and calculates nothing (`typeOf` and `checkStatement` in `semantic.js`).
Execution (`evaluate` in `interpreter.js`) then calculates. Only execution can find `Division by zero` and `Number too big`, because those depend on the values, not on the types.
In C, both happen during parsing, inside the grammar actions; each helper in `tagbis.y` says in its comment whether it does semantic or execution work.

### 6. Why two versions (C and web)?
The C version uses the real tools from the course: Flex builds the lexer from `tagbis.l`, and Bison builds the parser from `tagbis.y`.
The web version shows what happens inside each phase (tokens, phase counts, MIPS64 code, binary, memory). It runs anywhere by double-clicking `index.html`.
Both give the same output for `input.tbs` and `errors.tbs`; `node tests\run-tests.js` checks this.

### 7. What does output.s do in EduMIPS64, and what does it not do?
It reserves 8 bytes for each variable in `.data`. In `.code`, it calculates every `himo` and `=` line in registers (DADDIU, LUI + ORI, LD, DADDU, DSUBU, DMUL, DDIV) and stores the result in memory with SD. `syscall 0` ends the program.
The code targets **MIPS64 Release 6**: `dmul r1, r1, r2` and `ddiv r1, r1, r2` put the answer straight into r1, like `daddu`, so there is no HI/LO and no MFLO. EduMIPS64 supports both instructions.
After it runs, the variables in EduMIPS64's memory should hold the same values as the **Memory** tab.
It does **not** print: `ipakita` and lines with only an expression become comments. It does not check errors either: lines with errors get no code.

### 8. Why 32-bit numbers?
32 bits is the size of `int` in C, so both versions can use the same limits: -2147483648 to 2147483647.
C calculates in `long long` (64 bits) first and then checks the range, so an overflow gives `Number too big` instead of a wrong number. JavaScript does the same check.
Because every number fits in 32 bits, LUI (top 16 bits) + ORI (bottom 16 bits) can always load it into a register in `output.s`.

### 9. What is little-endian, and where can I see it in my project?
Little-endian means a number's least significant byte is stored first, at the lowest address.
The **Memory** tab shows the 8 bytes of each variable in that order: 10 is `0A 00 00 00 00 00 00 00`, 65 (`'A'`) is `41 00 ...`, and -1 is `FF FF FF FF FF FF FF FF`.
The function `littleEndianBytes` in `codegen.js` makes this list. I compare it with the memory window of EduMIPS64.

### 10. What is not supported, and why?
Not in the language: `if`, loops, comments, unary minus (write `0 - 5`), decimals and string variables. They are not in my CFG; a small language keeps every phase short enough to explain.
Limits: 32-bit numbers, at most 256 variables, one error per line.
In `output.s`, printing is not translated (it would need EduMIPS64's system calls), and a line that needs more than 25 registers is not translated.

### Extra: do the C and web versions always give the same output?
Yes for correct programs and for both sample files. They can differ on a line that has a syntax error.
Bison runs an action as soon as it has read enough of a line, before it reaches the mistake, so `ipakita 5 5` prints `5` and then `Invalid syntax` in C. The web version parses the whole line first, so it prints only the error.
If a line has two different mistakes, the two versions may report a different one of them.
