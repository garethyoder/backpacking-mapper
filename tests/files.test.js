"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, ".."), read = (name) => fs.readFileSync(path.join(root, name), "utf8");

test("everything the page loads is kept for when there is no service, and exists", () => {
  const kept = [...read("sw.js").match(/const FILES = \[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const used = [...read("index.html").matchAll(/<(?:script src|link rel="[^"]+"(?: type="[^"]+")? href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(used.length > 15);
  for (const file of used) assert.ok(kept.includes(file), `${file} is not in sw.js`);
  for (const file of kept) if (file !== "./") assert.ok(fs.existsSync(path.join(root, file)), `${file} does not exist`);
  for (const { src } of JSON.parse(read("manifest.webmanifest")).icons) assert.ok(kept.includes(src));
});
