// ui.js - shows the result of one run on the page: the output, the phase strip and the four tabs.
// Phase: none (screen only); it shows what phases 1 to 5 produced.
// CFG rules: none.

// the token types whose text is shown next to the type in the Tokens tab
const TOKENS_WITH_TEXT = ["ID", "NUM", "STRING", "CHAR_LIT", "BAD"];

// makes text safe to put inside HTML
function escapeHtml(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// text in a <code> tag (a monospace font), made safe for HTML
function codeTag(text) {
  return "<code>" + escapeHtml(text) + "</code>";
}

// one table row: each cell inside <td> (or <th> for the header row)
function makeRow(tag, cells) {
  let html = "<tr>";
  for (const cell of cells) html += "<" + tag + ">" + cell + "</" + tag + ">";
  return html + "</tr>";
}

// fills a tab with a table: a row of headers, then one row for each list of cells
function showTable(panelId, headers, rows) {
  let html = "<table>" + makeRow("th", headers);
  for (const row of rows) html += makeRow("td", row);
  document.getElementById(panelId).innerHTML = html + "</table>";
}

// the output panel: printed lines, and errors in red
function showOutput(output) {
  let html = "";
  for (const item of output) html += '<div class="' + item.type + '">' + escapeHtml(item.text) + "</div>";
  if (html === "") html = '<div class="note">No output.</div>';
  document.getElementById("output").innerHTML = html;
}

// the phase strip: one number per phase; a box is red when that phase found an error
function showPhases(counts) {
  const numbers = [counts.tokens, counts.trees, counts.checked, counts.executed, counts.instructions];
  const errors = counts.errors;
  // code generation never reports an error, so its box is never red
  const errorCounts = [errors.Lexical, errors.Syntax, errors.Semantic, errors.Execution, 0];
  for (let i = 0; i < 5; i++) {
    const box = document.getElementById("phase" + (i + 1));
    box.querySelector(".count").textContent = numbers[i];
    box.classList.toggle("bad", errorCounts[i] > 0);
  }
}

// one token as a small box: its type, plus its text for names, numbers, literals and bad tokens
function tokenChip(token) {
  let html = '<span class="chip ' + token.type + '">' + token.type;
  if (TOKENS_WITH_TEXT.includes(token.type)) html += " <small>" + escapeHtml(token.text) + "</small>";
  return html + "</span>";
}

// the Tokens tab: every line of the program with its tokens
function showTokens(tokenLines) {
  const rows = [];
  for (const tokenLine of tokenLines) {
    let chips = "";
    for (const token of tokenLine.tokens) chips += tokenChip(token);
    if (tokenLine.newline) chips += '<span class="chip">NEWLINE</span>';
    rows.push([tokenLine.line, codeTag(tokenLine.text), chips]);
  }
  showTable("tokensTab", ["Line", "Source", "Tokens"], rows);
}

// one field of an instruction as a coloured box: its name above its bits
function fieldBox(field) {
  return '<span class="field ' + field.name + '"><small>' + field.name + "</small>" + field.bits + "</span>";
}

// the Binary / Hex tab: every instruction with its fields in binary and its hex code
function showBinary(assembly) {
  const rows = [];
  for (const item of assembly) {
    if (item.kind !== "instruction") continue;
    let fields = "";
    for (const field of item.fields) fields += fieldBox(field);
    rows.push([codeTag(item.text), item.type, fields, codeTag(item.hex)]);
  }
  showTable("binaryTab", ["Instruction", "Type", "Binary (32 bits)", "Hex"], rows);
}

// the Memory tab: every variable with its value, its address and its 8 bytes in memory
function showMemory(variables) {
  const rows = [];
  for (const name of variables.keys()) {
    const variable = variables.get(name);
    let value = variable.value;
    if (variable.type === "character") value = "'" + String.fromCharCode(value) + "' (code " + value + ")";
    const bytes = codeTag(littleEndianBytes(variable.value));
    rows.push([escapeHtml(name), variable.type, escapeHtml(value), variable.address, bytes]);
  }
  showTable("memoryTab", ["Name", "Type", "Value", "Address", "Bytes in memory (little-endian)"], rows);
}

// shows everything from one run
function showResult(result) {
  showOutput(result.output);
  showPhases(result.counts);
  showTokens(result.tokenLines);
  document.getElementById("outputSText").textContent = result.outputS;
  showBinary(result.assembly);
  showMemory(result.variables);
}

// shows the tab that was clicked and hides the others
function selectTab(clickedTab) {
  for (const tab of document.querySelectorAll(".tab")) {
    const isChosen = tab === clickedTab;
    tab.classList.toggle("active", isChosen);
    document.getElementById(tab.dataset.panel).hidden = !isChosen;
  }
}
