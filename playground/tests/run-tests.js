// run-tests.js - checks the C compiler: tagbis.exe, tagbis.exe -ide, tagbis.wasm and three instruction encodings.
// Phase: none itself; it tests phases 1 to 5 (all in C).  Run it with:  node playground\tests\run-tests.js
// CFG rules: none here; the test programs use every rule.

const fs = require("fs");
const os = require("os");
const path = require("path");
const childProcess = require("child_process");

const projectFolder = path.join(__dirname, "..", "..");      // tagbis.exe, input.tbs and errors.tbs are here
const exe = path.join(projectFolder, "tagbis.exe");          // made by build.bat
const wasmLoader = path.join(__dirname, "..", "tagbis.js");  // made by node build_wasm.js, with tagbis.wasm
let failures = 0;

// each test program and the output it must give in the terminal
const PROGRAMS = [
  [path.join(projectFolder, "input.tbs"), "input.txt"],
  [path.join(projectFolder, "errors.tbs"), "errors.txt"],
  [path.join(__dirname, "limits.tbs"), "limits.txt"],
  [path.join(__dirname, "syntax.tbs"), "syntax.txt"]   // a line with a syntax error changes nothing
];

// the class sample program: its output.s is in expected/output.s, and REGISTERS is each variable's register
const OUTPUT_S_PROGRAM = "sugod\nhimo a = 15\nhimo b = 3\nhimo c = 4\nhimo d = 2\nhimo sum = a + b\n" +
  "himo product = sum * c\nhimo difference = product - d\nhimo quotient = difference / b\n" +
  "himo result = quotient + a * d\nipakita result\nipakita \"bussin\"\ntapos\n";
const REGISTERS = "a R1, b R2, c R3, d R4, sum R5, product R6, difference R7, quotient R8, result R10";

// a program that goes past R31: a, x and 29 numbers take R1 to R31, so lines 33 and 34 are not translated;
// line 35 needs no new register, so it still is
const LIMIT_PROGRAM = "sugod\nhimo a = 1\nhimo x = 1\n" + "ipakita 7\n".repeat(29) +
  "x = 2\nhimo y = x\nipakita a\ntapos\n";
const LIMIT_LAST_LINES = "        DADDIU R31, R0, #7\n" +
  "        ; LINE 33 not translated: R1 to R31 are all used\n" +
  "        ; LINE 34 not translated: R1 to R31 are all used\n" +
  "        LD R1, a(R0)\n";
const LIMIT_REGISTERS = "a R1, x -, y -";

// a program that uses all seven instructions, and the hex code each must get (worked out by hand from its bits)
const ALL_INSTRUCTIONS = "sugod\nhimo x = 10\nhimo y = (x + 5) * 2\nhimo z = y / x - 32767\n" +
  "himo c = 'A'\nhimo m = 0 - 1\nipakita x\ntapos\n";
const HEX_CODES = [
  ["DADDIU R1, R0, #10", "0x6401000A"],
  ["SD R1, x(R0)", "0xFC010000"],
  ["LD R1, x(R0)", "0xDC010000"],
  ["DADDU R3, R1, R2", "0x0022182D"],
  ["DMUL R5, R3, R4", "0x0064289C"],
  ["DDIV R6, R5, R1", "0x00A1309E"],
  ["DADDIU R7, R0, #32767", "0x64077FFF"],   // the biggest number that can be written in a program
  ["DSUBU R8, R6, R7", "0x00C7402F"]
];

// the 8 bytes in memory of three variables of ALL_INSTRUCTIONS, least significant byte first
const MEMORY_BYTES = [
  ["x", "0A 00 00 00 00 00 00 00"],   // 10
  ["c", "41 00 00 00 00 00 00 00"],   // 'A' = 65
  ["m", "FF FF FF FF FF FF FF FF"]    // -1
];

// the INS lines encoding-test.c must print: line, hex, type, bit fields, text (worked out by hand)
const ENCODINGS = [
  "INS\t1\t0x0022182F\tR\t000000 00001 00010 00011 00000 101111\tDSUBU R3, R1, R2",
  "INS\t1\t0x00A3309C\tR\t000000 00101 00011 00110 00010 011100\tDMUL R6, R5, R3",
  "INS\t1\t0x00E2409E\tR\t000000 00111 00010 01000 00010 011110\tDDIV R8, R7, R2"
];

// prints PASS or FAIL for one check, and both texts when they differ
function check(name, actual, expected) {
  if (actual === expected) {
    console.log("PASS  " + name);
  } else {
    failures++;
    console.log("FAIL  " + name + "\n--- got:\n" + actual + "\n--- expected:\n" + expected);
  }
}

// a check that could not run at all
function fail(message) {
  failures++;
  console.log("FAIL  " + message);
}

// reads a text file without the \r of Windows line endings
function readText(file) {
  return fs.readFileSync(file, "utf8").split("\r").join("");
}

// what tagbis.exe prints, given its arguments and the text it reads from the keyboard (stdin)
function runExe(args, input) {
  return childProcess.spawnSync(exe, args, { input: input, encoding: "utf8" }).stdout.split("\r").join("");
}

// runs tagbis.exe -ide and returns the lines of one kind (e.g. "INS") as lists of fields, without the kind
function ideFields(source, kind) {
  const found = [];
  for (const line of runExe(["-ide"], source).split("\n")) {
    const fields = line.split("\t");
    if (fields[0] === kind) found.push(fields.slice(1));
  }
  return found;
}

// the output.s of a program, from the ASM lines
function outputSOf(source) {
  let outputS = "";
  for (const fields of ideFields(source, "ASM")) outputS += fields.join("\t") + "\n";
  return outputS;
}

// each variable and its register, like "a R1, b R2" (VAR fields: name, type, value, address, bytes, register)
function registersOf(source) {
  return ideFields(source, "VAR").map(function (fields) { return fields[0] + " " + fields[5]; }).join(", ");
}

// tagbis.exe in the terminal: with the file name (the demo command), and reading stdin as PowerShell's pipe sends it
function testTerminal() {
  for (const [programFile, expectedFile] of PROGRAMS) {
    const name = path.basename(programFile);
    const expected = readText(path.join(__dirname, "expected", expectedFile));
    check("tagbis.exe " + name, runExe([programFile], ""), expected);
    const withBom = "\uFEFF" + readText(programFile);   // PowerShell's pipe puts a BOM in front
    check("Get-Content " + name + " | tagbis.exe  (starts with a BOM)", runExe([], withBom), expected);
  }
}

// tagbis.exe -ide: output.s, the registers, the R31 limit, the hex code of every kind of instruction, and the
// little-endian bytes in memory
function testIdeMode() {
  check("-ide output.s", outputSOf(OUTPUT_S_PROGRAM), readText(path.join(__dirname, "expected", "output.s")));
  check("-ide registers", registersOf(OUTPUT_S_PROGRAM), REGISTERS);
  check("-ide past R31: output.s", outputSOf(LIMIT_PROGRAM).slice(-LIMIT_LAST_LINES.length), LIMIT_LAST_LINES);
  check("-ide past R31: registers", registersOf(LIMIT_PROGRAM), LIMIT_REGISTERS);
  const hexOf = new Map();   // instruction text -> hex code (INS fields: line, hex, type, bits, text)
  for (const fields of ideFields(ALL_INSTRUCTIONS, "INS")) {
    if (!hexOf.has(fields[4])) hexOf.set(fields[4], fields[1]);
  }
  for (const [text, hex] of HEX_CODES) check("-ide hex  " + text + " = " + hex, hexOf.get(text), hex);
  const bytesOf = new Map();   // variable name -> its 8 bytes (VAR fields: name, type, value, address, bytes, register)
  for (const fields of ideFields(ALL_INSTRUCTIONS, "VAR")) bytesOf.set(fields[0], fields[4]);
  for (const [name, bytes] of MEMORY_BYTES) check("-ide bytes  " + name + " = " + bytes, bytesOf.get(name), bytes);
}

// tagbis.wasm (the same C, compiled by emcc for the web page) must print exactly what tagbis.exe -ide prints
async function testWasm() {
  if (!fs.existsSync(wasmLoader)) return fail("tagbis.wasm not found: run  node build_wasm.js  first");
  const createTagbis = require(wasmLoader);
  for (const [programFile] of PROGRAMS) {
    const source = readText(programFile);
    const lines = [];
    const tagbis = await createTagbis({ print: function (line) { lines.push(line); } });   // a new module per run
    tagbis.ccall("tagbis_run", null, ["string"], [source]);
    const name = "tagbis.wasm " + path.basename(programFile) + " = tagbis.exe -ide";
    check(name, lines.join("\n") + "\n", runExe(["-ide"], source));
  }
}

// compiles encoding-test.c with gcc into the temp folder, runs it, and checks the three lines it prints
function testEncodings() {
  const testExe = path.join(os.tmpdir(), "tagbis-encoding-test.exe");
  const build = childProcess.spawnSync("gcc", ["-Wall", path.join(__dirname, "encoding-test.c"), "-o", testExe],
    { encoding: "utf8" });
  if (build.status !== 0) return fail("encoding-test.c did not compile (is gcc on PATH?)\n" + (build.stderr || ""));
  const lines = childProcess.spawnSync(testExe, { encoding: "utf8" }).stdout.split("\r").join("").split("\n");
  for (let i = 0; i < ENCODINGS.length; i++) {
    const fields = ENCODINGS[i].split("\t");
    check("encoding  " + fields[5] + " = " + fields[2], lines[i], ENCODINGS[i]);
  }
}

// runs every group of checks, then prints the total
async function main() {
  if (fs.existsSync(exe)) {
    testTerminal();
    testIdeMode();
    await testWasm();
  } else {
    fail("tagbis.exe not found: run build.bat first");
  }
  testEncodings();
  if (failures === 0) console.log("\nAll checks passed.");
  else console.log("\n" + failures + " check(s) FAILED.");
  process.exitCode = failures;
}

main();
