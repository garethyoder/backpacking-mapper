"use strict";
const { test, expect } = require("@playwright/test");
const { open } = require("./helpers.js");

test("the list starts with the most popular trail, and shows how popular each one is in stars", async ({ page }, info) => {
  const errors = await open(page, { id: null }), rows = page.locator("#list li"), names = () => page.locator("#list .open b span").allTextContents();
  const wanted = await page.evaluate(() => { const { views } = POPULARITY; return [...TRAIL_DATA.trails].sort((a, b) => (views[b.id] ?? -1) - (views[a.id] ?? -1)).map((t) => t.name); });
  if (await page.locator("#tabs").isVisible()) await page.locator("#tabs [data-tab=trails]").click(); // on a phone the list starts closed
  expect(await names()).toEqual(wanted);
  expect(wanted[0]).toBe("Appalachian Trail");
  await expect(rows.first().locator(".rank")).toHaveText("★★★★★");
  await expect(rows.first().getByRole("img", { name: "Popularity: 5 of 5 stars" })).toBeVisible();
  await expect(rows.filter({ hasText: "Tracy Ridge" }).locator(".rank")).toHaveText("★☆☆☆☆");
  const stars = await page.locator("#list .stars").evaluateAll((all) => all.map((one) => one.textContent.split("★").length - 1));
  expect(stars).toEqual([...stars].sort((a, b) => b - a)); // never more stars further down
  expect(new Set(stars).size).toBe(5);
  await expect(rows.last().locator(".rank")).toHaveAccessibleName("Popularity: not known");
  // The stars stand under the miles, at the same right edge, and take no line of their own.
  for (const at of await rows.evaluateAll((all) => all.map((li) => [".mi", ".rank", ".where"].map((one) => { const words = document.createRange(); words.selectNodeContents(li.querySelector(one)); const { top, right, bottom } = words.getBoundingClientRect(); return { top, right, bottom }; })))) {
    const [miles, stars, where] = at;
    expect(Math.abs(miles.right - stars.right)).toBeLessThan(2);
    expect(stars.top).toBeGreaterThanOrEqual(miles.bottom - 1);
    expect(stars.bottom).toBeLessThanOrEqual(where.bottom + 3);
  }
  await expect(page.locator("#sorted-first")).toBeVisible();
  await page.screenshot({ path: info.outputPath("list.png") });
  // Fewer trails keep their order and their number.
  await page.check("#hide-limited");
  const kept = await names();
  expect(kept.length).toBeLessThan(wanted.length);
  expect(kept).toEqual(wanted.filter((name) => kept.includes(name)));
  // A question has an order of its own.
  await page.fill("#search", "longest");
  await expect(page.locator("#sorted-first")).toBeHidden();
  await page.fill("#search", "");
  await expect(page.locator("#sorted-first")).toBeVisible();
  expect(errors).toEqual([]);
});
