"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");

test("a feature request from the settings opens a filled-in issue on GitHub", async ({ page }, info) => {
  const errors = await open(page, { id: null });
  await page.evaluate(() => { window.open = (url) => { window.went = url; }; });
  await page.click("#settings-open");
  await page.click("#wish-open");
  await expect(page.locator("#wish")).toBeVisible();
  await page.click("#wish-send");
  expect(await page.evaluate(() => window.went)).toBeUndefined(); // it is still empty
  await page.fill("#wish-name", "Night mode & stars");
  await page.fill("#wish-text", "Show #1 sunset?\nIt helps with camp.");
  // Closing it by mistake loses nothing.
  await page.click("#wish-close");
  await page.click("#wish-open");
  await expect(page.locator("#wish-name")).toHaveValue("Night mode & stars");
  await page.screenshot({ path: info.outputPath("wish.png") });
  await page.click("#wish-send");
  await expect(page.locator("#wish-said")).toContainText("Your request is sent when");
  const went = new URL(await page.evaluate(() => window.went));
  expect(went.origin + went.pathname).toBe("https://github.com/garethyoder/backpacking-mapper/issues/new");
  expect(went.searchParams.get("title")).toBe("Feature request: Night mode & stars");
  expect(went.searchParams.get("body")).toBe(`Show #1 sunset?\nIt helps with camp.\n\n---\n- Map version: ${await page.evaluate(() => VERSION)}`);
  // Once it is passed on, the next one starts empty.
  await page.click("#wish-close");
  await page.click("#wish-open");
  await expect(page.locator("#wish-name")).toHaveValue("");
  await page.click("#wish-close");
  await page.screenshot({ path: info.outputPath("menu.png") });
  // The problem report shares its code.
  await page.click("#report-map");
  await page.selectOption("#report-kind", "Map");
  await page.fill("#report-text", "It is blank.");
  await page.click("#report-send");
  await expect(page.locator("#report-said")).toContainText("Your report is sent when");
  expect(new URL(await page.evaluate(() => window.went)).searchParams.get("title")).toBe("Map: map");
  expect(errors).toEqual([]);
});
