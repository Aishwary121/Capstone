import test from "node:test";
import assert from "node:assert/strict";
import { createWeatherService, weatherRisk } from "../server/src/weather.js";

const instant = Date.UTC(2026, 9, 8, 12);
const seconds = instant / 1000;
const auraiya = { lat: 26.463, lng: 79.511 };
const jaipur = { lat: 26.9239, lng: 75.8267 };
const reply = (payload) => ({ ok: true, json: async () => payload });
const meteo = (current = {}, hourly = {}) => ({
  current: {
    time: seconds,
    temperature_2m: 31,
    relative_humidity_2m: 64,
    wind_speed_10m: 4.2,
    weather_code: 3,
    ...current,
  },
  hourly: {
    time: [seconds - 3600, seconds, seconds + 3600],
    precipitation: [0, 0, 0],
    ...hourly,
  },
});
function fixture(options = {}) {
  const requests = [];
  const logs = [];
  let clock = instant;
  const service = createWeatherService({
    weatherKey: "",
    demoEnabled: true,
    fetchImpl: async (url) => {
      requests.push(new URL(url));
      return reply(meteo());
    },
    now: () => clock,
    save: async (...args) => logs.push(args),
    ...options,
  });
  return {
    ...service,
    requests,
    logs,
    advance: (milliseconds) => {
      clock += milliseconds;
    },
  };
}
function gps(position = auraiya, extra = {}) {
  return {
    id: 42,
    sharing: true,
    location_source: "GPS",
    region: "Jaipur",
    ...position,
    ...extra,
  };
}

test("a tourist's real GPS gets current weather without an API key in demo mode", async () => {
  const service = fixture();
  const data = await service.weatherForTourist(gps());
  assert.equal(data.source, "OPEN_METEO");
  assert.equal(data.temp, 31);
  assert.equal(data.wind, 4.2);
  assert.deepEqual(data.coordinates, auraiya);
  assert.notEqual(data.place, "Jaipur");
  assert.deepEqual(data.reasons, []);
  assert.equal(service.requests.length, 1);
  const url = service.requests[0];
  assert.equal(Number(url.searchParams.get("latitude")), auraiya.lat);
  assert.equal(Number(url.searchParams.get("longitude")), auraiya.lng);
  assert.equal(url.searchParams.get("wind_speed_unit"), "ms");
});

test("new profiles and paused sharing need GPS instead of silently selecting Jaipur", async () => {
  const service = fixture();
  for (const tourist of [
    null,
    gps({ lat: null, lng: null }),
    gps({ lat: auraiya.lat, lng: null }),
    gps({ lat: null, lng: auraiya.lng }),
    gps(auraiya, { sharing: false }),
  ]) {
    const data = await service.weatherForTourist(tourist);
    assert.equal(data.source, "LOCATION_REQUIRED");
    assert.deepEqual(data.reasons, []);
    assert.equal(data.temp == null, true);
  }
  assert.equal(service.requests.length, 0);
});

test("zero latitude and longitude are valid real coordinates", async () => {
  const service = fixture();
  const data = await service.weatherForTourist(gps({ lat: 0, lng: 0 }));
  assert.equal(data.source, "OPEN_METEO");
  assert.deepEqual(data.coordinates, { lat: 0, lng: 0 });
  assert.equal(service.requests.length, 1);
});

test("live cache follows the requested coordinates and expires after fifteen minutes", async () => {
  const service = fixture();
  await service.weather(auraiya.lat, auraiya.lng);
  await service.weather(auraiya.lat, auraiya.lng);
  assert.equal(service.requests.length, 1);
  const otherCity = await service.weather(jaipur.lat, jaipur.lng);
  assert.equal(service.requests.length, 2);
  assert.deepEqual(otherCity.coordinates, jaipur);
  service.advance(15 * 60 * 1000 + 1);
  await service.weather(auraiya.lat, auraiya.lng);
  assert.equal(service.requests.length, 3);
});

test("an explicit severe scenario is isolated from live GPS and other tourists' demos", async () => {
  const service = fixture();
  service.overrideWeather(jaipur.lat, jaipur.lng, true, "tourist-a");
  const simulated = await service.weather(jaipur.lat, jaipur.lng, {
    demo: true,
    scope: "tourist-a",
  });
  assert.equal(simulated.source, "DEMO");
  assert.ok(simulated.reasons.includes("Thunderstorm"));
  const real = await service.weather(jaipur.lat, jaipur.lng);
  assert.equal(real.source, "OPEN_METEO");
  assert.equal(real.temp, 31);
  assert.deepEqual(real.reasons, []);
  const otherDemo = await service.weather(jaipur.lat, jaipur.lng, {
    demo: true,
    scope: "tourist-b",
  });
  assert.equal(otherDemo.source, "DEMO");
  assert.deepEqual(otherDemo.reasons, []);
  assert.equal(service.requests.length, 1);
  service.overrideWeather(jaipur.lat, jaipur.lng, false, "tourist-a");
  const cleared = await service.weather(jaipur.lat, jaipur.lng, {
    demo: true,
    scope: "tourist-a",
  });
  assert.deepEqual(cleared.reasons, []);
});

test("switching a tourist from simulated to GPS coordinates returns live weather", async () => {
  const service = fixture();
  const tourist = gps(jaipur, { location_source: "DEMO" });
  const simulated = await service.weatherForTourist(tourist);
  assert.equal(simulated.source, "DEMO");
  assert.equal(service.requests.length, 0);
  const live = await service.weatherForTourist({
    ...tourist,
    location_source: "GPS",
  });
  assert.equal(live.source, "OPEN_METEO");
  assert.equal(service.requests.length, 1);
});

test("concurrent live requests for the same location share one provider request", async () => {
  let release;
  let calls = 0;
  const response = new Promise((resolve) => {
    release = resolve;
  });
  const service = fixture({
    fetchImpl: async () => {
      calls += 1;
      return response;
    },
  });
  const first = service.weather(auraiya.lat, auraiya.lng);
  const second = service.weather(auraiya.lat, auraiya.lng);
  assert.equal(calls, 1);
  release(reply(meteo()));
  const results = await Promise.all([first, second]);
  assert.equal(results[0].source, "OPEN_METEO");
  assert.deepEqual(results[0], results[1]);
  assert.equal(calls, 1);
});

test("provider failures remain unavailable and retry after the short failure cache", async () => {
  let calls = 0;
  const service = fixture({
    fetchImpl: async () => {
      calls += 1;
      throw new Error("Provider offline");
    },
  });
  const data = await service.weather(auraiya.lat, auraiya.lng);
  assert.equal(data.source, "UNAVAILABLE");
  assert.equal(data.temp == null, true);
  assert.notEqual(data.place, "Jaipur");
  assert.deepEqual(data.reasons, []);
  await service.weather(auraiya.lat, auraiya.lng);
  assert.equal(calls, 1);
  service.advance(30001);
  await service.weather(auraiya.lat, auraiya.lng);
  assert.equal(calls, 2);
});

test("malformed live weather never becomes fabricated sample measurements", async () => {
  for (const invalid of [
    { temperature_2m: null },
    { temperature_2m: "invalid" },
    { wind_speed_10m: null },
    { relative_humidity_2m: null },
    { weather_code: null },
  ]) {
    const service = fixture({ fetchImpl: async () => reply(meteo(invalid)) });
    const data = await service.weather(auraiya.lat, auraiya.lng);
    assert.equal(data.source, "UNAVAILABLE", JSON.stringify(invalid));
    assert.deepEqual(data.reasons, []);
    assert.equal(data.temp == null, true);
  }
});

test("configured OpenWeather receives real coordinates and supplies its place name", async () => {
  let requested;
  const service = fixture({
    weatherKey: "unit-test-key",
    fetchImpl: async (url) => {
      requested = new URL(url);
      return reply({
        main: { temp: 32, humidity: 70 },
        wind: { speed: 5 },
        rain: { "1h": 2 },
        weather: [{ id: 211, description: "thunderstorm" }],
        name: "Auraiya",
        dt: seconds,
      });
    },
  });
  const data = await service.weatherForTourist(gps());
  assert.equal(data.source, "OPENWEATHER");
  assert.equal(data.place, "Auraiya");
  assert.equal(data.temp, 32);
  assert.equal(data.rain, 2);
  assert.ok(data.reasons.includes("Thunderstorm"));
  assert.equal(Number(requested.searchParams.get("lat")), auraiya.lat);
  assert.equal(Number(requested.searchParams.get("lon")), auraiya.lng);
  assert.equal(requested.searchParams.get("units"), "metric");
});

test("WMO thunderstorm codes and the matching hourly precipitation drive warnings", async () => {
  for (const weatherCode of [95, 97]) {
    const service = fixture({
      fetchImpl: async () =>
        reply(
          meteo({ weather_code: weatherCode }, { precipitation: [0, 12, 1] }),
        ),
    });
    const data = await service.weather(auraiya.lat, auraiya.lng);
    assert.equal(data.source, "OPEN_METEO");
    assert.equal(data.rain, 12);
    assert.ok(data.reasons.includes("Thunderstorm"));
    assert.ok(data.reasons.includes("Heavy rainfall"));
  }
});

test("missing numeric measurements never trigger a cold-weather warning", () => {
  assert.deepEqual(weatherRisk({}), []);
  assert.deepEqual(
    weatherRisk({ temp: null, wind: null, rain: null, code: null }),
    [],
  );
  assert.ok(weatherRisk({ temp: 0 }).includes("Very low temperature"));
});
