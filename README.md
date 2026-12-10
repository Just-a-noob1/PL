# Tagbis

Tagbis is a small programming language with Tagalog and Bisaya keywords, made for CSC112.
A program starts with `sugod` and ends with `tapos`. In between, `himo` creates a variable,
`=` changes one, and `ipakita` prints. A value is a whole number or a single character.

```
sugod
himo x = 10
himo grado = 'A'
ipakita "Kumusta, Tagbis!"
ipakita x * 2
tapos
```

There are two versions that give the same output:

- a **C version**, made with Flex (lexer) and Bison (parser);
- a **web version** in plain JavaScript, which also shows every phase and translates the program to MIPS64 Release 6 code for EduMIPS64.

## The C version

You need `win_flex` and `win_bison` (WinFlexBison) and `gcc`, all on PATH.

1. Double-click `build.bat`. It turns `tagbis.l` into `lex.yy.c`, turns `tagbis.y` into `tagbis.tab.c` and `tagbis.tab.h`, compiles them with `gcc -Wall` into `tagbis.exe`, and runs `input.tbs`.
2. To run another program, open Command Prompt in this folder and type `tagbis.exe < errors.tbs`.

`lex.yy.c`, `tagbis.tab.c`, `tagbis.tab.h` and `tagbis.exe` are made by `build.bat`. Do not edit them.

## The web version

Double-click `playground\index.html`. It needs no installation and no internet.
Type a program, then press **Run** (or Ctrl+Enter). The Examples menu has four ready programs.

Tests (needs [Node.js](https://nodejs.org/)): open Command Prompt in the `playground` folder and type
`node tests\run-tests.js`. It checks the web version, and `tagbis.exe` if it has been built,
against the files in `playground\tests\expected\`, and prints PASS or FAIL for each check.

## Phases and files

| Phase | C | JavaScript (`playground\js\`) |
|---|---|---|
| 1. Lexical analysis | `tagbis.l` | `lexer.js` |
| 2. Syntax analysis | `tagbis.y` (the grammar rules) | `parser.js` |
| 3. Semantic analysis | `tagbis.y` (`lookup`, `declare`, `assign`, the character check in `arith`) | `semantic.js` |
| 4. Execution | `tagbis.y` (`arith`, `show`) | `interpreter.js` |
| 5. Code generation | (none) | `codegen.js` |

The screen is `index.html`, `css\style.css`, `js\ui.js`, `js\main.js` and `js\examples.js`.

## Language limits

- **Numbers are 32-bit signed integers**, from -2147483648 to 2147483647. A bigger number in the code, or a calculation whose result is outside this range, gives `Number too big`.
- **One error per line**, written as `LINE n: Sayop (message)`. The rest of that line is skipped; the other lines still run.
- **At most 256 variables.** A variable keeps its type (number or character) forever.
- **Not in the language:** decimals, unary minus (write `0 - 5`), strings in variables, `if`, loops and comments.
- **output.s translates only `himo` and `=`.** Printing (`ipakita`, or a line with only an expression) is not translated to MIPS64; it appears as a comment. A line that would need more than 25 registers is not translated either.
