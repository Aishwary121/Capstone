// Used only by isolated integration tests; never loaded by the application scripts.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "api.open-meteo.com")
    return originalFetch(input, options);
  const time = Math.floor(Date.now() / 3_600_000) * 3600;
  const lat = Number(url.searchParams.get("latitude"));
  return Response.json({
    current: {
      time,
      temperature_2m: lat > 28 ? 24 : 31,
      relative_humidity_2m: 64,
      wind_speed_10m: 4.2,
      weather_code: 3,
    },
    hourly: { time: [time], precipitation: [0] },
  });
};
