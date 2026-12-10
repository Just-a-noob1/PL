// build_wasm.js - builds the web version: flex and bison make the C files, then emcc compiles them to WebAssembly.
// Phase: none itself; it builds tagbis.l, tagbis.y, main.c and codegen.c into playground/tagbis.js + tagbis.wasm.
// CFG rules: none here.  Run it with:  node build_wasm.js
const childProcess = require("child_process");
const fs = require("fs");

const EMCC_EXE = "D:\\emsdk\\upstream\\emscripten\\emcc.exe";   // where emsdk installed emcc

// emcc is on PATH after D:\emsdk\emsdk_env.ps1 has run; otherwise use EMCC_EXE
function findEmcc() {
  try {
    childProcess.execSync("where emcc", { stdio: "ignore" });
    return "emcc";
  } catch (error) {
    if (fs.existsSync(EMCC_EXE)) return EMCC_EXE;
    console.log("Cannot find emcc. Install Emscripten in D:\\emsdk (see README.md), then try again.");
    process.exit(1);
  }
}

// runs one build command in this folder; if it fails, the whole build stops with a clear message
function run(step, command) {
  console.log(step + "  " + command);
  try {
    childProcess.execSync(command, { cwd: __dirname, stdio: "inherit" });
  } catch (error) {
    console.log("\nBuild FAILED at " + step + " - read the message above.");
    process.exit(1);
  }
}

const emcc = findEmcc();
run("[1/3] Lex: ", "win_flex tagbis.l");
run("[2/3] Yacc:", "win_bison -d tagbis.y");
// STACK_SIZE and ALLOW_MEMORY_GROWTH: ccall copies the whole program onto the stack (only 64 KB by default)
run("[3/3] emcc:", emcc + " lex.yy.c tagbis.tab.c main.c codegen.c -O2 -o playground/tagbis.js" +
  " -sMODULARIZE=1 -sEXPORT_NAME=createTagbis -sEXPORTED_FUNCTIONS=_tagbis_run,_main" +
  " -sEXPORTED_RUNTIME_METHODS=ccall -sINVOKE_RUN=0 -sENVIRONMENT=web,node -sSTACK_SIZE=4MB -sALLOW_MEMORY_GROWTH=1");
console.log("\nBuild OK: playground/tagbis.js (the loader) and playground/tagbis.wasm (the compiled C)");
