import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";

// Only camera hardware/permission is simulated. Images and video frames pass
// through the application's real QR decoder, registry lookup and API.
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
const errors = [];
const cases = [];
const contexts = [];
let fixture;
let fixtureUrl;
let reference;
let wrongQr;
let unknownQr;
let blankImage;

async function createContext(mobile = false) {
  const context = await browser.newContext({
    baseURL: base,
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    permissions: [],
  });
  contexts.push(context);
  await context.addInitScript(() => {
    const state = (window.__qrMedia = {
      mode: "blank",
      errorName: "NotAllowedError",
      fixture: "",
      calls: [],
      streams: [],
      pending: [],
      enumerateFailure: false,
    });
    const getUserMedia = async (constraints) => {
      const mode = state.mode;
      state.calls.push(constraints);
      if (mode === "error")
        throw new DOMException("Simulated camera failure", state.errorName);
      if (mode === "pending")
        await new Promise((resolve) => state.pending.push(resolve));
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext("2d");
      const picture = new Image();
      if (state.fixture) picture.src = state.fixture;
      const draw = () => {
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (mode === "qr" && picture.complete && picture.naturalWidth) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(picture, 150, 70, 340, 340);
        }
      };
      draw();
      const timer = setInterval(draw, 50);
      const stream = canvas.captureStream(15);
      const track = stream.getVideoTracks()[0];
      const oldSettings = track.getSettings.bind(track);
      const rawDevice = constraints.video?.deviceId;
      const deviceId =
        typeof rawDevice === "string"
          ? rawDevice
          : rawDevice?.exact || "camera-back";
      track.getSettings = () => ({ ...oldSettings(), deviceId });
      const oldStop = track.stop.bind(track);
      track.stop = () => {
        clearInterval(timer);
        oldStop();
      };
      state.streams.push({ stream, canvas, track, deviceId });
      return stream;
    };
    const enumerateDevices = async () => {
      if (state.enumerateFailure)
        throw new DOMException("Device list unavailable", "NotReadableError");
      return [
        {
          deviceId: "camera-back",
          kind: "videoinput",
          groupId: "back",
          label: "Back camera",
        },
        {
          deviceId: "camera-front",
          kind: "videoinput",
          groupId: "front",
          label: "Front camera",
        },
      ];
    };
    const media = navigator.mediaDevices || {};
    Object.defineProperty(media, "getUserMedia", {
      configurable: true,
      value: getUserMedia,
    });
    Object.defineProperty(media, "enumerateDevices", {
      configurable: true,
      value: enumerateDevices,
    });
    if (!navigator.mediaDevices)
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: media,
      });
  });
  await expect
    .poll(
      async () => {
        try {
          return (await context.request.get("/api/health")).status();
        } catch {
          return 0;
        }
      },
      { timeout: 20000, message: "Local API should be ready" },
    )
    .toBe(200);
  const auth = await context.request.post("/api/auth/login", {
    data: { email: "police@demo.in", password: "Capstone@123" },
  });
  expect(auth.status(), await auth.text()).toBe(200);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/app/tourists");
  await page
    .getByRole("button", { name: "Scan QR code", exact: true })
    .waitFor({ timeout: 20000 });
  return page;
}
function scanner(page) {
  return page
    .getByRole("dialog")
    .filter({
      has: page.getByRole("heading", {
        name: "Scan a tourist ID",
        exact: true,
      }),
    });
}
function record(page) {
  return page
    .getByRole("dialog")
    .filter({
      has: page.getByRole("heading", { name: "Tourist record", exact: true }),
    });
}
async function openScanner(page) {
  await page.getByRole("button", { name: "Scan QR code", exact: true }).click();
  await expect(scanner(page)).toBeVisible();
}
async function closeScanner(page) {
  await scanner(page)
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(scanner(page)).toHaveCount(0);
}
async function closeRecord(page) {
  await record(page)
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(record(page)).toHaveCount(0);
}
async function mediaMode(page, mode, extra = {}) {
  await page.evaluate(
    ({ mode, extra, fixtureUrl }) => {
      Object.assign(window.__qrMedia, { mode, fixture: fixtureUrl }, extra);
    },
    { mode, extra, fixtureUrl },
  );
}
async function activeTracks(page) {
  return page.evaluate(
    () =>
      window.__qrMedia.streams
        .flatMap((entry) => entry.stream.getTracks())
        .filter((track) => track.readyState === "live").length,
  );
}
async function expectStopped(page) {
  await expect.poll(() => activeTracks(page), { timeout: 5000 }).toBe(0);
}
async function useCamera(page) {
  await scanner(page)
    .getByRole("button", { name: /^Use camera/ })
    .click();
}
async function upload(
  page,
  buffer,
  name = "tourist-qr.png",
  mimeType = "image/png",
) {
  await scanner(page)
    .getByRole("button", { name: /^Upload image/ })
    .click();
  await scanner(page)
    .getByLabel("QR image file", { exact: true })
    .setInputFiles({ name, mimeType, buffer });
}
async function expectScannerError(page) {
  await expect(scanner(page).locator(".notice")).toBeVisible();
  await expect(record(page)).toHaveCount(0);
  await expect(scanner(page)).toBeVisible();
}
async function expectRecord(page) {
  await expect(record(page)).toBeVisible({ timeout: 10000 });
  await expect(record(page).locator(".identity-person code")).toHaveText(
    reference,
  );
  await expect(scanner(page)).toHaveCount(0);
}
async function check(name, task) {
  await task();
  cases.push(name);
  console.log(`PASS ${cases.length}: ${name}`);
}
async function imageFromUrl(page, url, padding = 32) {
  const data = await page.evaluate(
    async ({ url, padding }) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth + padding * 2;
      canvas.height = image.naturalHeight + padding * 2;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, padding, padding);
      return canvas.toDataURL("image/png");
    },
    { url, padding },
  );
  return Buffer.from(data.split(",")[1], "base64");
}
async function createQr(page, payload) {
  const svg = renderToStaticMarkup(
    React.createElement(QRCodeSVG, {
      value: payload,
      size: 300,
      level: "M",
      xmlns: "http://www.w3.org/2000/svg",
    }),
  );
  return imageFromUrl(
    page,
    "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"),
  );
}

try {
  fs.mkdirSync("docs/screenshots", { recursive: true });
  const page = await createContext();
  await page
    .getByRole("button", { name: "View profile", exact: true })
    .first()
    .click();
  await expect(record(page).locator(".qr-code svg")).toBeVisible();
  reference = (
    await record(page).locator(".identity-person code").textContent()
  ).trim();
  const croppedQr = await record(page).locator(".qr-code svg").screenshot();
  fixture = await imageFromUrl(
    page,
    "data:image/png;base64," + croppedQr.toString("base64"),
  );
  fixtureUrl = "data:image/png;base64," + fixture.toString("base64");
  wrongQr = await createQr(page, "https://example.com/unrelated-qr");
  unknownQr = await createQr(page, "TR-2099-99999");
  const blank = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 200;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 200, 200);
    return canvas.toDataURL("image/png");
  });
  blankImage = Buffer.from(blank.split(",")[1], "base64");
  await closeRecord(page);

  await check(
    "choose-image button opens file picker and genuine QR image opens matching record",
    async () => {
      await openScanner(page);
      await scanner(page)
        .getByRole("button", { name: /^Upload image/ })
        .click();
      const chooserPromise = page.waitForEvent("filechooser");
      await scanner(page)
        .getByRole("button", { name: "Choose QR image", exact: true })
        .click();
      const chooser = await chooserPromise;
      await chooser.setFiles({
        name: "tourist-qr.png",
        mimeType: "image/png",
        buffer: fixture,
      });
      await expectRecord(page);
      await record(page)
        .getByRole("button", { name: "Verify identity", exact: true })
        .click();
      await expect(record(page).getByText(/Blockchain record/)).toBeVisible({
        timeout: 15000,
      });
      await closeRecord(page);
    },
  );

  await check(
    "blank image gives feedback and same image can be selected again",
    async () => {
      await openScanner(page);
      await upload(page, blankImage, "blank.png");
      await expectScannerError(page);
      await scanner(page)
        .getByLabel("QR image file", { exact: true })
        .setInputFiles({
          name: "blank.png",
          mimeType: "image/png",
          buffer: blankImage,
        });
      await expectScannerError(page);
      await upload(page, fixture);
      await expectRecord(page);
      await closeRecord(page);
    },
  );

  await check(
    "corrupt and unsupported image input are handled without closing scanner",
    async () => {
      await openScanner(page);
      await upload(page, Buffer.from("not a real image"), "broken.png");
      await expectScannerError(page);
      await upload(
        page,
        Buffer.from("plain text"),
        "document.txt",
        "text/plain",
      );
      await expectScannerError(page);
      await closeScanner(page);
    },
  );

  await check(
    "unrelated QR and unknown tourist reference produce feedback",
    async () => {
      await openScanner(page);
      await upload(page, wrongQr);
      await expectScannerError(page);
      await upload(page, unknownQr);
      await expectScannerError(page);
      await closeScanner(page);
    },
  );

  await check(
    "manual lookup validates invalid/unknown references and opens valid record",
    async () => {
      await openScanner(page);
      await scanner(page)
        .getByLabel(/^Tourist reference/)
        .fill("not-an-id");
      await scanner(page)
        .getByRole("button", { name: "Find tourist", exact: true })
        .click();
      await expectScannerError(page);
      await scanner(page)
        .getByLabel(/^Tourist reference/)
        .fill("TR-2099-99999");
      await scanner(page)
        .getByRole("button", { name: "Find tourist", exact: true })
        .click();
      await expectScannerError(page);
      await scanner(page)
        .getByLabel(/^Tourist reference/)
        .fill(reference);
      await scanner(page)
        .getByRole("button", { name: "Find tourist", exact: true })
        .click();
      await expectRecord(page);
      await closeRecord(page);
    },
  );

  await check(
    "camera starts with rear preference, shows preview and stops/restarts",
    async () => {
      await mediaMode(page, "blank");
      await openScanner(page);
      await useCamera(page);
      await expect(
        scanner(page).getByRole("button", { name: "Stop camera", exact: true }),
      ).toBeVisible();
      await expect.poll(() => activeTracks(page)).toBe(1);
      await expect
        .poll(() =>
          scanner(page)
            .locator("video")
            .evaluate((video) => video.readyState >= 2 && video.videoWidth > 0),
        )
        .toBe(true);
      await page.screenshot({
        path: "docs/screenshots/qr-scanner-desktop.png",
        fullPage: true,
      });
      const call = await page.evaluate(() => window.__qrMedia.calls.at(-1));
      expect(call.audio).toBe(false);
      expect(call.video.facingMode).toEqual({ ideal: "environment" });
      await scanner(page)
        .getByRole("button", { name: "Stop camera", exact: true })
        .click();
      await expectStopped(page);
      await scanner(page)
        .getByRole("button", { name: "Start camera", exact: true })
        .click();
      await expect.poll(() => activeTracks(page)).toBe(1);
      await closeScanner(page);
      await expectStopped(page);
    },
  );

  await check(
    "choosing another camera releases old track and uses selected device",
    async () => {
      await mediaMode(page, "blank");
      await openScanner(page);
      await useCamera(page);
      await expect(
        scanner(page).getByRole("combobox", {
          name: "Camera device",
          exact: true,
        }),
      ).toBeVisible();
      await scanner(page)
        .getByRole("combobox", { name: "Camera device", exact: true })
        .selectOption("camera-front");
      await expect
        .poll(() =>
          page.evaluate(() => window.__qrMedia.streams.at(-1)?.deviceId),
        )
        .toBe("camera-front");
      await expect.poll(() => activeTracks(page)).toBe(1);
      expect(
        await page.evaluate(() => window.__qrMedia.calls.at(-1).video.deviceId),
      ).toEqual({ exact: "camera-front" });
      await page.keyboard.press("Escape");
      await expect(scanner(page)).toHaveCount(0);
      await expectStopped(page);
    },
  );

  await check("switching to image upload shuts down live camera", async () => {
    await mediaMode(page, "blank");
    await openScanner(page);
    await useCamera(page);
    await expect.poll(() => activeTracks(page)).toBe(1);
    await upload(page, fixture);
    await expectRecord(page);
    await expectStopped(page);
    await closeRecord(page);
  });

  await check(
    "real QR decode from simulated camera video opens correct record and stops tracks",
    async () => {
      await mediaMode(page, "qr");
      await openScanner(page);
      await useCamera(page);
      await expectRecord(page);
      await expectStopped(page);
      await closeRecord(page);
    },
  );

  for (const errorName of [
    "NotAllowedError",
    "NotFoundError",
    "NotReadableError",
  ]) {
    await check(
      `camera ${errorName} is recoverable with image upload`,
      async () => {
        await mediaMode(page, "error", { errorName });
        await openScanner(page);
        await useCamera(page);
        await expectScannerError(page);
        await expectStopped(page);
        await upload(page, fixture);
        await expectRecord(page);
        await closeRecord(page);
      },
    );
  }

  await check(
    "late camera permission after close releases returned stream",
    async () => {
      await mediaMode(page, "pending");
      await openScanner(page);
      await useCamera(page);
      await expect
        .poll(() => page.evaluate(() => window.__qrMedia.pending.length))
        .toBe(1);
      await closeScanner(page);
      const previous = await page.evaluate(
        () => window.__qrMedia.streams.length,
      );
      await page.evaluate(() =>
        window.__qrMedia.pending.splice(0).forEach((resolve) => resolve()),
      );
      await expect
        .poll(() => page.evaluate(() => window.__qrMedia.streams.length))
        .toBe(previous + 1);
      await expectStopped(page);
      await expect(page.getByRole("dialog")).toHaveCount(0);
    },
  );

  await check(
    "hiding tab cancels pending camera and releases late permission stream",
    async () => {
      await mediaMode(page, "pending");
      await openScanner(page);
      await useCamera(page);
      await expect
        .poll(() => page.evaluate(() => window.__qrMedia.pending.length))
        .toBe(1);
      const previous = await page.evaluate(
        () => window.__qrMedia.streams.length,
      );
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
        window.__qrMedia.pending.splice(0).forEach((resolve) => resolve());
      });
      await expect
        .poll(() => page.evaluate(() => window.__qrMedia.streams.length))
        .toBe(previous + 1);
      await expectStopped(page);
      await page.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect(
        scanner(page).getByRole("button", {
          name: "Start camera",
          exact: true,
        }),
      ).toBeVisible();
      await closeScanner(page);
    },
  );

  await check(
    "failed tourist profile request shows retry and then loads record",
    async () => {
      await page.route(
        /\/api\/tourists\/\d+$/,
        (route) =>
          route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({
              error: "Simulated temporary profile failure",
            }),
          }),
        { times: 1 },
      );
      await openScanner(page);
      await upload(page, fixture);
      await expect(record(page)).toBeVisible();
      await expect(record(page).locator(".notice")).toBeVisible();
      await record(page)
        .getByRole("button", { name: "Retry loading", exact: true })
        .click();
      await expectRecord(page);
      await closeRecord(page);
    },
  );
  await check(
    "camera remains usable when device enumeration fails",
    async () => {
      await mediaMode(page, "blank", { enumerateFailure: true });
      await openScanner(page);
      await useCamera(page);
      await expect.poll(() => activeTracks(page)).toBe(1);
      await expect(
        scanner(page).getByRole("button", { name: "Stop camera", exact: true }),
      ).toBeVisible();
      await closeScanner(page);
      await expectStopped(page);
      await mediaMode(page, "blank", { enumerateFailure: false });
    },
  );

  await check("leaving page releases camera stream", async () => {
    await mediaMode(page, "blank");
    await openScanner(page);
    await useCamera(page);
    await expect.poll(() => activeTracks(page)).toBe(1);
    await page.evaluate(() => {
      window.history.pushState({}, "", "/app");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await expect(scanner(page)).toHaveCount(0);
    await expectStopped(page);
  });

  const mobile = await createContext(true);
  await check(
    "mobile scanner controls fit viewport and image decoding works",
    async () => {
      await openScanner(mobile);
      await expect(
        scanner(mobile).getByRole("button", { name: /^Use camera/ }),
      ).toBeVisible();
      await expect(
        scanner(mobile).getByRole("button", { name: /^Upload image/ }),
      ).toBeVisible();
      expect(
        await scanner(mobile).evaluate(
          (dialog) =>
            dialog.scrollWidth <= dialog.clientWidth + 2 &&
            dialog.getBoundingClientRect().right <= window.innerWidth + 2,
        ),
      ).toBe(true);
      await upload(mobile, fixture);
      await expectRecord(mobile);
      await closeRecord(mobile);
    },
  );

  await check(
    "mobile camera preview and camera chooser fit viewport",
    async () => {
      await mediaMode(mobile, "blank");
      await openScanner(mobile);
      await useCamera(mobile);
      await expect(
        scanner(mobile).getByRole("combobox", {
          name: "Camera device",
          exact: true,
        }),
      ).toBeVisible();
      await mobile.screenshot({
        path: "docs/screenshots/qr-scanner-mobile.png",
        fullPage: true,
      });
      expect(
        await scanner(mobile).evaluate(
          (dialog) => dialog.scrollWidth <= dialog.clientWidth + 2,
        ),
      ).toBe(true);
      await closeScanner(mobile);
      await expectStopped(mobile);
    },
  );

  expect(errors, errors.join("\n")).toEqual([]);
  console.log(
    `QR scanner regression passed: ${cases.length} scenarios, desktop/mobile, genuine image/video decoding; hardware and permission responses simulated.`,
  );
} finally {
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
