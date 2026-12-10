// ui.js - shows the result of one run on the page: the output, the phase strip and the four tabs.
// Phase: none (screen only); it shows what phases 1 to 5 produced.
// CFG rules: none.

// the phase names, in the order of the five boxes in the phase strip
const PHASE_NAMES = ["Lexical", "Syntax", "Semantic", "Execution", "Code generation"];

// makes text safe to put inside HTML
function escapeHtml(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

// one table row: each cell inside <td> (or <th> for the title row)
function makeRow(tag, cells) {
  let html = "<tr>";
  for (const cell of cells) html += "<" + tag + ">" + cell + "</" + tag + ">";
  return html + "</tr>";
}

// a table: a row of titles, then one row for each list of cells
function makeTable(titles, rows) {
  let html = "<table>" + makeRow("th", titles);
  for (const row of rows) html += makeRow("td", row);
  return html + "</table>";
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
  for (let i = 0; i < PHASE_NAMES.length; i++) {
    const box = document.getElementById("phase" + (i + 1));
    box.querySelector(".count").textContent = numbers[i];
    box.classList.toggle("bad", counts.errors[PHASE_NAMES[i]] > 0);
  }
}

// one token as a small box: its type, plus its text for names, numbers, literals and bad tokens
function tokenChip(token) {
  let html = '<span class="chip ' + token.type + '">' + token.type;
  if (["ID", "NUM", "STRING", "CHAR_LIT", "BAD"].includes(token.type)) html += " <small>" + escapeHtml(token.text) + "</small>";
  return html + "</span>";
}

// the Tokens tab: every line of the program with its tokens
function showTokens(tokenLines) {
  const rows = [];
  for (const tokenLine of tokenLines) {
    let chips = "";
    for (const token of tokenLine.tokens) chips += tokenChip(token);
    if (tokenLine.newline) chips += '<span class="chip">NEWLINE</span>';
    rows.push([tokenLine.line, "<code>" + escapeHtml(tokenLine.text) + "</code>", chips]);
  }
  document.getElementById("tokensTab").innerHTML = makeTable(["Line", "Source", "Tokens"], rows);
}

// the Binary / Hex tab: every instruction with its fields in binary and its hex code
function showBinary(assembly) {
  const rows = [];
  for (const item of assembly) {
    if (item.kind !== "instruction") continue;
    let fields = "";
    for (const field of item.fields) fields += '<span class="field ' + field.name + '"><small>' + field.name + "</small>" + field.bits + "</span>";
    rows.push(["<code>" + escapeHtml(item.text) + "</code>", item.type, fields, "<code>" + item.hex + "</code>"]);
  }
  document.getElementById("binaryTab").innerHTML = makeTable(["Instruction", "Type", "Binary (32 bits)", "Hex"], rows);
}

// the Memory tab: every variable with its value, its address and its 8 bytes in memory
function showMemory(variables) {
  const rows = [];
  for (const name of variables.keys()) {
    const variable = variables.get(name);
    let value = String(variable.value);
    if (variable.type === "character") value = "'" + String.fromCharCode(variable.value) + "' (code " + variable.value + ")";
    rows.push([escapeHtml(name), variable.type, escapeHtml(value), variable.address, "<code>" + littleEndianBytes(variable.value) + "</code>"]);
  }
  document.getElementById("memoryTab").innerHTML = makeTable(["Name", "Type", "Value", "Address", "Bytes in memory (little-endian)"], rows);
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

// saves the text of output.s as a file on the user's computer
function downloadOutputS(text) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  link.download = "output.s";
  link.click();
}
