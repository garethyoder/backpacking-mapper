"use strict";
const { test, expect } = require("@playwright/test"), { createHash, randomUUID } = require("node:crypto");
const { open, startWalk } = require("./helpers.js"), { table } = require("./table.js"), things = require("../server/api/things.js");
// The service worker would fetch cloud.js by itself, past the stand-in below.
test.use({ serviceWorkers: "block" });

// Stands in for AWS: a page to sign in, and what gives out keys for a code. Like the real one, it checks that whoever brings a
// code also has the secret that belongs to it.
const AWS = "https://sign-in.example", CORS = { "access-control-allow-origin": "*" };
async function cloud(...contexts) {
  const seen = { asked: [], codes: new Map(), revoked: [], ended: 0 };
  const body = (one) => Buffer.from(JSON.stringify(one)).toString("base64url");
  // The real code of the server, with a table in memory.
  const left = [], db = table(), handler = things({ db, whoIs: async (token) => { if (token !== "a") throw new Error("forged"); return { person: "7", name: "7" }; }, forgetPerson: async (name) => { left.push(name); } });
  Object.assign(seen, { db, left });
  for (const context of contexts) {
    await context.route(`${AWS}/v1/**`, async (route) => {
      if (seen.silent) return route.abort(); // the stand-in answers without a connection too
      const ask = route.request(), headers = { ...CORS, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, DELETE" };
      if (ask.method() === "OPTIONS") return route.fulfill({ status: 200, headers });
      const { statusCode, body: said } = await handler({ requestContext: { http: { method: ask.method() } }, rawPath: new URL(ask.url()).pathname, headers: ask.headers(), body: ask.postData() });
      return route.fulfill({ status: statusCode, headers: { ...headers, "content-type": "application/json" }, body: said });
    });
    await context.route("**/cloud.js", (route) => route.fulfill({ contentType: "text/javascript", body: `window.CLOUD = ${JSON.stringify({ env: "prod", signIn: AWS, client: "map", api: AWS })};` }));
    await context.route((url) => url.origin === AWS && !url.pathname.startsWith("/v1/"), async (route) => {
      const ask = route.request(), url = new URL(ask.url()), fields = new URLSearchParams(ask.postData() ?? "");
      if (url.pathname === "/oauth2/authorize") {
        const told = Object.fromEntries(url.searchParams), code = randomUUID(), back = `${told.redirect_uri}?${new URLSearchParams({ code, state: told.state })}`;
        seen.asked.push(told); seen.codes.set(code, told.code_challenge); seen.back = back;
        return route.fulfill({ contentType: "text/html", body: `<h1>Sign in</h1><a href="${back.replaceAll("&", "&amp;")}">Continue</a> <a href="${told.redirect_uri}?error=access_denied&amp;state=${told.state}">Cancel</a>` });
      }
      if (url.pathname === "/logout") { seen.ended++; return route.fulfill({ contentType: "text/html", body: `<a href="${url.searchParams.get("logout_uri")}">Back</a>` }); }
      if (url.pathname === "/oauth2/revoke") { seen.revoked.push(fields.get("token")); return route.fulfill({ headers: CORS, body: "" }); }
      if (fields.get("grant_type") === "refresh_token") return route.fulfill(fields.get("refresh_token") === "r" && !seen.revoked.includes("r") ? { headers: CORS, json: { access_token: "a", expires_in: 3600 } } : { status: 400, headers: CORS, json: { error: "invalid_grant" } });
      const code = fields.get("code"), right = seen.codes.get(code) === createHash("sha256").update(fields.get("code_verifier") ?? "").digest("base64url");
      seen.codes.delete(code);
      if (!right) return route.fulfill({ status: 400, headers: CORS, json: { error: "invalid_grant" } });
      return route.fulfill({ headers: CORS, json: { id_token: `x.${body({ sub: "7", email: "hiker@example.com" })}.x`, access_token: "a", refresh_token: "r", expires_in: 3600 } });
    });
  }
  return seen;
}
const settings = (page) => page.getByRole("button", { name: "Settings" }).click();
const signIn = async (page) => { await settings(page); await page.locator("#account").getByRole("button", { name: "Sign in or sign up" }).click(); await expect(page.locator("h1")).toHaveText("Sign in"); };

test("signing in leads to AWS's page and back, and signing out ends it there too", async ({ page, context, baseURL }) => {
  const seen = await cloud(context), errors = await open(page, { id: null });
  await signIn(page);
  expect(seen.asked[0]).toMatchObject({ response_type: "code", client_id: "map", redirect_uri: baseURL, scope: "openid email", code_challenge_method: "S256" });
  await page.getByText("Continue").click();
  await expect(page.locator("#toast")).toContainText("You are signed in as hiker@example.com.");
  expect(page.url()).toBe(baseURL); // the code is off the address
  await page.reload();
  await settings(page);
  await expect(page.locator("#account")).toContainText("Signed in as hiker@example.com");
  await page.getByText("Manage account").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("link", { name: "Back", exact: true }).click();
  await settings(page);
  await expect(page.locator("#account > button")).toHaveText("Sign in or sign up");
  expect([seen.revoked, seen.ended]).toEqual([["r"], 1]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => /account|signing|was/.test(key) && localStorage[key] !== "null"))).toEqual([]);
  expect(errors).toEqual([]);
});

test("coming back in a window that knows nothing shows a code, and only the app can use it", async ({ page, context, browser, baseURL }) => {
  const other = await browser.newContext({ baseURL, serviceWorkers: "block" }), seen = await cloud(context, other), errors = await open(page, { id: null });
  await signIn(page);
  const stranger = await other.newPage(), wrong = await open(stranger, { id: null, path: seen.back });
  const code = await stranger.locator("dialog .code").textContent();
  expect(seen.codes.has(code)).toBe(true);
  expect(await stranger.evaluate(() => account.who())).toBeNull();
  await stranger.getByRole("button", { name: "Close" }).click();
  await settings(stranger);
  await expect(stranger.getByLabel("Paste it here.")).toHaveCount(0); // nothing was begun here, so there is nothing to paste it into
  await page.goto("./");
  await page.waitForFunction(() => window.account?.who);
  await settings(page);
  await page.getByLabel("Did the sign-in page show you a code? Paste it here.").fill(` ${code} `);
  await page.getByRole("button", { name: "Go on" }).click();
  await expect(page.locator("#account")).toContainText("Signed in as hiker@example.com");
  expect([errors, wrong]).toEqual([[], []]);
  await other.close();
});

test("coming back in another window that shares what the app keeps signs in the app too", async ({ page, context }) => {
  const seen = await cloud(context);
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true })); // the app on the home screen
  const errors = await open(page, { id: null });
  await signIn(page);
  await page.goto("./");
  await page.waitForFunction(() => window.account?.who);
  await settings(page);
  await page.getByLabel("Paste it here.").fill("half a co");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // looks at another app and comes back
  await expect(page.getByLabel("Paste it here.")).toHaveValue("half a co");
  const other = await context.newPage(), wrong = await open(other, { id: null, path: seen.back });
  await expect(other.locator("dialog[open]")).toContainText("Close this window to go back to the app.");
  await expect(page.locator("#account")).toContainText("Signed in as hiker@example.com");
  expect([errors, wrong]).toEqual([[], []]);
});

test("nothing that someone puts behind the address gets onto the page", async ({ context }) => {
  await cloud(context);
  for (const path of ["?error=Call%20555-0100%20now", "?code=Call%20555-0100%20now&state=x", "?code=%3Cb%3Ehello%3C%2Fb%3E"]) {
    const page = await context.newPage(), errors = await open(page, { id: null, path });
    await expect(page.locator("#toast")).toContainText("Signing in did not work");
    await expect(page.locator("body")).not.toContainText(/555-0100|hello/);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    expect(page.url()).not.toContain("?");
    expect(errors).toEqual([]);
    await page.close();
  }
});

test("a cancelled sign-in, a wrong code and no connection are told, and a walk is not interrupted", async ({ page, context }) => {
  await cloud(context);
  const errors = await open(page), toast = page.locator("#toast");
  await signIn(page);
  await page.getByText("Cancel").click();
  await expect(toast).toContainText("Signing in did not work (access_denied).");
  await expect(page.getByLabel("Paste it here.")).toHaveCount(0);
  await signIn(page);
  await page.goto("./");
  await page.waitForFunction(() => window.account?.who);
  await settings(page);
  await page.getByLabel("Paste it here.").fill("made up");
  await page.getByRole("button", { name: "Go on" }).click();
  await expect(toast).toContainText("That code does not work, or no longer.");
  await context.setOffline(true);
  await page.locator("#account").getByRole("button", { name: "Sign in or sign up" }).click();
  await expect(toast).toContainText("Signing in needs a connection.");
  await context.setOffline(false);
  await settings(page);
  await page.evaluate(() => app.select("old-loggers"));
  await startWalk(page, 5);
  await settings(page);
  await page.locator("#account").getByRole("button", { name: "Sign in or sign up" }).click();
  await expect(toast).toContainText("Stop walking mode first.");
  expect(await page.evaluate(() => app.walker.on)).toBe(true);
  expect(errors).toEqual([]);
});

test("a map without accounts does not mention them", async ({ page }) => {
  await page.route("**/cloud.js", (route) => route.fulfill({ contentType: "text/javascript", body: "window.CLOUD = null;" }));
  const errors = await open(page, { id: null });
  await settings(page);
  await expect(page.locator("#account")).toBeHidden();
  await expect(page.locator("#settings")).not.toContainText("Sign in");
  expect(errors).toEqual([]);
});

test("a trip comes to the next device, leaves this one with signing out, and is gone with the account", async ({ page, context, browser, baseURL }) => {
  const other = await browser.newContext({ baseURL, serviceWorkers: "block" }), seen = await cloud(context, other), errors = await open(page);
  await page.evaluate(() => trips.save(trips.make("old-loggers", { name: "Spring weekend" })));
  await signIn(page); await page.getByText("Continue").click();
  await expect(page.locator("#toast")).toContainText("You are signed in as");
  await settings(page);
  await expect(page.locator("#account")).toContainText("Your trips, favorites and markers are in your account.");
  const second = await other.newPage(), wrong = await open(second, { id: null });
  await signIn(second); await second.getByText("Continue").click();
  await expect(second.locator("#toast")).toContainText("You are signed in as");
  await expect.poll(() => second.evaluate(() => window.trips?.all().map(({ name }) => name))).toEqual(["Spring weekend"]);
  // Without a connection nobody loses anything.
  await context.setOffline(true); seen.silent = true;
  await page.evaluate(() => trips.likeTrail("loyalsock", true));
  await expect(page.locator("#account")).toContainText("only on this device");
  await page.getByText("Manage account").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator("#toast")).toContainText("Not everything is in your account yet.");
  await context.setOffline(false); seen.silent = false;
  await expect.poll(() => seen.db.of("7").has("trail#loyalsock")).toBe(true);
  await expect(page.locator("#account")).toContainText("are in your account.");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("link", { name: "Back", exact: true }).click();
  await page.waitForFunction(() => window.account?.who);
  expect(await page.evaluate(() => [trips.all(), trips.favorites().trails])).toEqual([[], []]);
  await settings(second);
  await second.getByText("Manage account").click();
  await second.getByRole("button", { name: "Delete my account" }).click();
  await second.getByRole("button", { name: "Really delete it?" }).click();
  await second.getByRole("link", { name: "Back", exact: true }).click();
  await second.waitForFunction(() => window.account?.who);
  expect([seen.left, seen.db.of("7").size, await second.evaluate(() => [account.who(), trips.all().length])]).toEqual([["7"], 0, [null, 1]]);
  expect([errors, wrong]).toEqual([[], []]);
  await other.close();
});

test("a posted rating shows to everyone as a number, and goes when it is taken back", async ({ page, context, browser, baseURL }) => {
  const other = await browser.newContext({ baseURL, serviceWorkers: "block" }), seen = await cloud(context, other), errors = await open(page), plan = page.locator("#plan");
  await page.evaluate(() => { trips.save(trips.make("old-loggers", { id: "walk", finished: { date: "2026-10-04", miles: 27 } })); app.showTab("plan"); });
  await plan.locator(".trips button").click();
  await plan.getByRole("radio", { name: "4 stars" }).click();
  await expect(plan).toContainText("Sign in to show it to other hikers.");
  await expect(plan.getByRole("button", { name: "Post" })).toHaveCount(0);
  await plan.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("h1")).toHaveText("Sign in");
  await page.getByText("Continue").click();
  await expect(page.locator("#toast")).toContainText("You are signed in as");
  await page.evaluate(() => { app.showTab("plan"); app.plan.all(); });
  await plan.locator(".trips button").click();
  await plan.getByLabel("Comments").fill("Good water.\n<b>Mud</b>");
  await expect(plan).toContainText("Only you can see this so far.");
  await page.evaluate(() => sync.run());
  expect([...seen.db.of("7").keys()]).toEqual(["trip#walk"]); // nothing is out before the button
  await plan.getByRole("button", { name: "Post for other hikers" }).click();
  await expect(plan).toContainText("Other hikers can see this");
  await expect.poll(() => seen.db.of("7").has("review#old-loggers")).toBe(true);
  // Someone without an account, on another device.
  const second = await other.newPage(), wrong = await open(second, { id: null });
  if (await second.locator("#tabs").isVisible()) await second.locator("#tabs [data-tab=trails]").click();
  const row = second.locator("#list li").filter({ hasText: "Old Loggers" }).locator(".rank"), rating = second.locator("#trail-rating");
  await expect.poll(() => second.evaluate(() => reviews.of("old-loggers")?.average)).toBe("4.0");
  await expect(row).toHaveText(/^★+☆*$/); // one opinion is not enough for a number
  await expect(second.locator("#sorted")).toContainText("until 5 hikers have rated a trail");
  await second.evaluate(() => app.select("old-loggers"));
  await expect(rating).toHaveText(/^Popularity: ★+☆* \(readers on Wikipedia\)$/);
  // The number comes with the fifth person.
  for (const [n, sum, list, page, title] of [[4, 17, /^★+☆*$/, /^Popularity/, "Ratings and comments (4 ratings)"], [5, 21, "Rated 4.2", "Rated 4.2 by hikers, from 5 ratings", "Ratings and comments (4.2 from 5 ratings)"]]) {
    await second.route("**/v1/ratings", (route) => route.fulfill({ json: { trails: { "old-loggers": [n, sum] } }, headers: { "Access-Control-Allow-Origin": "*" } }));
    await second.evaluate(() => reviews.load());
    await expect(row).toHaveText(list);
    await expect(rating).toHaveText(page);
    await expect(second.getByText(title)).toBeVisible();
    await second.unroute("**/v1/ratings");
  }
  await second.evaluate(() => reviews.load());
  await second.getByText("Ratings and comments (1 rating)").click();
  await expect(second.locator(".comments .said")).toHaveText("Good water.\n<b>Mud</b>");
  await expect(second.locator(".comments")).toContainText("Walked in October 2026");
  await expect(second.locator(".comments")).not.toContainText("hiker@");
  await second.getByRole("button", { name: "Report", exact: true }).click();
  await second.getByRole("button", { name: "Really report it?" }).click();
  await expect(second.locator("#toast")).toContainText("Sign in to report a comment.");
  // Changes wait for the button too.
  await plan.getByRole("radio", { name: "5 stars" }).click();
  await expect(plan).toContainText("Other hikers still see what you posted before.");
  await plan.getByRole("button", { name: "Post changes" }).click();
  await expect.poll(() => page.evaluate(() => reviews.of("old-loggers")?.average)).toBe("5.0");
  await plan.getByRole("button", { name: "Stop showing it" }).click();
  await expect.poll(() => page.evaluate(() => reviews.of("old-loggers"))).toBeNull();
  await expect(plan.getByLabel("Comments")).toHaveValue("Good water.\n<b>Mud</b>");
  await second.evaluate(() => reviews.load());
  await expect(second.getByText(/Ratings and comments/).first()).toBeHidden();
  await expect(rating).toHaveText(/^Popularity/);
  expect([errors, wrong]).toEqual([[], []]);
  await other.close();
});

test("someone who signed up and left can enter the code later, or get a new one", async ({ page, context }) => {
  await cloud(context);
  const asked = [], errors = await open(page, { id: null }), toast = page.locator("#toast");
  await context.route("https://cognito-idp.*.amazonaws.com/", async (route) => {
    const ask = route.request(), headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, x-amz-target" };
    if (ask.method() === "OPTIONS") return route.fulfill({ status: 200, headers });
    const what = ask.headers()["x-amz-target"].split(".")[1], { Username, ConfirmationCode } = ask.postDataJSON();
    asked.push([what, Username]);
    return what === "ConfirmSignUp" && ConfirmationCode !== "123456" ? route.fulfill({ status: 400, headers, json: { __type: "CodeMismatchException" } }) : route.fulfill({ headers, json: {} });
  });
  await settings(page);
  await page.getByText("Signed up, but no code entered?").click();
  await page.getByLabel("Email address").fill("new@example.com");
  await page.getByRole("button", { name: "Send me a new code" }).click();
  await expect(toast).toContainText("a new one is on its way");
  await page.getByLabel("Code from the email").fill("111111");
  await page.getByRole("button", { name: "Confirm my address" }).click();
  await expect(toast).toContainText("That code is not right.");
  await page.getByLabel("Code from the email").fill("123456");
  await page.getByRole("button", { name: "Confirm my address" }).click();
  await expect(toast).toContainText("Your address is confirmed. Now sign in.");
  expect(asked).toEqual([["ResendConfirmationCode", "new@example.com"], ["ConfirmSignUp", "new@example.com"], ["ConfirmSignUp", "new@example.com"]]);
  expect(errors).toEqual([]);
});
