// Coordinate-based weather. Explicit demo data never shares the live cache.
const MINUTE = 60_000;
const validCoordinates = (lat, lng) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180;
const conditions = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snowfall",
  73: "Moderate snowfall",
  75: "Heavy snowfall",
  77: "Snow grains",
  80: "Rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  97: "Heavy thunderstorm",
  99: "Thunderstorm with heavy hail",
};
export function weatherRisk(data) {
  const reasons = [];
  if (data.temp >= 40) reasons.push("Extreme heat");
  if (Number.isFinite(data.temp) && data.temp <= 2)
    reasons.push("Very low temperature");
  if (data.wind >= 15) reasons.push("High wind");
  if (data.rain >= 10) reasons.push("Heavy rainfall");
  if (
    data.codeSystem === "WMO"
      ? [95, 96, 97, 99].includes(data.code)
      : data.code >= 200 && data.code < 300
  )
    reasons.push("Thunderstorm");
  return reasons;
}
export function createWeatherService({
  fetchImpl = globalThis.fetch,
  weatherKey = "",
  demoEnabled = true,
  save = async () => {},
  now = Date.now,
} = {}) {
  const cache = new Map(),
    inflight = new Map();
  const timestamp = () => new Date(now()).toISOString();
  const keyFor = (lat, lng, demo, scope) =>
    `${demo ? "demo:" + scope : "live"}:${lat.toFixed(2)},${lng.toFixed(2)}`;
  function locationRequired(
    condition = "Enable device GPS to see weather at your location.",
  ) {
    return {
      source: "LOCATION_REQUIRED",
      condition,
      reasons: [],
      coordinates: null,
      checkedAt: null,
    };
  }
  function sample(lat, lng, severe = false) {
    const data = {
      source: "DEMO",
      temp: severe ? 42 : 29,
      humidity: severe ? 72 : 48,
      wind: severe ? 18 : 3.4,
      rain: 0,
      code: severe ? 211 : 801,
      codeSystem: "OPENWEATHER",
      condition: severe ? "Thunderstorm and high wind" : "Partly cloudy",
      place: "Simulated location",
      coordinates: { lat, lng },
      checkedAt: timestamp(),
      observedAt: timestamp(),
    };
    return { ...data, reasons: weatherRisk(data) };
  }
  async function request(url) {
    const response = await fetchImpl(url, {
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error("Weather provider unavailable");
    return response.json();
  }
  async function live(lat, lng) {
    let data;
    if (weatherKey) {
      const url = new URL("https://api.openweathermap.org/data/2.5/weather");
      url.search = new URLSearchParams({
        lat,
        lon: lng,
        units: "metric",
        appid: weatherKey,
      });
      const w = await request(url);
      data = {
        source: "OPENWEATHER",
        temp: w.main?.temp,
        humidity: w.main?.humidity,
        wind: w.wind?.speed,
        rain: w.rain?.["1h"] ?? 0,
        code: w.weather?.[0]?.id,
        codeSystem: "OPENWEATHER",
        condition: w.weather?.[0]?.description,
        place: w.name || null,
        observedAt: Number.isFinite(w.dt)
          ? new Date(w.dt * 1000).toISOString()
          : null,
      };
    } else {
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.search = new URLSearchParams({
        latitude: lat,
        longitude: lng,
        current:
          "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
        hourly: "precipitation",
        forecast_days: 1,
        wind_speed_unit: "ms",
        temperature_unit: "celsius",
        precipitation_unit: "mm",
        timezone: "GMT",
        timeformat: "unixtime",
      });
      const w = await request(url),
        c = w.current;
      const hour = Math.floor(c?.time / 3600) * 3600;
      const index = w.hourly?.time?.indexOf(hour) ?? -1;
      // Hourly precipitation is a preceding-hour sum; never treat a 15-minute sum as mm/hour.
      data = {
        source: "OPEN_METEO",
        temp: c?.temperature_2m,
        humidity: c?.relative_humidity_2m,
        wind: c?.wind_speed_10m,
        rain: index >= 0 ? w.hourly.precipitation?.[index] : undefined,
        code: c?.weather_code,
        codeSystem: "WMO",
        condition: conditions[c?.weather_code],
        place: null,
        observedAt: Number.isFinite(c?.time)
          ? new Date(c.time * 1000).toISOString()
          : null,
      };
    }
    if (
      ![data.temp, data.humidity, data.wind, data.rain, data.code].every(
        Number.isFinite,
      ) ||
      data.temp < -100 ||
      data.temp > 70 ||
      data.humidity < 0 ||
      data.humidity > 100 ||
      data.wind < 0 ||
      data.rain < 0 ||
      !data.condition ||
      !data.observedAt ||
      now() - Date.parse(data.observedAt) > 2 * 60 * MINUTE ||
      Date.parse(data.observedAt) - now() > 30 * MINUTE
    )
      throw new Error("Incomplete or outdated weather data");
    return {
      ...data,
      coordinates: { lat, lng },
      checkedAt: timestamp(),
      reasons: weatherRisk(data),
    };
  }
  async function weather(
    lat,
    lng,
    { demo = false, scope = "shared", refresh = false } = {},
  ) {
    if (!validCoordinates(lat, lng)) return locationRequired();
    demo = demo && demoEnabled;
    const key = keyFor(lat, lng, demo, scope),
      cached = cache.get(key);
    if (cached && now() < cached.expires && !refresh)
      return { ...cached.data, coordinates: { lat, lng } };
    if (inflight.has(key))
      return { ...(await inflight.get(key)), coordinates: { lat, lng } };
    const pending = (async () => {
      let data;
      try {
        data = demo ? sample(lat, lng) : await live(lat, lng);
      } catch {
        data = {
          source: "UNAVAILABLE",
          condition: "Weather service is unavailable. Please try again.",
          reasons: [],
          coordinates: { lat, lng },
          checkedAt: timestamp(),
          place: null,
        };
      }
      const ttl = data.source === "UNAVAILABLE" ? 30_000 : 15 * MINUTE;
      cache.set(key, { expires: now() + ttl, data });
      if (cache.size > 1000) cache.delete(cache.keys().next().value);
      await save(key, data);
      return data;
    })();
    inflight.set(key, pending);
    try {
      return await pending;
    } finally {
      inflight.delete(key);
    }
  }
  function overrideWeather(lat, lng, severe, scope = "shared") {
    if (!demoEnabled || !validCoordinates(lat, lng)) return null;
    const data = sample(lat, lng, severe);
    cache.set(keyFor(lat, lng, true, scope), {
      expires: now() + 15 * MINUTE,
      data,
    });
    return data;
  }
  async function weatherForTourist(tourist) {
    if (!tourist || !validCoordinates(tourist.lat, tourist.lng))
      return locationRequired();
    if (tourist.sharing === false)
      return locationRequired(
        "Location sharing is paused. Enable it in Privacy & settings, then start device GPS.",
      );
    const result = await weather(tourist.lat, tourist.lng, {
      demo: tourist.location_source === "DEMO",
      scope: String(tourist.id),
    });
    return {
      ...result,
      locationSource: tourist.location_source,
      locationAt: tourist.location_at,
      locationStale:
        !tourist.location_at ||
        now() - Date.parse(tourist.location_at) > 5 * MINUTE,
    };
  }
  return { weather, weatherForTourist, overrideWeather };
}
