import fs from "node:fs";

import path from "node:path";

import { PGlite } from "@electric-sql/pglite";

import pg from "pg";

import { MongoClient } from "mongodb";

import { config, DATA } from "./config.js";

pg.types.setTypeParser(1082, (value) => value);

export const db = config.database
  ? new pg.Pool({ connectionString: config.database })
  : new PGlite(path.join(DATA, "postgres"), {
      parsers: { 1082: (value) => value },
    });

export const query = async (sql, params = []) =>
  (await db.query(sql, params)).rows;

export const one = async (sql, params = []) => (await query(sql, params))[0];

export async function transaction(fn) {
  if (!config.database)
    return db.transaction((tx) =>
      fn({ query: async (s, p = []) => (await tx.query(s, p)).rows }),
    );

  const client = await db.connect();

  try {
    await client.query("BEGIN");
    const result = await fn({
      query: async (s, p = []) => (await client.query(s, p)).rows,
    });
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

let mongo;

export async function initDatabase() {
  const schema = fs.readFileSync(path.resolve("database/schema.sql"), "utf8");

  if (config.database) await db.query(schema);
  else await db.exec(schema);

  if (config.mongo) {
    const client = new MongoClient(config.mongo, {
      serverSelectionTimeoutMS: 5000,
    });
    await client.connect();
    mongo = client.db("tourist_safety");

    await mongo
      .collection("LocationHistory")
      .createIndex({ tourist_id: 1, recorded_at: -1 });

    await mongo
      .collection("LocationHistory")
      .createIndex({ recorded_at: 1 }, { expireAfterSeconds: 2592000 });

    await mongo
      .collection("WeatherLogs")
      .createIndex({ recorded_at: 1 }, { expireAfterSeconds: 604800 });
  }
}

export async function saveLocation(
  touristId,
  lat,
  lng,
  accuracy,
  source,
  write = query,
) {
  if (mongo)
    return mongo.collection("LocationHistory").insertOne({
      tourist_id: touristId,
      lat,
      lng,
      accuracy,
      source,
      recorded_at: new Date(),
    });

  return write(
    "INSERT INTO location_history(tourist_id,lat,lng,accuracy,source) VALUES($1,$2,$3,$4,$5)",
    [touristId, lat, lng, accuracy, source],
  );
}

export async function locationHistory(id) {
  if (mongo)
    return mongo
      .collection("LocationHistory")
      .find({ tourist_id: id })
      .sort({ recorded_at: -1 })
      .limit(200)
      .toArray();

  return query(
    "SELECT * FROM location_history WHERE tourist_id=$1 ORDER BY recorded_at DESC LIMIT 200",
    [id],
  );
}

export async function saveWeather(key, data) {
  if (mongo)
    return mongo
      .collection("WeatherLogs")
      .insertOne({ cache_key: key, data, recorded_at: new Date() });

  return query("INSERT INTO weather_logs(cache_key,data) VALUES($1,$2)", [
    key,
    JSON.stringify(data),
  ]);
}

export async function audit(user, action, resource, details = {}) {
  await query(
    "INSERT INTO audit_logs(user_id,action,resource,details) VALUES($1,$2,$3,$4)",
    [user?.id || null, action, String(resource), JSON.stringify(details)],
  );
}

export const storageInfo = () => ({
  database: config.database ? "PostgreSQL" : "Local PostgreSQL (PGlite)",
  logs: mongo ? "MongoDB" : "PostgreSQL",
  blockchain: "Local EVM / Ganache",
});
