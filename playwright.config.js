"use strict";
const { defineConfig, devices } = require("@playwright/test");
// One dot per pixel: these phones draw the map without a graphics chip, and at full sharpness that takes minutes.
const phone = (name, engine, device) => ({ name, testMatch: /phone.*\.spec\.js/, use: { ...devices[device], browserName: engine, deviceScaleFactor: 1 } });
module.exports = defineConfig({
  testDir: "tests", testMatch: /\.spec\.js/, timeout: 45000, workers: 5, fullyParallel: true, reporter: "list",
  use: { baseURL: "http://127.0.0.1:8123/", actionTimeout: 10000, permissions: ["geolocation"] },
  webServer: { command: "node tests/server.js", url: "http://127.0.0.1:8123/", reuseExistingServer: !process.env.CI },
  projects: [
    phone("android", "chromium", "Pixel 7"), phone("iphone", "webkit", "iPhone 15"),
    { name: "sizes", testMatch: "sizes.spec.js" },
    { name: "computer", testMatch: "computer.spec.js", use: { browserName: "chromium", viewport: { width: 1280, height: 800 } } },
  ],
});
