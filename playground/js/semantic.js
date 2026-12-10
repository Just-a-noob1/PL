// semantic.js - checks the names and types in one statement, without calculating anything.
// Phase 3: semantic analysis.
// CFG rules: <var_declaration>, <assignment>, <print_value>, and the <identifier>s inside <expression>.

const MAX_VARIABLES = 256;

// the type of a value, "number" or "character"; throws for an undeclared name or character arithmetic
function typeOf(node, variables) {
  if (node.kind === "number") return "number";
  if (node.kind === "character") return "character";
  if (node.kind === "variable") {
    if (!variables.has(node.name)) throw new Error("Undeclared variable " + node.name);
    return variables.get(node.name).type;
  }
  const leftType = typeOf(node.left, variables);     // a binary node: + - * /
  const rightType = typeOf(node.right, variables);
  if (leftType === "character" || rightType === "character") throw new Error("Cannot do arithmetic with a character");
  return "number";
}

// checks one statement; throws an Error with the first problem found
function checkStatement(tree, variables) {
  if (tree.kind === "print" && tree.value.kind === "string") return;   // a string needs no check
  const valueType = typeOf(tree.value, variables);                     // always check the value first
  if (tree.kind === "declare") checkDeclare(tree.name, variables);
  if (tree.kind === "assign") checkAssign(tree.name, valueType, variables);
}

// himo: the name must be new, and there is room for at most 256 variables
function checkDeclare(name, variables) {
  if (variables.has(name)) throw new Error(name + " already declared");
  if (variables.size >= MAX_VARIABLES) throw new Error("Too many variables");
}

// =: the variable must exist and keep its type
function checkAssign(name, valueType, variables) {
  if (!variables.has(name)) throw new Error("Undeclared variable " + name);
  const variableType = variables.get(name).type;
  if (variableType === "character" && valueType === "number") throw new Error(name + " holds a character, not a number");
  if (variableType === "number" && valueType === "character") throw new Error(name + " holds a number, not a character");
}
