// run-tests.js - checks the web version (and tagbis.exe, if it has been built) against the expected outputs.
// Phase: none itself; it tests phases 1 to 5.  Run it with:  node tests\run-tests.js
// CFG rules: none here; the test programs use every rule.

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const childProcess = require("child_process");

const playgroundFolder = path.join(__dirname, "..");
const projectFolder = path.join(__dirname, "..", "..");   // tagbis.exe, input.tbs and errors.tbs are here
const exe = path.join(projectFolder, "tagbis.exe");
let failures = 0;

// load the phase files in the same order as index.html does
for (const name of ["lexer", "parser", "semantic", "interpreter", "codegen"]) {
  const file = path.join(playgroundFolder, "js", name + ".js");
  vm.runInThisContext(fs.readFileSync(file, "utf8"), { filename: file });
}

// prints PASS or FAIL for one check, and both texts when they differ
function check(name, actual, expected) {
  if (actual === expected) {
    console.log("PASS  " + name);
  } else {
    failures++;
    console.log("FAIL  " + name + "\n--- got:\n" + actual + "--- expected:\n" + expected);
  }
}

// reads a text file without the \r of Windows line endings
function readText(file) {
  return fs.readFileSync(file, "utf8").split("\r").join("");
}

// what the web version shows in its output panel, one line each
function runWeb(source) {
  let text = "";
  for (const item of runProgram(source).output) text = text + item.text + "\n";
  return text;
}

// what tagbis.exe prints for a program
function runExe(source) {
  return childProcess.spawnSync(exe, { input: source, encoding: "utf8" }).stdout.split("\r").join("");
}

// each test program and the output it must give
const programs = [
  [path.join(projectFolder, "input.tbs"), "input.txt"],
  [path.join(projectFolder, "errors.tbs"), "errors.txt"],
  [path.join(__dirname, "limits.tbs"), "limits.txt"]
];
for (const [programFile, expectedFile] of programs) {
  const source = readText(programFile);
  const expected = readText(path.join(__dirname, "expected", expectedFile));
  check("web " + path.basename(programFile), runWeb(source), expected);
  if (fs.existsSync(exe)) check("C   " + path.basename(programFile), runExe(source), expected);
}
if (!fs.existsSync(exe)) console.log("SKIP  C version: tagbis.exe not found (run build.bat first)");

// phase 5: output.s, instruction encodings and the little-endian bytes
const sample = "sugod\nhimo x = 10\nhimo y = (x + 5) * 2\ntapos\n";
check("output.s", runProgram(sample).outputS, readText(path.join(__dirname, "expected", "output.s")));

// each instruction, its parts, and the assembly text and hex code it must give (DMUL, DDIV: MIPS64 Release 6)
const encodings = [
  ["DADDIU", { rt: 1, rs: 0, immediate: 10 }, "daddiu r1, r0, 10 = 0x6401000A"],
  ["DSUBU", { rd: 3, rs: 1, rt: 2 }, "dsubu r3, r1, r2 = 0x0022182F"],
  ["DMUL", { rd: 1, rs: 1, rt: 2 }, "dmul r1, r1, r2 = 0x0022089C"],
  ["DDIV", { rd: 1, rs: 1, rt: 2 }, "ddiv r1, r1, r2 = 0x0022089E"],
  ["DMUL", { rd: 6, rs: 5, rt: 3 }, "dmul r6, r5, r3 = 0x00A3309C"],
  ["DDIV", { rd: 8, rs: 7, rt: 2 }, "ddiv r8, r7, r2 = 0x00E2409E"]
];
for (const [name, parts, expected] of encodings) {
  const instruction = makeInstruction(name, parts);
  check(expected, instruction.text + " = " + instruction.hex, expected);
}
check("little-endian 10", littleEndianBytes(10), "0A 00 00 00 00 00 00 00");
check("little-endian -1", littleEndianBytes(-1), "FF FF FF FF FF FF FF FF");
check("little-endian 65", littleEndianBytes(65), "41 00 00 00 00 00 00 00");

if (failures === 0) console.log("\nAll checks passed.");
else console.log("\n" + failures + " check(s) FAILED.");
process.exitCode = failures;
