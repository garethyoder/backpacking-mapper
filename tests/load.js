"use strict";
// The app's files are plain page scripts. Run them the way a page would, but without a page.
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
globalThis.window = globalThis;
const load = (...files) => { for (const file of files) vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), { filename: file }); };
load("data/trails.js", "data/profiles.js", "data/points.js", "measure.js", "ahead.js");
const trailOf = (id) => TRAIL_DATA.trails.find((t) => t.id === id);
const routeOf = (id, back = false) => measure.route(trailOf(id), PROFILE_DATA.trails[id].feet, back);
// As trail.js does it: a place's mile, counted the way the trail is walked.
const stopsOf = (id, back = false) => {
  const { miles } = routeOf(id);
  return POINT_DATA.points.flatMap((p) => p.near.filter(([t, , mile]) => t === id && mile !== null).map(([, metres, mile]) => ({ p, metres, mile: back && !(mile === 0 && trailOf(id).kind !== "Point to point") ? miles - mile : mile }))).sort((a, b) => a.mile - b.mile);
};
module.exports = { load, trailOf, routeOf, stopsOf };
