import "dotenv/config";

import fs from "node:fs";

import path from "node:path";

import crypto from "node:crypto";
import { readTemporaryOrigin } from "./origins.js";

export const ROOT = process.cwd();

export const DATA = path.resolve(process.env.DATA_DIR || "server/data");

fs.mkdirSync(DATA, { recursive: true });

const secretPath = path.join(DATA, "secrets.json");

const secrets = fs.existsSync(secretPath)
  ? JSON.parse(fs.readFileSync(secretPath, "utf8"))
  : {
      jwt: crypto.randomBytes(48).toString("hex"),
      kyc: crypto.randomBytes(32).toString("hex"),
    };

if (!fs.existsSync(secretPath))
  fs.writeFileSync(secretPath, JSON.stringify(secrets), { mode: 0o600 });

export const config = {
  port: Number(process.env.PORT || 4100),
  demo: process.env.DEMO_MODE !== "false",

  configuredAppUrl: new URL(
    process.env.APP_URL ||
      (process.argv.includes("--production")
        ? `http://localhost:${process.env.PORT || 4100}`
        : "http://localhost:5173"),
  ).origin,
  get publicUrl() {
    return this.demo
      ? readTemporaryOrigin(path.join(DATA, ".public-tunnel.json"))
      : null;
  },
  get appUrl() {
    return this.publicUrl || this.configuredAppUrl;
  },
  development:
    !process.argv.includes("--production") &&
    process.env.NODE_ENV !== "production",

  jwt: process.env.JWT_SECRET || secrets.jwt,
  kyc: process.env.KYC_ENCRYPTION_KEY || secrets.kyc,

  database: process.env.DATABASE_URL,
  mongo: process.env.MONGODB_URI,

  weatherKey: process.env.OPENWEATHER_API_KEY,
};

if (!/^https?:\/\//.test(config.configuredAppUrl))
  throw new Error("APP_URL must use http or https");

if (!/^[a-fA-F0-9]{64}$/.test(config.kyc))
  throw new Error("KYC_ENCRYPTION_KEY must be 64 hexadecimal characters");

export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    Buffer.from(config.kyc, "hex"),
    iv,
  );

  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);

  return [
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    body.toString("hex"),
  ].join(".");
}

export function decrypt(value) {
  const [iv, tag, data] = value.split(".");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    Buffer.from(config.kyc, "hex"),
    Buffer.from(iv, "hex"),
  );

  decipher.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "hex")),
    decipher.final(),
  ]).toString();
}

export const hash = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

export const randomToken = () => crypto.randomBytes(32).toString("hex");
