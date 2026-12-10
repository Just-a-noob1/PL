/* =====================================================================
   main.js — starts the app: creates the editor, wires every button
   and event, loads the saved code (or the sample program) and runs it.
   Loaded last; needs engine.js, examples.js, editor.js and ui.js.
   ===================================================================== */

(function (app, Tagbis) {
  "use strict";

  var CODE_KEY = "tagbis.code";
  var ui = app.ui;

  function byId(id) {
    return document.getElementById(id);
  }

  ui.applySavedTheme();

  var editor = app.createEditor({
    textarea: byId("src"),
    highlight: byId("hl"),
    gutter: byId("gutter"),
    storageKey: CODE_KEY,
    onRun: runProgram
  });

  // run all five phases and show the results
  function runProgram() {
    var result = Tagbis.run(editor.getCode());
    editor.setErrorLines(result.errorLines);
    editor.paint();
    ui.render(result);
  }

  /* ===== Header buttons ===== */
  byId("runBtn").addEventListener("click", runProgram);

  byId("clearBtn").addEventListener("click", function () {
    editor.setCode(app.emptyProgram);
    runProgram();
    editor.placeCursor(6); // on the blank line between sugod and tapos
  });

  byId("examples").addEventListener("change", function (e) {
    var program = app.examples[e.target.value];
    if (program) {
      editor.setCode(program);
      runProgram();
    }
    e.target.selectedIndex = 0; // show "Mga ehemplo · Examples" again
  });

  byId("themeBtn").addEventListener("click", ui.toggleTheme);

  /* ===== Clicking an error selects its line in the editor ===== */
  byId("output").addEventListener("click", function (e) {
    var button = e.target.closest(".err-line");
    if (button) editor.selectLine(Number(button.getAttribute("data-line")));
  });

  /* ===== Tabs and the output.s buttons ===== */
  ui.initTabs();
  byId("copyBtn").addEventListener("click", ui.copyOutputS);
  byId("dlBtn").addEventListener("click", ui.downloadOutputS);

  /* ===== Start: saved code, or the sample program, already run ===== */
  var saved = app.storage.load(CODE_KEY);
  editor.setCode(saved && saved.trim() ? saved : app.examples.sample);
  runProgram();
})(window.TagbisApp, window.Tagbis);
