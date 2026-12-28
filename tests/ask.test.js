"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { load, trailOf } = require("./load.js");
load("data/guide.js", "data/towns.js", "data/popularity.js", "ask.js");
const ids = TRAIL_DATA.trails.map((t) => t.id), me = { walked: new Set(["old-loggers"]), favorites: new Set(["loyalsock"]) };
const ask = (question) => { const { rows, wishes, ...rest } = window.ask.answer(question, ids, me); return { ...rest, rows, wishes, ids: rows.map(({ id }) => id) }; };
const same = (a, b) => assert.deepEqual(ask(a).ids, ask(b).ids, `${a} / ${b}`);
const near = (question, trail) => { const { ids: found, close } = ask(question); assert.ok(!close && found.includes(trail), `${question}: ${found}`); };

test("the owner's own question finds the loops under 30 miles, and nothing else", () => {
  const { ids: found, wishes, unknown } = ask("find me a trail that is a loop and is less than 30 miles");
  assert.deepEqual(wishes, ["loop", "under 30 miles"]);
  assert.deepEqual(unknown, []);
  assert.deepEqual([...found].sort(), ["old-loggers", "pinchot", "raccoon", "saylor", "thunder-swamp", "tracy-ridge"]);
  for (const other of ["a loop under 30 miles", "Loops shorter than thirty miles?", "circular trail, 30 miles or less", "loop < 30 miles", "a lop under 30 miels".replace("lop", "loop")]) same("loop under 30 miles", other);
});

test("every example in the search box is understood and has an answer", () => {
  assert.ok(window.ask.EXAMPLES.length > 5);
  for (const example of window.ask.EXAMPLES) {
    const { asked, unknown, close, ids: found } = ask(example);
    assert.ok(asked && !unknown.length && !close && found.length > 1 && found.length < 15, `${example}: ${found.length}`);
    assert.ok(example.length <= 31, `${example} is too long for a small phone`);
  }
});

test("names of trails and areas still work, also those with words that mean something else", () => {
  for (const [question, id] of [["Raccoon Loop", "raccoon"], ["west rim", "west-rim"], ["black for", "black-forest"], ["Delaware Water Gap", "appalachian"], ["old loggers path", "old-loggers"], ["the Pinchot Trail", "pinchot"], ["near Parker Dam", "quehanna"]]) {
    assert.equal(ask(question).ids[0], id, question);
    assert.ok(ask(question).ids.length <= 2, question);
    assert.equal(ask(question).asked, false);
  }
  for (const { id, name } of TRAIL_DATA.trails) assert.ok(ask(name).ids.includes(id), name);
  for (const empty of ["", "  ", "find me a trail"]) assert.deepEqual(ask(empty).ids, ids);
  near("loop in sproul state forest", "chuck-keiper");
});

test("miles, kilometers and days", () => {
  const miles = (question, low, high) => { const { ids: found } = ask(question); assert.ok(found.length, question); for (const id of found) { const long = parseFloat(trailOf(id).miles); assert.ok(/Network|spurs/.test(trailOf(id).kind) || (long >= low && long <= high), `${question}: ${id} ${long}`); } };
  miles("between 20 and 40 miles", 20, 40); miles("20-40 mile trail", 20, 40); miles("over 100 miles", 100, 999); miles("no more than 25 miles", 0, 25); miles("50 km", 24, 38); miles("about 40 miles", 32, 48);
  miles("3 day hike", 24, 36); miles("two nights", 24, 36); miles("3 days at 10 miles a day", 25, 35); miles("I want a 3 day hike with 10 miles a day", 25, 35); miles("a week long trip", 56, 84); miles("a long weekend", 24, 36);
});

test("towns, also misspelled, with distances that are not taken for the length of a trail", () => {
  near("near Pittsburgh", "rachel-carson"); near("loop near Scrnton", "pinchot"); near("near State College, PA", "mid-state");
  assert.deepEqual(ask("within 50 miles of Pittsburgh under 40 miles").wishes, ["within 50 miles of Pittsburgh", "under 40 miles"]);
  assert.deepEqual(ask("2 hour drive from Philly").wishes, ["within about 90 miles of Philadelphia"]);
  const both = ask("loop near Scranton or Williamsport").ids;
  for (const town of ["Scranton", "Williamsport"]) for (const id of ask(`loop near ${town}`).ids) assert.ok(both.includes(id));
  assert.ok(Math.abs(TOWNS.Pittsburgh[0] + 79.98) < 0.05 && Math.abs(TOWNS.Pittsburgh[1] - 40.44) < 0.05);
});

test("what someone does not want, and either of two things", () => {
  const all = new Set(ids), loops = ask("loop").ids, others = ask("not a loop").ids;
  assert.equal(loops.length + others.length, all.size);
  assert.ok(!ask("not too hard").ids.some((id) => /strenuous/i.test(GUIDE.trails[id].level)));
  assert.ok(!ask("easy").ids.some((id) => /easy to strenuous/i.test(GUIDE.trails[id].level)));
  const either = ask("waterfalls or shelters").ids;
  assert.deepEqual([...either].sort(), [...new Set([...ask("waterfalls").ids, ...ask("shelters").ids])].sort());
  same("without road walking", "no road walks");
});

test("the best of something comes first", () => {
  assert.equal(ask("What's the longest trail?").ids[0], "mid-state");
  assert.equal(ask("most vistas").ids[0], "appalachian");
  assert.ok(ask("longest loop").ids.every((id) => trailOf(id).kind !== "Point to point"));
  assert.ok(ask("shortest").ids.length <= 5);
  assert.equal(ask("the most popular trails").ids[0], "appalachian");
  const loops = ask("most popular loop"), { views } = POPULARITY;
  assert.deepEqual(loops.unknown, []);
  assert.ok(loops.ids.every((id, i) => trailOf(id).kind !== "Point to point" && (!i || views[loops.ids[i - 1]] >= views[id])));
});

test("what someone has walked and likes", () => {
  assert.deepEqual(ask("trails I've already walked").ids, ["old-loggers"]);
  assert.ok(!ask("loops I haven't walked yet").ids.includes("old-loggers"));
  assert.deepEqual(ask("my favorites").ids, ["loyalsock"]);
});

test("it says what it does not know, and what a trail misses", () => {
  assert.deepEqual(ask("dog friendly loop under 30 miles").unknown, ["dog"]);
  assert.deepEqual(ask("swimming").ids, []);
  assert.deepEqual(ask("near me").unknown, ["near me"]);
  const { close, rows } = ask("easy loop with views near Philadelphia");
  assert.equal(close, true);
  for (const { misses } of rows) assert.equal(misses.length, 1);
  for (const odd of ["[(\\", "***", "a".repeat(5000), "<b>loop</b>", "constructor", "near", "miles of", "\u0001"]) assert.doesNotThrow(() => ask(odd), odd.slice(0, 20));
});
