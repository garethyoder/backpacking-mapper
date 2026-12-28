"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), make = require("../server/api/things.js"), { table } = require("./table.js");
function start() {
  const db = table(), left = [], handler = make({ db, clock: () => 1000, forgetPerson: async (name) => { left.push(name); }, whoIs: async (token) => { if (!/^(ann|bo)$/.test(token)) throw new Error("forged"); return { person: token, name: `name-${token}` }; } });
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
