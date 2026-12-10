/* =====================================================================
   engine.js — the Tagbis interpreter and MIPS64 code generator.

   Phases:
     1. Lexical analysis   — lexLine() turns one line of text into CAPS tokens
     2. Syntax analysis    — parseLine() checks a line against the CFG and builds a tree
     3. Semantic analysis  — checkStatement() finds undeclared variables, type errors, ...
     4. Evaluation         — evaluate() computes values; run() prints and stores them
     5. Code generation    — generateValue() emits MIPS64 instructions, encode() makes binary/hex

   No DOM code here. In the browser this file creates window.Tagbis;
   in Node it is exported with module.exports (see tests/run-tests.js).
   ===================================================================== */

(function (root) {
  "use strict";

  /* =================================================================
     1. LEXICAL ANALYSIS
     ================================================================= */

  var KEYWORDS = { sugod: "SUGOD", tapos: "TAPOS", himo: "HIMO", ipakita: "IPAKITA" };

  var OPERATORS = {
    "=": "ASSIGN", "+": "PLUS", "-": "MINUS", "*": "MUL",
    "/": "DIV", "(": "LPAREN", ")": "RPAREN"
  };

  function isLetter(c) {
    return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z");
  }

  function isDigit(c) {
    return c >= "0" && c <= "9";
  }

  /* Turns one line (without its newline) into tokens.
     Each token: { type, text, start, end } plus value (NUM, STRING, CHAR_LIT) or msg (BAD). */
  function lexLine(line) {
    var tokens = [];
    var i = 0;
    var n = line.length;

    function push(type, start, extra) {
      var token = { type: type, text: line.slice(start, i), start: start, end: i };
      if (extra) {
        for (var key in extra) token[key] = extra[key];
      }
      tokens.push(token);
    }

    while (i < n) {
      var c = line[i];
      var start = i;

      // spaces, tabs and \r (Windows line endings) are skipped
      if (c === " " || c === "\t" || c === "\r") {
        i++;
        continue;
      }

      // <identifier> or keyword: a letter, then letters or digits
      if (isLetter(c)) {
        while (i < n && (isLetter(line[i]) || isDigit(line[i]))) i++;
        var word = line.slice(start, i);
        push(KEYWORDS[word] || "ID", start);
        continue;
      }

      // <integer>: one or more digits (a decimal like 3.5 is an error)
      if (isDigit(c)) {
        while (i < n && isDigit(line[i])) i++;
        if (line[i] === "." && i + 1 < n && isDigit(line[i + 1])) {
          i++;
          while (i < n && isDigit(line[i])) i++;
          push("BAD", start, { msg: "Decimals not allowed" });
        } else {
          push("NUM", start, { value: BigInt(line.slice(start, i)) });
        }
        continue;
      }

      // <string_literal>: " any characters except " "
      if (c === "\"") {
        var close = line.indexOf("\"", i + 1);
        if (close < 0) {
          i = n;
          push("BAD", start, { msg: "Missing closing \"" });
        } else {
          i = close + 1;
          push("STRING", start, { value: line.slice(start + 1, close) });
        }
        continue;
      }

      // <character_literal>: ' exactly one character '
      if (c === "'") {
        if (i + 2 < n && line[i + 1] !== "'" && line[i + 2] === "'") {
          i += 3;
          push("CHAR_LIT", start, { value: line[start + 1] });
        } else {
          i++;
          while (i < n && line[i] !== "'") i++;
          if (i < n) i++;
          push("BAD", start, { msg: "A character literal holds exactly one character" });
        }
        continue;
      }

      // operators and parentheses
      if (OPERATORS[c]) {
        i++;
        push(OPERATORS[c], start);
        continue;
      }

      // anything else
      i++;
      push("BAD", start, { msg: "Invalid Character" });
    }
    return tokens;
  }

  /* =================================================================
     2. SYNTAX ANALYSIS  (recursive descent, one function per production)
     ================================================================= */

  function LineSyntaxError(message) {
    this.msg = message;
  }

  /* Parses the tokens of one body line into a statement tree.
     Throws LineSyntaxError on the first bad token. A BAD token reports its own lexer message. */
  function parseLine(tokens) {
    var pos = 0;

    function peek() {
      var token = tokens[pos];
      if (token && token.type === "BAD") throw new LineSyntaxError(token.msg);
      return token;
    }

    function at(type) {
      var token = peek();
      return !!token && token.type === type;
    }

    function expect(type) {
      var token = peek();
      if (!token || token.type !== type) throw new LineSyntaxError("Invalid syntax");
      pos++;
      return token;
    }

    // the statement must use up the whole line
    function endOfLine(node) {
      if (pos < tokens.length) {
        peek();
        throw new LineSyntaxError("Invalid syntax");
      }
      return node;
    }

    // <factor> -> <integer> | <identifier> | ( <expression> )
    function factor() {
      var token = peek();
      if (!token) throw new LineSyntaxError("Invalid syntax");
      if (token.type === "NUM") {
        pos++;
        return { k: "num", v: token.value };
      }
      if (token.type === "ID") {
        pos++;
        return { k: "var", name: token.text };
      }
      if (token.type === "LPAREN") {
        pos++;
        var inner = expression();
        expect("RPAREN");
        return inner;
      }
      throw new LineSyntaxError("Invalid syntax");
    }

    // <term> -> <term> * <factor> | <term> / <factor> | <factor>
    function term() {
      var left = factor();
      while (at("MUL") || at("DIV")) {
        var op = tokens[pos++].type;
        left = { k: "bin", op: op, l: left, r: factor() };
      }
      return left;
    }

    // <expression> -> <expression> + <term> | <expression> - <term> | <term>
    function expression() {
      var left = term();
      while (at("PLUS") || at("MINUS")) {
        var op = tokens[pos++].type;
        left = { k: "bin", op: op, l: left, r: term() };
      }
      return left;
    }

    // right-hand side of himo / assignment: <expression> | <character_literal>
    function valueOrCharacter() {
      if (at("CHAR_LIT")) {
        var token = tokens[pos++];
        return { k: "char", ch: token.value };
      }
      return expression();
    }

    // <statement> -> <var_declaration> | <assignment> | <print_statement> | <expression>
    var first = peek();

    // <var_declaration> -> himo <identifier> = <expression> | himo <identifier> = <character_literal>
    if (first.type === "HIMO") {
      pos++;
      var name = expect("ID").text;
      expect("ASSIGN");
      return endOfLine({ k: "decl", name: name, value: valueOrCharacter() });
    }

    // <assignment> -> <identifier> = <expression> | <identifier> = <character_literal>
    if (first.type === "ID" && tokens.length > 1) {
      pos++;
      var next = peek();
      pos--;
      if (next && next.type === "ASSIGN") {
        pos += 2;
        return endOfLine({ k: "assign", name: first.text, value: valueOrCharacter() });
      }
    }

    // <print_statement> -> ipakita <print_value>
    // <print_value>     -> <string_literal> | <character_literal> | <expression>
    if (first.type === "IPAKITA") {
      pos++;
      if (at("STRING")) return endOfLine({ k: "print", what: "string", text: tokens[pos++].value });
      if (at("CHAR_LIT")) return endOfLine({ k: "print", what: "char", ch: tokens[pos++].value });
      return endOfLine({ k: "print", what: "expr", value: expression() });
    }

    // a bare <expression>
    return endOfLine({ k: "expr", value: expression() });
  }

  /* =================================================================
     5. CODE GENERATION — instruction text and 32-bit encodings
     (used by run() below)
     ================================================================= */

  var I_TYPE_OPCODES = { DADDIU: "011001", LUI: "001111", ORI: "001101", LD: "110111", SD: "111111" };
  var R_TYPE_FUNCTS = { DADDU: "101101", DSUBU: "101111", DMULT: "011100", DDIV: "011110", MFLO: "010010", SYSCALL: "001100" };

  // n as a binary string of exactly `width` bits
  function toBits(n, width) {
    var s = (n >>> 0).toString(2);
    while (s.length < width) s = "0" + s;
    return s.slice(-width);
  }

  // the assembly text of an instruction, e.g. "DADDIU r1, r0, 10"
  function instructionText(ins) {
    switch (ins.op) {
      case "DADDIU": return "DADDIU r" + ins.rt + ", r" + ins.rs + ", " + ins.imm;
      case "LUI": return "LUI r" + ins.rt + ", " + ins.imm;
      case "ORI": return "ORI r" + ins.rt + ", r" + ins.rs + ", " + ins.imm;
      case "LD":
      case "SD": return ins.op + " r" + ins.rt + ", " + ins.sym + "(r0)";
      case "DADDU":
      case "DSUBU": return ins.op + " r" + ins.rd + ", r" + ins.rs + ", r" + ins.rt;
      case "DMULT":
      case "DDIV": return ins.op + " r" + ins.rs + ", r" + ins.rt;
      case "MFLO": return "MFLO r" + ins.rd;
      case "SYSCALL": return "SYSCALL 0";
    }
  }

  /* I-type = opcode(6) rs(5) rt(5) immediate(16)
     R-type = 000000 rs(5) rt(5) rd(5) shamt(5) funct(6) */
  function encode(ins) {
    var isIType = !!I_TYPE_OPCODES[ins.op];
    var fields;
    if (isIType) {
      fields = [
        ["opcode", I_TYPE_OPCODES[ins.op]],
        ["rs", toBits(ins.rs || 0, 5)],
        ["rt", toBits(ins.rt || 0, 5)],
        ["immediate", toBits((ins.imm || 0) & 0xFFFF, 16)]
      ];
    } else {
      fields = [
        ["opcode", "000000"],
        ["rs", toBits(ins.rs || 0, 5)],
        ["rt", toBits(ins.rt || 0, 5)],
        ["rd", toBits(ins.rd || 0, 5)],
        ["shamt", "00000"],
        ["funct", R_TYPE_FUNCTS[ins.op]]
      ];
    }
    var binary = fields.map(function (f) { return f[1]; }).join("");
    var hex = parseInt(binary, 2).toString(16).toUpperCase();
    while (hex.length < 8) hex = "0" + hex;
    return {
      type: isIType ? "I" : "R",
      fields: fields.map(function (f) { return { name: f[0], bits: f[1] }; }),
      binary: binary,
      hex: "0x" + hex
    };
  }

  // builds a full instruction object: fields + text + encoding
  function makeInstruction(ins) {
    ins.text = instructionText(ins);
    ins.enc = encode(ins);
    return ins;
  }

  /* =================================================================
     The whole program: runs all five phases line by line
     ================================================================= */

  function run(source) {
    var lines = String(source).split("\n").map(function (l) { return l.replace(/\r$/, ""); });
    // a final newline does not start a new line
    var lineCount = (lines.length > 1 && lines[lines.length - 1] === "") ? lines.length - 1 : lines.length;

    // ---- Phase 1: lexical analysis of every line ----
    var tokensByLine = lines.map(lexLine);

    var result = { output: [], errorLines: {}, tokenLines: [], asm: [], vars: [], counts: {} };
    var variables = {};      // name -> { name, type, value, address, index }
    var creationOrder = [];  // variable names in the order they were created
    var linesParsed = 0;
    var tokenCount = 0;

    for (var q = 0; q < lineCount; q++) {
      var hasNewline = q < lines.length - 1;
      result.tokenLines.push({ line: q + 1, src: lines[q], toks: tokensByLine[q], newline: hasNewline });
      tokenCount += tokensByLine[q].length + (hasNewline ? 1 : 0);
    }

    function reportError(line, message) {
      result.output.push({ type: "error", line: line, text: "LINE " + line + ": Sayop (" + message + ")" });
      result.errorLines[line] = true;
    }

    function addComment(text) {
      result.asm.push({ kind: "comment", text: text });
    }

    function finish() {
      addComment("; end of program");
      result.asm.push({ kind: "ins", ins: makeInstruction({ op: "SYSCALL" }) });
      result.vars = creationOrder.map(function (name) { return variables[name]; });
      result.counts = {
        tokens: tokenCount,
        parsed: linesParsed,
        errors: result.output.filter(function (o) { return o.type === "error"; }).length,
        printed: result.output.filter(function (o) { return o.type === "out"; }).length,
        instructions: result.asm.filter(function (a) { return a.kind === "ins"; }).length
      };
      result.outputS = buildOutputS(result);
      result.text = result.output.map(function (o) { return o.text; }).join("\n");
      return result;
    }

    /* ---- Phases 3 + 4: semantic analysis and evaluation of an expression ----
       Returns { isChar, v } (v is a 64-bit BigInt). Calls fail(message) on a semantic error. */
    function evaluate(node, fail) {
      if (node.k === "num") return { isChar: false, v: node.v };
      if (node.k === "var") {
        var variable = variables[node.name];
        if (!variable) {
          fail("Undeclared variable " + node.name);
          return { isChar: false, v: 0n };
        }
        return { isChar: variable.type === "character", v: variable.value };
      }
      var a = evaluate(node.l, fail);
      var b = evaluate(node.r, fail);
      if (a.isChar || b.isChar) {
        fail("Cannot do arithmetic with a character");
        return { isChar: false, v: 0n };
      }
      var value;
      switch (node.op) {
        case "PLUS": value = a.v + b.v; break;
        case "MINUS": value = a.v - b.v; break;
        case "MUL": value = a.v * b.v; break;
        default:
          if (b.v === 0n) {
            fail("Division by zero");
            return { isChar: false, v: 0n };
          }
          value = a.v / b.v; // BigInt division rounds toward zero: 7 / 2 = 3
      }
      return { isChar: false, v: BigInt.asIntN(64, value) };
    }

    // how a value is printed: a character prints as itself
    function display(value) {
      return value.isChar ? String.fromCharCode(Number(value.v)) : value.v.toString();
    }

    /* ---- Phase 3: semantic checks for one statement ----
       Returns { error, value }: error is the first problem found (or null). */
    function checkStatement(ast) {
      var firstError = null;
      function fail(message) {
        if (!firstError) firstError = message;
      }
      var value = null;

      if (ast.k === "decl" || ast.k === "assign") {
        value = ast.value.k === "char"
          ? { isChar: true, v: BigInt(ast.value.ch.charCodeAt(0)) }
          : evaluate(ast.value, fail);
        if (!firstError) {
          if (ast.k === "decl") {
            if (variables[ast.name]) fail(ast.name + " already declared");
          } else {
            var variable = variables[ast.name];
            if (!variable) fail("Undeclared variable " + ast.name);
            else if (variable.type === "character" && !value.isChar) fail(ast.name + " holds a character, not a number");
            else if (variable.type === "integer" && value.isChar) fail(ast.name + " holds a number, not a character");
          }
        }
      } else if (ast.k === "expr" || (ast.k === "print" && ast.what === "expr")) {
        value = evaluate(ast.value, fail);
      }
      return { error: firstError, value: value };
    }

    /* ---- Phase 5: code for one value; returns the register holding it ---- */
    function generateValue(node, ctx) {
      var reg;
      if (node.k === "num" || node.k === "char") {
        reg = ++ctx.reg;
        var n = node.k === "char" ? node.ch.charCodeAt(0) : Number(node.v & 0xFFFFFFFFn);
        if (n > 32767) {
          ctx.code.push(makeInstruction({ op: "LUI", rt: reg, rs: 0, imm: Math.floor(n / 65536) & 0xFFFF }));
          ctx.code.push(makeInstruction({ op: "ORI", rt: reg, rs: reg, imm: n & 0xFFFF }));
        } else {
          ctx.code.push(makeInstruction({ op: "DADDIU", rt: reg, rs: 0, imm: n }));
        }
        return reg;
      }
      if (node.k === "var") {
        reg = ++ctx.reg;
        ctx.code.push(makeInstruction({ op: "LD", rt: reg, rs: 0, imm: variables[node.name].address, sym: node.name }));
        return reg;
      }
      var a = generateValue(node.l, ctx);
      var b = generateValue(node.r, ctx);
      if (node.op === "PLUS" || node.op === "MINUS") {
        reg = ++ctx.reg;
        ctx.code.push(makeInstruction({ op: node.op === "PLUS" ? "DADDU" : "DSUBU", rd: reg, rs: a, rt: b }));
      } else {
        ctx.code.push(makeInstruction({ op: node.op === "MUL" ? "DMULT" : "DDIV", rs: a, rt: b }));
        reg = ++ctx.reg;
        ctx.code.push(makeInstruction({ op: "MFLO", rd: reg }));
      }
      return reg;
    }

    // ---- Phase 5: the code for one line, headed by a "; LINE n: ..." comment ----
    function emitLine(lineNo, sourceLine, build) {
      var ctx = { reg: 0, code: [] }; // registers restart at r1 on every line
      build(ctx);
      var heading = "; LINE " + lineNo + ": " + sourceLine.trim();
      if (ctx.reg > 25) {
        addComment(heading + "  (needs more than 25 registers; not translated)");
        return;
      }
      addComment(heading);
      ctx.code.forEach(function (ins) {
        result.asm.push({ kind: "ins", ins: ins, line: lineNo });
      });
    }

    // one body line: phases 2 to 5
    function processLine(lineNo, sourceLine, tokens) {
      // Phase 2: syntax analysis
      var ast;
      try {
        ast = parseLine(tokens);
      } catch (e) {
        if (e instanceof LineSyntaxError) {
          reportError(lineNo, e.msg);
          return;
        }
        throw e;
      }

      // Phase 3: semantic analysis
      var checked = checkStatement(ast);
      if (checked.error) {
        reportError(lineNo, checked.error);
        return;
      }
      var value = checked.value;

      // Phase 4: evaluation — store or print
      if (ast.k === "decl") {
        variables[ast.name] = {
          name: ast.name,
          type: value.isChar ? "character" : "integer",
          value: value.v,
          address: creationOrder.length * 8,
          index: creationOrder.length
        };
        creationOrder.push(ast.name);
      } else if (ast.k === "assign") {
        variables[ast.name].value = value.v;
      } else if (ast.k === "print" && ast.what === "string") {
        result.output.push({ type: "out", line: lineNo, text: ast.text });
      } else if (ast.k === "print" && ast.what === "char") {
        result.output.push({ type: "out", line: lineNo, text: ast.ch });
      } else {
        result.output.push({ type: "out", line: lineNo, text: display(value) });
      }

      // Phase 5: code generation
      if (ast.k === "print" && ast.what !== "expr") {
        addComment("; LINE " + lineNo + ": " + sourceLine.trim() + "  (printing is not translated)");
      } else if (ast.k === "decl" || ast.k === "assign") {
        emitLine(lineNo, sourceLine, function (ctx) {
          var reg = generateValue(ast.value, ctx);
          var variable = variables[ast.name];
          ctx.code.push(makeInstruction({ op: "SD", rt: reg, rs: 0, imm: variable.address, sym: ast.name }));
        });
      } else {
        emitLine(lineNo, sourceLine, function (ctx) {
          generateValue(ast.value, ctx);
        });
      }
    }

    // ---- Phase 2: <program> -> sugod <newline> <body> tapos ----
    var firstLine = tokensByLine[0];
    if (!firstLine.length || firstLine[0].type !== "SUGOD") {
      reportError(1, "Program must start with sugod");
      return finish();
    }
    linesParsed = 1;
    if (firstLine.length > 1) {
      reportError(1, firstLine[1].type === "BAD" ? firstLine[1].msg : "Invalid syntax");
    }

    // <body> -> <line> <body> | empty
    var i;
    var foundTapos = false;
    for (i = 1; i < lineCount; i++) {
      var tokens = tokensByLine[i];
      var lineNo = i + 1;
      linesParsed++;
      if (!tokens.length) continue; // <line> -> <newline>
      if (tokens[0].type === "TAPOS") {
        foundTapos = true;
        if (tokens.length > 1) {
          reportError(lineNo, tokens[1].type === "BAD" ? tokens[1].msg : "Code after tapos");
          return finish();
        }
        break;
      }
      processLine(lineNo, lines[i], tokens);
    }
    if (!foundTapos) {
      reportError(Math.max(lineCount, 1), "Missing tapos");
      return finish();
    }

    // only blank lines are allowed after tapos
    for (var j = i + 1; j < lineCount; j++) {
      if (tokensByLine[j].length) {
        reportError(j + 1, "Code after tapos");
        return finish();
      }
    }
    return finish();
  }

  /* =================================================================
     5. CODE GENERATION — the EduMIPS64 file (output.s)
     ================================================================= */

  function padRight(s, width) {
    while (s.length < width) s += " ";
    return s;
  }

  // "    daddiu r1, r0, 10": indented, mnemonic in lowercase
  function eduMipsLine(ins) {
    var text = ins.text;
    var space = text.indexOf(" ");
    var line = space < 0 ? text.toLowerCase() : text.slice(0, space).toLowerCase() + text.slice(space);
    return "    " + line;
  }

  function buildOutputS(result) {
    var out = ["; Tagbis -> MIPS64, generated for EduMIPS64", ".data"];
    result.vars.forEach(function (v) {
      out.push(padRight(v.name + ": .space 8", 20) + " ; address " + v.address);
    });
    out.push("", ".code");
    result.asm.forEach(function (a) {
      out.push(a.kind === "comment" ? a.text : eduMipsLine(a.ins));
    });
    return out.join("\n") + "\n";
  }

  /* ---- public API ---- */
  var Tagbis = {
    lexLine: lexLine,
    parseLine: parseLine,
    run: run,
    encode: encode,
    makeInstruction: makeInstruction,
    mkIns: makeInstruction // old name, kept for compatibility
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Tagbis;
  root.Tagbis = Tagbis;
})(typeof window !== "undefined" ? window : globalThis);
