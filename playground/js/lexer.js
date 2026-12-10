// lexer.js - turns one line of Tagbis text into a list of tokens.
// Phase 1: lexical analysis. A lexical error becomes a BAD token that carries its message.
// CFG rules: keywords, <identifier>, <integer>, <string_literal>, <character_literal>, operators.

const KEYWORDS = ["sugod", "tapos", "himo", "ipakita"];
const OPERATORS = new Map([["=", "ASSIGN"], ["+", "PLUS"], ["-", "MINUS"], ["*", "MUL"], ["/", "DIV"], ["(", "LPAREN"], [")", "RPAREN"]]);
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

// a token of the given type: the text from start up to (not including) end
function makeToken(type, line, start, end) {
  return { type: type, text: line.slice(start, end), start: start, end: end };
}

// a BAD token: the text is not part of Tagbis, and message says why
function makeBadToken(line, start, end, message) {
  const token = makeToken("BAD", line, start, end);
  token.message = message;
  return token;
}

// a keyword, or <identifier> -> a letter, then letters or digits
function lexWord(line, start) {
  let end = start + 1;
  while (end < line.length && (isLetter(line[end]) || isDigit(line[end]))) end++;
  const word = line.slice(start, end);
  if (KEYWORDS.includes(word)) return makeToken(word.toUpperCase(), line, start, end);
  return makeToken("ID", line, start, end);
}

// <integer> -> one or more digits; it must fit in 32 bits, and a decimal like 3.5 is an error
function lexNumber(line, start) {
  const end = skipDigits(line, start);
  if (line[end] === "." && end + 1 < line.length && isDigit(line[end + 1])) {
    return makeBadToken(line, start, skipDigits(line, end + 1), "Decimals not allowed");
  }
  const token = makeToken("NUM", line, start, end);
  token.value = Number(token.text);
  if (token.value > BIGGEST_NUMBER) return makeBadToken(line, start, end, "Number too big");
  return token;
}

// <string_literal> -> " any characters except " and newline "   (the value has no quotes)
function lexString(line, start) {
  const close = line.indexOf('"', start + 1);
  if (close === -1) return makeBadToken(line, start, line.length, 'Missing closing "');
  const token = makeToken("STRING", line, start, close + 1);
  token.value = line.slice(start + 1, close);
  return token;
}

// <character_literal> -> ' exactly one character (not ') '   ('' and 'AB' are errors)
function lexCharacter(line, start) {
  if (start + 2 < line.length && line[start + 1] !== "'" && line[start + 2] === "'") {
    const token = makeToken("CHAR_LIT", line, start, start + 3);
    token.value = line[start + 1];
    return token;
  }
  let end = line.length;                       // no closing ': the error runs to the end of the line
  const close = line.indexOf("'", start + 1);
  if (close !== -1) end = close + 1;
  return makeBadToken(line, start, end, "A character literal holds exactly one character");
}

// the one token that starts at index start
function lexToken(line, start) {
  const character = line[start];
  if (isLetter(character)) return lexWord(line, start);
  if (isDigit(character)) return lexNumber(line, start);
  if (character === '"') return lexString(line, start);
  if (character === "'") return lexCharacter(line, start);
  if (OPERATORS.has(character)) return makeToken(OPERATORS.get(character), line, start, start + 1);
  return makeBadToken(line, start, start + 1, "Invalid Character");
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
      const token = lexToken(line, index);
      lineTokens.push(token);
      index = token.end;
    }
  }
  return lineTokens;
}
