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

The whole compiler is written in C: the lexer (Flex), the parser (Bison), the semantic checks, execution
and the MIPS64 code generator. The same C runs in two places: as `tagbis.exe` in the terminal, and as
`tagbis.wasm` (compiled to WebAssembly by Emscripten) in the web page. The page only shows what C prints.

## Files

| File | What it is |
|---|---|
| `tagbis.l` | Phase 1, the lexer: Flex turns it into `lex.yy.c` |
| `tagbis.y` | Phases 2 to 4, the grammar with the semantic checks and execution: Bison turns it into `tagbis.tab.c` and `tagbis.tab.h` |
| `main.c` | runs a whole program: `main` for `tagbis.exe` (a file or the keyboard), `tagbis_run` for the web page; prints the VAR, ASM and COUNT lines at the end |
| `codegen.c`, `codegen.h` | Phase 5: MIPS64 instructions, their bits and hex codes, and `output.s` |
| `build.bat` | builds `tagbis.exe` and runs `input.tbs` |
| `build_wasm.js` | builds `playground\tagbis.js` and `playground\tagbis.wasm` with Emscripten |
| `server.js` | serves the `playground` folder at http://localhost:3000 |
| `input.tbs`, `errors.tbs` | sample programs: a correct one and one full of errors |
| `playground\index.html`, `styles.css`, `main.js` | the web page: sends the program to C and shows what C prints |
| `playground\tests\` | `run-tests.js`, `encoding-test.c`, `limits.tbs` and the expected outputs in `expected\` |
| `DEFENSE_NOTES.md` | short answers to likely defense questions |

## The built files are included

`tagbis.exe`, `playground\tagbis.js` and `playground\tagbis.wasm` are in the project, together with the C files
that Flex and Bison made (`lex.yy.c`, `tagbis.tab.c`, `tagbis.tab.h`). So `tagbis.exe` and the web page work
without win_flex, win_bison, gcc or Emscripten; `tagbis.exe` needs only Windows 10 or 11. Never edit these files by hand.

Rebuild them after changing `tagbis.l`, `tagbis.y`, `main.c` or `codegen.c`, with both commands, so the terminal
and the page run the same C (see **Rebuild** below):

- `build.bat` makes `lex.yy.c`, `tagbis.tab.c`, `tagbis.tab.h` and `tagbis.exe`;
- `node build_wasm.js` makes `playground\tagbis.js` and `playground\tagbis.wasm`.

## Run

**Terminal**, in PowerShell in this folder:

```
.\tagbis.exe input.tbs
Get-Content errors.tbs | .\tagbis.exe
```

**Web page** (needs [Node.js](https://nodejs.org/)), in PowerShell in this folder:

```
node server.js
```

Then open http://localhost:3000, type a program and press **Run** (or Ctrl+Enter). The Examples menu has four ready programs.
Opening `index.html` directly only shows "Start the server…", because a browser does not let a page opened
from a file load `tagbis.wasm`.

## Rebuild

You need:

- **WinFlexBison** (`win_flex`, `win_bison`) and **gcc**, on PATH: for `build.bat` and the encoding test.
- **Node.js**: for `build_wasm.js`, `server.js` and the tests.
- **Emscripten**: for `build_wasm.js`. Install it once in PowerShell:

  ```
  git clone https://github.com/emscripten-core/emsdk.git D:\emsdk
  cd D:\emsdk
  .\emsdk install latest
  .\emsdk activate latest
  ```

  `node build_wasm.js` uses `emcc` if it is on PATH (run `D:\emsdk\emsdk_env.ps1` in the window first);
  otherwise it uses `D:\emsdk\upstream\emscripten\emcc.exe` directly.

Double-click `build.bat`: it rebuilds `tagbis.exe` and runs `input.tbs`. Then type `node build_wasm.js` in PowerShell, in this folder.

## Tests

`node playground\tests\run-tests.js` runs 26 checks (it needs Node.js and gcc):

- `tagbis.exe` on `input.tbs`, `errors.tbs` and `limits.tbs` (with the file name, and through the PowerShell pipe) gives the files in `playground\tests\expected\`;
- `tagbis.exe -ide` gives the expected `output.s`, the right hex code for all ten instructions, and the right little-endian bytes;
- `tagbis.wasm` prints exactly the same lines as `tagbis.exe -ide` for the three test programs;
- `encoding-test.c`, compiled with gcc, gives the right bits and hex for `dsubu r3, r1, r2`, `dmul r6, r5, r3` and `ddiv r8, r7, r2`.

## Phases and files (all in C)

| Phase | File | Where |
|---|---|---|
| 1. Lexical analysis | `tagbis.l` | one rule per kind of token; errors go through `lex_error` |
| 2. Syntax analysis | `tagbis.y` | the grammar rules, each with its CFG production in a comment above it; `yyerror` |
| 3. Semantic analysis | `tagbis.y` | `lookup`, `declare`, `assign`, and the character check in `arith` |
| 4. Execution | `tagbis.y` | `arith` (division by zero, `Number too big`) and `show` |
| 5. Code generation | `codegen.c` | `gen_load_number`, `gen_load_variable`, `gen_arith`, `gen_store`, called from the grammar actions |

`main.c` belongs to no phase: it reads the program, calls `yyparse` (which runs all five phases), and prints the end lines.

`main.js` decides nothing about Tagbis. It calls `tagbis_run` in `tagbis.wasm`, and C prints one fact per line,
with TAB between the fields. `tagbis.exe -ide input.tbs` prints the same lines in the terminal.

| Line | Meaning | Shown in |
|---|---|---|
| `OUT text` | a printed line | Output |
| `ERROR line phase message` | an error | Output (red) and the phase strip (red box) |
| `TOKEN line type text` | one token | Tokens tab |
| `COUNT tokens lines checked executed instructions` | the five phase numbers | phase strip |
| `INS line hex type bits text` | one instruction | Binary / Hex tab |
| `VAR name type value address bytes` | one variable | Memory tab |
| `ASM text` | one line of `output.s` | output.s tab and Download output.s |

## MIPS64 Release 6

`output.s` is MIPS64 code for EduMIPS64. Each `himo` and `=` line is calculated in registers r1 to r25 with
DADDIU, LUI + ORI, LD, DADDU, DSUBU, DMUL and DDIV, and stored with SD; `syscall 0` ends the program.
DMUL and DDIV are the **Release 6** forms: the answer goes straight into the destination register, as with DADDU.
There is no HI/LO register and no MFLO. Their shamt field is `00010` (DMUL funct `011100`, DDIV funct `011110`).
Older MIPS64 code uses DMULT/DDIV followed by MFLO instead, and a simulator that only knows those older forms rejects `dmul` and `ddiv`.

## Language limits

- **Numbers are 32-bit signed integers**, from -2147483648 to 2147483647. A bigger number in the code, or a calculation whose result is outside this range, gives `Number too big`.
- **One error per line**, written as `LINE n: Sayop (message)`. The rest of that line is skipped; the other lines still run.
- **At most 256 variables.** A variable keeps its type (number or character) forever.
- **About 10,000 lines per program.** Bison's parser stack holds 10,000 entries, and the rule `<body> -> <line> <body>` keeps one entry for every line on it until `tapos`; a longer program stops with `Mali ang syntax` near line 10,000.
- **Not in the language:** decimals, unary minus (write `0 - 5`), strings in variables, `if`, loops and comments.
- **output.s translates only `himo` and `=`.** Printing (`ipakita`, or a line with only an expression) is not translated to MIPS64; it appears as a comment. A line that would need more than 25 registers is not translated either.
