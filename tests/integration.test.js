import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const origin = "http://localhost:4101",
  base = origin + "/api";
let child,
  output = "",
  tourist,
  police,
  admin,
  staff,
  superAdmin,
  delhi,
  newId,
  panic,
  share;
const store = mkdtempSync(path.join(tmpdir(), "tourist-safety-test-"));
async function request(route, { method = "GET", body, cookie } = {}) {
  const r = await fetch(base + route, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  return {
    status: r.status,
    data,
    cookie: r.headers.get("set-cookie")?.split(";")[0],
  };
}
async function login(email) {
  const r = await request("/auth/login", {
    method: "POST",
    body: { email, password: "Capstone@123" },
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.cookie;
}
before(
  async () => {
    child = spawn(
      process.execPath,
      ["--import", "./tests/fixtures/weather-fetch.mjs", "server/src/index.js"],
      {
        env: {
          ...process.env,
          PORT: "4101",
          APP_URL: origin,
          DATA_DIR: store,
          DEMO_MODE: "true",
          DATABASE_URL: "",
          MONGODB_URI: "",
          OPENWEATHER_API_KEY: "",
          SMTP_HOST: "",
        },
        windowsHide: true,
      },
    );
    child.stdout.on("data", (b) => (output += b));
    child.stderr.on("data", (b) => (output += b));
    for (let i = 0; i < 120; i++) {
      try {
        const r = await request("/health");
        if (r.status === 200) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 500));
      if (i === 119) throw Error(output);
    }
    tourist = await login("tourist@demo.in");
    police = await login("police@demo.in");
    admin = await login("admin@demo.in");
    staff = await login("staff@demo.in");
    superAdmin = await login("super@demo.in");
    delhi = await login("police.delhi@demo.in");
  },
  { timeout: 90000 },
);
after(async () => {
  if (child && child.exitCode === null) {
    child.kill();
    await new Promise((resolve) => child.once("exit", resolve));
  }
  console.log("Isolated test data:", store);
});
test("authentication required; public signup cannot elevate a role", async () => {
  assert.equal((await request("/bootstrap")).status, 401);
  const r = await request("/auth/signup", {
    method: "POST",
    body: {
      name: "Evil Role",
      email: "role@example.test",
      password: "Capstone@123",
      role: "SUPER_ADMIN",
    },
  });
  assert.equal(r.status, 400);
});
test("seeded records are scoped and ISO date fields are stable", async () => {
  const t = await request("/bootstrap", { cookie: tourist });
  assert.equal(t.status, 200);
  assert.equal(t.data.tourists.length, 1);
  assert.match(t.data.my.trip_start, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!("kyc_cipher" in t.data.my));
  const d = await request("/bootstrap", { cookie: delhi });
  assert.equal(d.data.tourists.length, 0);
  assert.equal(d.data.alerts.length, 0);
});
test("seeded blockchain identity verifies; expired identity does not", async () => {
  const a = await request("/bootstrap", { cookie: admin });
  const current = a.data.tourists.find((t) => t.email === "tourist@demo.in"),
    expired = a.data.tourists.find((t) => t.id_status === "EXPIRED");
  const v = await request(`/tourists/${current.id}/verify`, {
    cookie: tourist,
    method: "POST",
  });
  assert.equal(v.data.valid, true);
  assert.equal(v.data.hashMatches, true);
  assert.equal(v.data.datesMatch, true);
  assert.equal(
    (
      await request(`/tourists/${expired.id}/verify`, {
        cookie: admin,
        method: "POST",
      })
    ).data.valid,
    false,
  );
});
test("staff registration issues actual on-chain ID and prevents duplicate email", async () => {
  const date = (n) =>
    new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const body = {
    name: "Demo Test Visitor",
    email: "test.visitor@example.test",
    password: "Capstone@123",
    phone: "+91 9000012345",
    nationality: "India",
    document: "MOCK-TEST-12345",
    trip_start: date(-1),
    trip_end: date(7),
    destinations: "Jaipur City Palace",
    region: "Jaipur",
    contact_name: "Test Contact",
    contact_phone: "+91 9000098765",
    contact_email: "contact@example.test",
    contact_relation: "Friend",
  };
  const r = await request("/tourists", { cookie: staff, method: "POST", body });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.issuance, "CONFIRMED");
  assert.match(r.data.tourist.transaction_hash, /^0x/);
  newId = r.data.tourist.id;
  assert.equal(
    (await request("/tourists", { cookie: staff, method: "POST", body }))
      .status,
    409,
  );
  const v = await request(`/tourists/${newId}/verify`, {
    cookie: staff,
    method: "POST",
  });
  assert.equal(v.data.valid, true);
});
test("new visitor weather follows GPS rather than the registered Jaipur region", async () => {
  const visitor = await login("test.visitor@example.test");
  let result = await request("/bootstrap", { cookie: visitor });
  assert.equal(result.data.weather.source, "LOCATION_REQUIRED");
  assert.equal(result.data.weather.coordinates, null);
  assert.equal(result.data.weather.temp, undefined);
  assert.equal(
    (
      await request("/settings", {
        cookie: visitor,
        method: "PATCH",
        body: { sharing: true, notifications_enabled: true },
      })
    ).status,
    200,
  );
  const auraiya = { lat: 26.4653, lng: 79.5097, accuracy: 15 };
  assert.equal(
    (
      await request("/location", {
        cookie: visitor,
        method: "POST",
        body: auraiya,
      })
    ).status,
    200,
  );
  result = await request("/bootstrap", { cookie: visitor });
  assert.equal(result.data.my.region, "Jaipur");
  assert.equal(result.data.weather.source, "OPEN_METEO");
  assert.deepEqual(result.data.weather.coordinates, {
    lat: auraiya.lat,
    lng: auraiya.lng,
  });
  assert.equal(result.data.weather.temp, 31);
  assert.equal(result.data.weather.place, null);
  assert.equal(result.data.weather.locationSource, "GPS");
  await request("/location", {
    cookie: visitor,
    method: "POST",
    body: { lat: 28.61, lng: 77.21 },
  });
  result = await request("/bootstrap", { cookie: visitor });
  assert.equal(result.data.weather.temp, 24);
  assert.deepEqual(result.data.weather.coordinates, { lat: 28.61, lng: 77.21 });
  await request("/demo/scenario", {
    cookie: visitor,
    method: "POST",
    body: { scenario: "WEATHER" },
  });
  result = await request("/bootstrap", { cookie: visitor });
  assert.equal(result.data.weather.source, "DEMO");
  assert.ok(result.data.weather.reasons.includes("Thunderstorm"));
  await request("/location", {
    cookie: visitor,
    method: "POST",
    body: { lat: 26.9239, lng: 75.8267 },
  });
  result = await request("/bootstrap", { cookie: visitor });
  assert.equal(result.data.weather.source, "OPEN_METEO");
  assert.deepEqual(result.data.weather.reasons, []);
});

test("tourist and cross-region police cannot read another profile", async () => {
  assert.equal(
    (await request("/tourists/" + newId, { cookie: tourist })).status,
    403,
  );
  assert.equal(
    (await request("/tourists/" + newId, { cookie: delhi })).status,
    403,
  );
  assert.equal((await request("/users", { cookie: tourist })).status, 403);
  assert.equal(
    (await request("/zones", { cookie: police, method: "POST", body: {} }))
      .status,
    403,
  );
});
test("consent: live links are revoked and coordinates masked on opt-out", async () => {
  await request("/settings", {
    cookie: tourist,
    method: "PATCH",
    body: { sharing: true, notifications_enabled: true },
  });
  const link = await request("/share", {
    cookie: tourist,
    method: "POST",
    body: { hours: 2 },
  });
  assert.equal(link.status, 200);
  share = new URL(link.data.url).pathname.replace("/share/", "");
  assert.equal((await request("/share/" + share)).status, 200);
  await request("/settings", {
    cookie: tourist,
    method: "PATCH",
    body: { sharing: false, notifications_enabled: true },
  });
  assert.equal((await request("/share/" + share)).status, 404);
  assert.equal(
    (
      await request("/location", {
        cookie: tourist,
        method: "POST",
        body: { lat: 26.92, lng: 75.82 },
      })
    ).status,
    409,
  );
  const data = await request("/bootstrap", { cookie: tourist });
  const detail = await request("/tourists/" + data.data.my.id, {
    cookie: police,
  });
  assert.equal(detail.data.tourist.lat, null);
  assert.deepEqual(detail.data.tourist.current_zones, []);
  await request("/settings", {
    cookie: tourist,
    method: "PATCH",
    body: { sharing: true, notifications_enabled: true },
  });
});
test("geofence entry deduplicates repeated positions", async () => {
  await request("/demo/scenario", {
    cookie: tourist,
    method: "POST",
    body: { scenario: "SAFE" },
  });
  await request("/demo/scenario", {
    cookie: tourist,
    method: "POST",
    body: { scenario: "RESTRICTED" },
  });
  await request("/demo/scenario", {
    cookie: tourist,
    method: "POST",
    body: { scenario: "RESTRICTED" },
  });
  const r = await request("/bootstrap", { cookie: tourist });
  assert.equal(
    r.data.alerts.filter(
      (a) => a.type === "GEOFENCE" && a.title === "Restricted zone entered",
    ).length,
    1,
  );
  assert.equal(r.data.safety.score, 45);
});
test("weather scenario creates weather alert and changes score", async () => {
  await request("/demo/scenario", {
    cookie: tourist,
    method: "POST",
    body: { scenario: "WEATHER" },
  });
  const r = await request("/bootstrap", { cookie: tourist });
  assert.equal(r.data.weather.source, "DEMO");
  assert.ok(r.data.weather.reasons.length > 0);
  assert.ok(r.data.alerts.some((a) => a.type === "WEATHER"));
  await request("/demo/scenario", {
    cookie: tourist,
    method: "POST",
    body: { scenario: "CLEAR" },
  });
});
test("SOS works without GPS and concurrent requests create one active incident", async () => {
  const result = await Promise.all([
    request("/sos", {
      cookie: tourist,
      method: "POST",
      body: { location: null, silent: false },
    }),
    request("/sos", {
      cookie: tourist,
      method: "POST",
      body: { location: null, silent: false },
    }),
  ]);
  assert.ok(
    result.every((r) => [200, 201].includes(r.status)),
    JSON.stringify(result),
  );
  assert.equal(result[0].data.alert.id, result[1].data.alert.id);
  panic = result[0].data.alert.id;
  const emails = await request("/outbox", { cookie: admin });
  assert.equal(
    emails.data.filter((m) => m.subject.includes("emergency alert")).length,
    1,
  );
});
test("police acknowledges and resolves SOS; cross-region officer denied", async () => {
  assert.equal(
    (await request("/alerts/" + panic, { cookie: delhi })).status,
    403,
  );
  const p = await request("/bootstrap", { cookie: police });
  const body = {
    status: "IN_PROGRESS",
    assigned_to: p.data.user.id,
    note: "Officer contacted the visitor and is coordinating assistance.",
  };
  assert.equal(
    (
      await request("/alerts/" + panic, {
        cookie: police,
        method: "PATCH",
        body,
      })
    ).status,
    200,
  );
  let r = await request("/alerts/" + panic, { cookie: tourist });
  assert.ok(r.data.alert.acknowledged_at);
  assert.equal(r.data.updates.length, 2);
  assert.equal(
    (
      await request("/alerts/" + panic, {
        cookie: tourist,
        method: "PATCH",
        body,
      })
    ).status,
    403,
  );
  await request("/alerts/" + panic, {
    cookie: police,
    method: "PATCH",
    body: {
      ...body,
      status: "RESOLVED",
      note: "Tourist is safe. Incident resolved.",
    },
  });
  r = await request("/alerts/" + panic, { cookie: tourist });
  assert.equal(r.data.alert.status, "RESOLVED");
  assert.ok(r.data.alert.resolved_at);
  assert.equal(
    (
      await request("/alerts/" + panic, {
        cookie: police,
        method: "PATCH",
        body,
      })
    ).status,
    409,
  );
});
test("itinerary CRUD and ownership enforcement", async () => {
  const body = {
    place: "Test Museum",
    visit_date: new Date().toISOString().slice(0, 10),
    lat: 26.92,
    lng: 75.82,
    notes: "Test stop",
  };
  const r = await request("/itinerary", {
    cookie: tourist,
    method: "POST",
    body,
  });
  assert.equal(r.status, 201);
  const other = await login("priya@demo.in");
  assert.equal(
    (
      await request("/itinerary/" + r.data.id, {
        cookie: other,
        method: "PATCH",
        body,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request("/itinerary/" + r.data.id, {
        cookie: tourist,
        method: "PATCH",
        body: { ...body, completed: true },
      })
    ).data.completed,
    true,
  );
  assert.equal(
    (
      await request("/itinerary/" + r.data.id, {
        cookie: tourist,
        method: "DELETE",
      })
    ).status,
    200,
  );
});
test("zone validation rejects malformed coordinates and accepts a closed polygon", async () => {
  const body = {
    name: "Test boundary",
    region: "Jaipur",
    level: "CAUTION",
    description: "Sample zone",
    polygon: {
      type: "Polygon",
      coordinates: [
        [
          [75, 26],
          [75.1, 26],
          [75.1, 26.1],
          [75, 26],
        ],
      ],
    },
  };
  assert.equal(
    (
      await request("/zones", {
        cookie: admin,
        method: "POST",
        body: {
          ...body,
          polygon: {
            type: "Polygon",
            coordinates: [
              [
                [500, 26],
                [75, 26],
                [75, 27],
                [500, 26],
              ],
            ],
          },
        },
      })
    ).status,
    400,
  );
  const r = await request("/zones", { cookie: admin, method: "POST", body });
  assert.equal(r.status, 201);
  assert.equal(
    (await request("/zones/" + r.data.id, { cookie: admin, method: "DELETE" }))
      .status,
    200,
  );
});
test("case workflow has authored timeline and enforces transitions", async () => {
  const p = await request("/bootstrap", { cookie: police });
  const body = {
    tourist_id: newId,
    officer_id: p.data.user.id,
    title: "Test travel group separation",
    description: "Visitor lost contact with their group.",
    last_seen_at: new Date().toISOString(),
    last_location: "City Palace, Jaipur",
  };
  const c = await request("/cases", { cookie: police, method: "POST", body });
  assert.equal(c.status, 201);
  assert.equal(
    (await request("/cases/" + c.data.id, { cookie: delhi })).status,
    403,
  );
  for (const status of ["INVESTIGATING", "RESOLVED", "CLOSED"])
    assert.equal(
      (
        await request("/cases/" + c.data.id, {
          cookie: police,
          method: "PATCH",
          body: { status, note: "Documented test update for " + status },
        })
      ).status,
      200,
    );
  const detail = await request("/cases/" + c.data.id, { cookie: police });
  assert.equal(detail.data.updates.length, 4);
  assert.ok(detail.data.updates.every((u) => u.author));
});
test("broadcast reaches target tourist inbox and is blocked for police", async () => {
  const body = {
    title: "Test visitor advisory",
    message: "Use marked visitor access routes.",
    region: "Jaipur",
    severity: "INFO",
  };
  assert.equal(
    (await request("/broadcasts", { cookie: police, method: "POST", body }))
      .status,
    403,
  );
  const b = await request("/broadcasts", {
    cookie: admin,
    method: "POST",
    body,
  });
  assert.ok(b.data.count > 0);
  assert.ok(
    (await request("/bootstrap", { cookie: tourist })).data.notifications.some(
      (n) => n.title === body.title,
    ),
  );
});
test("password reset tokens are hidden from the admin outbox", async () => {
  const r = await request("/auth/forgot-password", {
    method: "POST",
    body: { email: "super@demo.in" },
  });
  assert.ok(r.data.demoToken);
  const out = await request("/outbox", { cookie: admin });
  assert.ok(!JSON.stringify(out.data).includes(r.data.demoToken));
});
test("revoked ID remains invalid and cannot be reissued", async () => {
  assert.equal(
    (
      await request(`/tourists/${newId}/revoke`, {
        cookie: admin,
        method: "POST",
      })
    ).status,
    200,
  );
  const v = await request(`/tourists/${newId}/verify`, {
    cookie: staff,
    method: "POST",
  });
  assert.equal(v.data.revoked, true);
  assert.equal(v.data.valid, false);
  assert.equal(
    (
      await request(`/tourists/${newId}/issue`, {
        cookie: staff,
        method: "POST",
      })
    ).status,
    409,
  );
});
test("disabled staff session is rejected immediately", async () => {
  const users = await request("/users", { cookie: superAdmin });
  const s = users.data.find((u) => u.email === "staff@demo.in");
  assert.equal(
    (
      await request("/users/" + s.id, {
        cookie: superAdmin,
        method: "PATCH",
        body: { active: false },
      })
    ).status,
    200,
  );
  assert.equal((await request("/bootstrap", { cookie: staff })).status, 401);
});
test("OTP signup and single-use password reset complete the account lifecycle", async () => {
  const signup = await request("/auth/signup", {
    method: "POST",
    body: {
      name: "New Visitor",
      email: "new.visitor@example.test",
      password: "Original@123",
    },
  });
  assert.equal(signup.status, 200);
  assert.match(signup.data.demoCode, /^\d{6}$/);
  assert.equal(
    (
      await request("/auth/verify-otp", {
        method: "POST",
        body: { challenge: signup.data.challenge, code: "000000" },
      })
    ).status,
    400,
  );
  const verified = await request("/auth/verify-otp", {
    method: "POST",
    body: { challenge: signup.data.challenge, code: signup.data.demoCode },
  });
  assert.equal(verified.status, 201);
  assert.equal(verified.data.user.role, "TOURIST");
  const reset = await request("/auth/forgot-password", {
    method: "POST",
    body: { email: "new.visitor@example.test" },
  });
  assert.equal(
    (
      await request("/auth/reset-password", {
        method: "POST",
        body: { token: reset.data.demoToken, password: "Updated@123" },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request("/auth/reset-password", {
        method: "POST",
        body: { token: reset.data.demoToken, password: "Again@123" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("/auth/login", {
        method: "POST",
        body: { email: "new.visitor@example.test", password: "Updated@123" },
      })
    ).status,
    200,
  );
  assert.equal(
    (await request("/auth/me", { cookie: verified.cookie })).status,
    401,
  );
});
test("SOS uses the GPS zone jurisdiction even when continuous sharing is off", async () => {
  const zone = await request("/zones", {
    cookie: admin,
    method: "POST",
    body: {
      name: "Delhi test restricted area",
      region: "Delhi",
      level: "RESTRICTED",
      description: "Test jurisdiction",
      polygon: {
        type: "Polygon",
        coordinates: [
          [
            [77.2, 28.6],
            [77.22, 28.6],
            [77.22, 28.62],
            [77.2, 28.62],
            [77.2, 28.6],
          ],
        ],
      },
    },
  });
  assert.equal(zone.status, 201);
  await request("/settings", {
    cookie: tourist,
    method: "PATCH",
    body: { sharing: false, notifications_enabled: true },
  });
  const incident = await request("/sos", {
    cookie: tourist,
    method: "POST",
    body: { silent: true, location: { lat: 28.61, lng: 77.21, accuracy: 12 } },
  });
  assert.equal(incident.status, 201);
  assert.equal(incident.data.alert.region, "Delhi");
  assert.equal(
    (await request("/alerts/" + incident.data.alert.id, { cookie: police }))
      .status,
    403,
  );
  assert.equal(
    (await request("/alerts/" + incident.data.alert.id, { cookie: delhi }))
      .status,
    200,
  );
  const state = await request("/bootstrap", { cookie: tourist });
  assert.equal(state.data.my.sharing, false);
  const officer = (await request("/auth/me", { cookie: delhi })).data.user;
  await request("/alerts/" + incident.data.alert.id, {
    cookie: delhi,
    method: "PATCH",
    body: {
      status: "RESOLVED",
      assigned_to: officer.id,
      note: "Test incident resolved.",
    },
  });
  await request("/settings", {
    cookie: tourist,
    method: "PATCH",
    body: { sharing: true, notifications_enabled: true },
  });
  await request("/demo/scenario", {
    cookie: tourist,
    method: "POST",
    body: { scenario: "SAFE" },
  });
  assert.equal(
    (await request("/bootstrap", { cookie: tourist })).data.my.region,
    "Jaipur",
  );
  await request("/zones/" + zone.data.id, { cookie: admin, method: "DELETE" });
});

test("temporary public origin supports secure login and sockets then expires without breaking localhost", async () => {
  const leaseFile = path.join(store, ".public-tunnel.json");
  const publicOrigin = "https://capstone-allowed-test.trycloudflare.com";
  const loginAt = (requestOrigin) =>
    fetch(base + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: requestOrigin },
      body: JSON.stringify({
        email: "police@demo.in",
        password: "Capstone@123",
      }),
    });
  const handshake = (requestOrigin) =>
    fetch(origin + "/socket.io/?EIO=4&transport=polling", {
      headers: { Origin: requestOrigin },
    });
  try {
    writeFileSync(
      leaseFile,
      JSON.stringify({
        origin: publicOrigin,
        expiresAt: Date.now() + 45000,
        sessionId: "test",
      }),
    );
    const remote = await loginAt(publicOrigin);
    assert.equal(remote.status, 200);
    assert.match(remote.headers.get("set-cookie"), /; Secure/i);
    const local = await loginAt(origin);
    assert.equal(local.status, 200);
    assert.doesNotMatch(local.headers.get("set-cookie"), /; Secure/i);
    assert.equal((await handshake(publicOrigin)).status, 200);
    assert.equal(
      (await handshake("https://unknown.trycloudflare.com")).status,
      403,
    );
    assert.equal(
      (await loginAt("https://unknown.trycloudflare.com")).status,
      403,
    );
    writeFileSync(
      leaseFile,
      JSON.stringify({
        origin: publicOrigin,
        expiresAt: Date.now() - 1000,
        sessionId: "test",
      }),
    );
    assert.equal((await loginAt(publicOrigin)).status, 403);
    assert.equal((await handshake(publicOrigin)).status, 403);
    assert.equal((await loginAt(origin)).status, 200);
  } finally {
    unlinkSync(leaseFile);
  }
});
