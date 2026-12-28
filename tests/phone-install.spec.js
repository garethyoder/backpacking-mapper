"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");
// WebKit calls it an error when a page goes away while the map is still loading, so this lets it finish.
const reload = async (page) => { await page.waitForFunction(() => app.map.loaded()); await page.reload(); };
// What Chrome sends when it is ready to install a page. The simulated one never does so by itself.
const offer = (page, outcome) => page.evaluate((o) => { const e = new Event("beforeinstallprompt", { cancelable: true }); window.prompts ??= 0; e.prompt = () => { window.prompts++; }; e.userChoice = Promise.resolve({ outcome: o }); dispatchEvent(e); return e.defaultPrevented; }, outcome);

test("Android: one tap installs, also when Chrome was not ready yet", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "iPhones have no such button");
  const errors = await open(page, { id: null }), banner = page.locator("#install");
  await banner.getByRole("button", { name: "Add to home screen" }).click();
  await expect(banner).toContainText("half a minute");
  expect(await offer(page, "dismissed")).toBe(true);
  await banner.getByRole("button", { name: "Add now" }).click();
  expect(await page.evaluate(() => prompts)).toBe(1);
  // Someone who changed their mind can still do it.
  await expect(banner.getByRole("button", { name: "Add to home screen" })).toBeVisible();
  await offer(page, "accepted");
  await banner.getByRole("button", { name: "Add to home screen" }).click();
  expect(await page.evaluate(() => prompts)).toBe(2);
  await page.evaluate(() => dispatchEvent(new Event("appinstalled")));
  await expect(banner).toBeHidden();
  await expect(page.locator("#toast")).toContainText("new icon");
  await reload(page);
  await page.waitForFunction(() => window.app?.walker);
  await expect(banner).toBeHidden();
  expect(errors).toEqual([]);
});

test("iPhone: the steps are shown, and the app itself does not ask", async ({ page, browserName }) => {
  test.skip(browserName !== "webkit", "Android has a button");
  const errors = await open(page, { id: null });
  await page.locator("#install").getByRole("button", { name: "Show me how" }).click();
  await expect(page.locator("#guide li")).toHaveCount(4);
  await expect(page.locator("#guide")).toContainText("Add to Home Screen");
  await expect(page.locator("#guide-other")).toBeHidden();
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.locator("#guide")).toBeHidden();
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await reload(page);
  await page.waitForFunction(() => window.app?.walker);
  await expect(page.locator("#install")).toBeHidden();
  await page.click('#tabs [data-tab="saved"]');
  await expect(page.locator("#saved .card")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("\"Not now\" is remembered, and the Offline page still offers it", async ({ page }) => {
  const errors = await open(page, { id: null });
  await page.locator("#install").getByRole("button", { name: "Not now" }).click();
  await expect(page.locator("#install")).toBeHidden();
  await reload(page);
  await page.waitForFunction(() => window.app?.walker);
  await expect(page.locator("#install")).toBeHidden();
  await page.click('#tabs [data-tab="saved"]');
  await expect(page.locator("#saved .card .main")).toBeVisible();
  expect(errors).toEqual([]);
});
