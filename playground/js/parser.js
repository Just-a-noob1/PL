// parser.js - checks that the tokens of one line follow the CFG, and builds a syntax tree.
// Phase 2: syntax analysis (recursive descent: one function for each CFG production).
// CFG rules: <line>, <statement>, <var_declaration>, <assignment>, <print_statement>, <print_value>, <expression>, <term>, <factor>.

// The parser reads one line at a time. These two variables remember where it is.
let tokens = [];    // the tokens of the line being parsed (never BAD: those are reported first)
let position = 0;   // the index of the next token to read

// true when the next token has this type
function nextIs(type) {
  return position < tokens.length && tokens[position].type === type;
}

// takes the next token; if the line has already ended, the syntax is wrong
function takeToken() {
  if (position >= tokens.length) throw new Error("Invalid syntax");
  position++;
  return tokens[position - 1];
}

// takes the next token, which must have this type
function expect(type) {
  if (!nextIs(type)) throw new Error("Invalid syntax");
  return takeToken();
}

// <line> -> <statement> <newline>   (blank lines never reach the parser)
function parseLine(lineTokens) {
  tokens = lineTokens;
  position = 0;
  const tree = parseStatement();
  // the statement must fill the whole line
  if (position < tokens.length) throw new Error("Invalid syntax");
  return tree;
}

// <statement> -> <var_declaration> | <assignment> | <print_statement> | <expression>
function parseStatement() {
  if (nextIs("HIMO")) return parseDeclaration();
  if (nextIs("IPAKITA")) return parsePrint();
  const isAssignment = nextIs("ID") && tokens.length > 1 && tokens[1].type === "ASSIGN";
  if (isAssignment) return parseAssignment();
  return { kind: "expression", value: parseExpression() };
}

// <var_declaration> -> himo <identifier> = <expression> | himo <identifier> = <character_literal>
function parseDeclaration() {
  expect("HIMO");
  const name = expect("ID").text;
  expect("ASSIGN");
  let value;
  if (nextIs("CHAR_LIT")) value = { kind: "character", value: takeToken().value };
  else value = parseExpression();
  return { kind: "declare", name: name, value: value };
}

// <assignment> -> <identifier> = <expression> | <identifier> = <character_literal>
function parseAssignment() {
  const name = expect("ID").text;
  expect("ASSIGN");
  let value;
  if (nextIs("CHAR_LIT")) value = { kind: "character", value: takeToken().value };
  else value = parseExpression();
  return { kind: "assign", name: name, value: value };
}

// <print_statement> -> ipakita <print_value>
function parsePrint() {
  expect("IPAKITA");
  return { kind: "print", value: parsePrintValue() };
}

// <print_value> -> <string_literal> | <character_literal> | <expression>
function parsePrintValue() {
  if (nextIs("STRING")) return { kind: "string", value: takeToken().value };
  if (nextIs("CHAR_LIT")) return { kind: "character", value: takeToken().value };
  return parseExpression();
}

// <expression> -> <expression> + <term> | <expression> - <term> | <term>
// The left recursion becomes a loop, so 10 - 3 - 2 is read as (10 - 3) - 2.
function parseExpression() {
  let tree = parseTerm();
  while (nextIs("PLUS") || nextIs("MINUS")) {
    const op = takeToken().text;
    tree = { kind: "binary", op: op, left: tree, right: parseTerm() };
  }
  return tree;
}

// <term> -> <term> * <factor> | <term> / <factor> | <factor>
// Same loop one level down, so * and / are done before + and -.
function parseTerm() {
  let tree = parseFactor();
  while (nextIs("MUL") || nextIs("DIV")) {
    const op = takeToken().text;
    tree = { kind: "binary", op: op, left: tree, right: parseFactor() };
  }
  return tree;
}

// <factor> -> <integer> | <identifier> | ( <expression> )
function parseFactor() {
  const token = takeToken();
  if (token.type === "NUM") return { kind: "number", value: token.value };
  if (token.type === "ID") return { kind: "variable", name: token.text };
  if (token.type !== "LPAREN") throw new Error("Invalid syntax");
  const inside = parseExpression();
  expect("RPAREN");
  return inside;
}
