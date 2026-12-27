"use strict";
const { test, expect } = require("@playwright/test"), fs = require("node:fs"), path = require("node:path");
const { open } = require("./helpers.js"), address = require("../server/address.js");
const OLD = "https://garethyoder.github.io/backpacking-mapper/", NEW = "https://d1a2b3c4d5e6f7.cloudfront.net/", root = path.join(__dirname, "..");
// A worker at the old address would ask the real one for its files.
test.use({ serviceWorkers: "block" });
// The copy at the old address, whose page leads to the new one.
async function moved(page, answers = true) {
  await page.route(`${OLD}**`, (route) => {
    const name = new URL(route.request().url()).pathname.slice(new URL(OLD).pathname.length) || "index.html";
    return name === "index.html" ? route.fulfill({ contentType: "text/html", body: address.put(fs.readFileSync(path.join(root, name), "utf8"), NEW) }) : route.fulfill({ path: path.join(root, name) });
  });
  await page.route(`${NEW}**`, (route) => (answers ? route.fulfill({ contentType: "text/html", body: "<h1>The new address</h1>" }) : route.abort()));
}
const mark = (page) => page.evaluate(() => { store.write("markers", [{ id: "1", at: [-76.9, 41.5], name: "Cold spring", date: 1 }]); });

test("goals, markers and hikes fit in a file, and come back on another phone", async ({ page }) => {
  const errors = await open(page);
  await mark(page);
  await page.evaluate(async () => {
    store.write("trips", { "old-loggers": { start: null, goals: [{ id: "2", at: [-76.9, 41.5], mile: 6, metres: 5, name: "Rock Run" }] } });
    await store.put("hikes", "3", { id: "3", trail: "old-loggers", name: "Old Loggers Path", practice: false, start: 1e12, end: 1e12 + 6e5, miles: 1, up: 100, down: 50, hours: 0.2, points: [[-76.9, 41.5, 1500, 1e12, 1], [-76.91, 41.5, 1600, 1e12 + 6e5]] });
  });
  await page.click('[data-tab="saved"]');
  // The simulated phones have no share sheet for files, so they save it.
  await page.evaluate(() => { navigator.canShare = undefined; });
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save my things" }).click()]), at = await file.path();
  expect(file.suggestedFilename()).toMatch(/^PA-Trails-[\d-]+\.json$/);
  await page.evaluate(async () => { localStorage.clear(); await store.remove("hikes", ["3"]); });
  await page.waitForFunction(() => app.map.loaded());
  await page.reload();
  await page.waitForFunction(() => window.app?.walker);
  await page.click('[data-tab="saved"]');
  await expect(page.locator("#saved")).toContainText("Hold your finger on the map to add one.");
  await page.locator("#saved input[type=file]").setInputFiles({ name: "photo.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.locator("#toast")).toContainText("This is not a file from this map.");
  await page.waitForFunction(() => app.map.loaded());
  await page.locator("#saved input[type=file]").setInputFiles({ name: "PA-Trails.json", mimeType: "application/json", buffer: fs.readFileSync(at) });
  await expect(page.locator("#toast")).toContainText("Added 1 goal, 1 marker and 1 hike.");
  await page.click('[data-tab="saved"]');
  for (const text of ["Cold spring", "Old Loggers Path"]) await expect(page.locator("#saved .pack", { hasText: text })).toBeVisible();
  // The same file again adds nothing, and says so.
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => { document.getElementById("toast").replaceChildren(); });
    await page.locator("#saved input[type=file]").setInputFiles({ name: "PA-Trails.json", mimeType: "application/json", buffer: fs.readFileSync(at) });
    await expect(page.locator("#toast")).toContainText("already here");
  }
  await page.evaluate(() => app.select("old-loggers"));
  await page.click('[data-tab="plan"]');
  await expect(page.locator("#plan")).toContainText("Day 1: Rock Run");
  expect(errors).toEqual([]);
});

test("the old address sends someone on who has nothing there", async ({ page }) => {
  await moved(page);
  await page.goto(OLD);
  await page.waitForURL(NEW);
  await expect(page.locator("h1")).toHaveText("The new address");
});

test("on a computer, the old address sends everyone on who has nothing there, also from an installed copy", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, serviceWorkers: "block" }), page = await context.newPage();
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await moved(page);
  await page.goto(OLD);
  await page.waitForURL(NEW);
  await context.close();
});

test("an installed copy on a phone stays, also with nothing in it", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await moved(page);
  await open(page, { id: null, path: OLD });
  await expect(page.locator("#install")).toContainText("This map has moved.");
  await page.waitForTimeout(500);
  expect(page.url()).toBe(OLD);
});

test("the old address keeps working, and says how to take things along", async ({ page, context }) => {
  await moved(page, false);
  // Nobody is sent to an address that does not answer.
  const errors = await open(page, { id: null, path: OLD });
  await page.waitForTimeout(500);
  expect(page.url()).toBe(OLD);
  await mark(page);
  await page.unroute(`${NEW}**`);
  await page.route(`${NEW}**`, (route) => route.fulfill({ contentType: "text/html", body: "<h1>The new address</h1>" }));
  await page.waitForFunction(() => app.map.loaded());
  await page.reload();
  await page.waitForFunction(() => window.app?.walker);
  const notice = page.locator("#install");
  await expect(notice).toContainText("This map has moved.");
  await expect(notice.getByRole("button", { name: "home screen" })).toHaveCount(0);
  await expect(notice.getByRole("link", { name: "Open the new address" })).toHaveAttribute("href", NEW);
  expect(page.url()).toBe(OLD);
  await context.setOffline(true);
  await expect(notice).toBeHidden();
  await context.setOffline(false);
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: "Later" }).click();
  await expect(notice).toBeHidden();
  await page.click('[data-tab="saved"]');
  await expect(page.locator("#saved .card")).toContainText("This map has moved.");
  await expect(page.locator("#saved .card").getByRole("button", { name: "Save my things" })).toBeVisible();
  expect(errors).toEqual([]);
});
