// examples.js - the example programs in the Examples menu, and the empty program that Clear puts back.
// Phase: none (screen only).
// CFG rules: none here; the examples use every rule.

// the example programs; each name matches an <option value="..."> in index.html
const EXAMPLES = {
  // the sample program from the project brief (shown the first time the page opens)
  sample: [
    "sugod",
    "himo x = 10",
    "himo y = (x + 5) * 2",
    "himo grado = 'A'",
    "y = y / 3",
    "x = x - 4",
    "grado = 'B'",
    "ipakita \"Kumusta, Tagbis!\"",
    "ipakita grado",
    "ipakita x + y * 2",
    "tapos",
    ""
  ].join("\n"),

  // the average of four grades
  average: [
    "sugod",
    "himo g1 = 88",
    "himo g2 = 92",
    "himo g3 = 79",
    "himo g4 = 95",
    "himo kabuuan = g1 + g2 + g3 + g4",
    "himo average = kabuuan / 4",
    "himo marka = 'P'",
    "ipakita \"Kabuuan sa mga grado:\"",
    "ipakita kabuuan",
    "ipakita \"Average:\"",
    "ipakita average",
    "ipakita \"Marka:\"",
    "ipakita marka",
    "tapos",
    ""
  ].join("\n"),

  // hello world
  hello: [
    "sugod",
    "ipakita \"Kumusta, Kalibutan!\"",
    "tapos",
    ""
  ].join("\n"),

  // one line for every kind of error (the same program as errors.tbs)
  errors: [
    "sugod",
    "himo x = 10",
    "himo c = 'A'",
    "ipakita 'Z'",
    "ipakita luna",
    "c + 1",
    "x = 'B'",
    "c = 5",
    "himo x = 2",
    "himo d = 'AB'",
    "himo e = ''",
    "himo f = 3.5",
    "ipakita 8 / 0",
    "himo g = 4;",
    "ipakita \"no end",
    "himo = 5",
    "2 + 3 * 4",
    "tapos",
    ""
  ].join("\n")
};

// what Clear puts in the editor
const EMPTY_PROGRAM = "sugod\n\ntapos\n";
