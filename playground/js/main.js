// main.js - starts the page: connects the editor, the buttons and the tabs to the interpreter.
// Phase: none (screen only); Run calls runProgram, which does phases 1 to 5.
// CFG rules: none.

const STORAGE_KEY = "tagbis.code";
const codeBox = document.getElementById("code");
const gutter = document.getElementById("gutter");
let lastResult = null;   // the result of the last run (downloadOutputS uses it)

// runs the code in the editor and shows the result
function run() {
  lastResult = runProgram(codeBox.value);
  showResult(lastResult);
}

// writes the line numbers next to the editor
function showLineNumbers() {
  const lineCount = codeBox.value.split("\n").length;
  let numbers = "";
  for (let i = 1; i <= lineCount; i++) numbers += i + "\n";
  gutter.textContent = numbers;
}

// keeps the code in the browser, so it is still there next time
function saveCode() {
  try {
    localStorage.setItem(STORAGE_KEY, codeBox.value);
  } catch (error) {
    // this browser does not allow saving (for example in a private window): just skip it
  }
}

// the saved code, or the sample program the first time
function loadCode() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    // this browser does not allow reading saved code: use the sample program
  }
  if (saved === null || saved.trim() === "") return EXAMPLES.sample;
  return saved;
}

// true when the editor holds the user's own code (not an example and not the empty program)
function hasOwnCode() {
  return codeBox.value !== EMPTY_PROGRAM && !Object.values(EXAMPLES).includes(codeBox.value);
}

// puts a program in the editor and runs it; asks first if that would replace the user's own code
function replaceCode(program) {
  if (hasOwnCode() && !confirm("Replace your code?")) return;
  codeBox.value = program;
  codeBox.scrollTop = 0;   // back to the top (the line numbers follow it)
  codeChanged();
  run();
}

// the code changed: new line numbers, and save it
function codeChanged() {
  showLineNumbers();
  saveCode();
}

// Ctrl+Enter runs the program from anywhere on the page
function onKeyDown(event) {
  if (event.ctrlKey && event.key === "Enter") {
    event.preventDefault();
    run();
  }
}

// saves the output.s of the last run as a file on the user's computer
function downloadOutputS() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([lastResult.outputS], { type: "text/plain" }));
  link.download = "output.s";
  link.click();
}

// an example was chosen in the menu
function onExampleChosen(event) {
  replaceCode(EXAMPLES[event.target.value]);
  event.target.selectedIndex = 0;   // show "Examples" again
}

// connect the editor, the buttons and the tabs
codeBox.addEventListener("input", codeChanged);
document.addEventListener("keydown", onKeyDown);
document.getElementById("runButton").addEventListener("click", run);
document.getElementById("examples").addEventListener("change", onExampleChosen);
document.getElementById("downloadButton").addEventListener("click", downloadOutputS);

// when the code scrolls, the line numbers scroll with it
codeBox.addEventListener("scroll", function () { gutter.scrollTop = codeBox.scrollTop; });

// Clear puts back the empty program
document.getElementById("clearButton").addEventListener("click", function () { replaceCode(EMPTY_PROGRAM); });

// clicking a tab shows that tab
for (const tab of document.querySelectorAll(".tab")) {
  tab.addEventListener("click", function () { selectTab(tab); });
}

// start with the saved code (or the sample program), already run
codeBox.value = loadCode();
showLineNumbers();
run();
