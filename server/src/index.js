import express from "express";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { Server } from "socket.io";
import { config } from "./config.js";
import { isAllowedOrigin } from "./origins.js";
import { initDatabase, query } from "./db.js";
import { initChain } from "./blockchain.js";
import { seed } from "./seed.js";
import { authRouter, userFromToken } from "./auth.js";
import { api } from "./routes.js";
import { attachRealtime, weather } from "./services.js";
import { checkWeather } from "./safety.js";
await initDatabase();
await initChain();
if (config.demo) await seed();
const app = express(),
  server = http.createServer(app);
const originAllowed = (origin) =>
  isAllowedOrigin(origin, {
    appUrl: config.configuredAppUrl,
    publicUrl: config.publicUrl,
    port: config.port,
    development: config.development,
  });
app.use(
  helmet({
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:", "https://tile.openstreetmap.org"],
        connectSrc: ["'self'", "ws:", "wss:", "https://tile.openstreetmap.org"],
        fontSrc: ["'self'", "data:"],
        workerSrc: ["'self'", "blob:"],
      },
    },
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const origin = req.headers.origin;
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    !originAllowed(origin)
  )
    return res.status(403).json({ error: "Request origin is not allowed." });
  next();
});
app.use(
  "/api",
  rateLimit({
    windowMs: 60000,
    limit: 400,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many requests. Please wait a moment." },
  }),
);
app.use("/api/auth", authRouter);
app.use("/api", api);
app.use("/api", (req, res) =>
  res.status(404).json({ error: "API route not found." }),
);
const dist = path.resolve("client/dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get("/{*path}", (req, res) =>
    res.sendFile(path.join(dist, "index.html")),
  );
}
app.use((err, req, res, next) => {
  if (err.name === "ZodError")
    return res.status(400).json({
      error: err.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; "),
    });
  if (err.code === "23505")
    return res
      .status(409)
      .json({ error: "A record with these details already exists." });
  if (err.type === "entity.too.large")
    return res.status(413).json({ error: "The uploaded image is too large." });
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({
    error:
      status === 500
        ? "The request could not be completed. Please try again."
        : err.message,
  });
});
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => callback(null, originAllowed(origin)),
    credentials: true,
  },
  allowRequest: (request, callback) =>
    callback(null, originAllowed(request.headers.origin)),
});
app.set("io", io);
attachRealtime(io);
io.use(async (socket, next) => {
  const token = (socket.handshake.headers.cookie || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith("session="))
    ?.slice(8);
  const user = await userFromToken(token);
  if (!user) return next(Error("Unauthorized"));
  socket.data.user = user;
  socket.data.token = token;
  next();
});
io.on("connection", (socket) => {
  const u = socket.data.user;
  socket.join("user:" + u.id);
  if (u.role === "POLICE") socket.join("region:" + u.region);
  if (["ADMIN", "SUPER_ADMIN"].includes(u.role)) socket.join("admins");
  const timer = setInterval(async () => {
    if (
      !originAllowed(socket.handshake.headers.origin) ||
      !(await userFromToken(socket.data.token))
    )
      socket.disconnect(true);
  }, 30000);
  socket.on("disconnect", () => clearInterval(timer));
});
const maintenance = setInterval(
  async () => {
    try {
      await query(
        "UPDATE digital_ids SET status='EXPIRED' WHERE status='ACTIVE' AND tourist_id IN (SELECT id FROM tourists WHERE trip_end<CURRENT_DATE)",
      );
      await query("DELETE FROM auth_challenges WHERE expires_at<now()");
      await query(
        "DELETE FROM location_history WHERE recorded_at<now()-interval '30 days'",
      );
      await query(
        "DELETE FROM weather_logs WHERE recorded_at<now()-interval '7 days'",
      );
      for (const t of await query(
        "SELECT * FROM tourists WHERE sharing=true AND lat IS NOT NULL",
      ))
        await checkWeather(t);
      for (const zone of await query(
        "SELECT polygon FROM risk_zones WHERE active=true",
      )) {
        const ring = zone.polygon.coordinates[0];
        await weather(
          ring.reduce((n, p) => n + p[1], 0) / ring.length,
          ring.reduce((n, p) => n + p[0], 0) / ring.length,
        );
      }
    } catch (e) {
      console.error("Maintenance:", e.message);
    }
  },
  15 * 60 * 1000,
);
maintenance.unref();
server.listen(config.port, "0.0.0.0", () =>
  console.log(
    `Tourist Safety API ready at http://localhost:${config.port} | demo=${config.demo}`,
  ),
);
for (const sig of ["SIGINT", "SIGTERM"])
  process.on(sig, () => {
    server.close();
    io.close();
    process.exit(0);
  });
