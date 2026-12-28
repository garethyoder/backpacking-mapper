"use strict";
const { test, expect } = require("@playwright/test");
const { open, stand, face, tile, startWalk } = require("./helpers.js");
// The next clean water after a mile, straight from the data file and not from the code that is being tested.
const waterAfter = (page, mile) => page.evaluate((m) => {
  const all = POINT_DATA.points.filter((p) => p.layer === "water" && !p.bad).flatMap((p) => p.near.filter(([t, , at]) => t === "old-loggers" && at !== null).map(([, , at]) => at)).sort((a, b) => a - b);
  const total = TRAIL_DATA.trails.find((t) => t.id === "old-loggers").legs[0];
  return all.find((at) => at > m + 0.05) - m || all[0] + total - m;
}, mile);
const shown = async (page, name) => { const text = await tile(page, name).textContent(); return text === "Here" ? 0 : text.endsWith("ft") ? parseFloat(text) / 5280 : parseFloat(text); };

test("water, camps and the map follow someone along the trail", async ({ page }) => {
  const errors = await open(page);
  await startWalk(page, 5);
  const first = await shown(page, "Water");
  expect(Math.abs(first - (await waterAfter(page, 5)))).toBeLessThan(0.16);
  await stand(page, 5.5);
  await expect.poll(() => shown(page, "Water")).toBeLessThan(first - 0.3);
  // Low on the screen, but above the sheet
  await expect.poll(() => page.evaluate(() => { const { x, y } = app.map.project(app.walker.state.fix.spot); return Math.abs(x - innerWidth / 2) < 4 && y > innerHeight * 0.35 && y < document.getElementById("panel").getBoundingClientRect().top; })).toBe(true);
  expect(errors).toEqual([]);
});

test("the map turns with the phone, to true north, and back to north up", async ({ page, browserName }) => {
  const errors = await open(page);
  await startWalk(page, 5);
  if (browserName === "webkit") expect(await page.evaluate(() => window.asked)).toBe(1);
  const bearing = () => page.evaluate(() => (app.map.getBearing() + 360) % 360);
  await face(page, 100);
  await expect.poll(async () => Math.abs((await bearing()) - 89.5)).toBeLessThan(2);
  await face(page, 5, 60);
  await expect.poll(async () => Math.abs((await bearing()) - 354.5)).toBeLessThan(2);
  await page.click("#compass");
  await expect.poll(async () => Math.min(await bearing(), 360 - (await bearing()))).toBeLessThan(1.5);
  expect(errors).toEqual([]);
});

test("leaving the trail raises a warning, and coming back ends it", async ({ page }) => {
  const errors = await open(page);
  await startWalk(page, 5);
  const warning = page.locator("#walk-top .off");
  await stand(page, 5.01, 260); await page.waitForTimeout(150);
  await expect(warning).toHaveCount(0);
  for (const step of [262, 264, 266]) { await stand(page, 5.01, step); await page.waitForTimeout(150); }
  await expect(warning).toContainText(/feet from the trail/);
  for (const mile of [5.02, 5.03, 5.04]) { await stand(page, mile); await page.waitForTimeout(150); }
  await expect(warning).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("walking the other way is noticed, and the trail can be turned around", async ({ page }) => {
  const errors = await open(page);
  await startWalk(page, 8);
  for (const mile of [7.93, 7.86, 7.79, 7.72, 7.65]) { await stand(page, mile); await page.waitForTimeout(150); }
  await page.getByText("Turn the trail around").click();
  await expect.poll(() => page.evaluate(() => app.walker.state.mile)).toBeGreaterThan(18.8);
  await expect(page.getByText("counting backward")).toHaveCount(0);
  expect(await page.evaluate(() => store.read("turned", []))).toEqual(["old-loggers"]);
  expect(errors).toEqual([]);
});

test("past the end of a loop, what is ahead goes on from mile 0", async ({ page }) => {
  const errors = await open(page);
  await startWalk(page, 26.4);
  expect(Math.abs((await shown(page, "Water")) - (await waterAfter(page, 26.4)))).toBeLessThan(0.16);
  await stand(page, 0.15);
  await expect.poll(() => page.evaluate(() => app.walker.state.mile)).toBeLessThan(0.3);
  await expect(page.getByText("counting backward")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("looking around stops the map from following until Recenter", async ({ page }) => {
  const errors = await open(page);
  await startWalk(page, 5);
  await page.waitForTimeout(800);
  await page.evaluate(() => app.goTo([-76.9, 41.6], 13));
  await expect(page.locator("#recenter")).toBeVisible();
  await stand(page, 5.1); await page.waitForTimeout(700);
  expect(await page.evaluate(() => measure.metresBetween(app.map.getCenter().toArray(), app.walker.state.fix.spot))).toBeGreaterThan(3000);
  await page.click("#recenter");
  await expect.poll(() => page.evaluate(() => measure.metresBetween(app.map.getCenter().toArray(), app.walker.state.fix.spot))).toBeLessThan(900);
  expect(errors).toEqual([]);
});

test("without permission for the position, it says what to do", async ({ page, context }) => {
  await context.clearPermissions();
  await open(page);
  await page.evaluate(() => { navigator.geolocation.watchPosition = (_, no) => { setTimeout(() => no({ code: 1 }), 50); return 1; }; });
  await page.click('#tabs [data-tab="walk"]');
  await page.getByText(/^Start: /).click();
  await expect(page.locator("#walk-top .alert")).toContainText("Allow location");
});
