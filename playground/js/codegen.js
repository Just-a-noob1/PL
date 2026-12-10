// codegen.js - turns each statement into MIPS64 Release 6 instructions and writes output.s for EduMIPS64.
// Phase 5: code generation.
// CFG rules: <var_declaration> and <assignment> (stored with SD), <expression>, <term>, <factor> (computed in registers).

// every instruction Tagbis uses: its format (I or R), its 6-bit code (the opcode for I-type, the funct for R-type),
// its 5 shamt bits (R-type only) and its operands in the order they are written in assembly.
// DMUL and DDIV are the MIPS64 Release 6 forms: the answer goes straight into rd, and shamt 00010 picks
// the low 64 bits of the product (DMUL) or the quotient (DDIV).
const INSTRUCTION_TABLE = {
  DADDIU: { type: "I", code: "011001", operands: ["rt", "rs", "immediate"] },
  LUI: { type: "I", code: "001111", operands: ["rt", "immediate"] },
  ORI: { type: "I", code: "001101", operands: ["rt", "rs", "immediate"] },
  LD: { type: "I", code: "110111", operands: ["rt", "label"] },
  SD: { type: "I", code: "111111", operands: ["rt", "label"] },
  DADDU: { type: "R", code: "101101", shamt: "00000", operands: ["rd", "rs", "rt"] },
  DSUBU: { type: "R", code: "101111", shamt: "00000", operands: ["rd", "rs", "rt"] },
  DMUL: { type: "R", code: "011100", shamt: "00010", operands: ["rd", "rs", "rt"] },
  DDIV: { type: "R", code: "011110", shamt: "00010", operands: ["rd", "rs", "rt"] },
  SYSCALL: { type: "R", code: "001100", shamt: "00000", operands: ["immediate"] }
};

const LAST_REGISTER = 25;   // values go in r1 to r25 (the registers above them have special jobs)
let nextRegister = 1;       // the next free register on the current line
let highestRegister = 0;    // the highest register used on the current line

// a whole number as bits, with zeros in front to make it exactly width bits long
function toBits(number, width) {
  return number.toString(2).padStart(width, "0");
}

// the 5 bits of a register field; a register the instruction does not use is r0
function registerBits(register) {
  if (register === undefined) return "00000";
  return toBits(register, 5);
}

// the fields of the 32-bit machine code; parts holds the numbers rs, rt, rd, immediate
// I-type: opcode(6) rs(5) rt(5) immediate(16)     R-type: 000000 rs(5) rt(5) rd(5) shamt(5) funct(6)
function encodeInstruction(name, parts) {
  const entry = INSTRUCTION_TABLE[name];
  if (entry.type === "I") {
    return [
      { name: "opcode", bits: entry.code },
      { name: "rs", bits: registerBits(parts.rs) },
      { name: "rt", bits: registerBits(parts.rt) },
      { name: "immediate", bits: toBits(parts.immediate & 0xFFFF, 16) }
    ];
  }
  return [
    { name: "opcode", bits: "000000" },
    { name: "rs", bits: registerBits(parts.rs) },
    { name: "rt", bits: registerBits(parts.rt) },
    { name: "rd", bits: registerBits(parts.rd) },
    { name: "shamt", bits: entry.shamt },
    { name: "funct", bits: entry.code }
  ];
}

// the assembly text, like "daddiu r1, r0, 10", written in the operand order from the table
function instructionText(name, parts) {
  const words = [];
  for (const operand of INSTRUCTION_TABLE[name].operands) {
    if (operand === "immediate") words.push(parts.immediate);
    else if (operand === "label") words.push(parts.label + "(r0)");   // a variable's address in memory
    else words.push("r" + parts[operand]);
  }
  return name.toLowerCase() + " " + words.join(", ");
}

// one instruction for the assembly list: its text, its type, its fields and its hex code
function makeInstruction(name, parts) {
  const fields = encodeInstruction(name, parts);
  let binary = "";
  for (const field of fields) binary = binary + field.bits;
  return {
    kind: "instruction",
    text: instructionText(name, parts),
    type: INSTRUCTION_TABLE[name].type,
    fields: fields,
    hex: "0x" + parseInt(binary, 2).toString(16).toUpperCase().padStart(8, "0")
  };
}

// a comment line for output.s
function makeComment(text) {
  return { kind: "comment", text: text };
}

// takes the next free register and returns its number
function takeRegister() {
  const register = nextRegister;
  nextRegister++;
  if (register > highestRegister) highestRegister = register;
  return register;
}

// puts a number (0 to 2147483647) into a new register
function loadNumber(number, code) {
  const register = takeRegister();
  if (number <= 32767) {
    code.push(makeInstruction("DADDIU", { rt: register, rs: 0, immediate: number }));
  } else {
    // LUI loads the top 16 bits, then ORI adds the bottom 16 bits
    code.push(makeInstruction("LUI", { rt: register, immediate: number >> 16 }));
    code.push(makeInstruction("ORI", { rt: register, rs: register, immediate: number & 0xFFFF }));
  }
  return register;
}

// loads a variable from memory into a new register
function loadVariable(name, variables, code) {
  const register = takeRegister();
  code.push(makeInstruction("LD", { rt: register, immediate: variables.get(name).address, label: name }));
  return register;
}

// a + b, a - b, a * b or a / b, with the answer in register a
function addOperation(op, a, b, code) {
  if (op === "+") code.push(makeInstruction("DADDU", { rd: a, rs: a, rt: b }));
  if (op === "-") code.push(makeInstruction("DSUBU", { rd: a, rs: a, rt: b }));
  if (op === "*") code.push(makeInstruction("DMUL", { rd: a, rs: a, rt: b }));
  if (op === "/") code.push(makeInstruction("DDIV", { rd: a, rs: a, rt: b }));
}

// the code that computes an expression; returns the register that holds the answer
function generateValue(node, variables, code) {
  if (node.kind === "number") return loadNumber(node.value, code);
  if (node.kind === "character") return loadNumber(node.value.charCodeAt(0), code);
  if (node.kind === "variable") return loadVariable(node.name, variables, code);
  const a = generateValue(node.left, variables, code);
  const b = generateValue(node.right, variables, code);
  addOperation(node.op, a, b, code);
  nextRegister--;   // register b is free again
  return a;
}

// the assembly for one statement: a "; LINE n: ..." comment, then its instructions
function generateLine(lineNumber, text, tree, variables) {
  const heading = "; LINE " + lineNumber + ": " + text.trim();
  if (tree.kind === "print" || tree.kind === "expression") {
    return [makeComment(heading + "  (printing is not translated)")];
  }
  // himo and = : compute the value, then store it in the variable's 8 bytes
  nextRegister = 1;   // registers restart at r1 on every line
  highestRegister = 0;
  const code = [];
  const register = generateValue(tree.value, variables, code);
  code.push(makeInstruction("SD", { rt: register, immediate: variables.get(tree.name).address, label: tree.name }));
  if (highestRegister > LAST_REGISTER) {
    return [makeComment(heading + "  (needs more than 25 registers; not translated)")];
  }
  return [makeComment(heading)].concat(code);
}

// the end of every program: syscall 0 stops EduMIPS64
function generateEnd() {
  return [makeComment("; end of program"), makeInstruction("SYSCALL", { immediate: 0 })];
}

// the text of output.s: .data reserves 8 bytes for each variable, .code holds the instructions
function buildOutputS(variables, assembly) {
  const lines = ["; Tagbis -> MIPS64, generated for EduMIPS64", ".data"];
  for (const name of variables.keys()) {
    lines.push((name + ": .space 8").padEnd(20) + " ; address " + variables.get(name).address);
  }
  lines.push("", ".code");
  for (const item of assembly) {
    if (item.kind === "comment") lines.push(item.text);
    else lines.push("    " + item.text);
  }
  return lines.join("\n") + "\n";
}

// the 8 bytes of a value as they sit in memory, least significant byte first
function littleEndianBytes(number) {
  const bytes = [];
  for (let i = 0; i < 8; i++) {
    bytes.push((number & 0xFF).toString(16).toUpperCase().padStart(2, "0"));
    number = number >> 8;   // keeps the sign, so negative numbers fill with FF
  }
  return bytes.join(" ");
}
