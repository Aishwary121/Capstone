import fs from "node:fs";

// A launcher-owned heartbeat permits one exact temporary public origin.
// A dead launcher loses this permission within 45 seconds, without .env edits.
export function readTemporaryOrigin(file, now = Date.now()) {
  try {
    const lease = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      typeof lease.origin !== "string" ||
      !/^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com$/.test(
        lease.origin,
      ) ||
      typeof lease.sessionId !== "string" ||
      !lease.sessionId ||
      !Number.isFinite(lease.expiresAt) ||
      lease.expiresAt <= now ||
      lease.expiresAt > now + 60000
    )
      return null;
    return lease.origin;
  } catch {
    return null;
  }
}

export function isAllowedOrigin(
  origin,
  { appUrl, publicUrl, port, development },
) {
  // Native API clients may omit Origin. A browser's literal "null" is rejected.
  if (origin === undefined) return true;
  if (typeof origin !== "string" || !origin) return false;
  const allowed = new Set([appUrl, `http://localhost:${port}`]);
  if (development) {
    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
      allowed.add(`http://${host}:5173`);
      allowed.add(`http://${host}:${port}`);
    }
  }
  if (publicUrl) allowed.add(publicUrl);
  return allowed.has(origin);
}
