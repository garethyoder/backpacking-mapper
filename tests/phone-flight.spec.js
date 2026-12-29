"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");

// These phones draw 3D without a graphics chip, which is slow.
test.use({ actionTimeout: 30000 });
test.describe.configure({ timeout: 90000 });

test("a flight on a phone calls out what is ahead, and has a chart that hides", async ({ page }) => {
  const errors = await open(page, { id: "loyalsock" });
  await page.click("#fly");
  await expect(page.locator("#flight")).toBeVisible();
  await expect(page.locator("#height-out")).toHaveText("2.5×");
  // The chart is a part of the flight, and hides and comes back.
  const chart = page.locator("#flight #chart svg");
  await expect(chart).toBeVisible();
  await page.locator("#fold").click();
  await expect(chart).toBeHidden();
  await page.locator("#fold").click();
  await expect(chart).toBeVisible();
  // At mile 4.8 a dry stretch and a climb begin. Both are said, in the open part of the map.
  await page.evaluate(() => app.flight.seek(4.9));
  const cards = page.locator("#callouts div");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("Long water carry");
  await expect(cards.nth(1)).toContainText("Steep climb");
  await expect.poll(() => page.evaluate(() => { const box = (s) => document.querySelector(s).getBoundingClientRect(), spot = box("#flight-spot"); return spot.top > 0 && spot.bottom < box("#flight").top && box("#callouts").top >= 0 && box("#callouts").bottom < box("#flight").top; })).toBe(true);
  await page.evaluate(() => app.flight.seek(13));
  await expect(cards).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the settings work during a flight on a phone, and everything goes back to its place after it", async ({ page }) => {
  const errors = await open(page, { id: "loyalsock" });
  await page.click("#fly");
  // The settings change the map, and the flight goes on.
  await page.getByRole("button", { name: "Settings" }).click();
  if (!(await page.locator("#topo").isVisible())) await page.locator("#base summary").click();
  await page.locator("#topo").check({ timeout: 40000 });
  expect(await page.evaluate(() => [app.map.getLayoutProperty("topo", "visibility"), app.flight.playing])).toEqual(["visible", true]);
  await page.getByRole("button", { name: "Settings" }).click();
  // Afterward the chart is back on the trail's page, and 3D view has its own height.
  await page.click("#flight-end");
  await expect(page.locator("#trail #profile")).toBeVisible();
  await expect(page.locator("#callouts div")).toHaveCount(0);
  expect(await page.evaluate(() => [document.getElementById("height").value, app.map.getPadding().bottom])).toEqual(["2.5", 0]);
  expect(errors).toEqual([]);
});
