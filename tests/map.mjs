import { chromium, expect } from "@playwright/test";
import fs from "node:fs";

// Every tile is fulfilled locally. This suite never contacts OSM tile servers.
const base = (process.env.UI_URL || "http://localhost:5173").replace(/\/$/, "");
const origin = new URL(base).origin;
const executablePath =
  process.env.BROWSER_PATH ||
  (fs.existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
    ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
    : undefined);
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=",
  "base64",
);
const browser = await chromium.launch({ headless: true, executablePath });
const context = await browser.newContext({
  baseURL: base,
  viewport: { width: 1440, height: 1000 },
  reducedMotion: "reduce",
});
const errors = [];
const requests = [];
let mode = "success";
let modeRequests = 0;
let checked = 0;
let releasePending;
let pending = new Promise((resolve) => (releasePending = resolve));

await context.addInitScript(() => {
  const originalFetch = window.fetch;
  window.__mapFetchOptions = [];
  window.fetch = function (input, options) {
    const url = typeof input === "string" ? input : input.url;
    if (url && new URL(url, location.href).hostname.endsWith("tile.openstreetmap.org")) {
      window.__mapFetchOptions.push({
        url,
        cache: options?.cache,
        credentials: options?.credentials,
        referrerPolicy: options?.referrerPolicy,
        headers: Object.fromEntries(new Headers(options?.headers)),
      });
    }
    return originalFetch.apply(this, arguments);
  };
});
await context.route(/https:\/\/(?:[^/]+\.)?tile\.openstreetmap\.org\//, async (route) => {
  const request = route.request();
  const requestMode = mode;
  const ordinal = modeRequests++;
  requests.push({ url: request.url(), headers: await request.allHeaders() });
  if (requestMode === "pending") await pending;
  const status = requestMode === "blocked" || (requestMode === "mixed" && ordinal === 0) ? 403 : 200;
  try {
    // A real provider may send a readable error PNG with HTTP 403.
    await route.fulfill({
      status,
      contentType: "image/png",
      headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
      body: png,
    });
  } catch (error) {
    // Cancellation is expected only in the explicit unmount scenario.
    if (requestMode !== "pending") throw error;
  }
});

const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
const tiles = () => page.locator(".leaflet-tile-container img.leaflet-tile");
const failedTiles = () => page.locator('.leaflet-tile[data-failed="true"]');
const warning = () => page.locator('.map-offline[role="status"]');
const retry = () => page.getByRole("button", { name: "Retry map", exact: true });
const loaded = async () => {
  await expect.poll(() => tiles().count()).toBeGreaterThan(0);
  await expect.poll(() => tiles().evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0))).toBe(true);
};
const visitZones = async () => {
  const response = await page.goto(base + "/app/zones");
  await expect(page.getByRole("heading", { name: "Risk zone management", exact: true })).toBeVisible();
  return response;
};
const checkFetchPolicy = async () => {
  const entries = await page.evaluate(() => window.__mapFetchOptions);
  expect(entries.length).toBeGreaterThan(0);
  for (const entry of entries) {
    expect(entry.cache).toBe("default");
    expect(entry.credentials).toBe("omit");
    expect(entry.referrerPolicy).toBe("strict-origin-when-cross-origin");
    expect(entry.headers["cache-control"]).toBeUndefined();
    expect(entry.headers.pragma).toBeUndefined();
  }
};

try {
  const login = await context.request.post("/api/auth/login", {
    data: { email: "admin@demo.in", password: "Capstone@123" },
  });
  expect(login.status(), "Run the existing capstone app before this test").toBe(200);

  const response = await visitZones();
  await loaded();
  await expect(warning()).toHaveCount(0);
  await expect.poll(() => page.locator(".leaflet-overlay-pane path").count()).toBeGreaterThan(0);
  await checkFetchPolicy();
  const documentHeaders = response.headers();
  if (new URL(base).port === "4100" || process.env.MAP_PRODUCTION === "true") {
    expect(documentHeaders["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    const policy = documentHeaders["content-security-policy"];
    expect(policy).toBeTruthy();
    expect(policy.split(";").find((part) => part.startsWith("connect-src"))).toContain("https://tile.openstreetmap.org");
    expect(policy.split(";").find((part) => part.startsWith("img-src"))).toContain("blob:");
  }
  checked++;

  mode = "blocked";
  modeRequests = 0;
  await visitZones();
  await expect(warning()).toBeVisible();
  await expect(retry()).toBeEnabled();
  await loaded();
  expect(await failedTiles().count()).toBe(await tiles().count());
  expect(await failedTiles().evaluateAll((images) => images.every((image) => image.src.startsWith("data:")))).toBe(true);
  await expect.poll(() => page.locator(".leaflet-overlay-pane path").count()).toBeGreaterThan(0);
  checked++;

  mode = "mixed";
  modeRequests = 0;
  await retry().click();
  await expect(warning()).toBeVisible();
  await expect(retry()).toBeEnabled();
  await loaded();
  expect(await failedTiles().count()).toBe(1);
  expect(await tiles().count()).toBeGreaterThan(1);
  // Other successful tiles and the transparent fallback must not dismiss it.
  await expect(warning()).toBeVisible();
  checked++;

  mode = "success";
  modeRequests = 0;
  await retry().click();
  await loaded();
  await expect(warning()).toHaveCount(0);
  await expect(failedTiles()).toHaveCount(0);
  await checkFetchPolicy();
  checked++;

  mode = "blocked";
  modeRequests = 0;
  await page.getByRole("button", { name: "Create a zone", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create risk zone", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.map-offline[role="status"]')).toBeVisible();
  await dialog.locator(".leaflet-draw-draw-polygon").click();
  const canvas = dialog.locator(".map-canvas");
  await canvas.scrollIntoViewIfNeeded();
  // Close a triangle to exercise the real Leaflet.Draw event and React state.
  await canvas.click({ position: { x: 210, y: 105 } });
  await canvas.click({ position: { x: 340, y: 110 } });
  await canvas.click({ position: { x: 285, y: 225 } });
  await canvas.click({ position: { x: 210, y: 105 } });
  await expect(dialog.getByText("3 boundary points selected", { exact: true })).toBeVisible();
  await expect.poll(() => dialog.locator(".leaflet-overlay-pane path").count()).toBeGreaterThan(0);
  await dialog.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  checked++;

  mode = "pending";
  modeRequests = 0;
  pending = new Promise((resolve) => (releasePending = resolve));
  await visitZones();
  await expect.poll(() => modeRequests).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Tourist registry", exact: true }).click();
  await expect(page.locator(".map-canvas")).toHaveCount(0);
  releasePending();
  await context.unrouteAll({ behavior: "wait" });
  await expect(page.getByRole("heading", { name: "Tourist registry", exact: true })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
  checked++;

  expect(requests.length).toBeGreaterThan(0);
  for (const request of requests) {
    const url = new URL(request.url);
    expect(url.origin).toBe("https://tile.openstreetmap.org");
    expect(url.pathname).toMatch(/^\/\d+\/\d+\/\d+\.png$/);
    expect(url.search).toBe("");
    expect(request.headers.referer).toBe(origin + "/");
  }
  console.log(`Map checks passed: ${checked} scenarios at ${origin}; canonical tiles, origin-only Referer, default-cache fetch, 403 PNG suppression, mixed failure, retry recovery, polygon drawing, and unmount cleanup. All ${requests.length} tile requests mocked; no live tile traffic.`);
} finally {
  releasePending?.();
  await browser.close();
}
