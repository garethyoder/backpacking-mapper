"use strict";
// What someone's account keeps: trips, favorites and markers, here called things. Also the ratings and comments that everyone sees. Nothing in this file knows about AWS, so that
// npm test can check it. `db` is the table, `whoIs` reads a sign-in, and `forgetPerson` ends an account.
const { createHash } = require("node:crypto");
const MOST = { changes: 100, value: 20000, id: 200, all: 400000, rows: 1500, reviews: 200, text: 2000, shown: 50 };
const REPORTS = 3, FRESH = 60000; // reports that hide a comment, and how long the ratings are kept in memory
const YEAR = 365 * 86400; // how long a deleted thing is remembered, so that a phone from a drawer does not bring it back
const TYPES = ["trip", "trail", "place", "marker"];
const keyOf = ({ type, id }) => `${type}#${id}`;
const reply = (status, body) => ({ statusCode: status, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(body) });

// One change as a device sends it, or null if it is not one. The map checks the inside of a thing before it uses it.
function read(one, now) {
  if (!one || !TYPES.includes(one.type) || typeof one.id !== "string" || !one.id || one.id.length > MOST.id || !Number.isFinite(one.changed)) return null;
  const value = one.value === null ? null : JSON.stringify(one.value);
  if (value !== null && (typeof one.value !== "object" || value.length > MOST.value)) return null;
  // A clock that runs ahead would win over everybody else's changes.
  return { type: one.type, id: one.id, changed: Math.min(one.changed, now), value, ...(value === null && { expires: Math.floor(now / 1000) + YEAR }) };
}

// What someone has posted about a trail, in one of their trips, or null. Only the month of the walk goes along.
function posted(row) {
  const trip = JSON.parse(row.value), one = trip.review?.posted, date = String(trip.finished?.date ?? "");
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || typeof trip.trail !== "string" || !/^[a-z0-9-]{1,80}$/.test(trip.trail) || ![1, 2, 3, 4, 5].includes(one?.stars)) return null;
  return { trail: trip.trail, order: `${date} ${row.id}`, value: JSON.stringify({ stars: one.stars, text: typeof one.text === "string" ? one.text.slice(0, MOST.text).trim() : "", date: date.slice(0, 7) }) };
}
// A name for a review that does not tell whose it is.
const short = (...parts) => createHash("sha256").update(parts.join("#")).digest("base64url").slice(0, 16);

module.exports = ({ db, whoIs, forgetPerson, clock = Date.now }) => {
  // ---------- what everyone can see ----------
  // A review is a row of its own next to the trips of its writer: one for each trail, from their last walk there. So each person
  // counts once. `trail` is only on those that others may see. The mark of a hidden one stays when it is taken back, or else
  // posting it again would bring it back.
  async function settle(person, rows, now) {
    const wanted = new Map(), have = new Map();
    for (const row of rows.values()) {
      if (row.type === "review") have.set(row.id, row);
      const one = row.type === "trip" && row.value !== null && posted(row);
      if (one && !(wanted.get(one.trail)?.order > one.order)) wanted.set(one.trail, one);
    }
    for (const [id, row] of have) if (!wanted.has(id) && row.trail) {
      const { trail, posted: since, ...rest } = row;
      if (row.hidden || row.reports) await db.putReview(person, { ...rest, value: null }); else await db.dropReview(person, id);
      fresh = null;
    }
    for (const { trail, value } of [...wanted.values()].slice(0, MOST.reviews)) {
      const { checked, ...old } = have.get(trail) ?? {}; // the owner has not checked the new words
      if (old.trail && old.value === value) continue;
      await db.putReview(person, { ...old, type: "review", id: trail, changed: now, value, trail, posted: old.posted ?? now });
      fresh = null;
    }
  }
  let fresh = null;
  async function ratings() {
    if (!fresh || clock() - fresh.at > FRESH) {
      const trails = Object.create(null); // so that a trail called "constructor" is only a name
      for (const { trail, value, hidden } of await db.ratings()) if (hidden !== "owner") { const sum = (trails[trail] ??= [0, 0]); sum[0]++; sum[1] += JSON.parse(value).stars; }
      fresh = { at: clock(), trails };
    }
    return reply(200, { trails: fresh.trails });
  }
  async function reviews(trail, who) {
    const some = (await db.reviews(trail)).map(({ person, value, hidden }) => ({ id: short(person, trail), ...JSON.parse(value), ...(person === who?.person && { mine: true }), ...(hidden && { hidden }) }));
    return reply(200, { reviews: some.filter(({ text, hidden }) => text && (!hidden || who?.owner)).slice(0, MOST.shown), ...(who?.owner && { owner: true }) });
  }
  async function judge(what, { trail, id, hide } = {}, who) {
    if (typeof trail !== "string" || !trail || typeof id !== "string") return reply(400, { error: "not understood" });
    if (what === "hide" && !who.owner) return reply(403, { error: "not yours" });
    const one = (await db.reviews(trail)).find(({ person }) => short(person, trail) === id);
    if (!one) return reply(404, { error: "not here" });
    if (what === "hide") await db.hide(one.person, trail, hide ? "owner" : null);
    else if (one.person !== who.person && await db.report(one.person, trail, short("report", who.person)) >= REPORTS && !one.checked && !one.hidden) await db.hide(one.person, trail, "reports");
    fresh = null;
    return reply(200, {});
  }

  // ---------- what belongs to one person ----------
  // Takes the changes of a device, and answers with everything that the account has. Of each thing the newest change counts.
  async function sync(person, sent) {
    if (!Array.isArray(sent) || sent.length > MOST.changes) return reply(400, { error: "not understood" });
    const now = clock(), changes = sent.map((one) => read(one, now)), refused = [];
    if (changes.includes(null)) return reply(400, { error: "not understood" });
    if (await db.isGone(person)) return reply(410, { error: "gone" });
    let rows = new Map((await db.all(person)).map((row) => [keyOf(row), row])), size = 0, raced = false;
    for (const { type, value } of rows.values()) if (type !== "review") size += value?.length ?? 0;
    for (const change of changes) {
      const key = keyOf(change), have = rows.get(key), grows = (change.value?.length ?? 0) - (have?.value?.length ?? 0);
      if (have && have.changed >= change.changed) continue;
      if ((grows > 0 && size + grows > MOST.all) || (!have && rows.size >= MOST.rows)) { refused.push({ type: change.type, id: change.id }); continue; }
      // Another device may have been faster by a moment.
      if (await db.put(person, change)) { rows.set(key, change); size += grows; } else raced = true;
    }
    if (raced) rows = new Map((await db.all(person)).map((row) => [keyOf(row), row]));
    await settle(person, rows, now);
    return reply(200, { refused, things: [...rows.values()].filter(({ type, value }) => type !== "review" && value !== null).map(({ type, id, changed, value }) => ({ type, id, changed, value: JSON.parse(value) })) });
  }
  async function forget({ person, name }) {
    await db.markGone(person, Math.floor(clock() / 1000) + 2 * 3600); // a sign-in that is still good for an hour cannot bring it back
    await db.clear(person);
    fresh = null;
    await forgetPerson(name);
    return reply(200, {});
  }
  return async (event) => {
    const { method } = event.requestContext.http, path = event.rawPath, who = await whoIs((event.headers?.authorization ?? "").replace(/^Bearer /i, "")).catch(() => null);
    try {
      if (method === "GET" && path === "/v1/ratings") return await ratings();
      const [, trail] = (method === "GET" && /^\/v1\/reviews\/([a-z0-9-]{1,80})$/.exec(path)) || [];
      if (trail) return await reviews(trail, who);
      if (!who) return reply(401, { error: "sign in" });
      if (method === "POST" && ["/v1/sync", "/v1/report", "/v1/hide"].includes(path)) {
        let sent;
        try { sent = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body); } catch { return reply(400, { error: "not understood" }); }
        if (sent === null || typeof sent !== "object") return reply(400, { error: "not understood" });
        return path === "/v1/sync" ? await sync(who.person, sent.changes) : await judge(path.slice(4), sent, who);
      }
      if (method === "DELETE" && path === "/v1/me") return await forget(who);
      return reply(404, { error: "not here" });
    } catch (error) {
      console.error(error.name); // no details: they could have someone's things in them
      return reply(500, { error: "try again" });
    }
  };
};
