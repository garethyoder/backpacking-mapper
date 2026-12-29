"use strict";
const { defineConfig, devices } = require("@playwright/test");
// One dot per pixel: these phones draw the map without a graphics chip, and at full sharpness that takes minutes.
const phone = (name, engine, device) => ({ name, testMatch: /phone.*\.spec\.js/, use: { ...devices[device], browserName: engine, deviceScaleFactor: 1 } });
// Two copies of this project can run their tests at the same time if one of them sets another PORT.
// With an address in MAP, the tests look at a published map instead. The ones that need a new version to update to cannot.
const home = process.env.MAP ?? `http://127.0.0.1:${process.env.PORT ?? 8123}/`;
module.exports = defineConfig({
  testDir: "tests", testMatch: /\.spec\.js/, timeout: 45000, workers: 5, fullyParallel: true, reporter: "list",
  use: { baseURL: home, actionTimeout: 10000, permissions: ["geolocation"] },
  webServer: process.env.MAP ? undefined : { command: "node tests/server.js", url: home, reuseExistingServer: !process.env.CI },
  projects: [
    phone("android", "chromium", "Pixel 7"), phone("iphone", "webkit", "iPhone 15"),
    { name: "sizes", testMatch: "sizes.spec.js" },
    { name: "computer", testMatch: ["computer.spec.js", "phone-ask.spec.js", "phone-wish.spec.js", "phone-popular.spec.js", "phone-states.spec.js"], use: { browserName: "chromium", viewport: { width: 1280, height: 800 } } },
  ],
});
