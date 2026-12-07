import pointInPolygon from "@turf/boolean-point-in-polygon";
import { point } from "@turf/helpers";
import { z } from "zod";
import { query, one, saveLocation, transaction } from "./db.js";
import { changed, notify, weatherForTourist } from "./services.js";
export const coordinates = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000).nullable().optional(),
});
export function validatePolygon(value) {
  const ring = z
    .array(
      z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
    )
    .min(4)
    .max(500)
    .parse(value?.coordinates?.[0]);
  if (
    value.type !== "Polygon" ||
    value.coordinates.length !== 1 ||
    ring[0][0] !== ring.at(-1)[0] ||
    ring[0][1] !== ring.at(-1)[1]
  )
    throw Object.assign(Error("Draw a closed polygon without holes."), {
      status: 400,
    });
  return { type: "Polygon", coordinates: [ring] };
}
export function safetyScore(tourist, zones, weatherData) {
  if (
    !tourist?.location_at ||
    Date.now() - new Date(tourist.location_at).getTime() > 5 * 60 * 1000
  )
    return {
      score: null,
      label: "Location unavailable",
      reasons: ["Share a recent location to calculate your safety indicator."],
    };
  const reasons = [];
  let score = 100;
  const inside = zones.filter(
    (z) =>
      z.active && pointInPolygon(point([tourist.lng, tourist.lat]), z.polygon),
  );
  if (inside.some((z) => z.level === "RESTRICTED")) {
    score -= 55;
    reasons.push("Inside a restricted zone (-55)");
  } else if (inside.some((z) => z.level === "CAUTION")) {
    score -= 25;
    reasons.push("Inside a caution zone (-25)");
  }
  if (weatherData?.reasons?.length) {
    score -= 25;
    reasons.push("Active weather risk (-25)");
  }
  if (["UNAVAILABLE", "LOCATION_REQUIRED"].includes(weatherData?.source))
    reasons.push("Weather data unavailable; indicator is partial.");
  return {
    score: Math.max(0, score),
    label:
      score > 70
        ? "Low observed risk"
        : score >= 40
          ? "Stay alert"
          : "High observed risk",
    reasons: reasons.length
      ? reasons
      : ["No active zone or weather risk detected."],
  };
}
export async function createAlert(tourist, data) {
  const item = await one(
    "INSERT INTO alerts(tourist_id,type,severity,title,message,region,lat,lng,accuracy,location_at,silent,dedupe_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *",
    [
      tourist.id,
      data.type,
      data.severity,
      data.title,
      data.message,
      tourist.region,
      data.lat ?? tourist.lat,
      data.lng ?? tourist.lng,
      data.accuracy ?? tourist.accuracy,
      data.location_at ?? tourist.location_at,
      data.silent || false,
      data.dedupe_key || null,
    ],
  );
  await query(
    "INSERT INTO alert_updates(alert_id,status,note) VALUES($1,'NEW','Alert received by the incident response system.')",
    [item.id],
  );
  if (!data.silent)
    await notify(
      tourist.user_id,
      data.title,
      data.message,
      data.severity === "HIGH" ? "DANGER" : "WARNING",
    );
  const officers = await query(
    "SELECT id FROM users WHERE active=true AND ((role='POLICE' AND region=$1) OR role IN ('ADMIN','SUPER_ADMIN'))",
    [tourist.region],
  );
  for (const officer of officers)
    await notify(
      officer.id,
      data.title,
      `${tourist.reference}: ${data.message}`,
      "WARNING",
    );
  changed(tourist.region, tourist.user_id);
  return item;
}
// A known drawn zone supplies jurisdiction; outside zones, retain the last region.
export function regionForLocation(zones, lat, lng, fallback) {
  const inside = zones.filter((z) =>
    pointInPolygon(point([lng, lat]), z.polygon),
  );
  return (
    inside.find((z) => z.level === "RESTRICTED")?.region ||
    inside[0]?.region ||
    fallback
  );
}
export async function updateLocation(tourist, data, source = "GPS") {
  const { lat, lng, accuracy = null } = coordinates.parse(data);
  const zones = await query("SELECT * FROM risk_zones WHERE active=true");
  const inside = zones.filter((z) =>
    pointInPolygon(point([lng, lat]), z.polygon),
  );
  // The row lock serializes location commits against consent changes.
  const change = await transaction(async (tx) => {
    const [current] = await tx.query(
      "SELECT * FROM tourists WHERE id=$1 FOR UPDATE",
      [tourist.id],
    );
    if (!current?.sharing)
      throw Object.assign(Error("Location sharing is paused."), {
        status: 409,
      });
    const region = regionForLocation(zones, lat, lng, current.region);
    await tx.query(
      "UPDATE tourists SET lat=$1,lng=$2,accuracy=$3,location_at=now(),location_source=$4,current_zones=$5,region=$6 WHERE id=$7 AND sharing=true",
      [
        lat,
        lng,
        accuracy,
        source,
        JSON.stringify(inside.map((z) => z.id)),
        region,
        tourist.id,
      ],
    );
    if (region !== current.region)
      await tx.query("UPDATE users SET region=$1 WHERE id=$2", [
        region,
        tourist.user_id,
      ]);
    await saveLocation(tourist.id, lat, lng, accuracy, source, tx.query);
    return {
      old: current.current_zones || [],
      previousRegion: current.region,
      region,
    };
  });
  tourist = { ...tourist, region: change.region };
  if (change.previousRegion !== change.region)
    changed(change.previousRegion, tourist.user_id);
  for (const zone of inside.filter(
    (z) => z.level !== "SAFE" && !change.old.includes(z.id),
  )) {
    const dedupe = `zone:${zone.id}`;
    const recent = await one(
      "SELECT id FROM alerts WHERE tourist_id=$1 AND dedupe_key=$2 AND created_at>now()-interval '10 minutes'",
      [tourist.id, dedupe],
    );
    if (!recent)
      await createAlert(
        { ...tourist, region: zone.region },
        {
          type: "GEOFENCE",
          severity: zone.level === "RESTRICTED" ? "HIGH" : "MEDIUM",
          title: `${zone.level === "RESTRICTED" ? "Restricted" : "Caution"} zone entered`,
          message: `You entered ${zone.name}. ${zone.description}`,
          lat,
          lng,
          accuracy,
          location_at: new Date(),
          dedupe_key: dedupe,
        },
      );
  }
  changed(tourist.region, tourist.user_id);
  return inside;
}
export async function checkWeather(tourist) {
  if (tourist.lat == null || tourist.sharing === false) return null;
  const data = await weatherForTourist(tourist);
  if (
    !data.locationStale &&
    data.reasons.length &&
    !(await one(
      "SELECT id FROM alerts WHERE tourist_id=$1 AND type='WEATHER' AND created_at>now()-interval '1 hour'",
      [tourist.id],
    ))
  )
    await createAlert(tourist, {
      type: "WEATHER",
      severity: "MEDIUM",
      title: "Weather safety advisory",
      message:
        data.reasons.join(", ") + ". Seek shelter and follow local guidance.",
      dedupe_key: "weather",
    });
  return data;
}
