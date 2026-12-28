"use strict";
const { test, expect } = require("@playwright/test"), fs = require("node:fs");
const { open } = require("./helpers.js");
const saved = async (page) => { await page.click('#tabs [data-tab="saved"]'); await expect(page.locator("#saved")).toContainText("Your things in a file"); };
const pick = (page, buffer) => page.locator("#saved input[type=file]").setInputFiles({ name: "PA-Trails.json", mimeType: "application/json", buffer });
const goal = { id: "2", at: [-76.9, 41.5], mile: 6, metres: 5, name: "Rock Run", done: false };

test("trips, favorites, markers and hikes fit in a file, and come back on another phone", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(async (goal) => {
    trips.save(trips.make("old-loggers", { name: "June", date: "2027-06-12", goals: [goal] }));
    trips.likeTrail("loyalsock", true);
    trips.likePlace(POINT_DATA.points.find((p) => p.name === "Sharp Top Vista"), true);
    store.write("markers", [{ id: "1", at: [-76.9, 41.5], name: "Cold spring", date: 1 }]);
    await store.put("hikes", "3", { id: "3", trail: "old-loggers", name: "Old Loggers Path", practice: false, start: 1e12, end: 1e12 + 6e5, miles: 1, up: 100, down: 50, hours: 0.2, points: [[-76.9, 41.5, 1500, 1e12, 1], [-76.91, 41.5, 1600, 1e12 + 6e5]] });
  }, goal);
  await saved(page);
  // The simulated phones have no share sheet for files, so they save it.
  await page.evaluate(() => { navigator.canShare = undefined; });
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save my things" }).click()]), mine = fs.readFileSync(await file.path());
  expect(file.suggestedFilename()).toMatch(/^PA-Trails-[\d-]+\.json$/);
  await page.evaluate(async () => { localStorage.clear(); await store.remove("hikes", ["3"]); });
  await page.waitForFunction(() => app.map.loaded());
  await page.reload();
  await page.waitForFunction(() => window.app?.walker);
  await saved(page);
  await expect(page.locator("#saved")).toContainText("Hold your finger on the map to add one.");
  await pick(page, Buffer.from("{}"));
  await expect(page.locator("#toast")).toContainText("This is not a file from this map.");
  await page.waitForFunction(() => app.map.loaded());
  await pick(page, mine);
  await expect(page.locator("#toast")).toContainText("Added 1 trip, 2 favorites, 1 marker and 1 hike.");
  await saved(page);
  for (const text of ["Cold spring", "Old Loggers Path", "Sharp Top Vista"]) await expect(page.locator("#saved .pack", { hasText: text })).toBeVisible();
  // The same file again adds nothing, and says so.
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => { document.getElementById("toast").replaceChildren(); });
    await pick(page, mine);
    await expect(page.locator("#toast")).toContainText("already here");
  }
  await page.click('#tabs [data-tab="plan"]');
  await page.getByRole("button", { name: /^June/ }).click();
  await expect(page.locator("#plan")).toContainText("Day 1: Rock Run");
  expect(errors).toEqual([]);
});

test("a file from the map's old address opens too", async ({ page }) => {
  const errors = await open(page, { id: null });
  await saved(page);
  await page.waitForFunction(() => app.map.loaded());
  await pick(page, Buffer.from(JSON.stringify({ kind: "backpacking-mapper", way: 1, trips: { "old-loggers": { start: null, goals: [goal] } }, markers: [], turned: ["old-loggers"], hikes: [] })));
  await expect(page.locator("#toast")).toContainText("Added 1 trip.");
  await page.click('#tabs [data-tab="plan"]');
  await page.getByRole("button", { name: /^Old Loggers Path/ }).click();
  await expect(page.locator("#plan")).toContainText("walk counterclockwise");
  await expect(page.locator("#plan .day h3")).toHaveText("Day 1: Rock Run, mile 20.6");
  expect(errors).toEqual([]);
});
