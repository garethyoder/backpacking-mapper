"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");

test("Share in the settings hands over the link, or copies it where the phone cannot share", async ({ page }) => {
  const errors = await open(page), LINK = await page.locator("#send-link").evaluate((a) => a.href);
  expect(LINK).toMatch(/^https:/);
  // Stand-ins for the phone's own share menu and clipboard, which a simulated phone does not have.
  await page.evaluate(() => {
    window.shared = []; window.copied = [];
    const set = (name, value) => Object.defineProperty(navigator, name, { value, configurable: true, writable: true });
    set("share", async (what) => { shared.push(what); });
    set("clipboard", { writeText: async (text) => { copied.push(text); } });
  });
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.locator("#send-open")).toBeHidden();
  const share = page.locator("#settings").getByRole("button", { name: "Share", exact: true });
  await share.click();
  expect(await page.evaluate(() => shared.map((s) => s.url))).toEqual([LINK]);
  // Someone who closes the share menu did not want the link copied either.
  await page.evaluate(() => { navigator.share = async () => { throw new DOMException("", "AbortError"); }; });
  await share.click();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => copied)).toEqual([]);
  await page.evaluate(() => { navigator.share = undefined; });
  await share.click();
  await expect(page.locator("#toast")).toContainText("Link copied");
  expect(await page.evaluate(() => copied)).toEqual([LINK]);
  expect(errors).toEqual([]);
});
