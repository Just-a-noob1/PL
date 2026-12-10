/* =====================================================================
   ui.js — everything that shows results: the output panel, the phases
   strip, the five tabs (Tokens, Assembly, Binary / Hex, Memory,
   output.s), Copy / Download of output.s, the toast message and the
   light/dark theme toggle. Stored on window.TagbisApp.ui.
   ===================================================================== */

(function (app) {
  "use strict";

  var escapeHtml = app.escapeHtml;
  var THEME_KEY = "tagbis.theme";
  var TAB_KEY = "tagbis.tab";
  var lastResult = null;

  function byId(id) {
    return document.getElementById(id);
  }

  /* ===== Output panel ===== */
  function renderOutput(result) {
    var out = byId("output");
    if (!result.output.length) {
      out.innerHTML = "<div class=\"empty\">No output.</div>";
    } else {
      out.innerHTML = result.output.map(function (o) {
        return o.type === "error"
          ? "<button type=\"button\" class=\"err-line\" data-line=\"" + o.line + "\" title=\"Go to line " + o.line + "\">" + escapeHtml(o.text) + "</button>"
          : "<div class=\"o-line\">" + escapeHtml(o.text) + "</div>";
      }).join("");
    }

    var status = byId("outStatus");
    if (result.counts.errors) {
      status.textContent = result.counts.errors + (result.counts.errors === 1 ? " error" : " errors");
      status.className = "out-status bad";
    } else {
      status.textContent = "✓ ran without errors";
      status.className = "out-status ok";
    }
  }

  /* ===== Phases strip ===== */
  function setPhase(id, value, isBad) {
    var el = byId(id);
    el.querySelector(".ph-count").textContent = value;
    el.classList.toggle("bad", !!isBad);
  }

  function renderPhases(counts) {
    setPhase("ph1", counts.tokens);
    setPhase("ph2", counts.parsed);
    setPhase("ph3", counts.errors, counts.errors > 0);
    setPhase("ph4", counts.printed);
    setPhase("ph5", counts.instructions);
  }

  /* ===== Tokens tab ===== */
  var CHIP_CLASS = {
    SUGOD: "kw", TAPOS: "kw", HIMO: "kw", IPAKITA: "kw",
    STRING: "lit", CHAR_LIT: "lit", NUM: "num", ID: "",
    ASSIGN: "op", PLUS: "op", MINUS: "op", MUL: "op", DIV: "op", LPAREN: "op", RPAREN: "op",
    BAD: "bad"
  };
  var SHOW_LEXEME = { ID: true, NUM: true, STRING: true, CHAR_LIT: true, BAD: true };

  function tokenChip(token) {
    return "<span class=\"chip " + CHIP_CLASS[token.type] + "\" title=\"" + escapeHtml(token.text) + "\">" + token.type +
      (SHOW_LEXEME[token.type] ? "<small>" + escapeHtml(token.text) + "</small>" : "") + "</span>";
  }

  function renderTokens(result) {
    byId("tp-tokens").innerHTML =
      "<div class=\"tbl-wrap\"><table><thead><tr><th>Line</th><th>Source</th><th>Tokens</th></tr></thead><tbody>" +
      result.tokenLines.map(function (tl) {
        var chips = tl.toks.map(tokenChip).join("") + (tl.newline ? "<span class=\"chip nl\">NEWLINE</span>" : "");
        return "<tr" + (result.errorLines[tl.line] ? " class=\"row-err\"" : "") + ">" +
          "<td class=\"ln\">" + tl.line + "</td>" +
          "<td class=\"src\">" + escapeHtml(tl.src) + "</td>" +
          "<td><div class=\"chips\">" + chips + "</div></td></tr>";
      }).join("") +
      "</tbody></table></div>";
  }

  /* ===== Assembly tab ===== */
  function assemblyLine(entry) {
    if (entry.kind === "comment") {
      return "<span class=\"pre\">Assembly: </span><span class=\"cm\">" + escapeHtml(entry.text) + "</span>";
    }
    var text = entry.ins.text;
    var space = text.indexOf(" ");
    var body = space < 0
      ? "<span class=\"mn\">" + text + "</span>"
      : "<span class=\"mn\">" + text.slice(0, space) + "</span>" + escapeHtml(text.slice(space));
    return "<span class=\"pre\">Assembly: </span><span class=\"ins\">    " + body + "</span>";
  }

  function renderAssembly(result) {
    byId("tp-asm").innerHTML =
      "<p class=\"note\">Lines with errors produce no code. Registers restart at r1 on every line; variable i lives at address i×8.</p>" +
      "<pre class=\"asm\">" + result.asm.map(assemblyLine).join("\n") + "</pre>";
  }

  /* ===== Binary / Hex tab ===== */
  function renderBinary(result) {
    var count = 0;
    byId("tp-bin").innerHTML =
      "<div class=\"tbl-wrap\"><table><thead><tr><th>#</th><th>Instruction</th><th>Type</th><th>Binary (32 bits)</th><th>Hex</th></tr></thead><tbody>" +
      result.asm.filter(function (a) { return a.kind === "ins"; }).map(function (a) {
        var enc = a.ins.enc;
        count++;
        var fields = enc.fields.map(function (f) {
          return "<span class=\"field f-" + f.name + "\"><span class=\"fl\">" + f.name + "</span><span class=\"fb\">" + f.bits + "</span></span>";
        }).join("");
        return "<tr><td class=\"ln\">" + count + "</td>" +
          "<td class=\"insn\">" + escapeHtml(a.ins.text) + "</td>" +
          "<td><span class=\"type-badge type-" + enc.type + "\">" + enc.type + "</span></td>" +
          "<td><div class=\"fields\">" + fields + "</div></td>" +
          "<td class=\"hex\">" + enc.hex + "</td></tr>";
      }).join("") +
      "</tbody></table></div>";
  }

  /* ===== Memory tab ===== */
  function renderMemory(result) {
    if (!result.vars.length) {
      byId("tp-mem").innerHTML = "<p class=\"note\">No variables yet. Create one with <span class=\"mono\">himo x = 10</span>.</p>";
      return;
    }
    byId("tp-mem").innerHTML =
      "<div class=\"tbl-wrap\"><table><thead><tr><th>Name</th><th>Type</th><th>Final value</th><th>Address</th></tr></thead><tbody>" +
      result.vars.map(function (v) {
        var value = v.type === "character"
          ? "'" + escapeHtml(String.fromCharCode(Number(v.value))) + "' <span class=\"muted\">(" + v.value + ")</span>"
          : escapeHtml(v.value.toString());
        return "<tr><td class=\"mono\"><b>" + escapeHtml(v.name) + "</b></td>" +
          "<td>" + v.type + "</td>" +
          "<td class=\"mono\">" + value + "</td>" +
          "<td class=\"mono\">" + v.address + " <span class=\"muted\">(0x" + v.address.toString(16).toUpperCase() + ")</span></td></tr>";
      }).join("") +
      "</tbody></table></div>";
  }

  /* ===== output.s tab ===== */
  function renderOutputFile(result) {
    byId("fileText").innerHTML = result.outputS.split("\n").map(function (line) {
      var semicolon = line.indexOf(";");
      if (/^\s*;/.test(line)) return "<span class=\"cm\">" + escapeHtml(line) + "</span>";
      if (semicolon > 0) return escapeHtml(line.slice(0, semicolon)) + "<span class=\"cm\">" + escapeHtml(line.slice(semicolon)) + "</span>";
      return escapeHtml(line);
    }).join("\n");
  }

  /* ===== Show a whole run result ===== */
  function render(result) {
    lastResult = result;
    renderOutput(result);
    renderPhases(result.counts);
    renderTokens(result);
    renderAssembly(result);
    renderBinary(result);
    renderMemory(result);
    renderOutputFile(result);
  }

  /* ===== Tabs (click, or Left/Right arrow keys) ===== */
  var tabs = [];

  function selectTab(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      byId(t.getAttribute("aria-controls")).hidden = !on;
    });
    try { sessionStorage.setItem(TAB_KEY, tab.id); } catch (e) { /* ignore */ }
  }

  function initTabs() {
    tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { selectTab(tab); });
      tab.addEventListener("keydown", function (e) {
        var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (step) {
          var next = tabs[(i + step + tabs.length) % tabs.length];
          selectTab(next);
          next.focus();
        }
      });
    });

    // reopen the tab used last in this browser tab
    var savedTab = null;
    try { savedTab = sessionStorage.getItem(TAB_KEY); } catch (e) { /* ignore */ }
    if (savedTab && byId(savedTab)) selectTab(byId(savedTab));
  }

  /* ===== Toast message ===== */
  var toastTimer;
  function toast(message) {
    var el = byId("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 1600);
  }

  /* ===== Copy / Download output.s ===== */
  function currentOutputS() {
    return lastResult ? lastResult.outputS : "";
  }

  function copyOutputS() {
    var text = currentOutputS();
    function fallback() {
      var temp = document.createElement("textarea");
      temp.value = text;
      document.body.appendChild(temp);
      temp.select();
      try {
        document.execCommand("copy");
        toast("Copied output.s");
      } catch (e) {
        toast("Copy failed");
      }
      temp.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("Copied output.s"); }, fallback);
    } else {
      fallback();
    }
  }

  function downloadOutputS() {
    var blob = new Blob([currentOutputS()], { type: "text/plain" });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "output.s";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  }

  /* ===== Theme toggle (light / dark, remembered) ===== */
  function applySavedTheme() {
    var saved = app.storage.load(THEME_KEY);
    if (saved) document.documentElement.setAttribute("data-theme", saved);
  }

  function toggleTheme() {
    var current = document.documentElement.getAttribute("data-theme");
    if (!current) current = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    var next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    app.storage.save(THEME_KEY, next);
  }

  app.ui = {
    render: render,
    initTabs: initTabs,
    selectTab: selectTab,
    toast: toast,
    copyOutputS: copyOutputS,
    downloadOutputS: downloadOutputS,
    applySavedTheme: applySavedTheme,
    toggleTheme: toggleTheme
  };
})(window.TagbisApp = window.TagbisApp || {});
