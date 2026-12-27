"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, ".."), read = (name) => fs.readFileSync(path.join(root, name), "utf8");

test("the version on the page is the newest one in the changelog", () => {
  const listed = [...read("CHANGELOG.md").matchAll(/^## (\S+) - (\S+)$/gm)], numbers = listed.map(([, v]) => v);
  for (const [, version, date] of listed) { assert.match(version, /^\d+\.\d+\.\d+$/); assert.match(date, /^\d{4}-\d\d-\d\d$/); }
  assert.equal(read("settings.js").match(/VERSION = "([^"]+)"/)[1], numbers[0]);
  const newer = (a, b) => { const [x, y] = [a, b].map((v) => v.split(".").map(Number)), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; };
  for (let i = 1; i < numbers.length; i++) assert.ok(newer(numbers[i - 1], numbers[i]), `${numbers[i - 1]} stands above ${numbers[i]}`);
});

test("everything the page loads is kept for when there is no service, and exists", () => {
  const kept = [...read("sw.js").match(/const FILES = \[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const used = [...read("index.html").matchAll(/<(?:script src|link rel="[^"]+"(?: type="[^"]+")? href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(used.length > 15);
  for (const file of used) assert.ok(kept.includes(file), `${file} is not in sw.js`);
  for (const file of kept) if (file !== "./") assert.ok(fs.existsSync(path.join(root, file)), `${file} does not exist`);
  for (const { src } of JSON.parse(read("manifest.webmanifest")).icons) assert.ok(kept.includes(src));
});
