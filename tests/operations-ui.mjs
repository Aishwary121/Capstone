import { chromium, expect } from "@playwright/test";
import fs from "node:fs";

const base = process.env.UI_URL || "http://localhost:5173";
const mobileOnly = process.argv.includes("--mobile-only");
const executablePath = process.env.BROWSER_PATH || (fs.existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe") ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" : undefined);
const browser = await chromium.launch({ headless: true, executablePath });
const mockTile = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e5edf0"/><path d="M0 64H256M0 192H256M64 0V256M192 0V256" stroke="#fff" stroke-width="12"/><text x="128" y="133" text-anchor="middle" fill="#667e8f" font-family="sans-serif" font-size="11">MOCK MAP TILE / UI TEST</text></svg>';
const errors = [], failures = [], mutations = [], results = [], sessions = new Map();
let tileRequests = 0;
fs.mkdirSync("docs/screenshots", { recursive: true });
const deadline = setTimeout(() => browser.close().finally(() => process.exit(2)), 240000);
deadline.unref();

async function check(name, action) {
  try { await action(); results.push(name); console.log("PASS " + name); }
  catch (error) { failures.push(name + ": " + error.message); console.error("FAIL " + name + ": " + error.message); }
}
async function session(role) {
  if (sessions.has(role)) return sessions.get(role);
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1440, height: 1000 }, timezoneId: "Asia/Kolkata", reducedMotion: "reduce", permissions: [] });
  context.setDefaultTimeout(10000);
  context.setDefaultNavigationTimeout(20000);
  await context.route("https://tile.openstreetmap.org/**", async (route) => {
    tileRequests++;
    await route.fulfill({ status: 200, contentType: "image/svg+xml", body: mockTile });
  });
  await context.route("**/api/**", async (route) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(route.request().method())) {
      mutations.push(route.request().method() + " " + new URL(route.request().url()).pathname);
      await route.abort("blockedbyclient");
    } else await route.continue();
  });
  const login = await context.request.post("/api/auth/login", { data: { email: role + "@demo.in", password: "Capstone@123" }, timeout: 20000 });
  expect(login.status(), role + " login").toBe(200);
  const response = await context.request.get("/api/bootstrap", { timeout: 25000 });
  expect(response.status(), role + " bootstrap").toBe(200);
  const data = await response.json();
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(role + ": " + error.message));
  const state = { context, page, data };
  sessions.set(role, state);
  return state;
}
async function visit(page) {
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await page.locator(".page-heading h1").waitFor({ state: "visible", timeout: 25000 });
  await expect(page.getByText("This page could not be displayed")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}
async function layout(page, label) {
  const sizing = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, elements: [...document.querySelectorAll(".command-dashboard, .command-stats, .command-workspace, .command-queue, .page-heading, .topbar")].map((el) => ({ class: el.className, right: el.getBoundingClientRect().right, width: el.getBoundingClientRect().width })) }));
  expect(sizing.scroll, label + " horizontal overflow: " + JSON.stringify(sizing)).toBeLessThanOrEqual(sizing.width + 2);
}
function scoped(data, region) {
  const matches = (row) => region === "ALL" || row.region === region;
  return { tourists: data.tourists.filter(matches), alerts: data.alerts.filter(matches), zones: data.zones.filter(matches), cases: data.cases.filter(matches), broadcasts: data.broadcasts.filter(matches) };
}
async function counters(page, data, region) {
  const records = scoped(data, region);
  const durations = records.alerts.filter((a) => a.acknowledged_at).map((a) => (new Date(a.acknowledged_at) - new Date(a.created_at)) / 60000).filter((n) => Number.isFinite(n) && n >= 0);
  const expected = [String(records.tourists.length), String(records.alerts.filter((a) => a.status !== "RESOLVED").length), String(records.zones.length), durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) + " min" : "\u2014"];
  await expect(page.locator(".command-stat-value strong")).toHaveText(expected);
  const positions = records.tourists.filter((t) => t.sharing && t.lat != null && t.lng != null && Number.isFinite(Number(t.lat)) && Number.isFinite(Number(t.lng)) && Math.abs(Number(t.lat)) <= 90 && Math.abs(Number(t.lng)) <= 180);
  await expect(page.locator(".command-map .panel-head")).toContainText(positions.length + " opted-in positions");
  return records;
}
const incidentId = (id) => "INC-" + String(id).padStart(4, "0");
async function queue(page, rows, pageNumber = 1) {
  const offset = (pageNumber - 1) * 5;
  const expected = rows.slice(offset, offset + 5).map((a) => incidentId(a.id));
  await expect(page.locator(".command-queue tbody tr td:first-child strong")).toHaveText(expected);
  await expect(page.locator(".command-queue .table-footer > span")).toHaveText(rows.length ? `${offset + 1}\u2013${Math.min(offset + 5, rows.length)} of ${rows.length}` : "0 records");
}
async function clear(page) {
  const button = page.getByRole("button", { name: "Clear filters", exact: true });
  if (await button.count()) await button.click();
}
async function modalClose(page) { await page.getByRole("button", { name: "Close dialog", exact: true }).click(); await expect(page.getByRole("dialog")).toHaveCount(0); }

try {
  for (const role of (mobileOnly ? ["police", "admin", "super", "police.delhi"] : ["police", "admin", "super"])) {
    const { page, data } = await session(role);
    const region = data.user.role === "POLICE" ? data.user.region : "ALL";
    for (const width of (mobileOnly ? role === "police" ? [740, 390] : [390] : role === "police" ? [1600, 1440, 1024, 390] : [1440, 1024, 390])) await check(role + " dashboard at " + width, async () => {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
      await visit(page);
      await expect(page.locator(".operations-portal")).toHaveCount(1);
      await expect(page.getByRole("heading", { name: "Regional command overview", exact: true })).toBeVisible();
      await counters(page, data, region);
      await queue(page, scoped(data, region).alerts);
      await layout(page, role + width);
      if (width === 390) {
        const cardWidths = await page.evaluate(() => ({ map: document.querySelector(".command-map").getBoundingClientRect().width, brief: document.querySelector(".command-brief").getBoundingClientRect().width, advisory: document.querySelector(".command-advisory").getBoundingClientRect().width }));
        expect(Math.abs(cardWidths.map - cardWidths.brief), "Mobile card widths " + JSON.stringify(cardWidths)).toBeLessThan(4);
        expect(Math.abs(cardWidths.map - cardWidths.advisory), "Mobile advisory width " + JSON.stringify(cardWidths)).toBeLessThan(4);
        if (width === 390) for (const caption of ["Incident priority", "Incident status", "Incident date range"]) {
          const bounds = await page.getByLabel(caption, { exact: true }).boundingBox();
          expect(bounds.width, caption + " must remain legible on mobile").toBeGreaterThanOrEqual(120);
        }
      }
      const mapBounds = await page.evaluate(() => {
        const panel = document.querySelector(".command-map").getBoundingClientRect();
        const map = document.querySelector(".command-map .map-wrap").getBoundingClientRect();
        const attribution = document.querySelector(".command-map .leaflet-control-attribution")?.getBoundingClientRect();
        return { panelBottom: panel.bottom, mapBottom: map.bottom, mapHeight: map.height, attributionBottom: attribution?.bottom };
      });
      expect(mapBounds.mapHeight, "Map height " + JSON.stringify(mapBounds)).toBeGreaterThan(250);
      expect(mapBounds.mapBottom, "Map clipped by its card " + JSON.stringify(mapBounds)).toBeLessThanOrEqual(mapBounds.panelBottom + 2);
      if (mapBounds.attributionBottom) expect(mapBounds.attributionBottom, "Map attribution clipped").toBeLessThanOrEqual(mapBounds.panelBottom + 2);
      if (data.user.role === "POLICE") await expect(page.getByLabel("Dashboard region", { exact: true })).toHaveCount(0);
      const sidebar = page.getByRole("complementary", { name: "Workspace navigation" });
      if (width > 900) await expect(sidebar).toBeVisible();
      else {
        await expect(sidebar).toBeHidden();
        await page.getByRole("button", { name: "Open navigation", exact: true }).click();
        await expect(sidebar).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(sidebar).toBeHidden();
      }
      await page.screenshot({ path: `docs/screenshots/command-${role}-${width}-mocktiles.png`, fullPage: true, animations: "disabled" });
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await visit(page);
    if (!mobileOnly && role !== "police") await check(role + " region selection and scoped dialogs", async () => {
      const selector = page.getByLabel("Dashboard region", { exact: true });
      const available = await selector.locator("option").evaluateAll((options) => options.map((o) => o.value));
      for (const chosen of ["Jaipur", "Delhi", "ALL"].filter((r) => available.includes(r))) {
        await selector.selectOption(chosen);
        const records = await counters(page, data, chosen);
        await queue(page, records.alerts);
        await page.locator(".command-brief-row").nth(2).click();
        await expect(page.getByRole("dialog", { name: "Regional zone weather", exact: true })).toBeVisible();
        await expect(page.locator(".command-weather-list article")).toHaveCount(records.zones.length);
        await modalClose(page);
        await page.locator(".command-advisory .command-text-link").click();
        await expect(page.getByRole("dialog", { name: "Regional advisories", exact: true })).toBeVisible();
        await expect(page.locator(".command-advisory-list article")).toHaveCount(records.broadcasts.length);
        await modalClose(page);
      }
    });
  }
  if (!mobileOnly) {
  const { page, data } = await session("police");
  const records = scoped(data, data.user.region);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await visit(page);
  await check("queue pagination then searching records beyond page one", async () => {
    if (records.alerts.length > 5) {
      await page.locator(".command-queue").getByRole("button", { name: "Next page", exact: true }).click();
      await queue(page, records.alerts, 2);
    }
    const target = records.alerts[Math.min(6, records.alerts.length - 1)];
    expect(target, "At least one seeded incident should exist").toBeTruthy();
    await page.getByRole("textbox", { name: "Search incidents", exact: true }).fill(incidentId(target.id));
    await queue(page, records.alerts.filter((a) => a.id === target.id));
    await expect(page.locator(".command-filter-summary")).toContainText("1 matching incident");
    await clear(page);
    await queue(page, records.alerts);
  });
  await check("queue priority, status, date and empty filters", async () => {
    for (const value of ["HIGH", "MEDIUM", "LOW"]) {
      await page.getByLabel("Incident priority", { exact: true }).selectOption(value);
      await queue(page, records.alerts.filter((a) => a.severity === value));
    }
    await clear(page);
    for (const value of ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "OPEN"]) {
      await page.getByLabel("Incident status", { exact: true }).selectOption(value);
      await queue(page, records.alerts.filter((a) => value === "OPEN" ? a.status !== "RESOLVED" : a.status === value));
    }
    await clear(page);
    const bounds = await page.evaluate(() => {
      const now = new Date();
      return { start: +new Date(now.getFullYear(), now.getMonth(), now.getDate()), week: +new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6), end: +new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) };
    });
    for (const value of ["TODAY", "WEEK"]) {
      await page.getByLabel("Incident date range", { exact: true }).selectOption(value);
      await queue(page, records.alerts.filter((a) => +new Date(a.created_at) >= (value === "TODAY" ? bounds.start : bounds.week) && +new Date(a.created_at) < bounds.end));
    }
    await clear(page);
    await page.getByRole("textbox", { name: "Search incidents", exact: true }).fill("nonexistent-ui-check-incident");
    await queue(page, []);
    await expect(page.locator(".command-filter-summary")).toContainText("0 matching incidents");
    await clear(page);
  });
  await check("priority brief and incident detail remain functional", async () => {
    await page.locator(".command-brief-row").first().click();
    await expect(page.getByLabel("Incident priority", { exact: true })).toHaveValue("HIGH");
    await expect(page.getByLabel("Incident status", { exact: true })).toHaveValue("OPEN");
    await queue(page, records.alerts.filter((a) => a.severity === "HIGH" && a.status !== "RESOLVED"));
    await clear(page);
    const target = records.alerts[0];
    await page.getByRole("button", { name: "View incident " + incidentId(target.id), exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Incident " + incidentId(target.id), exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(target.title, { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Save response update", exact: true })).toBeVisible();
    await modalClose(page);
  });
  await check("police weather and advisories dialogs", async () => {
    await page.locator(".command-brief-row").nth(2).click();
    await expect(page.getByRole("dialog", { name: "Regional zone weather", exact: true })).toBeVisible();
    await expect(page.locator(".command-weather-list article")).toHaveCount(records.zones.length);
    await modalClose(page);
    await page.locator(".command-advisory .command-text-link").click();
    await expect(page.getByRole("dialog", { name: "Regional advisories", exact: true })).toBeVisible();
    await expect(page.locator(".command-advisory-list article")).toHaveCount(records.broadcasts.length);
    await modalClose(page);
  });
  await check("map recenter and full-map navigation", async () => {
    await page.getByRole("button", { name: "Show all mapped locations", exact: true }).click();
    await expect(page.locator(".leaflet-container")).toBeVisible();
    await page.getByRole("link", { name: "View full map", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/map$/);
    await expect(page.locator(".page-heading h1")).toBeVisible();
    await layout(page, "police full map");
  });
  await check("Delhi police jurisdiction remains fixed", async () => {
    const delhi = await session("police.delhi");
    for (const width of [1440, 390]) {
      await delhi.page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await visit(delhi.page);
      await counters(delhi.page, delhi.data, delhi.data.user.region);
      await expect(delhi.page.getByLabel("Dashboard region", { exact: true })).toHaveCount(0);
      await expect(delhi.page.locator(".command-region")).toContainText("Delhi region");
      await queue(delhi.page, scoped(delhi.data, "Delhi").alerts);
      await layout(delhi.page, "Delhi overview " + width);
      await delhi.page.screenshot({ path: `docs/screenshots/command-delhi-${width}-mocktiles.png`, fullPage: true, animations: "disabled" });
    }
  });
  for (const role of ["tourist", "staff"]) await check(role + " dashboard unaffected", async () => {
    const state = await session(role);
    await visit(state.page);
    if (role === "staff") await expect(state.page.locator(".staff-portal")).toHaveCount(1);
    else await expect(state.page.locator(".operations-portal")).toHaveCount(0);
    await expect(state.page.locator(".command-dashboard")).toHaveCount(0);
    await layout(state.page, role + " overview");
  });
  }
  expect(errors, "Browser errors: " + errors.join("\n")).toEqual([]);
  expect(mutations, "Unexpected API mutations: " + mutations.join("\n")).toEqual([]);
  if (failures.length) throw new Error(failures.length + " failed checks:\n" + failures.join("\n"));
  console.log(JSON.stringify({ result: "passed", checks: results.length, roles: sessions.size, browserErrors: errors.length, unexpectedApiMutations: mutations.length, mockedTileRequests: tileRequests, screenshots: "docs/screenshots/command-*-mocktiles.png" }, null, 2));
} finally { clearTimeout(deadline); await browser.close(); }
