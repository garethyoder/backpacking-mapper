"use strict";
const fs = require("node:fs"), { test, expect } = require("@playwright/test");
const { open, stand, tile, startWalk } = require("./helpers.js");

test("goals for two days: set, counted down, reached, and kept", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { for (const mile of [16, 9]) app.plan.menu(measure.spotAt(app.page.routeOf("old-loggers"), mile)) ?? document.querySelector(".menu .main").click(); });
  await page.click('[data-tab="plan"]');
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 9", "Day 2: mile 16"]);
  await expect(page.locator(".day").nth(1)).toContainText("7 miles,");
  await startWalk(page, 7);
  await expect(tile(page, "Goal")).toHaveText("2.0 mi");
  await stand(page, 9);
  await expect(tile(page, "Goal")).toHaveText("Here");
  await page.locator(".grip").click();
  await page.getByText("Done, on to the next day").click();
  await expect(tile(page, "Goal")).toHaveText("7.0 mi");
  // Turned around, the same places come in the other order.
  await page.evaluate(() => app.page.turn());
  await page.click('[data-tab="plan"]');
  await expect(page.locator(".day h3")).toHaveText(["Day 1: mile 10.6", "Day 2: mile 17.6"]);
  await page.reload();
  await page.waitForFunction(() => window.app?.walker?.on);
  expect(await page.evaluate(() => app.plan.today("old-loggers", 1).goal.done ?? false)).toBe(false);
  expect(errors).toEqual([]);
});

test("a camp can be made the goal from its own box, and a goal on game lands gets a warning", async ({ page }) => {
  const errors = await open(page, { id: "mid-state" });
  await page.evaluate(() => { const { land, route } = app.page.about("mid-state"), no = land.find((l) => l.camp === "no" && l.to - l.from > 0.3); app.plan.menu(measure.spotAt(route, (no.from + no.to) / 2)); document.querySelector(".menu .main").click(); });
  await page.click('[data-tab="plan"]');
  await expect(page.locator(".day .alert")).toContainText("no camping");
  await page.getByText("Remove", { exact: true }).click();
  await page.click('[data-tab="trails"]');
  await page.getByText(/^Shelters and campsites/).click();
  await page.locator("#trail-body .places .place").nth(1).click();
  await page.locator(".maplibregl-popup .goal").click();
  await page.click('[data-tab="plan"]');
  await expect(page.locator(".day")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("holding a finger on the map marks a place", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { const at = measure.spotAt(app.page.routeOf("old-loggers"), 3); app.map.jumpTo({ center: at, zoom: 14 }); app.map.fire("touchstart", { lngLat: app.map.getCenter(), point: app.map.project(at), points: [1] }); });
  await page.getByText("Add a marker").click();
  await page.getByLabel("Name of this marker").fill('Cold <spring> & "log"');
  await page.locator(".menu .main").click();
  await page.click('[data-tab="saved"]');
  await expect(page.locator("#saved")).toContainText('Cold <spring> & "log"');
  expect(errors).toEqual([]);
});

test("a recorded hike has a gap where the phone was locked, and can be shared as GPX", async ({ page, browserName }) => {
  const errors = await open(page);
  await startWalk(page, 5);
  await page.locator(".grip").click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  for (let mile = 5; mile < 5.5; mile += 0.05) { await stand(page, mile); await page.waitForTimeout(150); }
  // The phone closes the app; it is opened again further along.
  await page.evaluate(() => app.recorder.flush());
  await stand(page, 7);
  await page.reload();
  await page.waitForFunction(() => window.app?.walker?.on && app.recorder.on);
  // The simulated iPhone goes quiet after one reading. The app has to notice that and ask again.
  if (browserName === "webkit") await page.waitForTimeout(9000);
  for (let mile = 7; mile < 7.3; mile += 0.05) { await stand(page, mile); await page.waitForTimeout(150); }
  await expect.poll(() => page.evaluate(() => hikes.runs(app.recorder.points).length)).toBe(2);
  const sum = await page.evaluate(() => app.recorder.sum());
  expect(sum.miles).toBeGreaterThan(0.5); expect(sum.miles).toBeLessThan(0.85); // and not the 1.5 miles in between
  await page.locator(".grip").click();
  await page.getByRole("button", { name: "Finish" }).click();
  await page.click('[data-tab="saved"]');
  await page.evaluate(() => { navigator.canShare = () => false; });
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByText("Share GPX").click()]);
  const text = fs.readFileSync(await file.path(), "utf8");
  expect(text.match(/<trkseg>/g)).toHaveLength(2);
  expect(text.match(/<trkpt/g).length).toBeGreaterThan(12);
  expect(errors).toEqual([]);
});
