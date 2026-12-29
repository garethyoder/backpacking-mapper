"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), make = require("../server/api/things.js"), { table } = require("./table.js");
function start() {
  const db = table(), left = [], handler = make({ db, clock: () => 1000, forgetPerson: async (name) => { left.push(name); }, whoIs: async (token) => { if (!/^(ann|bo|cy|di|owner)$/.test(token)) throw new Error("forged"); return { person: token, name: `name-${token}`, owner: token === "owner" }; } });
  const ask = async (who, method, rawPath, body) => { const { statusCode, body: said } = await handler({ requestContext: { http: { method } }, rawPath, headers: who ? { authorization: `Bearer ${who}` } : {}, body: typeof body === "string" ? body : JSON.stringify(body) }); return { status: statusCode, ...JSON.parse(said) }; };
  return { db, left, ask, sync: (who, ...changes) => ask(who, "POST", "/v1/sync", { changes }) };
}
const trip = (id, changed, name) => ({ type: "trip", id, changed, value: name === null ? null : { id, name } });

test("the newest change to a thing counts, whichever comes in last, and a deleted one stays deleted", async () => {
  const { sync } = start();
  await sync("ann", trip("a", 50, "new"), trip("b", 50, "b"));
  assert.deepEqual((await sync("ann", trip("a", 40, "old"))).things.map(({ value }) => value.name), ["new", "b"]);
  assert.deepEqual((await sync("ann", trip("a", 60, null))).things.map(({ id }) => id), ["b"]);
  assert.deepEqual((await sync("ann", trip("a", 55, "from a drawer"))).things.map(({ id }) => id), ["b"]);
  // A clock that runs ahead does not win for ever.
  assert.equal((await sync("ann", trip("c", 9e15, "c"))).things.find(({ id }) => id === "c").changed, 1000);
});
test("nobody gets at the things of someone else, or in without a sign-in", async () => {
  const { sync, ask } = start();
  await sync("ann", trip("a", 50, "Ann's"));
  assert.deepEqual((await sync("bo")).things, []);
  assert.deepEqual((await sync("bo", trip("a", 90, "Bo's"))).things.length, 1);
  assert.equal((await sync("ann")).things[0].value.name, "Ann's");
  for (const who of [null, "forged"]) for (const [method, path] of [["POST", "/v1/sync"], ["DELETE", "/v1/me"], ["GET", "/"]]) assert.equal((await ask(who, method, path)).status, 401);
});
test("what is not understood is refused as a whole", async () => {
  const { sync, ask, db } = start();
  for (const bad of [null, {}, { ...trip("a", 5, "x"), type: "U" }, { ...trip("", 5, "x") }, { ...trip("a", "5", "x") }, { ...trip("a", 5, "x"), value: "text" }, { ...trip("a", 5, "x"), value: undefined }, trip("x".repeat(201), 5, "x"), trip("a", 5, "x".repeat(20001))]) assert.equal((await sync("ann", trip("ok", 5, "x"), bad)).status, 400, JSON.stringify(bad)?.slice(0, 80));
  assert.equal((await ask("ann", "POST", "/v1/sync", "{")).status, 400);
  assert.equal((await sync("ann", ...Array.from({ length: 101 }, (_, n) => trip(`t${n}`, 5, "x")))).status, 400);
  assert.equal((await ask("ann", "GET", "/v1/other")).status, 404);
  assert.equal(db.of("ann").size, 0);
});
test("an account has a limit, and says what did not fit", async () => {
  const { sync } = start(), big = (n, at = 5) => trip(`t${n}`, at, "x".repeat(19000));
  const { refused, things } = await sync("ann", ...Array.from({ length: 25 }, (_, n) => big(n)));
  assert.equal(things.length + refused.length, 25);
  assert.ok(refused.length > 0 && things.length >= 20);
  assert.deepEqual((await sync("ann", trip("t0", 6, null), big(99))).refused, []); // room again
});
test("a deleted account is empty, and a sign-in that is still good cannot fill it again", async () => {
  const { sync, ask, db, left } = start();
  await sync("ann", trip("a", 50, "a")); await sync("bo", trip("b", 50, "b"));
  assert.equal((await ask("ann", "DELETE", "/v1/me")).status, 200);
  assert.deepEqual([db.of("ann").size, left, (await sync("ann", trip("a", 60, "a"))).status], [0, ["name-ann"], 410]);
  assert.equal((await sync("bo")).things.length, 1);
});

const walk = (id, changed, stars, text = "", more = {}) => ({ type: "trip", id, changed, value: { id, trail: "loyalsock", finished: { date: "2026-10-04", miles: 5 }, review: { stars: 1, text: "a draft", posted: stars && { stars, text } }, ...more } });
const seen = async (ask, who) => (await ask(who, "GET", "/v1/reviews/loyalsock")).reviews;
test("only what someone has posted is public, without a name, and it counts once for each person", async () => {
  const { sync, ask } = start(), ratings = async () => (await ask(null, "GET", "/v1/ratings")).trails;
  await sync("ann", walk("a", 5, null));
  assert.deepEqual([await ratings(), await seen(ask)], [{}, []]);
  const { things } = await sync("ann", walk("a", 6, 4, " Good water "), walk("a2", 6, 2, "Later", { finished: { date: "2026-11-01", miles: 5 } }));
  assert.deepEqual(things.map(({ type }) => type), ["trip", "trip"]);
  await sync("bo", walk("b", 5, 5));
  assert.deepEqual(await ratings(), { loyalsock: [2, 7] }); // Ann's last walk, and Bo's
  const [one, ...none] = await seen(ask);
  assert.deepEqual([{ ...one, id: "" }, none], [{ id: "", stars: 2, text: "Later", date: "2026-11" }, []]); // stars without words are not listed
  assert.ok(!/ann/.test(JSON.stringify(one)));
  assert.equal((await seen(ask, "ann"))[0].mine, true);
  assert.equal((await seen(ask, "forged"))[0].mine, undefined);
  // The later trip goes, then the walk is taken back, then the account goes.
  await sync("ann", { ...walk("a2", 7), value: null });
  assert.equal((await seen(ask))[0].text, "Good water");
  await sync("ann", walk("a", 8, 4, "x", { finished: null }));
  assert.deepEqual(await ratings(), { loyalsock: [1, 5] });
  await ask("bo", "DELETE", "/v1/me");
  assert.deepEqual(await ratings(), {});
});
test("a made-up rating does not count", async () => {
  const { sync, ask } = start();
  for (const [n, bad] of [walk("a", 5, 6), walk("a", 5, 4.5), walk("a", 5, "5"), walk("a", 5, 5, "", { trail: "../x" }), walk("a", 5, 5, "", { trail: 7 }), walk("a", 5, 5, "", { finished: { date: "soon" } }), { ...walk("a", 5), value: [] }].entries()) assert.equal((await sync("ann", { ...bad, id: `t${n}` })).status, 200);
  await sync("ann", walk("long", 5, 5, "x".repeat(5000), { trail: "mid-state" }), walk("odd", 5, 3, 7, { trail: "tuscarora" }));
  assert.deepEqual((await ask(null, "GET", "/v1/ratings")).trails, { "mid-state": [1, 5], tuscarora: [1, 3] });
  assert.equal((await ask(null, "GET", "/v1/reviews/mid-state")).reviews[0].text.length, 2000);
  await sync("bo", walk("c", 5, 2, "", { trail: "constructor" }));
  assert.deepEqual((await ask(null, "GET", "/v1/ratings")).trails.constructor, [1, 2]);
  assert.equal((await ask("ann", "POST", "/v1/reviews/mid-state")).status, 404);
});
test("three people can hide a comment, and only the owner can remove one or bring it back", async () => {
  const { sync, ask } = start(), ratings = async () => (await ask(null, "GET", "/v1/ratings")).trails;
  await sync("ann", walk("a", 5, 1, "Rude"));
  const [{ id }] = await seen(ask), report = (who) => ask(who, "POST", "/v1/report", { trail: "loyalsock", id });
  assert.equal((await report(null)).status, 401);
  for (const who of ["ann", "bo", "bo", "bo", "cy"]) assert.equal((await report(who)).status, 200);
  assert.equal((await seen(ask)).length, 1);
  await report("di");
  assert.deepEqual([await seen(ask), await ratings()], [[], { loyalsock: [1, 1] }]); // the words go, the stars stay
  assert.equal((await seen(ask, "owner"))[0].hidden, "reports");
  const hide = (who, yes, name = id) => ask(who, "POST", "/v1/hide", { trail: "loyalsock", id: name, hide: yes });
  assert.deepEqual([(await hide("bo", true)).status, (await hide("owner", true, "x")).status, (await hide("owner", true, null)).status], [403, 404, 400]);
  await hide("owner", false);
  await report("owner"); // looked at already, so more reports do nothing
  assert.equal((await seen(ask)).length, 1);
  await hide("owner", true);
  assert.deepEqual([await seen(ask), await ratings()], [[], {}]);
  // Taking it back and posting it again does not help.
  await sync("ann", walk("a", 6, null)); await sync("ann", walk("a", 7, 1, "Rude again"));
  assert.deepEqual([await seen(ask), await ratings()], [[], {}]);
});
