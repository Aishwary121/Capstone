import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
const base = process.env.UI_URL || "http://localhost:5173";
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.BROWSER_PATH ||
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
});
const user = {
  id: 99999,
  role: "TOURIST",
  name: "GPS Test Visitor",
  region: "Jaipur",
  email: "gps@example.test",
};
let my = {
  id: 99999,
  user_id: user.id,
  name: user.name,
  reference: "TR-2026-99999",
  nationality: "India",
  region: "Jaipur",
  id_status: "ACTIVE",
  trip_start: "2026-10-01",
  trip_end: "2026-10-15",
  sharing: true,
  notifications_enabled: true,
  lat: null,
  lng: null,
  location_source: null,
  location_at: null,
};
let unavailable = false;
const errors = [],
  locations = [],
  settingsWrites = [];
function bootstrap() {
  const weather =
    my.lat === null || !my.sharing
      ? {
          source: "LOCATION_REQUIRED",
          condition: "Enable device GPS to see weather at your location.",
          coordinates: null,
          reasons: [],
        }
      : {
          source: unavailable ? "UNAVAILABLE" : "OPEN_METEO",
          condition: unavailable
            ? "Weather service is unavailable. Please try again."
            : "Overcast",
          ...(unavailable
            ? {}
            : { temp: my.lat > 28 ? 24 : 31, humidity: 64, wind: 4.2 }),
          coordinates: { lat: my.lat, lng: my.lng },
          place: null,
          locationAt: my.location_at,
          locationSource: "GPS",
          locationStale: false,
          reasons: [],
          observedAt: new Date().toISOString(),
        };
  return {
    user,
    my,
    tourists: [my],
    weather,
    safety: { score: null, label: "Unknown", reasons: ["Test GPS scenario"] },
    alerts: [],
    zones: [],
    cases: [],
    notifications: [],
    broadcasts: [],
    officers: [],
    contacts: [],
    itinerary: [],
    demo: true,
    storage: {
      database: "Isolated UI fixture",
      logs: "Fixture",
      blockchain: "Fixture",
    },
  };
}
const context = await browser.newContext({
  baseURL: base,
  viewport: { width: 1440, height: 1050 },
  geolocation: { latitude: 26.4653, longitude: 79.5097 },
  permissions: ["geolocation"],
});
try {
  // All test API state stays in this file; the demonstration database is untouched.
  await context.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/settings") {
      const change = route.request().postDataJSON();
      settingsWrites.push(change);
      my = { ...my, ...change };
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/api/location") {
      const p = route.request().postDataJSON();
      locations.push(p);
      my = {
        ...my,
        ...p,
        location_source: "GPS",
        location_at: new Date().toISOString(),
      };
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({
      json:
        path === "/api/auth/me"
          ? { user }
          : path === "/api/bootstrap"
            ? bootstrap()
            : { places: [], source: "UNAVAILABLE" },
    });
  });
  await context.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
        "base64",
      ),
    }),
  );
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/app");
  const card = page.locator("section.panel").filter({
    has: page.getByRole("heading", { name: "Local weather", exact: true }),
  });
  await expect(card).toContainText("GPS needed");
  await expect(card).not.toContainText("Jaipur");
  await card.getByRole("button", { name: "Use my GPS for weather" }).click();
  await expect(card).toContainText("26.4653, 79.5097");
  await expect(card).toContainText("31" + String.fromCharCode(176) + "C");
  await expect(card).toContainText("Current weather");
  await expect(card).toContainText("Open-Meteo");
  expect(locations[0].lat).toBe(26.4653);
  expect(locations[0].lng).toBe(79.5097);
  await context.setGeolocation({ latitude: 28.61, longitude: 77.21 });
  await card.getByRole("button", { name: "Update my GPS" }).click();
  await expect(card).toContainText("28.6100, 77.2100");
  await expect(card).toContainText("24" + String.fromCharCode(176) + "C");
  unavailable = true;
  await card.getByRole("button", { name: "Update my GPS" }).click();
  await expect(card).toContainText("Unavailable");
  await expect(card).not.toContainText("Sample weather");
  await expect(card).not.toContainText("24" + String.fromCharCode(176) + "C");
  unavailable = false;
  await card.getByRole("button", { name: "Update my GPS" }).click();
  await expect(card).toContainText("24" + String.fromCharCode(176) + "C");
  fs.mkdirSync("docs/screenshots", { recursive: true });
  await card.screenshot({ path: "docs/screenshots/weather-gps-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await card.scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 2,
    ),
  ).toBe(false);
  await card.screenshot({ path: "docs/screenshots/weather-gps-mobile.png" });
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (_success, fail) =>
      fail({ code: 1 });
  });
  await card.getByRole("button", { name: "Update my GPS" }).click();
  await expect(card).toContainText("Location permission was denied");
  const sharing = page.getByRole("switch", { name: "Share my location" });
  await sharing.click();
  await expect(sharing).toHaveAttribute("aria-checked", "false");
  await expect(
    card.getByRole("link", { name: "Enable location sharing" }),
  ).toBeVisible();
  await expect(card.getByRole("button", { name: "Update my GPS" })).toHaveCount(
    0,
  );
  await sharing.click();
  await expect(sharing).toHaveAttribute("aria-checked", "true");
  await expect(
    card.getByRole("button", { name: "Use my GPS for weather" }),
  ).toBeVisible();
  expect(settingsWrites).toEqual([
    { sharing: false, notifications_enabled: true },
    { sharing: true, notifications_enabled: true },
  ]);
  expect(errors).toEqual([]);
  console.log(
    "PASS: missing GPS, Auraiya GPS request, changed location, unavailable provider, recovery, desktop/mobile layout, denied permission, dashboard sharing toggle. API and map fixtures; no demo DB mutations.",
  );
} finally {
  await context.close();
  await browser.close();
}
