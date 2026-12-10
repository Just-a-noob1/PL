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
  [path.join(__dirname, "limits.tbs"), "limits.txt"]
];

// the program whose output.s is in expected/output.s
const OUTPUT_S_PROGRAM = "sugod\nhimo x = 10\nhimo y = (x + 5) * 2\ntapos\n";

// a program that uses all ten instructions, and the hex code each must get (worked out by hand from its bits)
const ALL_INSTRUCTIONS = "sugod\nhimo x = 10\nhimo y = (x + 5) * 2\nhimo z = y / x - 70000\n" +
  "himo c = 'A'\nhimo m = 0 - 1\ntapos\n";
const HEX_CODES = [
  ["daddiu r1, r0, 10", "0x6401000A"],
  ["sd r1, x(r0)", "0xFC010000"],
  ["ld r1, x(r0)", "0xDC010000"],
  ["daddu r1, r1, r2", "0x0022082D"],
  ["dmul r1, r1, r2", "0x0022089C"],
  ["ddiv r1, r1, r2", "0x0022089E"],
  ["lui r2, 1", "0x3C020001"],          // 70000 = 1 * 65536 + 4464
  ["ori r2, r2, 4464", "0x34421170"],
  ["dsubu r1, r1, r2", "0x0022082F"],
  ["syscall 0", "0x0000000C"]
];

// the 8 bytes in memory of three variables of ALL_INSTRUCTIONS, least significant byte first
const MEMORY_BYTES = [
  ["x", "0A 00 00 00 00 00 00 00"],   // 10
  ["c", "41 00 00 00 00 00 00 00"],   // 'A' = 65
  ["m", "FF FF FF FF FF FF FF FF"]    // -1
];

// the INS lines encoding-test.c must print: line, hex, type, bit fields, text (worked out by hand)
const ENCODINGS = [
  "INS\t1\t0x0022182F\tR\t000000 00001 00010 00011 00000 101111\tdsubu r3, r1, r2",
  "INS\t1\t0x00A3309C\tR\t000000 00101 00011 00110 00010 011100\tdmul r6, r5, r3",
  "INS\t1\t0x00E2409E\tR\t000000 00111 00010 01000 00010 011110\tddiv r8, r7, r2"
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

// tagbis.exe -ide: output.s, the hex code of every kind of instruction, and the little-endian bytes in memory
function testIdeMode() {
  let outputS = "";
  for (const fields of ideFields(OUTPUT_S_PROGRAM, "ASM")) outputS += fields.join("\t") + "\n";
  check("-ide output.s", outputS, readText(path.join(__dirname, "expected", "output.s")));
  const hexOf = new Map();   // instruction text -> hex code (INS fields: line, hex, type, bits, text)
  for (const fields of ideFields(ALL_INSTRUCTIONS, "INS")) {
    if (!hexOf.has(fields[4])) hexOf.set(fields[4], fields[1]);
  }
  for (const [text, hex] of HEX_CODES) check("-ide hex  " + text + " = " + hex, hexOf.get(text), hex);
  const bytesOf = new Map();   // variable name -> its 8 bytes (VAR fields: name, type, value, address, bytes)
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
