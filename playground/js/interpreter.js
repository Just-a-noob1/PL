// interpreter.js - runs a whole Tagbis program line by line and collects everything the screen shows.
// Phase 4: execution. runProgram also calls phases 1, 2, 3 and 5 for every line, in that order.
// CFG rules: <program> -> sugod <newline> <body> tapos, <body> -> <line> <body> | empty, <line>.

// the value of an expression as a plain number (a character gives its character code)
function evaluate(node, variables) {
  if (node.kind === "number") return node.value;
  if (node.kind === "character") return node.value.charCodeAt(0);
  if (node.kind === "variable") return variables.get(node.name).value;
  const left = evaluate(node.left, variables);
  const right = evaluate(node.right, variables);
  let result;
  if (node.op === "+") result = left + right;
  else if (node.op === "-") result = left - right;
  else if (node.op === "*") result = left * right;
  else if (right === 0) throw new Error("Division by zero");
  else result = Math.trunc(left / right);   // rounds toward zero, like C: 7 / 2 = 3
  // compute first, then check the range (a product far outside the range is clearly too big)
  if (result < SMALLEST_NUMBER || result > BIGGEST_NUMBER) throw new Error("Number too big");
  return result;
}

// phase 4 for one statement: create a variable, change one, or print a value
function executeStatement(tree, variables, output) {
  if (tree.kind === "print" && tree.value.kind === "string") {
    output.push({ type: "out", text: tree.value.value });
    return;
  }
  const value = evaluate(tree.value, variables);
  const type = typeOf(tree.value, variables);
  if (tree.kind === "declare") {
    variables.set(tree.name, { type: type, value: value, address: variables.size * 8 });
  } else if (tree.kind === "assign") {
    variables.get(tree.name).value = value;
  } else if (type === "character") {
    output.push({ type: "out", text: String.fromCharCode(value) });
  } else {
    output.push({ type: "out", text: String(value) });
  }
}

// an empty result, filled in by runProgram
function newResult() {
  return {
    output: [],            // printed lines and errors: { type: "out" or "error", text }
    tokenLines: [],        // for the Tokens tab: { line, text, tokens, newline }
    variables: new Map(),  // name -> { type, value, address }
    assembly: [],          // comments and instructions, for output.s and the Binary / Hex tab
    outputS: "",           // the text of output.s
    errorLine: 0,          // the line of the last error: one error per line (like error_line in tagbis.y)
    counts: {
      tokens: 0, trees: 0, checked: 0, executed: 0, instructions: 0,
      errors: { Lexical: 0, Syntax: 0, Semantic: 0, Execution: 0 }
    }
  };
}

// adds "LINE n: Sayop (message)" to the output, but only the first error of a line
function report(result, lineNumber, phase, message) {
  if (result.errorLine === lineNumber) return;
  result.output.push({ type: "error", text: "LINE " + lineNumber + ": Sayop (" + message + ")" });
  result.errorLine = lineNumber;
  result.counts.errors[phase]++;
}

// a token that should not be there: a BAD token gives its own lexical error, any other a syntax error
function reportWrongToken(result, lineNumber, token, message) {
  if (token.type === "BAD") report(result, lineNumber, "Lexical", token.message);
  else report(result, lineNumber, "Syntax", message);
}

// phase 1 for one line: the lexer turned each lexical error into a BAD token; throw the first one
function checkForBadTokens(lineTokens) {
  for (const token of lineTokens) {
    if (token.type === "BAD") throw new Error(token.message);
  }
}

// one body line through the five phases; the first error skips the rest of that line
function runLine(result, lineNumber, text, lineTokens) {
  let phase = "Lexical";   // the phase we are in, so that an error gets the right phase name
  try {
    checkForBadTokens(lineTokens);
    phase = "Syntax";
    const tree = parseLine(lineTokens);
    result.counts.trees++;
    phase = "Semantic";
    checkStatement(tree, result.variables);
    result.counts.checked++;
    phase = "Execution";
    executeStatement(tree, result.variables, result.output);
    result.counts.executed++;
    const code = generateLine(lineNumber, text, tree, result.variables);   // code generation never fails
    result.assembly = result.assembly.concat(code);
  } catch (error) {
    report(result, lineNumber, phase, error.message);
  }
}

// line 1 must hold only the keyword sugod; returns false if it does not
function checkFirstLine(result) {
  const lineTokens = result.tokenLines[0].tokens;
  if (lineTokens.length === 1 && lineTokens[0].type === "SUGOD") return true;
  if (lineTokens.length === 0) {
    report(result, 1, "Syntax", "Program must start with sugod");
  } else if (lineTokens[0].type !== "SUGOD") {
    reportWrongToken(result, 1, lineTokens[0], "Program must start with sugod");
  } else {
    reportWrongToken(result, 1, lineTokens[1], "Invalid syntax");
  }
  return false;
}

// <body> -> <line> <body> | empty : runs every line up to tapos
function runBody(result) {
  const lines = result.tokenLines;
  for (let i = 1; i < lines.length; i++) {
    const lineTokens = lines[i].tokens;
    if (lineTokens.length === 0) continue;   // <line> -> <newline>: a blank line
    if (lineTokens[0].type === "TAPOS") {
      checkTapos(result, i);
      return;
    }
    runLine(result, lines[i].line, lines[i].text, lineTokens);   // <line> -> <statement> <newline>
  }
  report(result, lines.length, "Syntax", "Missing tapos");
}

// tapos must be alone on its line, and only blank lines may follow it
function checkTapos(result, taposIndex) {
  const lines = result.tokenLines;
  if (lines[taposIndex].tokens.length > 1) {
    reportWrongToken(result, taposIndex + 1, lines[taposIndex].tokens[1], "Code after tapos");
    return;
  }
  for (let i = taposIndex + 1; i < lines.length; i++) {
    if (lines[i].tokens.length > 0) {
      reportWrongToken(result, i + 1, lines[i].tokens[0], "Code after tapos");
      return;
    }
  }
}

// phase 1 for the whole program: the tokens of every line, for the Tokens tab and the token count
function lexAllLines(result, source) {
  const lines = source.split("\n");
  // a final Enter does not start a new line
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  for (let i = 0; i < lines.length; i++) {
    const lineTokens = lexLine(lines[i]);   // the lexer skips \r (Windows line endings) like a space
    const hasNewline = i < lines.length - 1 || source.endsWith("\n");
    result.tokenLines.push({ line: i + 1, text: lines[i], tokens: lineTokens, newline: hasNewline });
    result.counts.tokens += lineTokens.length;
    if (hasNewline) result.counts.tokens++;   // the NEWLINE token
  }
}

// phase 5 at the end: add syscall 0, count the instructions and write output.s
function finishCode(result) {
  result.assembly = result.assembly.concat(generateEnd());
  for (const item of result.assembly) {
    if (item.kind === "instruction") result.counts.instructions++;
  }
  result.outputS = buildOutputS(result.variables, result.assembly);
}

// <program> -> sugod <newline> <body> tapos : runs a whole program and returns one result object
function runProgram(source) {
  const result = newResult();
  lexAllLines(result, source);
  if (checkFirstLine(result)) runBody(result);
  finishCode(result);
  return result;
}
