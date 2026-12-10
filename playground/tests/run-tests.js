/* =====================================================================
   run-tests.js — tests for js/engine.js (no npm packages needed).

   Run from the playground folder:   node tests/run-tests.js

   Checks:
     - ../input.tbs and ../errors.tbs give the expected output
     - the same output as ../tagbis.exe (if it exists and can run here)
     - the sample program with Windows line endings
     - edge cases: missing sugod / tapos, code after tapos, syntax errors, big numbers
     - instruction encodings (DADDIU, DADDU, SD)
   ===================================================================== */

"use strict";

var fs = require("fs");
var path = require("path");
var childProcess = require("child_process");
var Tagbis = require("../js/engine.js");

var projectDir = path.join(__dirname, "..", "..");  // D:\PL (tagbis.exe and .tbs files)
var passed = 0;
var failed = 0;

function check(name, actual, expected) {
  if (actual === expected) {
    passed++;
    console.log("PASS  " + name);
  } else {
    failed++;
    console.log("FAIL  " + name);
    console.log("  --- got ---\n" + actual);
    console.log("  --- expected ---\n" + expected);
  }
}

function readTbs(fileName) {
  return fs.readFileSync(path.join(projectDir, fileName), "utf8");
}

/* ===== Expected outputs ===== */
var EXPECTED_INPUT = [
  "Kumusta, Tagbis!",
  "B",
  "!",
  "6",
  "10",
  "26"
].join("\n");

var EXPECTED_ERRORS = [
  "Z",
  "LINE 5: Sayop (Undeclared variable luna)",
  "LINE 6: Sayop (Cannot do arithmetic with a character)",
  "LINE 7: Sayop (x holds a number, not a character)",
  "LINE 8: Sayop (c holds a character, not a number)",
  "LINE 9: Sayop (x already declared)",
  "LINE 10: Sayop (A character literal holds exactly one character)",
  "LINE 11: Sayop (A character literal holds exactly one character)",
  "LINE 12: Sayop (Decimals not allowed)",
  "LINE 13: Sayop (Division by zero)",
  "LINE 14: Sayop (Invalid Character)",
  "LINE 15: Sayop (Missing closing \")",
  "LINE 16: Sayop (Invalid syntax)",
  "14"
].join("\n");

/* ===== Test files from the parent folder ===== */
console.log("== Test programs ==");
check("input.tbs", Tagbis.run(readTbs("input.tbs")).text, EXPECTED_INPUT);
check("errors.tbs", Tagbis.run(readTbs("errors.tbs")).text, EXPECTED_ERRORS);

var sampleCrlf = "sugod\r\nhimo x = 10\r\nhimo y = (x + 5) * 2\r\nhimo grado = 'A'\r\ny = y / 3\r\nx = x - 4\r\n" +
  "grado = 'B'\r\nipakita \"Kumusta, Tagbis!\"\r\nipakita grado\r\nipakita x + y * 2\r\ntapos\r\n\r\n";
check("sample program with \\r\\n line endings", Tagbis.run(sampleCrlf).text, "Kumusta, Tagbis!\nB\n26");

/* ===== Same output as tagbis.exe ===== */
console.log("\n== Compare with tagbis.exe ==");
var exePath = path.join(projectDir, "tagbis.exe");
if (process.platform === "win32" && fs.existsSync(exePath)) {
  ["input.tbs", "errors.tbs"].forEach(function (fileName) {
    var source = readTbs(fileName);
    var exe = childProcess.spawnSync(exePath, [], { input: source, encoding: "utf8" });
    var exeText = (exe.stdout || "").replace(/\r/g, "").trim();
    check(fileName + " matches tagbis.exe", Tagbis.run(source).text.trim(), exeText);
  });
} else {
  console.log("SKIP  tagbis.exe not found or not on Windows");
}

/* ===== Edge cases ===== */
console.log("\n== Edge cases ==");
var edgeCases = [
  ["no sugod", "himo x = 1\ntapos", "LINE 1: Sayop (Program must start with sugod)"],
  ["missing tapos", "sugod\nhimo x = 1\n", "LINE 2: Sayop (Missing tapos)"],
  ["code after tapos", "sugod\ntapos\n\nx\n", "LINE 4: Sayop (Code after tapos)"],
  ["syntax errors, 7 / 2, big number",
    "sugod\nipakita\nx = 5 6\nipakita 7 / 2\nhimo b = 40000\nipakita b\ntapos",
    "LINE 2: Sayop (Invalid syntax)\nLINE 3: Sayop (Invalid syntax)\n3\n40000"]
];
edgeCases.forEach(function (c) {
  check(c[0], Tagbis.run(c[1]).text, c[2]);
});

var bigNumber = Tagbis.run("sugod\nhimo b = 40000\ntapos").asm
  .filter(function (a) { return a.kind === "ins"; })
  .map(function (a) { return a.ins.text; })
  .join(" | ");
check("40000 uses LUI + ORI", bigNumber, "LUI r1, 0 | ORI r1, r1, 40000 | SD r1, b(r0) | SYSCALL 0");

/* ===== Encodings ===== */
console.log("\n== Instruction encodings ==");
function hexOf(ins) {
  return Tagbis.makeInstruction(ins).enc.hex;
}
check("DADDIU r1, r0, 10 = 0x6401000A", hexOf({ op: "DADDIU", rt: 1, rs: 0, imm: 10 }), "0x6401000A");
check("DADDU r3, r1, r2 = 0x0022182D", hexOf({ op: "DADDU", rd: 3, rs: 1, rt: 2 }), "0x0022182D");
check("SD r5, y(r0) = 0xFC050008", hexOf({ op: "SD", rt: 5, rs: 0, imm: 8, sym: "y" }), "0xFC050008");

/* ===== Summary ===== */
console.log("\n" + passed + " passed, " + failed + " failed");
process.exitCode = failed ? 1 : 0;
