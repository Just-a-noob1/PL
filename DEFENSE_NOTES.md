# Defense notes: Tagbis (CSC112)

### 1. What is a CFG, and where is it in your code?
A CFG (context-free grammar) is a list of rules, called productions, that say which programs are allowed, for example `<term> -> <term> * <factor> | <term> / <factor> | <factor>`.
In `tagbis.y`, each grammar rule is one production, with the production written in a comment above it. Bison turns these rules into the parser, `tagbis.tab.c`.
`<end_lines>` is the production that allows blank lines after `tapos`. One thing in `tagbis.y` is not a production: `error NEWLINE` in `line`, which is Bison's error recovery (skip a bad line and carry on), not part of the language.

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
Both happen during parsing, inside the grammar actions; each helper's comment says whether it does semantic or execution work. Every error is reported with its phase, so the page can turn the right box red.

### 6. Why is the web page also C?
So there is only one compiler. Flex builds the lexer from `tagbis.l`, and Bison builds the parser from `tagbis.y`, as in the course.
`build.bat` compiles the C with gcc into `tagbis.exe`; `node build_wasm.js` compiles the same C files with Emscripten into `tagbis.wasm` for the page.
So the terminal and the page cannot disagree. `node playground\tests\run-tests.js` checks that `tagbis.wasm` prints exactly the same lines as `tagbis.exe -ide`.

### 7. What does output.s do in EduMIPS64, and what does it not do?
It reserves 8 bytes for each variable in `.data`. In `.code`, it calculates every `himo` and `=` line in registers (DADDIU, LUI + ORI, LD, DADDU, DSUBU, DMUL, DDIV) and stores the result in memory with SD. `syscall 0` ends the program.
After it runs, the variables in memory should hold the same values as the **Memory** tab.
It does **not** print: `ipakita` and lines with only an expression become comments. It does not check errors either: lines with errors get no code.

### 8. Why 32-bit numbers?
32 bits is the size of `int` in C: -2147483648 to 2147483647.
`arith` calculates in `long long` (64 bits) first and then checks the range, so an overflow gives `Number too big` instead of a wrong number.
Because every number fits in 32 bits, LUI (top 16 bits) + ORI (bottom 16 bits) can always load it into a register in `output.s`.

### 9. What is little-endian, and where can I see it in my project?
Little-endian means a number's least significant byte is stored first, at the lowest address.
The **Memory** tab shows the 8 bytes of each variable in that order: 10 is `0A 00 00 00 00 00 00 00`, 65 (`'A'`) is `41 00 ...`, and -1 is `FF FF FF FF FF FF FF FF`.
The function `little_endian_bytes` in `codegen.c` makes this list, and C prints it in each VAR line. I compare it with the memory window of EduMIPS64.

### 10. What is not supported, and why?
Not in the language: `if`, loops, comments, unary minus (write `0 - 5`), decimals and string variables. They are not in my CFG; a small language keeps every phase short enough to explain.
Limits: 32-bit numbers, at most 256 variables, one error per line, and about 10,000 lines per program (Bison's parser stack holds 10,000 entries, and `<body> -> <line> <body>` keeps one for every line until `tapos`).
In `output.s`, printing is not translated (it would need EduMIPS64's system calls), and a line that needs more than 25 registers is not translated.

### 11. What is WebAssembly?
WebAssembly (wasm) is a compact binary code that every modern browser can run, like machine code for a small virtual processor.
Emscripten's compiler, `emcc`, compiles C to WebAssembly, the way gcc compiles C to an `.exe`.
`node build_wasm.js` runs win_flex and win_bison like `build.bat`, then `emcc` on `lex.yy.c`, `tagbis.tab.c`, `main.c` and `codegen.c`. It makes `tagbis.wasm` (the compiled C) and `tagbis.js` (the loader that starts it and passes on what it prints).

### 12. How does the page talk to C?
When I press Run, `main.js` calls `createTagbis` (from `tagbis.js`), which loads `tagbis.wasm`. Then it calls the C function `tagbis_run` (in `main.c`) with the program text, through `ccall`.
`tagbis_run` sets `ide_mode = 1` and runs the whole compiler. Each line C prints with `printf` comes back to `main.js` through its `print` function.
Each line starts with its kind, then fields separated by TAB: `OUT`, `ERROR`, `TOKEN`, `COUNT`, `INS`, `VAR`, `ASM`. `main.js` puts each kind in its place and decides nothing about Tagbis.
For example, `ERROR 5 semantic Undeclared variable luna` is shown as `LINE 5: Sayop (Undeclared variable luna)` in red, and box 3 (Semantic) turns red.

### 13. Why a new module for every Run?
C keeps its state in global variables: `line_no`, the variable table, the counts, the lexer's buffer. `tagbis.exe` starts fresh every time because each run is a new process.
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
| 5. Code generation | `codegen.c` | `gen_load_number`, `gen_load_variable`, `gen_arith`, `gen_store` |

`main.c` has no phase: it reads the program, calls `yyparse` (which runs all five phases), and prints the end lines.
`main.js` has no phase either: it only shows the lines C prints.

### 16. Why MIPS64 Release 6 (DMUL and DDIV)?
In older MIPS64, `dmult r1, r2` puts the product in two special registers, HI and LO, and `mflo r1` copies it back: two instructions for one `*`.
Release 6 removed HI and LO. `dmul r1, r1, r2` and `ddiv r1, r1, r2` put the answer straight into r1, exactly like `daddu r1, r1, r2`. So `+`, `-`, `*` and `/` each make one instruction in the same pattern: `a = a op b`.
Both are R-type (opcode `000000`). Their funct is `011100` (DMUL) and `011110` (DDIV), and their shamt is `00010`, which picks the low 64 bits of the product (DMUL) or the quotient (DDIV). With shamt `00011` the same funct would give the high part (DMUH) or the remainder (DMOD).

### Extra: why does `ipakita 5 5` print 5 before the error?
Bison runs an action as soon as it has read enough of a line, before it reaches the mistake. After `ipakita 5` the print action has already run, so the line prints `5`, and then the second `5` gives `Mali ang syntax`.
The terminal and the page show exactly the same thing, because both run the same C. Only the first error of a line is reported.
