import nodemailer from "nodemailer";
import { createWeatherService } from "./weather.js";

import webpush from "web-push";

import { config, randomToken, hash } from "./config.js";

import { one, query, saveWeather } from "./db.js";

let io;

export function attachRealtime(server) {
  io = server;
}

export function changed(region, userId) {
  if (io) {
    io.to("region:" + region)
      .to("admins")
      .to("user:" + userId)
      .emit("refresh");
  }
}

export async function sendEmail(recipient, subject, body) {
  let status = "DEMO";
  let error = null;

  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    try {
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_PORT === "465",
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
      await transport.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: recipient,
        subject,
        text: body,
      });
      status = "SENT";
    } catch {
      status = "FAILED";
      error = "SMTP delivery failed. Verify server credentials.";
    }
  }

  await query(
    "INSERT INTO email_outbox(recipient,subject,body,status,error) VALUES($1,$2,$3,$4,$5)",
    [recipient, subject, body, status, error],
  );
  return status;
}

const pushReady = Boolean(
  process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY,
);

if (pushReady)
  webpush.setVapidDetails(
    "mailto:admin@example.test",
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );

export async function notify(userId, title, message, kind = "INFO") {
  await query(
    "INSERT INTO notifications(user_id,title,message,kind) VALUES($1,$2,$3,$4)",
    [userId, title, message, kind],
  );

  const pref = await one(
    "SELECT notifications_enabled FROM tourists WHERE user_id=$1",
    [userId],
  );

  if (pref?.notifications_enabled === false) {
    io?.to("user:" + userId).emit("refresh");
    return;
  }

  io?.to("user:" + userId).emit("notification", { title, message, kind });

  if (pushReady)
    for (const row of await query(
      "SELECT * FROM push_subscriptions WHERE user_id=$1",
      [userId],
    )) {
      try {
        await webpush.sendNotification(
          row.subscription,
          JSON.stringify({ title, message }),
        );
      } catch (e) {
        if ([404, 410].includes(e.statusCode))
          await query("DELETE FROM push_subscriptions WHERE id=$1", [row.id]);
      }
    }
}

export async function shareLink(tourist, hours = 2, emergency = false) {
  const token = randomToken();
  const record = await one(
    "INSERT INTO share_links(tourist_id,token_hash,expires_at,emergency) VALUES($1,$2,now()+($3 * interval '1 hour'),$4) RETURNING id,expires_at",
    [tourist.id, hash(token), hours, emergency],
  );

  return { ...record, url: `${config.appUrl}/share/${token}` };
}

export const demoPlaces = [
  {
    id: "demo-p1",
    name: "Tourist Police Assistance Centre",
    category: "police",
    lat: 26.9242,
    lng: 75.8236,
    address: "Old City, Jaipur",
    phone: "Demo listing",
  },

  {
    id: "demo-p2",
    name: "City Police Station",
    category: "police",
    lat: 26.9164,
    lng: 75.8148,
    address: "MI Road, Jaipur",
    phone: "Demo listing",
  },

  {
    id: "demo-h1",
    name: "Central City Hospital",
    category: "hospital",
    lat: 26.9105,
    lng: 75.8171,
    address: "Central Jaipur",
    phone: "Demo listing",
  },

  {
    id: "demo-h2",
    name: "Pink City Medical Centre",
    category: "hospital",
    lat: 26.9312,
    lng: 75.8311,
    address: "Amer Road, Jaipur",
    phone: "Demo listing",
  },

  {
    id: "demo-t1",
    name: "Tourist Information Centre",
    category: "tourism",
    lat: 26.9235,
    lng: 75.8266,
    address: "Near Hawa Mahal, Jaipur",
    phone: "Demo listing",
  },
];

export function distance(a, b) {
  const r = (x) => (x * Math.PI) / 180;
  const dlat = r(b.lat - a.lat),
    dlng = r(b.lng - a.lng);
  const n =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dlng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(n), Math.sqrt(1 - n));
}

const placeCache = new Map();

export async function nearby(lat, lng, live = false) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;

  if (!live && config.demo)
    return {
      source: "DEMO",
      places: demoPlaces
        .map((p) => ({ ...p, distance: distance({ lat, lng }, p) }))
        .sort((a, b) => a.distance - b.distance),
    };

  const cache = placeCache.get(key);
  if (cache && Date.now() - cache.at < 600000) return cache.data;

  const overpass = `[out:json][timeout:15];(nwr(around:5000,${lat},${lng})[amenity~"^(police|hospital|clinic|embassy)$"];nwr(around:5000,${lat},${lng})[tourism=information];nwr(around:5000,${lat},${lng})[diplomatic];);out center tags;`;

  try {
    const response = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ data: overpass }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error("Unavailable");

    const data = await response.json();
    const places = data.elements
      .map((p) => ({
        id: `osm-${p.type}-${p.id}`,
        name: p.tags.name || "Unnamed help location",
        category:
          p.tags.amenity === "police"
            ? "police"
            : ["hospital", "clinic"].includes(p.tags.amenity)
              ? "hospital"
              : p.tags.amenity === "embassy" || p.tags.diplomatic
                ? "embassy"
                : "tourism",
        lat: p.lat ?? p.center.lat,
        lng: p.lon ?? p.center.lon,
        address: [p.tags["addr:street"], p.tags["addr:city"]]
          .filter(Boolean)
          .join(", "),
        phone: p.tags.phone || p.tags["contact:phone"] || "",
      }))
      .map((p) => ({ ...p, distance: distance({ lat, lng }, p) }))
      .sort((a, b) => a.distance - b.distance);

    const result = { source: "OPENSTREETMAP", places };
    placeCache.set(key, { at: Date.now(), data: result });
    return result;
  } catch {
    return {
      source: "UNAVAILABLE",
      places: [],
      message: "Nearby help provider is unavailable. Please try again.",
    };
  }
}

// The live provider is independent of DEMO_MODE; only explicit simulations use samples.
const weatherService = createWeatherService({
  weatherKey: config.weatherKey,
  demoEnabled: config.demo,
  save: saveWeather,
});
export const { weather, weatherForTourist, overrideWeather } = weatherService;
export { weatherRisk } from "./weather.js";

export { pushReady };
