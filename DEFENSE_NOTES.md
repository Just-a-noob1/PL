# Defense notes: Tagbis (CSC112)

### 1. What is a CFG, and where is it in your code?
A CFG (context-free grammar) is a list of rules, called productions, that say which programs are allowed, for example `<term> -> <term> * <factor> | <term> / <factor> | <factor>`.
In `tagbis.y`, each grammar rule is one production, with the production written in a comment above it. Bison turns these rules into the parser, `tagbis.tab.c`.
`<end_lines>` is the production that allows blank lines after `tapos`. Two things in `tagbis.y` are not productions, but Bison's error recovery: `error NEWLINE` in `line` (skip a bad line and carry on) and `error` in `end_lines` (code after `tapos`: stop, so none of it runs).

### 2. Why does the grammar have expression, term and factor?
They give `*` and `/` a higher precedence than `+` and `-`. A term is factors joined by `*` or `/`, and an expression is terms joined by `+` or `-`.
So in `2 + 3 * 4`, the `3 * 4` is one term and is done first: 2 + 12 = 14. A factor can be `( <expression> )`, so `(2 + 3) * 4` = 20.
The rules are left-recursive (`<expression> -> <expression> - <term>`), so `10 - 3 - 2` means `(10 - 3) - 2` = 5. Bison handles left recursion directly, so the rules in `tagbis.y` are written exactly as in the CFG.

### 3. What is the difference between the lexer and the parser?
The lexer reads characters and groups them into tokens: `himo x = 10` becomes HIMO, ID, ASSIGN, NUM. It does not care about their order.
The parser reads the tokens and checks that their order follows the grammar: after `himo` must come a name, then `=`, then a value.
Lexer errors: Invalid Character, Decimals not allowed, Missing closing ", A character literal holds exactly one character, Number too big.
Parser errors: Magsugod ang program sa sugod, Walay tapos, naay code human sa tapos, Mali ang syntax.

### 4. What is a token?
A token is the smallest piece of a program that has a meaning, together with its type. `himo x = 10` has the tokens HIMO, ID `x`, ASSIGN, NUM `10`, and then NEWLINE.
The lexer (`tagbis.l`) returns the token's type, a number named by `%token` in `tagbis.y`, and puts its value in `yylval`: the number for NUM, the text for ID and STRING, the character for CHAR_LIT.
The **Tokens** tab shows every line with its tokens, from the TOKEN lines the lexer prints in IDE mode. A bad token is red and has the type BAD.

### 5. What does semantic analysis check, and why is it separate from execution?
It checks meaning, not form: every variable is declared before use, no name is declared twice, a variable keeps its type (number or character), there is no arithmetic with a character, and there are at most 256 variables.
In `tagbis.y` these checks are in `lookup`, `declare`, `assign` and the character check in `arith`. They look only at names and types.
Execution is the rest of `arith`, which calculates, and `show`, which prints. Only execution can find `Division by zero` and `Number too big`, because those depend on the values, not on the types.
Both happen during parsing, inside the grammar actions; each helper's comment says whether it does semantic or execution work. Every error is reported with its phase: `tagbis.exe -ide` shows it in the ERROR line, like `ERROR 5 semantic Undeclared variable luna`.

### 6. Why is the web page also C?
So there is only one compiler. Flex builds the lexer from `tagbis.l`, and Bison builds the parser from `tagbis.y`, as in the course.
`build.bat` compiles the C with gcc into `tagbis.exe`; `node build_wasm.js` compiles the same C files with Emscripten into `tagbis.wasm` for the page.
So the terminal and the page cannot disagree. `node playground\tests\run-tests.js` checks that `tagbis.wasm` prints exactly the same lines as `tagbis.exe -ide`.

### 7. What does output.s do in EduMIPS64, and what does it not do?
`.data` has one `.word64` (8 bytes) for each variable, and the texts as `str_1`, `str_2`, ... In `.code`, every line is calculated in registers (DADDIU, DADDU, DSUBU, DMUL, DDIV), `himo` and `=` store the result in memory with SD, and `ipakita` loads from memory with LD: seven instructions in all.
After it runs, the variables in memory, and their registers, should hold the same values as the **Memory** tab.
Printing is translated like the class sample, by loading the value with LD: if `sum` is in R5, `ipakita sum` becomes `LD R5, sum(R0)`, its own register; `ipakita "Kumusta ka?"` becomes `LD R6, str_1(R0)`, a new register, which holds the text's first 8 bytes. A number, a character or a calculation is not in memory, so its own code is the print: `ipakita 'Z'` becomes `DADDIU R7, R0, #90`. So it does **not** print on a screen; the value is in a register, in the Registers window.
There is no ending instruction. EduMIPS64 adds its own when it loads the file and shows a warning, the same as for the class sample.
It does not check errors either: lines with errors get no code, and their texts are not in `.data`.

### Extra: why are some texts `.word64` numbers and not `.asciiz`?
EduMIPS64's `.asciiz` changes or rejects some texts: `;` starts a comment, `%` gives an error, `\` is an escape, a tab becomes a space, two spaces become one, a space next to a comma is deleted, and an empty text gets no memory.
`needs_numbers` in `codegen.c` finds these texts, and `add_text` stores them as numbers with the same bytes: 8 letters per number, the first letter in the lowest byte (little-endian). `"Hello, world"` is `0x77202C6F6C6C6548, 0x646C726F`: read from the right, 48 is `H`, 65 is `e`, 6C is `l`.

### Extra: how does each variable and text get its address?
`next_address` in `codegen.c` is the next free address. A variable takes 8 bytes; a text takes `(length / 8 + 1) * 8` bytes: whole 8-byte cells with room for the ending zero. `tagbis.y` keeps each variable's address in `var_address`.
A text gets its address at the end of its line (in `gen_end_line`), and only if the line has no error, so a line with an error uses no memory for its text.

### Extra: which register does each value get?
Every new value (a number, a character, an answer or a text) takes the next register, from R1 to R31, as in the class sample. `next_register` in `codegen.c` only goes up: a register is never freed or reused, so no value is overwritten by another one.
A variable's register holds its latest value (`reg` in `var_value`), so `himo sum = a + b` is just `DADDU R5, R1, R2` and `SD R5, sum(R0)`: no LD, because `a` and `b` are already in R1 and R2. `himo y = x` makes `y` use the register of `x`.
The **Memory** tab shows each variable's register. It changes when the variable gets a new value: `x = x - 4` puts `x` in a new register, and the old value stays in the old one.
There are only 31 registers to give (R0 is always 0), so about 31 values per program. After that, a line that needs a new register is not translated: `output.s` has a comment, and the Memory tab shows `-` for a variable set on that line. The program still runs and prints everything, because C calculates the output itself.

### 8. Why are written numbers at most 32767, when results can be bigger?
A number written in the code is loaded with DADDIU, which has room for a 16-bit signed number, so the biggest one is 32767. The lexer checks this: `32768` gives `Number too big`.
A result is calculated by DADDU, DSUBU, DMUL or DDIV in 64-bit registers, so it can be bigger: `32767 + 1` is 32768. For a bigger number, calculate it: `1000 * 70`.
Results can go from -2147483648 to 2147483647, because 32 bits is the size of `int` in C.
`arith` calculates in `long long` (64 bits) first and then checks the range, so an overflow gives `Number too big` instead of a wrong number.

### 9. What is little-endian, and where can I see it in my project?
Little-endian means a number's least significant byte is stored first, at the lowest address.
The **Memory** tab shows the 8 bytes of each variable in that order: 10 is `0A 00 00 00 00 00 00 00`, 65 (`'A'`) is `41 00 ...`, and -1 is `FF FF FF FF FF FF FF FF`.
The function `little_endian_bytes` in `codegen.c` makes this list, and C prints it in each VAR line. I compare it with the memory window of EduMIPS64.

### 10. What is not supported, and why?
Not in the language: `if`, loops, comments, unary minus (write `0 - 5`), decimals and string variables. They are not in my CFG; a small language keeps every phase short enough to explain.
Limits: numbers written in the code are 0 to 32767, results are 32-bit, at most 256 variables, one error per line, and about 10,000 lines per program (Bison's parser stack holds 10,000 entries, and `<body> -> <line> <body>` keeps one for every line until `tapos`).
In `output.s`, `ipakita` only loads the value into a register (real printing would need EduMIPS64's system calls), and after about 31 values R1 to R31 are all used, so a line that needs a new register is not translated; a comment says so.
A variable with "halt" in its name (`halt`, `asphalt`, `HALT`) makes EduMIPS64 run forever: it treats any code line containing HALT as the program's end, so it does not add its own ending.

### 11. What is WebAssembly?
WebAssembly (wasm) is a compact binary code that every modern browser can run, like machine code for a small virtual processor.
Emscripten's compiler, `emcc`, compiles C to WebAssembly, the way gcc compiles C to an `.exe`.
`node build_wasm.js` runs win_flex and win_bison like `build.bat`, then `emcc` on `lex.yy.c`, `tagbis.tab.c`, `main.c` and `codegen.c`. It makes `tagbis.wasm` (the compiled C) and `tagbis.js` (the loader that starts it and passes on what it prints).

### 12. How does the page talk to C?
When I press Run, `main.js` calls `createTagbis` (from `tagbis.js`), which loads `tagbis.wasm`. Then it calls the C function `tagbis_run` (in `main.c`) with the program text, through `ccall`.
`tagbis_run` sets `ide_mode = 1` and runs the whole compiler. Each line C prints with `printf` comes back to `main.js` through its `print` function.
Each line starts with its kind, then fields separated by TAB: `OUT`, `ERROR`, `TOKEN`, `INS`, `VAR`, `ASM`. `main.js` puts each kind in its place and decides nothing about Tagbis.
For example, `ERROR 5 semantic Undeclared variable luna` is shown as `LINE 5: Sayop (Undeclared variable luna)` in red.

### 13. Why a new module for every Run?
C keeps its state in global variables: `line_no`, the variable table, `next_register`, the lexer's buffer. `tagbis.exe` starts fresh every time because each run is a new process.
A new module does the same for the page: new memory, with every global back to its starting value. When I ran a second program in the same module, it crashed with "memory access out of bounds".

### 14. Why server.js?
A browser does not let a page opened from a file (`file://`) load `tagbis.wasm`, so the page must come from a web server; opened as a file, it only says "Start the server".
`server.js` is a small Node server. It sends only the files in the `playground` folder, only to this computer (127.0.0.1, port 3000), and refuses paths outside the folder.
It sends `.wasm` files as `application/wasm`, so the browser can compile `tagbis.wasm` while it downloads.

### 15. Where is each phase now?
All five phases are in C, and the page runs that same C:

| Phase | File | Where |
|---|---|---|
| 1. Lexical | `tagbis.l` | the token rules; errors through `lex_error` |
| 2. Syntax | `tagbis.y` | the grammar rules; `yyerror` |
| 3. Semantic | `tagbis.y` | `lookup`, `declare`, `assign`, the character check in `arith` |
| 4. Execution | `tagbis.y` | `arith`, `show` |
| 5. Code generation | `codegen.c` | `gen_load_number`, `gen_load_variable`, `gen_arith`, `gen_store`, `gen_load_text` |

`main.c` has no phase: it reads the program, calls `yyparse` (which runs all five phases), and prints the end lines.
`main.js` has no phase either: it only shows the lines C prints.

### 16. Why MIPS64 Release 6 (DMUL and DDIV)?
In older MIPS64, `DMULT R1, R2` puts the product in two special registers, HI and LO, and `MFLO R1` copies it back: two instructions for one `*`.
Release 6 removed HI and LO. `DMUL R3, R1, R2` and `DDIV R3, R1, R2` put the answer straight into R3, exactly like `DADDU R3, R1, R2`. So `+`, `-`, `*` and `/` each make one instruction in the same pattern: `answer = a op b`, with the answer in a new register.
Both are R-type (opcode `000000`). Their funct is `011100` (DMUL) and `011110` (DDIV), and their shamt is `00010`, which picks the low 64 bits of the product (DMUL) or the quotient (DDIV). With shamt `00011` the same funct would give the high part (DMUH) or the remainder (DMOD).

### Extra: what does a line with a syntax error change?
Nothing: `ipakita 5 5` prints nothing, `himo x = 5 5` does not create `x`, and `x = y 5` keeps the old `x`. The line only gives `Mali ang syntax`.
This is because of `%define lr.default-reduction consistent` in `tagbis.y`: after an expression, Bison reads the next token before it runs a rule, so it finds the second `5` before the print or the store. Without it, Bison ran the rule first, so `x = y 5` changed `x` although the line got no code in `output.s`.
The exception is a mistake right after a character or a text. There, only one rule is possible, so Bison runs it without reading the next token: `c = 'B' 5` still changes `c`, and `ipakita "hoy" 5` still prints `hoy` before the error.
The terminal and the page show exactly the same thing, because both run the same C. Only the first error of a line is reported.
