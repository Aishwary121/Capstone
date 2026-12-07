import { chromium, expect } from "@playwright/test";
import fs from "node:fs";

const base = process.env.UI_URL || "http://localhost:5173";
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH || (fs.existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe") ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" : undefined) });
const errors = [], failures = [], unexpectedWrites = [], results = [], sessions = new Map();
const registrationPayloads = [], mockedWrites = [];
let registrationResponse = "BLOCK", tileRequests = 0;
const mockTile = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e5edf0"/><path d="M0 64H256M0 192H256M64 0V256M192 0V256" stroke="#fff" stroke-width="12"/><text x="128" y="133" text-anchor="middle" fill="#667e8f" font-family="sans-serif" font-size="11">MOCK MAP TILE / UI TEST</text></svg>';
const photo = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==", "base64");
fs.mkdirSync("docs/screenshots", { recursive: true });
const deadline = setTimeout(() => browser.close().finally(() => process.exit(2)), 300000);
deadline.unref();
async function check(name, action) {
  try { await action(); results.push(name); console.log("PASS " + name); }
  catch (error) { failures.push(name + ": " + error.message); console.error("FAIL " + name + ": " + error.message); }
}
async function session(role) {
  if (sessions.has(role)) return sessions.get(role);
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1440, height: 1000 }, timezoneId: "Asia/Kolkata", reducedMotion: "reduce", permissions: [] });
  context.setDefaultTimeout(10000);
  await context.route("https://tile.openstreetmap.org/**", async (route) => { tileRequests++; await route.fulfill({ status: 200, contentType: "image/svg+xml", body: mockTile }); });
  await context.route("**/api/**", async (route) => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) return route.continue();
    if (pathname === "/api/tourists" && registrationResponse !== "BLOCK") {
      registrationPayloads.push(request.postDataJSON());
      mockedWrites.push(request.method() + " " + pathname);
      return route.fulfill({ status: registrationResponse === "SUCCESS" ? 201 : 409, contentType: "application/json", body: JSON.stringify(registrationResponse === "SUCCESS" ? { tourist: { id: 999999, reference: "TR-2026-99999" }, issuance: "CONFIRMED" } : { error: "UI fixture: this email is already registered." }) });
    }
    if (/^\/api\/tourists\/\d+\/verify$/.test(pathname)) {
      mockedWrites.push(request.method() + " " + pathname);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ valid: false, hashMatches: true, revoked: false, network: "UI TEST FIXTURE" }) });
    }
    unexpectedWrites.push(request.method() + " " + pathname);
    return route.abort("blockedbyclient");
  });
  let login;
  for (let attempt = 0; attempt < 3; attempt++) {
    login = await context.request.post("/api/auth/login", { data: { email: role + "@demo.in", password: "Capstone@123" }, timeout: 25000 });
    if (login.status() !== 500) break;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  expect(login.status(), role + " login").toBe(200);
  const response = await context.request.get("/api/bootstrap", { timeout: 25000 });
  expect(response.status(), role + " bootstrap").toBe(200);
  const data = await response.json(), page = await context.newPage();
  page.on("pageerror", (error) => errors.push(role + ": " + error.message));
  const state = { context, page, data };
  sessions.set(role, state);
  return state;
}
async function visit(page, route = "") {
  await page.goto("/app" + (route ? "/" + route : ""), { waitUntil: "domcontentloaded" });
  await page.locator(".page-heading h1").waitFor({ state: "visible", timeout: 25000 });
  await expect(page.getByText("This page could not be displayed")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}
async function layout(page, description) {
  const size = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
  expect(size.scroll, description + " overflow " + JSON.stringify(size)).toBeLessThanOrEqual(size.width + 2);
}
async function shot(page, name) { await page.screenshot({ path: "docs/screenshots/staff-" + name + "-mocktiles.png", fullPage: true, animations: "disabled" }); }
async function close(page) { await page.getByRole("button", { name: "Close dialog", exact: true }).click(); await expect(page.getByRole("dialog")).toHaveCount(0); }
async function registry(page, rows, size = 8, number = 1) {
  const offset = (number - 1) * size;
  await expect(page.locator(".registry-panel tbody tr code")).toHaveText(rows.slice(offset, offset + size).map((t) => t.reference));
  await expect(page.locator(".registry-panel .table-footer > span")).toHaveText(rows.length ? `${offset + 1}\u2013${Math.min(offset + size, rows.length)} of ${rows.length}` : "0 records");
}
async function clear(page) { const button = page.getByRole("button", { name: "Clear filters", exact: true }); if (await button.count()) await button.click(); }

try {
  const staff = await session("staff");
  const { page, data } = staff;
  expect(data.tourists.every((t) => t.issued_by === data.user.id), "Staff only receives their issued records").toBe(true);
  expect(data.tourists.every((t) => t.lat === null && t.lng === null), "Staff positions remain private").toBe(true);
  for (const width of [1440, 1024, 390]) for (const route of ["", "register", "tourists", "notifications"]) await check("staff " + (route || "overview") + " at " + width, async () => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await visit(page, route);
    await expect(page.locator(".staff-portal.operations-portal")).toHaveCount(1);
    await layout(page, route + width);
    if (!route) {
      await expect(page.getByRole("heading", { name: "Registration overview", exact: true })).toBeVisible();
      const todayCount = await page.evaluate((tourists) => tourists.filter((t) => new Date(t.created_at).toDateString() === new Date().toDateString()).length, data.tourists);
      await expect(page.locator(".staff-stats .command-stat-value strong")).toHaveText([String(data.tourists.length), String(data.tourists.filter((t) => t.id_status === "ACTIVE").length), String(data.tourists.filter((t) => ["PENDING", "FAILED"].includes(t.id_status)).length), String(todayCount)]);
      await registry(page, data.tourists, 5);
    }
    if (route === "tourists") await registry(page, data.tourists);
    if (width === 390) {
      const sidebar = page.getByRole("complementary", { name: "Workspace navigation" });
      await expect(sidebar).toBeHidden();
      await page.getByRole("button", { name: "Open navigation", exact: true }).click();
      await expect(sidebar).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sidebar).toBeHidden();
      if (!route || route === "tourists") for (const caption of ["Identity status", "Registration date"]) {
        const bounds = await page.getByLabel(caption, { exact: true }).boundingBox();
        expect(bounds.width, caption + " is readable").toBeGreaterThanOrEqual(115);
      }
    }
    await shot(page, (route || "overview") + "-" + width);
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await check("staff overview links apply registry filters", async () => {
    for (const [caption, field, value] of [["Active identities", "Identity status", "ACTIVE"], ["Needs attention", "Identity status", "ATTENTION"], ["Registered today", "Registration date", "TODAY"]]) {
      await visit(page);
      await page.locator(".staff-stats a").filter({ hasText: caption }).click();
      await expect(page.getByLabel(field, { exact: true })).toHaveValue(value);
      let rows = data.tourists;
      if (value === "ACTIVE") rows = rows.filter((t) => t.id_status === "ACTIVE");
      if (value === "ATTENTION") rows = rows.filter((t) => ["PENDING", "FAILED"].includes(t.id_status));
      if (value === "TODAY") { const ids = await page.evaluate((tourists) => tourists.filter((t) => new Date(t.created_at).toDateString() === new Date().toDateString()).map((t) => t.id), rows); rows = rows.filter((t) => ids.includes(t.id)); }
      await registry(page, rows);
      await clear(page);
      await registry(page, data.tourists);
    }
  });
  await check("embedded registry pagination, search and status/date filters", async () => {
    await visit(page);
    if (data.tourists.length > 5) { await page.locator(".registry-panel").getByRole("button", { name: "Next page", exact: true }).click(); await registry(page, data.tourists, 5, 2); }
    const target = data.tourists[data.tourists.length - 1];
    await page.getByRole("textbox", { name: "Search tourist registry", exact: true }).fill(target.reference.toLowerCase());
    await registry(page, [target], 5);
    await clear(page);
    for (const status of ["ACTIVE", "EXPIRED", "REVOKED", "PENDING", "FAILED", "ATTENTION"]) {
      await page.getByLabel("Identity status", { exact: true }).selectOption(status);
      await registry(page, data.tourists.filter((t) => status === "ATTENTION" ? ["PENDING", "FAILED"].includes(t.id_status) : t.id_status === status), 5);
    }
    await clear(page);
    for (const period of ["TODAY", "WEEK"]) {
      await page.getByLabel("Registration date", { exact: true }).selectOption(period);
      const ids = await page.evaluate(({ tourists, period }) => { const now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (period === "WEEK" ? 6 : 0)), end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); return tourists.filter((t) => new Date(t.created_at) >= start && new Date(t.created_at) < end).map((t) => t.id); }, { tourists: data.tourists, period });
      await registry(page, data.tourists.filter((t) => ids.includes(t.id)), 5);
    }
    await clear(page);
    await page.getByRole("textbox", { name: "Search tourist registry", exact: true }).fill("no-ui-test-tourist-matches");
    await registry(page, [], 5);
    await clear(page);
  });
  await check("QR deep link, inaccessible manual reference and staff profile", async () => {
    await visit(page);
    await page.getByRole("link", { name: "Open QR scanner", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page).not.toHaveURL(/scan=1/);
    await page.getByRole("textbox", { name: "Tourist reference", exact: true }).fill("TR-2026-99999");
    await page.getByRole("button", { name: "Find tourist", exact: true }).click();
    await expect(page.getByText("No accessible tourist record matches this reference.", { exact: false })).toBeVisible();
    await page.getByRole("textbox", { name: "Tourist reference", exact: true }).fill(data.tourists[0].reference);
    await page.getByRole("button", { name: "Find tourist", exact: true }).click();
    const record = page.getByRole("dialog", { name: "Tourist record", exact: true });
    await expect(record).toBeVisible();
    await expect(record.getByRole("heading", { name: "Travel record", exact: true })).toBeVisible();
    await expect(record.getByRole("button", { name: "Revoke ID", exact: true })).toHaveCount(0);
    await expect(record.getByText("Recorded route", { exact: true })).toHaveCount(0);
    await record.getByRole("button", { name: "Verify identity", exact: true }).click();
    await expect(record.getByText("UI TEST FIXTURE", { exact: false })).toBeVisible();
    await close(page);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
  await check("staff advisory and notification links", async () => {
    await visit(page);
    await page.locator(".staff-advisory").getByRole("button", { name: "View all", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Regional advisories", exact: true })).toBeVisible();
    await expect(page.locator(".command-advisory-list article")).toHaveCount(data.broadcasts.length);
    await close(page);
    await page.locator(".staff-notification-link").click();
    await expect(page).toHaveURL(/\/app\/notifications$/);
  });
  await check("registration required fields, preview and password visibility", async () => {
    await visit(page, "register");
    await page.getByRole("button", { name: "Register & issue digital ID", exact: true }).click();
    expect(registrationPayloads).toHaveLength(0);
    expect(await page.locator("input[name=name]").evaluate((el) => el.validity.valueMissing)).toBe(true);
    await page.getByLabel("Full name", { exact: true }).fill("UI Preview Visitor");
    await expect(page.locator(".registration-preview-person")).toContainText("UI Preview Visitor");
    await page.getByLabel("Primary destination region", { exact: true }).selectOption("Delhi");
    await expect(page.locator(".registration-preview-person")).toContainText("Delhi");
    await page.getByLabel("Temporary password", { exact: true }).fill("Fixture@123");
    await page.getByRole("button", { name: "Show temporary password", exact: true }).click();
    await expect(page.getByLabel("Temporary password", { exact: true })).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide temporary password", exact: true }).click();
    await expect(page.getByLabel("Temporary password", { exact: true })).toHaveAttribute("type", "password");
  });
  await check("registration photograph type/size/corruption validation and removal", async () => {
    const file = page.locator(".registration-photo input[type=file]");
    for (const fixture of [{ name: "bad.txt", mimeType: "text/plain", buffer: Buffer.from("not-an-image") }, { name: "large.png", mimeType: "image/png", buffer: Buffer.alloc(500001) }]) {
      await file.setInputFiles(fixture);
      await expect(page.getByRole("alert")).toContainText("no larger than 500 KB");
      await page.getByRole("button", { name: "Clear selection", exact: true }).click();
    }
    await file.setInputFiles({ name: "corrupt.png", mimeType: "image/png", buffer: Buffer.from("not-a-real-image") });
    await expect(page.getByRole("alert")).toContainText("could not be read");
    await page.getByRole("button", { name: "Clear selection", exact: true }).click();
    await file.setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: photo });
    await expect(page.locator(".registration-photo-avatar img")).toBeVisible();
    await expect(page.locator(".registration-preview-person img")).toBeVisible();
    await page.getByRole("button", { name: "Remove photograph", exact: true }).click();
    await expect(page.locator(".registration-photo-avatar img")).toHaveCount(0);
  });
  await check("registration date bounds, short password and missing consent prevent submission", async () => {
    const fields = { name: "UI Fixture Visitor", phone: "+91 9000011111", nationality: "India", document: "DEMO-UI-ONLY-1234", email: "ui-fixture@example.test", password: "short", destinations: "Museum and central district", contact_name: "UI Fixture Contact", contact_relation: "Friend", contact_phone: "+91 9000022222", contact_email: "contact@example.test" };
    for (const [name, value] of Object.entries(fields)) await page.locator(`[name="${name}"]`).fill(value);
    await page.getByLabel("Trip start date", { exact: true }).fill("2026-12-20");
    await expect(page.getByLabel("Trip end date", { exact: true })).toHaveValue("2026-12-20");
    await page.getByLabel("Trip end date", { exact: true }).fill("2026-12-19");
    expect(await page.locator("input[name=trip_end]").evaluate((el) => el.validity.rangeUnderflow)).toBe(true);
    await page.getByRole("button", { name: "Register & issue digital ID", exact: true }).click();
    expect(registrationPayloads).toHaveLength(0);
    await page.getByLabel("Trip end date", { exact: true }).fill("2026-12-22");
    expect(await page.locator("input[name=password]").evaluate((el) => el.validity.tooShort)).toBe(true);
    await page.getByLabel("Temporary password", { exact: true }).fill("Fixture@123");
    await page.getByRole("button", { name: "Register & issue digital ID", exact: true }).click();
    expect(registrationPayloads).toHaveLength(0);
    expect(await page.locator(".registration-consent input").evaluate((el) => el.validity.valueMissing)).toBe(true);
  });
  await check("registration mocked server error then success payload without DB mutation", async () => {
    await page.locator(".registration-consent input").check();
    registrationResponse = "ERROR";
    await page.getByRole("button", { name: "Register & issue digital ID", exact: true }).click();
    await expect(page.getByText("UI fixture: this email is already registered.", { exact: true })).toBeVisible();
    expect(registrationPayloads).toHaveLength(1);
    await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("UI Fixture Visitor");
    registrationResponse = "SUCCESS";
    await page.getByRole("button", { name: "Register & issue digital ID", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/tourists$/);
    expect(registrationPayloads).toHaveLength(2);
    expect(registrationPayloads[1]).toEqual({ name: "UI Fixture Visitor", phone: "+91 9000011111", nationality: "India", document: "DEMO-UI-ONLY-1234", email: "ui-fixture@example.test", password: "Fixture@123", trip_start: "2026-12-20", trip_end: "2026-12-22", region: "Delhi", destinations: "Museum and central district", contact_name: "UI Fixture Contact", contact_relation: "Friend", contact_phone: "+91 9000022222", contact_email: "contact@example.test", photo: null });
    registrationResponse = "BLOCK";
    const after = await staff.context.request.get("/api/bootstrap");
    expect((await after.json()).tourists.map((t) => t.id)).toEqual(data.tourists.map((t) => t.id));
  });
  for (const [role, routes] of Object.entries({ admin: ["register", "tourists", "users"], police: ["", "alerts"], tourist: ["", "settings", "register"] })) await check(role + " shared UI regression", async () => {
    const state = await session(role);
    for (const width of [1440, 390]) {
      await state.page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      for (const route of routes) { await visit(state.page, route); await layout(state.page, role + route + width); await expect(state.page.locator(".staff-dashboard")).toHaveCount(0); }
    }
  });
  expect(errors, "Browser errors: " + errors.join("\n")).toEqual([]);
  expect(unexpectedWrites, "Unexpected writes: " + unexpectedWrites.join("\n")).toEqual([]);
  if (failures.length) throw new Error(failures.length + " checks failed:\n" + failures.join("\n"));
  console.log(JSON.stringify({ result: "passed", checks: results.length, roles: sessions.size, browserErrors: errors.length, unexpectedApiWrites: unexpectedWrites.length, interceptedFixtureWrites: mockedWrites.length, registrationRecordsCreated: 0, mockedTileRequests: tileRequests, screenshots: "docs/screenshots/staff-*-mocktiles.png" }, null, 2));
} finally { clearTimeout(deadline); await browser.close(); }
