"use strict";
// Serves the map for the tests, the way CloudFront does: only the address itself has a page that nobody names.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, ".."), TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
let version = "";
http.createServer((ask, reply) => {
  // The tests publish a "new version" of the app by asking for this.
  if (ask.url.startsWith("/__version/")) { version = ask.url.slice(11); reply.writeHead(200); return reply.end(); }
  const name = decodeURIComponent(new URL(ask.url, "http://x").pathname), file = path.join(root, name === "/" ? "index.html" : name);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { reply.writeHead(404); return reply.end(); }
  reply.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  if (version && file.endsWith("sw.js")) return reply.end(fs.readFileSync(file, "utf8").replace('VERSION = "dev"', `VERSION = "${version}"`));
  fs.createReadStream(file).pipe(reply);
}).listen(Number(process.env.PORT ?? 8123), "127.0.0.1");
