import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
const base = process.env.UI_URL || "http://localhost:5173";
const executable =
  process.env.BROWSER_PATH ||
  (fs.existsSync("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
    ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
    : undefined);
const browser = await chromium.launch({
  headless: true,
  executablePath: executable,
});
fs.mkdirSync("docs/screenshots", { recursive: true });
const errors = [];
let checked = 0;
async function context(role, mobile = false) {
  const c = await browser.newContext({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1440, height: 1000 },
    baseURL: base,
    permissions: [],
    reducedMotion: "reduce",
  });
  const r = await c.request.post("/api/auth/login", {
    data: { email: role + "@demo.in", password: "Capstone@123" },
  });
  expect(r.status()).toBe(200);
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(role + ": " + e.message));
  return { c, p };
}
async function visit(p, route) {
  await p.goto("/app" + (route ? "/" + route : ""));
  await p.locator(".page-heading h1").waitFor({ timeout: 20000 });
  await expect(p.getByText("This page could not be displayed")).toHaveCount(0);
  await p.waitForTimeout(300);
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  expect(overflow, `horizontal page overflow: ${route}`).toBe(false);
  checked++;
}
try {
  const tourist = await context("tourist");
  for (const route of [
    "",
    "id",
    "itinerary",
    "map",
    "settings",
    "notifications",
    "alerts",
  ])
    await visit(tourist.p, route);
  await visit(tourist.p, "id");
  await tourist.p.getByRole("button", { name: "Verify on blockchain" }).click();
  await expect(
    tourist.p.getByText("Blockchain verification result"),
  ).toBeVisible();
  await expect(tourist.p.getByText("Verified & valid")).toBeVisible();
  await visit(tourist.p, "");
  await tourist.p.screenshot({
    path: "docs/screenshots/tourist-desktop.png",
    fullPage: true,
  });
  await tourist.p
    .getByRole("button", { name: "Emergency SOS", exact: true })
    .click();
  await tourist.p.getByRole("button", { name: "Start SOS countdown" }).click();
  await tourist.p.getByRole("button", { name: "Cancel / close" }).click();
  await expect(tourist.p.getByRole("dialog")).toHaveCount(0);
  const police = await context("police");
  for (const route of [
    "",
    "map",
    "alerts",
    "tourists",
    "cases",
    "assigned",
    "notifications",
  ])
    await visit(police.p, route);
  await visit(police.p, "");
  await police.p.screenshot({
    path: "docs/screenshots/police-desktop.png",
    fullPage: true,
  });
  const admin = await context("admin");
  for (const route of [
    "",
    "analytics",
    "zones",
    "broadcasts",
    "users",
    "reports",
  ])
    await visit(admin.p, route);
  await visit(admin.p, "zones");
  await admin.p.getByRole("button", { name: "Create a zone" }).click();
  await expect(admin.p.getByRole("dialog")).toBeVisible();
  await expect(admin.p.locator(".leaflet-draw-draw-polygon")).toBeVisible();
  await admin.p.getByRole("button", { name: "Close dialog" }).click();
  const staff = await context("staff");
  for (const route of ["", "register", "tourists"]) await visit(staff.p, route);
  const superAdmin = await context("super");
  await visit(superAdmin.p, "users");
  await superAdmin.p
    .getByRole("button", { name: "Add department user" })
    .click();
  await expect(superAdmin.p.getByRole("dialog")).toBeVisible();
  await superAdmin.p.getByRole("button", { name: "Close dialog" }).click();
  const mobile = await context("tourist", true);
  for (const route of [
    "",
    "id",
    "itinerary",
    "map",
    "settings",
    "notifications",
  ])
    await visit(mobile.p, route);
  await visit(mobile.p, "");
  await mobile.p.screenshot({
    path: "docs/screenshots/tourist-mobile.png",
    fullPage: true,
  });
  await expect(mobile.p.locator(".bottom-nav")).toBeVisible();
  const mobilePolice = await context("police", true);
  for (const route of ["", "alerts", "cases", "tourists", "map"])
    await visit(mobilePolice.p, route);
  await visit(mobilePolice.p, "");
  await mobilePolice.p.screenshot({
    path: "docs/screenshots/police-mobile.png",
    fullPage: true,
  });
  expect(errors, errors.join("\n")).toEqual([]);
  console.log(
    `Browser checks passed: ${checked} page visits, desktop/mobile layouts, ID verification, SOS cancellation, map drawing controls, admin dialogs. Screenshots: docs/screenshots`,
  );
} finally {
  await browser.close();
}
