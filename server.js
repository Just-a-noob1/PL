// server.js - serves the playground folder at http://localhost:3000, so the page can load tagbis.wasm.
// Phase: none; it only sends files (all compiler work happens in C, inside tagbis.wasm).
// CFG rules: none.  Run it with:  node server.js   then open http://localhost:3000
const http = require("http");
const fs = require("fs");
const path = require("path");

const FOLDER = path.join(__dirname, "playground");

// the Content-Type for each kind of file; sent as application/wasm, tagbis.wasm is compiled while it downloads
const TYPES = new Map([[".html", "text/html; charset=utf-8"], [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"], [".wasm", "application/wasm"]]);

// answers one request: sends a file from the playground folder, or an error
function handleRequest(request, response) {
  let urlPath = request.url.split("?")[0];
  if (urlPath === "/") urlPath = "/index.html";
  const file = path.join(FOLDER, urlPath);
  // refuse any path that leads outside the playground folder, such as /../tagbis.y
  if (!file.startsWith(FOLDER + path.sep)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  fs.readFile(file, function (error, data) {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    response.writeHead(200, { "Content-Type": TYPES.get(path.extname(file)) || "application/octet-stream" });
    response.end(data);
  });
}

// listen on this computer only (127.0.0.1), so nobody else on the network can reach it
http.createServer(handleRequest).listen(3000, "127.0.0.1", function () {
  console.log("Tagbis playground: http://localhost:3000   (Ctrl+C stops the server)");
});
