import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readTemporaryOrigin, isAllowedOrigin } from "../server/src/origins.js";

const now = 1000000;
const url = "https://capstone-test-link.trycloudflare.com";
const settings = {
  appUrl: "http://localhost:5173",
  publicUrl: url,
  port: 4100,
  development: true,
};

test("origin policy permits only configured, exact temporary and local development origins", () => {
  for (const origin of [
    undefined,
    url,
    "http://localhost:5173",
    "http://localhost:4100",
    "http://127.0.0.1:5173",
    "http://[::1]:4100",
  ])
    assert.equal(isAllowedOrigin(origin, settings), true, String(origin));
  for (const origin of [
    "null",
    "",
    [],
    "https://other.trycloudflare.com",
    url + ".evil.test",
    url + "/",
    "http://localhost:9999",
    "http://192.168.1.10:5173",
    "https://evil.test",
  ])
    assert.equal(isAllowedOrigin(origin, settings), false, String(origin));
  assert.equal(isAllowedOrigin(url, { ...settings, publicUrl: null }), false);
  assert.equal(
    isAllowedOrigin("http://127.0.0.1:5173", {
      ...settings,
      development: false,
    }),
    false,
  );
});

test("public origin requires a valid unexpired short lease and fails closed", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "capstone-origin-"));
  const file = path.join(directory, "lease.json");
  try {
    assert.equal(readTemporaryOrigin(file, now), null);
    const valid = {
      origin: url,
      expiresAt: now + 45000,
      sessionId: "test-session",
    };
    const write = (value) => fs.writeFileSync(file, JSON.stringify(value));
    write(valid);
    assert.equal(readTemporaryOrigin(file, now), url);
    for (const change of [
      { expiresAt: now },
      { expiresAt: now - 1 },
      { expiresAt: now + 120000 },
      { expiresAt: String(now + 45000) },
      { sessionId: "" },
      { origin: "http://capstone.trycloudflare.com" },
      { origin: url + "/path" },
      { origin: "https://trycloudflare.com.evil.test" },
      { origin: "https://name:secret@capstone.trycloudflare.com" },
    ]) {
      write({ ...valid, ...change });
      assert.equal(readTemporaryOrigin(file, now), null);
    }
    fs.writeFileSync(file, "broken{");
    assert.equal(readTemporaryOrigin(file, now), null);
  } finally {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(directory);
  }
});
