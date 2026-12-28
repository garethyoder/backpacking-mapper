"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { load, trailOf } = require("./load.js");
load("el.js", "offline.js");
const { offline, measure } = globalThis;
const at = ([lon, lat], z) => [Math.floor(((lon + 180) / 360) * 2 ** z), Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z)];

test("a saved map has no holes from the trail to the edge of its strip", () => {
  const lines = trailOf("old-loggers").lines, all = new Set(offline.tilesFor(lines, ["topo"]));
  for (const line of lines) for (let n = 0; n < line.length; n += 5) for (const z of [5, 8, 12, 15, 16]) for (let dx = -700; dx <= 700; dx += 350) for (let dy = -700; dy <= 700; dy += 350) {
    const spot = [line[n][0] + dx / 84000, line[n][1] + dy / 111100], [x, y] = at(spot, z);
    assert.ok(all.has(`topo/${z}/${x}/${y}`), `${z}/${x}/${y}`);
  }
});

test("the terrain stops at its last level, and a stretch is smaller than the whole trail", () => {
  const whole = offline.tilesOf({ trail: "loyalsock", part: null, maps: ["topo", "terrain"] }), part = offline.tilesOf({ trail: "loyalsock", part: [10, 20], maps: ["topo", "terrain"] });
  assert.ok(whole.every((key) => !/^terrain\/1[3-9]/.test(key)));
  assert.ok(part.length < whole.length / 2);
  const all = new Set(whole);
  assert.ok(part.every((key) => all.has(key)));
});

test("how big the maps are", () => {
  for (const id of ["old-loggers", "loyalsock", "mid-state"]) {
    const start = performance.now(), size = (maps) => offline.sizeOf(offline.tilesOf({ trail: id, part: null, maps })) / 1048576, a = size(["topo", "terrain"]), b = size(["topo", "terrain", "satellite"]);
    console.log(`${id}: ${a.toFixed(0)} MB, satellite ${(b - a).toFixed(0)} MB more, ${(performance.now() - start).toFixed(0)} ms, ${offline.tilesOf({ trail: id, part: null, maps: ["topo", "terrain"] }).length} tiles`);
    assert.ok(a > 5 && b < 1200);
  }
});
