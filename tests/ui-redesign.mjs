import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
import jsQR from "jsqr";

const base = process.env.UI_URL || "http://localhost:5173";
const output = "docs/screenshots";
const dashboardOnly = process.argv.includes("--dashboard-only");
const chosenWidth = process.argv.find((arg) => arg.startsWith("--width="));
const widths = chosenWidth ? [Number(chosenWidth.split("=")[1])] : [1440, 1024, 390];
const executablePath = process.env.BROWSER_PATH ||
  (fs.existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
    ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" : undefined);
const mockTile = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e5edf0"/><path d="M0 64H256M0 192H256M64 0V256M192 0V256" stroke="#fff" stroke-width="12"/><path d="M0 64H256M0 192H256M64 0V256M192 0V256" stroke="#cbd7de" stroke-width="1"/><text x="128" y="133" text-anchor="middle" fill="#667e8f" font-family="sans-serif" font-size="11">MOCK MAP TILE / UI TEST</text></svg>';
const browser = await chromium.launch({ headless: true, executablePath });
const errors = [];
const failures = [];
const mutations = [];
const contexts = new Map();
let visits = 0;
let functionalChecks = 0;
let tileRequests = 0;
fs.mkdirSync(output, { recursive: true });
const deadline = setTimeout(() => {
  console.error("UI smoke exceeded its four-minute limit.");
  browser.close().finally(() => process.exit(1));
}, 240000);
deadline.unref();

async function session(role) {
  if (contexts.has(role)) return contexts.get(role);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 }, baseURL: base,
    permissions: [], reducedMotion: "reduce", acceptDownloads: true,
  });
  context.setDefaultTimeout(10000);
  context.setDefaultNavigationTimeout(20000);
  await context.route("https://tile.openstreetmap.org/**", async (route) => {
    tileRequests++;
    await route.fulfill({ status: 200, contentType: "image/svg+xml", body: mockTile });
  });
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) {
      mutations.push(request.method() + " " + new URL(request.url()).pathname);
      await route.abort("blockedbyclient");
      return;
    }
    await route.continue();
  });
  const login = await context.request.post("/api/auth/login", {
    data: { email: role + "@demo.in", password: "Capstone@123" }, timeout: 20000,
  });
  expect(login.status(), role + " login").toBe(200);
  const bootstrap = await context.request.get("/api/bootstrap", { timeout: 20000 });
  expect(bootstrap.status(), role + " bootstrap").toBe(200);
  const data = await bootstrap.json();
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(role + ": " + error.message));
  const result = { context, page, data };
  contexts.set(role, result);
  return result;
}

async function layout(page, description) {
  await page.locator(".page-heading h1").waitFor({ state: "visible", timeout: 20000 });
  await expect(page.getByText("This page could not be displayed")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120);
  const overflow = await page.evaluate(() => {
    const width = innerWidth;
    return {
      viewport: width,
      document: document.documentElement.scrollWidth,
      offenders: [...document.querySelectorAll("body *")].map((node) => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return { tag: node.tagName, class: String(node.className).slice(0, 100),
          text: (node.textContent || "").trim().slice(0, 70),
          left: Math.round(box.left), right: Math.round(box.right),
          width: Math.round(box.width), visible: style.visibility !== "hidden" && style.display !== "none",
          scrollWidth: node.scrollWidth, clientWidth: node.clientWidth, overflowX: style.overflowX,
          fontSize: style.fontSize, whiteSpace: style.whiteSpace };
      }).filter((item) => item.visible && item.width && (item.right > width + 2 || item.scrollWidth > item.clientWidth + 2)).slice(0, 25),
    };
  });
  expect(overflow.document <= overflow.viewport + 2,
    description + " horizontal overflow " + JSON.stringify(overflow)).toBe(true);
}

async function visit(page, route, description, counted = true) {
  await page.goto("/app" + (route ? "/" + route : ""), { waitUntil: "domcontentloaded" });
  try { await layout(page, description); }
  catch (error) { await screenshot(page, "failure-" + description.replace(/[^a-z0-9]+/gi, "-")); throw error; }
  if (counted) visits++;
}

async function check(name, action) {
  try {
    await action();
    console.log("PASS " + name);
  } catch (error) {
    failures.push(name + ": " + error.message);
    console.error("FAIL " + name + ": " + error.message);
  }
}

async function screenshot(page, name) {
  await page.screenshot({ path: output + "/redesign-" + name + "-mocktiles.png", fullPage: true, animations: "disabled" });
}

async function touristDashboard(width) {
  const { page, data } = await session("tourist");
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
  await visit(page, "", "tourist overview " + width);
  const sidebar = page.getByRole("complementary", { name: "Workspace navigation" });
  if (width > 900) await expect(sidebar).toBeVisible();
  else {
    await expect(sidebar).toBeHidden();
    await expect(page.locator(".bottom-nav")).toBeVisible();
    await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    await expect(sidebar).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sidebar).toBeHidden();
  }
  await expect(page.locator(".travel-id code")).toHaveText(data.my.reference);
  const qrPixels = await page.locator(".travel-qr svg").evaluate(async (svg) => {
    const source = new XMLSerializer().serializeToString(svg);
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = "data:image/svg+xml;base64," + btoa(source);
    });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 384;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, 384, 384);
    return Array.from(context.getImageData(0, 0, 384, 384).data);
  });
  expect(jsQR(Uint8ClampedArray.from(qrPixels), 384, 384)?.data, "QR payload").toBe(data.my.reference);
  await expect(page.locator(".dashboard-map .leaflet-container")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local weather", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Emergency SOS", exact: true })).toHaveCount(1);
  for (const contact of data.contacts.slice(0, 3)) {
    await expect(page.getByRole("link", { name: "Call " + contact.name, exact: true }))
      .toHaveAttribute("href", "tel:" + contact.phone.replace(/[^\d+]/g, ""));
  }
  await screenshot(page, "tourist-" + width);
  functionalChecks += 5;

  await page.getByRole("button", { name: "Send SOS", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Emergency assistance", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start SOS countdown", exact: true }).click();
  await page.getByRole("button", { name: "Cancel / close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  functionalChecks++;

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download travel notes", exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("travel-notes-" + data.my.reference + ".txt");
  const downloadPath = await download.path();
  const content = fs.readFileSync(downloadPath, "utf8");
  expect(content).toContain("Tourist reference: " + data.my.reference);
  expect(content).toContain("Visitor: " + data.my.name);
  for (const contact of data.contacts) expect(content).toContain(contact.phone);
  for (const stop of data.itinerary) expect(content).toContain(stop.place);
  expect(content).toContain("Live maps, identity verification, weather and SOS need an active connection.");
  functionalChecks++;

  const search = page.getByRole("combobox", { name: "Search workspace pages" });
  await search.fill("map");
  await expect(page.getByRole("option", { name: "Safety map", exact: true })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/app\/map$/);
  await expect(page.getByRole("heading", { name: "Live safety map", exact: true })).toBeVisible();
  await layout(page, "search map " + width);
  functionalChecks++;

  if (width <= 900) await page.getByRole("button", { name: "Open navigation", exact: true }).click();
  await page.getByRole("navigation", { name: "Main navigation", exact: true })
    .getByRole("link", { name: "Emergency contacts", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/settings#emergency-contacts$/);
  const contactsHeading = page.getByRole("heading", { name: "Emergency contacts", exact: true });
  await expect(contactsHeading).toBeInViewport();
  await expect(page.locator(".sidebar a.active")).toHaveCount(1);
  await expect(page.locator(".sidebar a.active")).toHaveText("Emergency contacts");
  await layout(page, "contacts anchor " + width);
  functionalChecks++;
}

const pages = {
  tourist: ["", "id", "itinerary", "map", "settings", "notifications", "alerts"],
  police: ["", "map", "alerts", "tourists", "cases", "assigned", "notifications"],
  admin: ["", "analytics", "zones", "broadcasts", "users", "reports", "notifications"],
  staff: ["", "register", "tourists"],
  super: ["users"],
};
const mobilePages = {
  tourist: ["", "id", "itinerary", "map", "settings", "notifications"],
  police: ["", "alerts", "cases", "tourists", "map"],
  admin: ["", "zones"],
  staff: [""],
  super: ["users"],
};

try {
  for (const width of widths)
    await check("tourist overview and interactions at " + width, () => touristDashboard(width));
  if (!contexts.has("tourist") || errors.some((error) => /SyntaxError|Failed to fetch dynamically imported module/.test(error)))
    throw new Error("Dashboard compilation or login failed; stop repeated page checks.");

  if (!dashboardOnly) for (const [role, routes] of Object.entries(pages)) {
    const { page } = await session(role);
    await page.setViewportSize({ width: 1440, height: 1000 });
    for (const route of routes) {
      if (role === "tourist" && route === "") continue;
      await check(role + " desktop /app/" + route, () => visit(page, route, role + " desktop " + route));
    }
    if (role !== "tourist") {
      await visit(page, role === "super" ? "users" : "", role + " screenshot", false);
      await screenshot(page, role + "-1440");
    }
  }
  if (!dashboardOnly) for (const [role, routes] of Object.entries(mobilePages)) {
    const { page } = await session(role);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of routes) {
      if (role === "tourist" && route === "") continue;
      await check(role + " mobile /app/" + route, () => visit(page, route, role + " mobile " + route));
    }
    if (role !== "tourist") {
      await visit(page, role === "super" ? "users" : "", role + " screenshot mobile", false);
      await screenshot(page, role + "-390");
    }
  }
  expect(errors, "Browser runtime errors: " + errors.join("\n")).toEqual([]);
  expect(mutations, "Unexpected API mutations: " + mutations.join("\n")).toEqual([]);
  if (failures.length) throw new Error(failures.length + " checks failed:\n" + failures.join("\n"));
  console.log(JSON.stringify({
    result: "passed", pageVisits: visits, functionalChecks, roles: contexts.size,
    widths, mockedTileRequests: tileRequests,
    browserErrors: errors.length, unexpectedApiMutations: mutations.length,
    screenshots: output + "/redesign-*-mocktiles.png",
    mapNotice: "Mock map tiles are labeled UI TEST. Live map behavior is tested separately.",
  }, null, 2));
} finally {
  clearTimeout(deadline);
  await browser.close();
}

