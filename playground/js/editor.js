/* =====================================================================
   editor.js — the code editor: syntax highlighting, line numbers,
   scroll sync, the Tab key, Ctrl+Enter, and saving the code to
   localStorage. Also provides TagbisApp.storage (safe localStorage).

   How it works: a transparent <textarea> sits on top of a <pre> that
   holds a coloured copy of the same text. Every keystroke repaints the
   <pre>; scrolling the textarea moves the <pre> and the line numbers.
   ===================================================================== */

(function (app, Tagbis) {
  "use strict";

  /* ===== Safe localStorage (it can throw in private windows) ===== */
  app.storage = {
    load: function (key) {
      try { return localStorage.getItem(key); } catch (e) { return null; }
    },
    save: function (key, value) {
      try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
    }
  };

  app.escapeHtml = function (text) {
    return String(text).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
    });
  };

  var LINE_HEIGHT = 22; // must match line-height in css/editor.css

  // token type -> highlight class (t-kw, t-str, ...)
  var HIGHLIGHT_CLASS = {
    SUGOD: "kw", TAPOS: "kw", HIMO: "kw", IPAKITA: "kw",
    STRING: "str", CHAR_LIT: "str", NUM: "num",
    ASSIGN: "op", PLUS: "op", MINUS: "op", MUL: "op", DIV: "op", LPAREN: "op", RPAREN: "op",
    BAD: "bad"
  };

  /* options: { textarea, highlight, gutter, storageKey, onRun } */
  app.createEditor = function (options) {
    var textarea = options.textarea;
    var highlight = options.highlight;
    var gutter = options.gutter;
    var errorLines = {};
    var escapeHtml = app.escapeHtml;

    /* ===== Syntax highlighting (uses the real Tagbis lexer) ===== */
    function highlightLine(line) {
      var tokens = Tagbis.lexLine(line);
      var pos = 0;
      var html = "";
      tokens.forEach(function (token) {
        html += escapeHtml(line.slice(pos, token.start));
        var cls = HIGHLIGHT_CLASS[token.type];
        var text = escapeHtml(line.slice(token.start, token.end));
        html += cls ? "<span class=\"t-" + cls + "\">" + text + "</span>" : text;
        pos = token.end;
      });
      return html + escapeHtml(line.slice(pos));
    }

    /* ===== Repaint the coloured code and the line numbers ===== */
    function paint() {
      var lines = textarea.value.split("\n");
      highlight.innerHTML = lines.map(highlightLine).join("\n") + "\n ";
      var numbers = "";
      for (var i = 1; i <= lines.length; i++) {
        numbers += "<div" + (errorLines[i] ? " class=\"err\"" : "") + ">" + i + "</div>";
      }
      gutter.innerHTML = numbers;
      syncScroll();
    }

    /* ===== Scroll sync: move the <pre> and line numbers with the textarea ===== */
    function syncScroll() {
      highlight.style.transform = "translate(" + (-textarea.scrollLeft) + "px," + (-textarea.scrollTop) + "px)";
      gutter.style.transform = "translateY(" + (-textarea.scrollTop) + "px)";
    }

    function setCode(code) {
      textarea.value = code;
      app.storage.save(options.storageKey, code);
      textarea.scrollTop = 0;
      textarea.scrollLeft = 0;
    }

    // line numbers listed here turn red on the next paint()
    function setErrorLines(lines) {
      errorLines = lines || {};
    }

    /* ===== Select a whole line (used when an error is clicked) ===== */
    function selectLine(lineNo) {
      var lines = textarea.value.split("\n");
      var start = 0;
      for (var i = 0; i < lineNo - 1 && i < lines.length; i++) start += lines[i].length + 1;
      var end = start + (lines[lineNo - 1] || "").length;
      textarea.focus();
      textarea.setSelectionRange(start, end);
      textarea.scrollTop = Math.max(0, (lineNo - 1) * LINE_HEIGHT - textarea.clientHeight / 3);
      syncScroll();
    }

    function placeCursor(offset) {
      textarea.focus();
      textarea.setSelectionRange(offset, offset);
    }

    /* ===== Events: typing, scrolling, Tab, Ctrl+Enter ===== */
    textarea.addEventListener("scroll", syncScroll);

    // repaint and save on every change
    textarea.addEventListener("input", function () {
      paint();
      app.storage.save(options.storageKey, textarea.value);
    });

    // Tab inserts 4 spaces (execCommand keeps Ctrl+Z working)
    textarea.addEventListener("keydown", function (e) {
      if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (!document.execCommand || !document.execCommand("insertText", false, "    ")) {
          textarea.setRangeText("    ", textarea.selectionStart, textarea.selectionEnd, "end");
          textarea.dispatchEvent(new Event("input"));
        }
      }
    });

    // Ctrl+Enter (Cmd+Enter on Mac) runs the program from anywhere on the page
    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        options.onRun();
      }
    });

    return {
      getCode: function () { return textarea.value; },
      setCode: setCode,
      paint: paint,
      setErrorLines: setErrorLines,
      selectLine: selectLine,
      placeCursor: placeCursor
    };
  };
})(window.TagbisApp = window.TagbisApp || {}, window.Tagbis);
