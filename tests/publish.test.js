"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { collect } = require("../server/publish.js"), address = require("../server/address.js");
const read = (name) => fs.readFileSync(path.join(__dirname, "..", name), "utf8"), TEST = "https://d1a2b3c4d5e6f7.cloudfront.net/";

test("the QR code on the page is the one for the link below it", () => {
  const page = read("index.html"), link = address.of(page);
  assert.match(link, /^https:\/\/.+\/$/);
  assert.ok(page.includes(address.svg(link)), `Run: node server/address.js ${link}`);
  assert.ok(read("README.md").includes(`**${link}**`), "the README names another address");
});

test("a new address changes the link, its text and the code, and nothing else", () => {
  const page = read("index.html"), moved = address.put(page, TEST);
  assert.equal(address.of(moved), TEST);
  assert.ok(moved.includes(">d1a2b3c4d5e6f7.cloudfront.net</a>") && moved.includes(address.svg(TEST)));
  assert.equal(address.put(moved, address.of(page)), address.put(page, address.of(page)));
  for (const bad of ["http://plain.example/", "https://no-slash.example", 'https://x.example/"><b>', "javascript:alert(1)", ""]) assert.throws(() => address.put(page, bad));
});

test("a QR code has its three corners, whatever its size", () => {
  for (const length of [1, 14, 15, 26, 27, 42, 43, 62, 63, 84, 85, 106]) {
    const grid = address.draw("x".repeat(length)), last = grid.length - 7;
    for (const [x, y] of [[0, 0], [last, 0], [0, last]]) assert.deepEqual(grid.slice(y, y + 7).map((row) => row.slice(x, x + 7).join("")), ["1111111", "1000001", "1011101", "1011101", "1011101", "1000001", "1111111"]);
  }
  assert.throws(() => address.draw("x".repeat(107)));
});

test("publishing takes everything the map needs, and nothing else", () => {
  const { files, version } = collect("prod"), names = [...files.keys()];
  const kept = [...read("sw.js").match(/const FILES = \[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const name of kept) if (name !== "./") assert.ok(files.has(name), `${name} is not published`);
  assert.deepEqual(names.filter((name) => !/^(data|icons|vendor)\/[\w.-]+$|^[\w-]+\.js$|^(index\.html|style\.css|manifest\.webmanifest)$/.test(name)), []);
  assert.ok(!files.has("playwright.config.js"));
  assert.match(version, /^[0-9a-f]{12}$/);
  assert.ok(files.get("sw.js").toString().includes(`const VERSION = "${version}";`));
  for (const name of names) if (name !== "sw.js") assert.deepEqual(files.get(name), fs.readFileSync(path.join(__dirname, "..", name)), name);
  // The same files are the same version, so phones are not asked to update for nothing.
  assert.equal(collect("prod").version, version);
});

test("the copy in test says that it is one, and leads to itself", () => {
  const cloud = { signIn: "https://people.example", client: "abc" }, real = collect("prod"), { files, version } = collect("test", TEST, cloud), page = files.get("index.html").toString(), app = JSON.parse(files.get("manifest.webmanifest"));
  assert.notEqual(version, real.version);
  assert.equal(app.short_name, "PA Trails test");
  assert.ok(page.includes('content="PA Trails test"') && address.of(page) === TEST);
  assert.match(files.get("robots.txt").toString(), /Disallow: \/$/m);
  const window = {};
  new Function("window", files.get("cloud.js").toString())(window);
  assert.deepEqual(window.CLOUD, { env: "test", ...cloud });
  assert.ok(!real.files.has("robots.txt") && !real.files.get("manifest.webmanifest").toString().includes("test"));
});

test("the sign-in page has the logo and the icon of the map", () => {
  const sent = [...read("server/template.yaml").matchAll(/Extension: SVG, Bytes: (\S+) \}/g)].map((m) => Buffer.from(m[1], "base64").toString().trim());
  assert.deepEqual(sent, ["server/logo.svg", "icons/icon.svg"].map((name) => read(name).replaceAll("\r\n", "\n").trim()));
});
