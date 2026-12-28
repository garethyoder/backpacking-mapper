"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");

test("a practice walk moves along the trail, is labelled, and ends", async ({ page }) => {
  const errors = await open(page);
  await page.click('#tabs [data-tab="saved"]');
  await page.getByText(/^Practice walk: /).click();
  await expect(page.locator("#walk-top .practice")).toContainText("not your real position");
  await page.getByText("20 mph").click();
  await expect.poll(() => page.evaluate(() => app.walker.state.mile), { timeout: 15000 }).toBeGreaterThan(0.08);
  await page.getByText("Step off the trail").click();
  await expect(page.locator("#walk-top .off")).toBeVisible({ timeout: 12000 });
  await page.locator(".grip").click();
  await page.getByText("End the practice walk").click();
  await expect(page.locator("#walk-top > div")).toHaveCount(0);
  expect(await page.evaluate(() => store.read("walk", null))).toBe(null);
  // The chart is back on the trail's page.
  await page.click('#tabs [data-tab="trails"]');
  await expect(page.locator("#trail #profile")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the phone check does not give away a position", async ({ page }) => {
  const errors = await open(page);
  await page.click('#tabs [data-tab="saved"]');
  await page.getByText("Phone check").click();
  await expect(page.locator(".check-phone dl")).toContainText("Browser");
  expect(await page.locator(".check-phone dl").textContent()).not.toMatch(/4[01]\.\d{3}|-7\d\.\d{3}/);
  expect(errors).toEqual([]);
});
