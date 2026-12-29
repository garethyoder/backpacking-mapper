"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");

test("a question in the search box lists the trails that fit, says why, and leaves the others off the map", async ({ page }) => {
  const errors = await open(page, { id: null }), box = page.locator("#search"), rows = page.locator("#list li .open"), shown = () => page.evaluate(() => app.state.shown.size);
  await page.evaluate(() => app.setPanel(true));
  await page.getByText("Filters").click();
  await page.locator("#state").selectOption("PA");
  await page.getByLabel("Show Loyalsock Trail").uncheck();
  await box.fill("find me a trail that is a loop and is less than 30 miles");
  await expect(rows).toHaveCount(6);
  await expect(page.locator("#answer")).toHaveText(/^6 trails loop · under 30 miles$/);
  await expect(page.locator("#list li", { hasText: "Old Loggers Path" }).locator(".why")).toHaveText("Loop · 27.8 miles");
  await expect.poll(shown).toBe(6);
  await box.fill("a loop for my dog near Scranton");
  await expect(page.locator("#answer")).toContainText("The map does not know about: dog.");
  await box.fill("");
  await expect(rows).toHaveCount(29);
  await expect(page.locator("#answer")).toBeHidden();
  await expect.poll(shown).toBe(28); // the one that was taken off before stays off
  expect(errors).toEqual([]);
});

test("the empty search box shows one example after another, and stands still while someone is in it", async ({ page }) => {
  await open(page, { id: null });
  await page.evaluate(() => app.setPanel(true));
  const box = page.locator("#search"), hint = () => box.getAttribute("placeholder"), first = await hint();
  expect(first).toMatch(/^Try “.+”$/);
  await expect.poll(hint, { timeout: 9000 }).not.toBe(first);
  await box.focus();
  await page.waitForTimeout(400);
  const still = await hint();
  await page.waitForTimeout(4600);
  expect(await hint()).toBe(still);
});
