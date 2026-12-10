# Tagbis Playground

An online interpreter and MIPS64 code generator for **Tagbis**, a Tagalog–Bisaya programming language made for CSC112 (Compiler Design).

Type a Tagbis program, press **Padagana · Run** (or Ctrl+Enter), and the page shows:

- the program's output, with errors in red (click one to jump to its line)
- the five compiler phases with live counts
- the tokens of every line, the MIPS64 assembly, each instruction in binary and hex, the variables in memory, and an `output.s` file for EduMIPS64

It is a static site: plain HTML, CSS and JavaScript. There is no build step and nothing to install to run it.

```
sugod
himo x = 10
ipakita "Kumusta, Tagbis!"
ipakita x * 2
tapos
```

## Folder structure

```
playground/
  index.html          markup only (no inline styles or scripts)
  css/
    base.css          colour variables (light + dark), fonts, buttons, focus styles
    editor.css        code editor, line numbers, syntax highlight colours
    panels.css        output panel and the contents of the five tabs
    layout.css        header, phases strip, grid, tabs bar, cheat sheet, footer, @media rules
  js/
    engine.js         the Tagbis interpreter + MIPS64 code generator (no DOM; also runs in Node)
    examples.js       the example programs
    editor.js         highlighting, line numbers, scroll sync, Tab key, Ctrl+Enter, saving
    ui.js             output panel, phases strip, tabs, Copy/Download, theme toggle
    main.js           starts the app and wires up the buttons
  tests/
    run-tests.js      Node tests for engine.js
  .vscode/            Live Server settings for VS Code
  README.md
```

The scripts are plain `<script defer>` files (not ES modules), loaded in this order: `engine.js`, `examples.js`, `editor.js`, `ui.js`, `main.js`. They share code through two global objects: `window.Tagbis` (the engine) and `window.TagbisApp` (the UI parts). Because they are not modules, the page also works when you double-click `index.html`.

`layout.css` is loaded last on purpose: its phone and tablet rules (`@media`) must come after the sizes they change in `editor.css` and `panels.css`.

### Inside engine.js

`engine.js` is labelled by compiler phase:

1. **Lexical analysis**: `lexLine()` turns a line into tokens (`SUGOD`, `ID`, `NUM`, `BAD`, ...)
2. **Syntax analysis**: `parseLine()` uses one function per CFG production, with the production written above it
3. **Semantic analysis**: `checkStatement()` finds undeclared variables and type errors
4. **Evaluation**: `evaluate()` computes values; declarations, assignments and printing happen in `processLine()`
5. **Code generation**: `generateValue()` writes MIPS64 instructions, `encode()` makes the binary/hex, and `buildOutputS()` writes the EduMIPS64 file

## Run it live in VS Code

1. In VS Code, choose **File → Open Folder…** and open the `playground` folder.
2. Install the **Live Server** extension (`ritwickdey.LiveServer`). VS Code suggests it when you open the folder, because it is listed in `.vscode/extensions.json`.
3. Right-click `index.html` and choose **Open with Live Server**, or click **Go Live** in the status bar at the bottom.
4. The page opens at `http://127.0.0.1:5500/`. Each time you save a file, the page reloads by itself.

Without Live Server you can also double-click `index.html` to open it in a browser. It works the same way, but it does not reload when you save.

## Run the tests

You need [Node.js](https://nodejs.org/). From the `playground` folder:

```
node tests/run-tests.js
```

The tests run `engine.js` on `../input.tbs` and `../errors.tbs` and check the output. They also check some edge cases and the encodings `DADDIU r1, r0, 10 = 0x6401000A`, `DADDU r3, r1, r2 = 0x0022182D` and `SD r5, y(r0) = 0xFC050008`. On Windows they also compare the output with `../tagbis.exe`. The last line shows `N passed, 0 failed` when everything works.

## Deploy on Vercel

1. Push the project to GitHub, then in Vercel choose **Add New → Project** and import it.
2. Set **Root Directory** to `playground`. This is important: nothing from the parent folder (`tagbis.exe`, the C, Lex and Yacc files) gets published.
3. Framework Preset: **Other**. Leave the build command and output directory empty.
4. Click **Deploy**.

Or, from inside the `playground` folder: `npx vercel`.

---

Tagbis by Jaymark G. Anit · CSC112
