// the blank program: the Blangko example, what Clear puts in the editor, and the start when there is no saved code
const EMPTY_PROGRAM = "sugod\n\ntapos\n";

// the example programs in the Examples menu; each name matches an <option value="..."> in index.html
const EXAMPLES = new Map([
  ["blank", EMPTY_PROGRAM],
  [
    "sample",
    `sugod
himo x = 10
himo y = (x + 5) * 2
himo grado = 'A'
y = y / 3
x = x - 4
grado = 'B'
ipakita "Kumusta, Tagbis!"
ipakita grado
ipakita x + y * 2
tapos
`,
  ],
  [
    "average",
    `sugod
himo g1 = 88
himo g2 = 92
himo g3 = 79
himo g4 = 95
himo kabuuan = g1 + g2 + g3 + g4
himo average = kabuuan / 4
himo marka = 'P'
ipakita "Kabuuan sa mga grado:"
ipakita kabuuan
ipakita "Average:"
ipakita average
ipakita "Marka:"
ipakita marka
tapos
`,
  ],
  [
    "hello",
    `sugod
ipakita "Kumusta, Kalibutan!"
tapos
`,
  ],
  [
    "errors",
    `sugod
himo x = 10
himo c = 'A'
ipakita 'Z'
ipakita luna
c + 1
x = 'B'
c = 5
himo x = 2
himo d = 'AB'
himo e = ''
himo f = 3.5
ipakita 8 / 0
himo g = 4;
ipakita "no end
himo = 5
2 + 3 * 4
tapos
`,
  ],
]);
const STORAGE_KEY = "tagbis.code";
const SERVER_MESSAGE =
  "Start the server: node server.js, then open http://localhost:3000";

const codeBox = document.getElementById("code");
const gutter = document.getElementById("gutter");
let lastOutputS = ""; // the output.s of the last run, for the Download button

// runs a program in C and returns every line C printed. A new module is made for every Run,
// so all C global variables (line_no, the variable table, the lexer) start fresh, like a new tagbis.exe.
async function runTagbis(code) {
  const lines = [];
  const tagbis = await createTagbis({
    print: function (line) {
      lines.push(line);
    },
  });
  tagbis.ccall("tagbis_run", null, ["string"], [code]);
  return lines;
}

// the free text of a line: every field from index on, joined again (a string may contain a TAB)
function textFrom(fields, index) {
  return fields.slice(index).join("\t");
}

// one INS line: the instruction's hex code, its type (I or R), its bit fields and its text
function parseInstruction(fields) {
  return {
    line: Number(fields[1]),
    hex: fields[2],
    type: fields[3],
    bits: fields[4].split(" "),
    text: textFrom(fields, 5),
  };
}

// one VAR line: a variable's name, its type, its value, its address, its 8 bytes and its register
function parseVariable(fields) {
  return {
    name: fields[1],
    type: fields[2],
    value: Number(fields[3]),
    address: fields[4],
    bytes: fields[5],
    register: fields[6],
  }; // like R5, or - when its line was not translated
}

// sorts the lines C printed by their first field (OUT, ERROR, TOKEN, INS, VAR, ASM)
function parseLines(lines) {
  const result = {
    output: [],
    tokens: [],
    instructions: [],
    variables: [],
    asm: [],
  };
  for (const line of lines) {
    const fields = line.split("\t");
    const kind = fields[0];
    if (kind === "OUT")
      result.output.push({ type: "out", text: textFrom(fields, 1) });
    if (kind === "ERROR") {
      const message =
        "LINE " + fields[1] + ": Sayop (" + textFrom(fields, 3) + ")";
      result.output.push({ type: "error", text: message });
    }
    if (kind === "TOKEN") {
      result.tokens.push({
        line: Number(fields[1]),
        type: fields[2],
        text: textFrom(fields, 3),
      });
    }
    if (kind === "INS") result.instructions.push(parseInstruction(fields));
    if (kind === "VAR") result.variables.push(parseVariable(fields));
    if (kind === "ASM") result.asm.push(textFrom(fields, 1));
  }
  return result;
}

// makes text safe to put inside HTML
function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// text in a <code> tag (a monospace font), made safe for HTML
function codeTag(text) {
  return "<code>" + escapeHtml(text) + "</code>";
}

// fills a tab with a table: a row of headers, then one row for each list of cells
function showTable(panelId, headers, rows) {
  let html = "<table><tr><th>" + headers.join("</th><th>") + "</th></tr>";
  for (const row of rows)
    html += "<tr><td>" + row.join("</td><td>") + "</td></tr>";
  document.getElementById(panelId).innerHTML = html + "</table>";
}

// the output panel: printed lines, and errors in red (or one message, also in red)
function showOutput(output) {
  let html = "";
  for (const item of output)
    html +=
      '<div class="' + item.type + '">' + escapeHtml(item.text) + "</div>";
  if (html === "") html = '<div class="note">No output.</div>';
  document.getElementById("output").innerHTML = html;
}

// the token types whose text is shown next to the type in the Tokens tab (a display choice only)
const TOKENS_WITH_TEXT = ["ID", "NUM", "STRING", "CHAR_LIT", "BAD"];

// the Tokens tab: one row per source line, with a small box for each of its tokens
function showTokens(tokens, sourceLines) {
  const chipsByLine = new Map();
  for (const token of tokens) {
    let chip = '<span class="chip ' + token.type + '">' + token.type;
    if (TOKENS_WITH_TEXT.includes(token.type))
      chip += " <small>" + escapeHtml(token.text) + "</small>";
    chipsByLine.set(
      token.line,
      (chipsByLine.get(token.line) || "") + chip + "</span>",
    );
  }
  const rows = [];
  for (const [line, chips] of chipsByLine)
    rows.push([line, codeTag(sourceLines[line - 1]), chips]);
  showTable("tokensTab", ["Line", "Source", "Tokens"], rows);
}

// the names of the bit fields, for the labels in the Binary / Hex tab
const FIELD_NAMES = new Map([
  ["I", ["opcode", "rs", "rt", "immediate"]],
  ["R", ["opcode", "rs", "rt", "rd", "shamt", "funct"]],
]);

// the Binary / Hex tab: every instruction with its bit fields (as coloured boxes) and its hex code
function showBinary(instructions, sourceLines) {
  const rows = [];
  let lastLine = 0;
  for (const instruction of instructions) {
    let source = "";                                  // ← NEW (4 lines)
    if (instruction.line !== lastLine)
      source = escapeHtml((sourceLines[instruction.line - 1] || "").trim());
    lastLine = instruction.line;
    const names = FIELD_NAMES.get(instruction.type);
    let boxes = "";
    for (let i = 0; i < instruction.bits.length; i++) {
      const label = "<small>" + names[i] + "</small>";
      boxes +=
        '<span class="field ' +
        names[i] +
        '">' +
        label +
        instruction.bits[i] +
        "</span>";
    }
    rows.push([
      codeTag(instruction.text),
      instruction.type,
      source,
      boxes,
      codeTag(instruction.hex),
    ]);
  }
  showTable(
    "binaryTab",
    ["Instruction", "Type", "Source", "Binary (32 bits)", "Hex"],
    rows,
  );
}

// the Memory tab: every variable with its value, its register, its address and its 8 bytes in memory
function showMemory(variables) {
  const rows = [];
  for (const variable of variables) {
    let value = variable.value;
    if (variable.type === "character")
      value = "'" + String.fromCharCode(value) + "' (code " + value + ")";
    const name = escapeHtml(variable.name);
    rows.push([
      name,
      variable.type,
      escapeHtml(value),
      variable.register,
      variable.address,
      codeTag(variable.bytes),
    ]);
  }
  showTable(
    "memoryTab",
    [
      "Name",
      "Type",
      "Value",
      "Register",
      "Address",
      "Bytes in memory (little-endian)",
    ],
    rows,
  );
}

// shows everything from one run; output.s is the ASM lines, one per line
function showResult(result, sourceLines) {
  showOutput(result.output);
  showTokens(result.tokens, sourceLines);
  lastOutputS = result.asm.join("\n") + "\n";
  document.getElementById("outputSText").textContent = lastOutputS;
  showBinary(result.instructions, sourceLines);
  showMemory(result.variables);
}

// runs the code in the editor through C and shows the result (or why it could not run)
async function run() {
  if (location.protocol === "file:") {
    showOutput([{ type: "error", text: SERVER_MESSAGE }]);
    return;
  }
  const code = codeBox.value;
  try {
    showResult(parseLines(await runTagbis(code)), code.split("\n"));
  } catch (error) {
    const message =
      "Could not run tagbis.wasm (" +
      error.message +
      "). Build it: node build_wasm.js";
    showOutput([{ type: "error", text: message }]);
  }
}

// writes the line numbers next to the editor
function showLineNumbers() {
  const lineCount = codeBox.value.split("\n").length;
  let numbers = "";
  for (let i = 1; i <= lineCount; i++) numbers += i + "\n";
  gutter.textContent = numbers;
}

// the code changed: new line numbers, and keep it in the browser for next time
function codeChanged() {
  showLineNumbers();
  try {
    localStorage.setItem(STORAGE_KEY, codeBox.value);
  } catch (error) {
    // this browser does not allow saving (for example in a private window): just skip it
  }
}

// the saved code, or the blank program when there is none
function loadCode() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    // this browser does not allow reading saved code: use the blank program
  }
  if (saved === null || saved.trim() === "") return EMPTY_PROGRAM;
  return saved;
}

// puts a program in the editor and runs it; asks first if that would replace the user's own code
function replaceCode(program) {
  const ownCode = !Array.from(EXAMPLES.values()).includes(codeBox.value);
  if (ownCode && !confirm("Replace your code?")) return;
  codeBox.value = program;
  codeBox.scrollTop = 0; // back to the top (the line numbers follow it)
  codeChanged();
  run();
}

// saves the output.s of the last run as a file on the user's computer
function downloadOutputS() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([lastOutputS], { type: "text/plain" }),
  );
  link.download = "output.s";
  link.click();
}

// shows the tab that was clicked and hides the others
function selectTab(clickedTab) {
  for (const tab of document.querySelectorAll(".tab")) {
    tab.classList.toggle("active", tab === clickedTab);
    document.getElementById(tab.dataset.panel).hidden = tab !== clickedTab;
  }
}

// connect the editor, the buttons, the menu and the tabs
codeBox.addEventListener("input", codeChanged);
codeBox.addEventListener("scroll", function () {
  gutter.scrollTop = codeBox.scrollTop;
}); // line numbers follow
document.getElementById("runButton").addEventListener("click", run);
document.getElementById("clearButton").addEventListener("click", function () {
  replaceCode(EMPTY_PROGRAM);
});
document
  .getElementById("downloadButton")
  .addEventListener("click", downloadOutputS);
document
  .getElementById("examples")
  .addEventListener("change", function (event) {
    replaceCode(EXAMPLES.get(event.target.value));
    event.target.selectedIndex = 0; // show "Examples" again
  });
document.addEventListener("keydown", function (event) {
  // Ctrl+Enter runs the program from anywhere
  if (event.ctrlKey && event.key === "Enter") {
    event.preventDefault();
    run();
  }
});
for (const tab of document.querySelectorAll(".tab")) {
  tab.addEventListener("click", function () {
    selectTab(tab);
  });
}

// start with the saved code (or the blank program), already run
codeBox.value = loadCode();
if (codeBox.value === EMPTY_PROGRAM) {
  // blank program: put the cursor on its empty line 2, ready to type
  codeBox.focus();
  codeBox.setSelectionRange(6, 6); // position 6 is just after "sugod" and its Enter
}
showLineNumbers();
run();
