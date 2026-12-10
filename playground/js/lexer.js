// lexer.js - turns one line of Tagbis text into a list of tokens.
// Phase 1: lexical analysis. A lexical error becomes a BAD token that carries its message.
// CFG rules: keywords, <identifier>, <integer>, <string_literal>, <character_literal>, operators.

// A token is an object { type, text }, plus value (NUM, STRING, CHAR_LIT) or message (BAD).
const KEYWORDS = ["sugod", "tapos", "himo", "ipakita"];
const OPERATORS = new Map([
  ["=", "ASSIGN"], ["+", "PLUS"], ["-", "MINUS"], ["*", "MUL"],
  ["/", "DIV"], ["(", "LPAREN"], [")", "RPAREN"]
]);
const SMALLEST_NUMBER = -2147483648;   // the 32-bit limits (interpreter.js uses them too)
const BIGGEST_NUMBER = 2147483647;

// true for a letter a-z or A-Z
function isLetter(character) {
  return (character >= "a" && character <= "z") || (character >= "A" && character <= "Z");
}

// true for a digit 0-9
function isDigit(character) {
  return character >= "0" && character <= "9";
}

// the index just after a run of digits that starts at index
function skipDigits(line, index) {
  while (index < line.length && isDigit(line[index])) index++;
  return index;
}

// a keyword, or <identifier> -> a letter, then letters or digits
function readWord(line, start) {
  let end = start + 1;
  while (end < line.length && (isLetter(line[end]) || isDigit(line[end]))) end++;
  const word = line.slice(start, end);
  if (KEYWORDS.includes(word)) return { type: word.toUpperCase(), text: word };
  return { type: "ID", text: word };
}

// <integer> -> one or more digits; it must fit in 32 bits, and a decimal like 3.5 is an error
function readNumber(line, start) {
  const end = skipDigits(line, start);
  if (line[end] === "." && end + 1 < line.length && isDigit(line[end + 1])) {
    const decimalEnd = skipDigits(line, end + 1);
    return { type: "BAD", text: line.slice(start, decimalEnd), message: "Decimals not allowed" };
  }
  const text = line.slice(start, end);
  if (Number(text) > BIGGEST_NUMBER) return { type: "BAD", text: text, message: "Number too big" };
  return { type: "NUM", text: text, value: Number(text) };
}

// <string_literal> -> " any characters except " and newline "   (the value has no quotes)
function readString(line, start) {
  const close = line.indexOf('"', start + 1);
  if (close === -1) return { type: "BAD", text: line.slice(start), message: 'Missing closing "' };
  return { type: "STRING", text: line.slice(start, close + 1), value: line.slice(start + 1, close) };
}

// <character_literal> -> ' exactly one character (not ') '   ('' and 'AB' are errors)
function readCharacter(line, start) {
  if (start + 2 < line.length && line[start + 1] !== "'" && line[start + 2] === "'") {
    return { type: "CHAR_LIT", text: line.slice(start, start + 3), value: line[start + 1] };
  }
  let end = line.length;   // no closing ': the error runs to the end of the line
  const close = line.indexOf("'", start + 1);
  if (close !== -1) end = close + 1;
  const message = "A character literal holds exactly one character";
  return { type: "BAD", text: line.slice(start, end), message: message };
}

// the one token that starts at index start
function readToken(line, start) {
  const character = line[start];
  if (isLetter(character)) return readWord(line, start);
  if (isDigit(character)) return readNumber(line, start);
  if (character === '"') return readString(line, start);
  if (character === "'") return readCharacter(line, start);
  if (OPERATORS.has(character)) return { type: OPERATORS.get(character), text: character };
  return { type: "BAD", text: character, message: "Invalid Character" };
}

// all the tokens of one line (spaces, tabs and \r only separate tokens)
function lexLine(line) {
  const lineTokens = [];
  let index = 0;
  while (index < line.length) {
    const character = line[index];
    if (character === " " || character === "\t" || character === "\r") {
      index++;
    } else {
      const token = readToken(line, index);
      lineTokens.push(token);
      index = index + token.text.length;   // jump over the token's text
    }
  }
  return lineTokens;
}
