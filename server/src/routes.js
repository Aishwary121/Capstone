import { Router } from "express";

import { z } from "zod";

import bcrypt from "bcryptjs";

import { config, encrypt, decrypt, hash, randomToken } from "./config.js";

import {
  query,
  one,
  transaction,
  audit,
  locationHistory,
  storageInfo,
} from "./db.js";

import {
  asyncRoute,
  authenticate,
  roles,
  authorizeTourist,
  fail,
  safeUser,
} from "./auth.js";

import { issueIdentity, verifyIdentity, revokeIdentity } from "./blockchain.js";

import {
  changed,
  notify,
  sendEmail,
  shareLink,
  weather,
  weatherForTourist,
  nearby,
  overrideWeather,
} from "./services.js";

import {
  coordinates,
  regionForLocation,
  validatePolygon,
  safetyScore,
  createAlert,
  updateLocation,
  checkWeather,
} from "./safety.js";

export const api = Router();

const managers = ["ADMIN", "SUPER_ADMIN"],
  operators = ["POLICE", ...managers];

const getTourist = (id) =>
  one(
    "SELECT t.*,u.name,u.email,d.status AS id_status,d.transaction_hash,d.chain_key,d.contract_address FROM tourists t JOIN users u ON u.id=t.user_id LEFT JOIN digital_ids d ON d.tourist_id=t.id WHERE t.id=$1",
    [Number(id)],
  );

const ownTourist = async (user) => {
  const t = await one("SELECT * FROM tourists WHERE user_id=$1", [user.id]);
  if (!t) fail(404, "Complete your tourist registration first.");
  return t;
};

const publicTourist = (t) => {
  const { kyc_cipher, kyc_hash, kyc_salt, ...safe } = t;
  return {
    ...safe,
    id_status:
      t.id_status === "REVOKED"
        ? "REVOKED"
        : t.id_status === "ACTIVE" &&
            new Date(t.trip_end).getTime() + 86400000 < Date.now()
          ? "EXPIRED"
          : t.id_status === "ACTIVE" &&
              new Date(t.trip_start).getTime() > Date.now()
            ? "NOT_YET_VALID"
            : t.id_status,
  };
};

const visibleTourist = (t, user) => {
  const safe = publicTourist(t);
  return user.role === "STAFF" ||
    (user.role === "POLICE" && user.region !== t.region) ||
    (!t.sharing && t.user_id !== user.id)
    ? {
        ...safe,
        lat: null,
        lng: null,
        accuracy: null,
        location_at: null,
        location_source: null,
        current_zones: [],
      }
    : safe;
};

const authorizeIncident = (user, record, tourist) => {
  if (user.role === "POLICE") {
    if (user.region !== record.region)
      fail(403, "Incident is outside your assigned region.");
    return;
  }
  authorizeTourist(user, tourist);
};
const regionFilter = (user, alias = "") =>
  user.role === "POLICE"
    ? { sql: `${alias}region=$1`, params: [user.region] }
    : { sql: "true", params: [] };

api.get("/health", (req, res) => res.json({ ok: true }));

api.get("/config", (req, res) =>
  res.json({
    demo: config.demo,
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
  }),
);

api.get(
  "/share/:token",
  asyncRoute(async (req, res) => {
    const link = await one(
      "SELECT * FROM share_links WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()",
      [hash(req.params.token)],
    );

    if (!link) fail(404, "This location link is invalid, expired or revoked.");
    const t = await getTourist(link.tourist_id);
    if (!t.sharing && !link.emergency) fail(410, "Location sharing is paused.");

    res.json({
      name: t.name.split(" ")[0],
      lat: t.lat,
      lng: t.lng,
      accuracy: t.accuracy,
      location_at: t.location_at,
      source: t.location_source,
      expires_at: link.expires_at,
      sharing: t.sharing,
      emergency: link.emergency,
    });
  }),
);

api.use(authenticate);

api.get(
  "/bootstrap",
  asyncRoute(async (req, res) => {
    const user = req.user;
    let sql = "true",
      params = [];

    if (user.role === "TOURIST") {
      sql = "t.user_id=$1";
      params = [user.id];
    } else if (user.role === "POLICE") {
      sql = "t.region=$1";
      params = [user.region];
    } else if (user.role === "STAFF") {
      sql = "t.issued_by=$1";
      params = [user.id];
    }

    const tourists = (
      await query(
        `SELECT t.*,u.name,u.email,d.status AS id_status,d.transaction_hash,d.chain_key,d.contract_address FROM tourists t JOIN users u ON u.id=t.user_id LEFT JOIN digital_ids d ON d.tourist_id=t.id WHERE ${sql} ORDER BY t.created_at DESC`,
        params,
      )
    ).map(publicTourist);

    const my = tourists.find((t) => t.user_id === user.id) || null;

    const alerts =
      user.role === "STAFF"
        ? []
        : await query(
            `SELECT a.*,u.name AS tourist_name,t.reference,officer.name AS officer_name FROM alerts a JOIN tourists t ON t.id=a.tourist_id JOIN users u ON u.id=t.user_id LEFT JOIN users officer ON officer.id=a.assigned_to WHERE ${user.role === "POLICE" ? "a.region=$1" : sql} ORDER BY a.created_at DESC LIMIT 300`,
            params,
          );

    const zones = await query(
        "SELECT * FROM risk_zones WHERE active=true ORDER BY id",
      ),
      scope = regionFilter(user, "c.");
    await Promise.all(
      zones.map(async (zone) => {
        const ring = zone.polygon.coordinates[0];
        zone.weather = await weather(
          ring.reduce((n, p) => n + p[1], 0) / ring.length,
          ring.reduce((n, p) => n + p[0], 0) / ring.length,
        );
      }),
    );
    const cases = operators.includes(user.role)
      ? await query(
          `SELECT c.*,u.name AS tourist_name,t.reference,o.name AS officer_name FROM missing_person_cases c JOIN tourists t ON t.id=c.tourist_id JOIN users u ON u.id=t.user_id JOIN users o ON o.id=c.officer_id WHERE ${scope.sql} ORDER BY c.updated_at DESC`,
          scope.params,
        )
      : [];

    const notifications = await query(
      "SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100",
      [user.id],
    );

    const broadcasts = managers.includes(user.role)
      ? await query(
          "SELECT * FROM broadcast_messages ORDER BY created_at DESC LIMIT 50",
        )
      : await query(
          "SELECT * FROM broadcast_messages WHERE region=$1 ORDER BY created_at DESC LIMIT 50",
          [user.region],
        );

    const officers = operators.includes(user.role)
      ? await query(
          `SELECT id,name,region FROM users WHERE role='POLICE' AND active=true ${user.role === "POLICE" ? "AND region=$1" : ""}`,
          user.role === "POLICE" ? [user.region] : [],
        )
      : [];

    const weatherData = await weatherForTourist(my);

    const contacts = my
        ? await query("SELECT * FROM emergency_contacts WHERE tourist_id=$1", [
            my.id,
          ])
        : [],
      itinerary = my
        ? await query(
            "SELECT * FROM itinerary WHERE tourist_id=$1 ORDER BY visit_date,id",
            [my.id],
          )
        : [];

    const visible = tourists.map((t) => visibleTourist(t, user));

    res.json({
      user: safeUser(user),
      tourists: visible,
      my,
      alerts,
      zones,
      cases,
      notifications,
      broadcasts,
      officers,
      weather: weatherData,
      contacts,
      itinerary,
      safety: safetyScore(my, zones, weatherData),
      demo: config.demo,
      storage: storageInfo(),
    });
  }),
);

const registration = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.email().optional(),
    password: z.string().min(8).max(128).optional(),
    phone: z.string().min(7).max(25),
    nationality: z.string().min(2).max(80),
    document: z.string().min(5).max(80),
    photo: z.string().max(700000).nullable().optional(),
    trip_start: z.iso.date(),
    trip_end: z.iso.date(),
    destinations: z.string().min(2).max(500),
    region: z.enum(["Jaipur", "Delhi", "Agra", "Udaipur"]),
    contact_name: z.string().min(2).max(100),
    contact_phone: z.string().min(7).max(25),
    contact_email: z.email(),
    contact_relation: z.string().min(2).max(50),
  })
  .refine((d) => d.trip_end >= d.trip_start, {
    message: "Trip end must be after trip start.",
    path: ["trip_end"],
  });

api.post(
  "/tourists",
  roles("TOURIST", "STAFF", ...managers),
  asyncRoute(async (req, res) => {
    const d = registration.parse(req.body);
    if (
      d.photo &&
      !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d.photo)
    )
      fail(400, "Photo must be a JPEG, PNG or WebP image.");

    const self = req.user.role === "TOURIST";
    if (
      self &&
      (await one("SELECT id FROM tourists WHERE user_id=$1", [req.user.id]))
    )
      fail(409, "You already have a tourist record.");
    if (!self && (!d.email || !d.password))
      fail(400, "Provide an email and temporary password.");

    const salt = randomToken(),
      digest = hash(
        JSON.stringify({ name: d.name, document: d.document, salt }),
      ),
      passwordHash = !self ? await bcrypt.hash(d.password, 12) : null;

    const t = await transaction(async (tx) => {
      let userId = req.user.id;

      if (!self) {
        const [u] = await tx.query(
          "INSERT INTO users(name,email,password_hash,role,region) VALUES($1,$2,$3,'TOURIST',$4) RETURNING id",
          [d.name, d.email.toLowerCase(), passwordHash, d.region],
        );
        userId = u.id;
      } else
        await tx.query("UPDATE users SET name=$1,region=$2 WHERE id=$3", [
          d.name,
          d.region,
          userId,
        ]);

      const [t] = await tx.query(
        "INSERT INTO tourists(user_id,issued_by,phone,nationality,photo,kyc_cipher,kyc_hash,kyc_salt,trip_start,trip_end,destinations,region) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *",
        [
          userId,
          self ? null : req.user.id,
          d.phone,
          d.nationality,
          d.photo || null,
          encrypt(d.document),
          digest,
          salt,
          d.trip_start,
          d.trip_end,
          d.destinations,
          d.region,
        ],
      );

      t.reference = `TR-${new Date().getFullYear()}-${String(t.id).padStart(5, "0")}`;
      await tx.query("UPDATE tourists SET reference=$1 WHERE id=$2", [
        t.reference,
        t.id,
      ]);
      await tx.query(
        "INSERT INTO emergency_contacts(tourist_id,name,phone,email,relation) VALUES($1,$2,$3,$4,$5)",
        [
          t.id,
          d.contact_name,
          d.contact_phone,
          d.contact_email,
          d.contact_relation,
        ],
      );
      return t;
    });

    let issuance = "CONFIRMED";
    try {
      await issueIdentity(t);
    } catch {
      issuance = "RETRY_REQUIRED";
    }
    await audit(req.user, "REGISTER_TOURIST", t.reference);
    changed(t.region, t.user_id);
    res
      .status(201)
      .json({ tourist: publicTourist(await getTourist(t.id)), issuance });
  }),
);

api.get(
  "/tourists/:id",
  asyncRoute(async (req, res) => {
    const t = await getTourist(req.params.id);
    authorizeTourist(req.user, t, { staff: true });
    await audit(req.user, "VIEW_TOURIST", t.reference);
    res.json({
      tourist: visibleTourist(t, req.user),
      document: decrypt(t.kyc_cipher),
      contacts: await query(
        "SELECT * FROM emergency_contacts WHERE tourist_id=$1",
        [t.id],
      ),
      history: req.user.role === "STAFF" ? [] : await locationHistory(t.id),
      itinerary: await query(
        "SELECT * FROM itinerary WHERE tourist_id=$1 ORDER BY visit_date",
        [t.id],
      ),
    });
  }),
);

api.post(
  "/tourists/:id/verify",
  asyncRoute(async (req, res) => {
    const t = await getTourist(req.params.id);
    authorizeTourist(req.user, t, { staff: true });
    const result = await verifyIdentity(t);
    await audit(req.user, "VERIFY_ID", t.reference);
    res.json(result);
  }),
);

api.post(
  "/tourists/:id/issue",
  roles("TOURIST", "STAFF", ...managers),
  asyncRoute(async (req, res) => {
    const t = await getTourist(req.params.id);
    authorizeTourist(req.user, t, { staff: true });
    if (t.id_status === "REVOKED")
      fail(409, "A revoked ID cannot be reissued.");
    await issueIdentity(t);
    await audit(req.user, "ISSUE_ID", t.reference);
    res.json({ ok: true });
  }),
);

api.post(
  "/tourists/:id/revoke",
  roles(...managers),
  asyncRoute(async (req, res) => {
    const t = await getTourist(req.params.id);
    if (!t) fail(404, "Tourist not found.");
    if (t.id_status === "REVOKED") fail(409, "ID already revoked.");
    const tx = await revokeIdentity(t);
    await audit(req.user, "REVOKE_ID", t.reference);
    changed(t.region, t.user_id);
    res.json({ transaction: tx });
  }),
);

api.patch(
  "/settings",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user),
      d = z
        .object({ sharing: z.boolean(), notifications_enabled: z.boolean() })
        .parse(req.body);
    await query(
      "UPDATE tourists SET sharing=$1,notifications_enabled=$2 WHERE id=$3",
      [d.sharing, d.notifications_enabled, t.id],
    );
    if (!d.sharing)
      await query(
        "UPDATE share_links SET revoked_at=now() WHERE tourist_id=$1 AND revoked_at IS NULL",
        [t.id],
      );
    await audit(
      req.user,
      d.sharing ? "SHARING_ENABLED" : "SHARING_DISABLED",
      t.reference,
    );
    changed(t.region, t.user_id);
    res.json({ ok: true });
  }),
);

api.post(
  "/contacts",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user),
      d = z
        .object({
          name: z.string().min(2).max(100),
          phone: z.string().min(7).max(25),
          email: z.email(),
          relation: z.string().min(2).max(50),
        })
        .parse(req.body);
    res.json(
      await one(
        "INSERT INTO emergency_contacts(tourist_id,name,phone,email,relation) VALUES($1,$2,$3,$4,$5) RETURNING *",
        [t.id, d.name, d.phone, d.email, d.relation],
      ),
    );
  }),
);

api.delete(
  "/contacts/:id",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user);
    await query(
      "DELETE FROM emergency_contacts WHERE id=$1 AND tourist_id=$2",
      [Number(req.params.id), t.id],
    );
    res.json({ ok: true });
  }),
);

const stopSchema = z.object({
  place: z.string().min(2).max(150),
  visit_date: z.iso.date(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  notes: z.string().max(1000).default(""),
  completed: z.boolean().default(false),
});

api.post(
  "/itinerary",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user),
      d = stopSchema.parse(req.body);
    res
      .status(201)
      .json(
        await one(
          "INSERT INTO itinerary(tourist_id,place,visit_date,lat,lng,notes,completed) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",
          [t.id, d.place, d.visit_date, d.lat, d.lng, d.notes, d.completed],
        ),
      );
  }),
);

api.patch(
  "/itinerary/:id",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user),
      d = stopSchema.parse(req.body);
    const item = await one(
      "UPDATE itinerary SET place=$1,visit_date=$2,lat=$3,lng=$4,notes=$5,completed=$6 WHERE id=$7 AND tourist_id=$8 RETURNING *",
      [
        d.place,
        d.visit_date,
        d.lat,
        d.lng,
        d.notes,
        d.completed,
        Number(req.params.id),
        t.id,
      ],
    );
    if (!item) fail(404, "Stop not found.");
    res.json(item);
  }),
);

api.delete(
  "/itinerary/:id",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user);
    await query("DELETE FROM itinerary WHERE id=$1 AND tourist_id=$2", [
      Number(req.params.id),
      t.id,
    ]);
    res.json({ ok: true });
  }),
);

api.post(
  "/location",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user);
    if (!t.sharing) fail(409, "Enable location sharing first.");
    await updateLocation(t, req.body, "GPS");
    res.json({ ok: true });
  }),
);

api.post(
  "/share",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user);
    if (!t.sharing) fail(409, "Enable sharing before creating a link.");
    const { hours } = z
      .object({ hours: z.number().min(1).max(24).default(2) })
      .parse(req.body);
    res.json(await shareLink(t, hours));
  }),
);

api.get(
  "/share-links",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user);
    res.json(
      await query(
        "SELECT id,expires_at,revoked_at,emergency,created_at FROM share_links WHERE tourist_id=$1 ORDER BY created_at DESC LIMIT 20",
        [t.id],
      ),
    );
  }),
);

api.delete(
  "/share-links/:id",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user);
    await query(
      "UPDATE share_links SET revoked_at=now() WHERE id=$1 AND tourist_id=$2",
      [Number(req.params.id), t.id],
    );
    res.json({ ok: true });
  }),
);

api.post(
  "/sos",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    const t = await ownTourist(req.user),
      d = z
        .object({
          silent: z.boolean().default(false),
          location: coordinates.nullable().optional(),
          message: z
            .string()
            .max(1000)
            .default("Emergency assistance requested by the tourist."),
        })
        .parse(req.body);

    let alert = await one(
      "SELECT * FROM alerts WHERE tourist_id=$1 AND type='PANIC' AND status!='RESOLVED'",
      [t.id],
    );
    if (alert) return res.json({ alert, duplicate: true });

    const incidentRegion = d.location
      ? regionForLocation(
          await query("SELECT * FROM risk_zones WHERE active=true"),
          d.location.lat,
          d.location.lng,
          t.region,
        )
      : t.region;
    try {
      alert = await createAlert(
        { ...t, region: incidentRegion },
        {
          type: "PANIC",
          severity: "HIGH",
          title: d.silent
            ? "Silent assistance request"
            : "Emergency assistance requested",
          message: d.message,
          silent: d.silent,
          ...(d.location ? { ...d.location, location_at: new Date() } : {}),
        },
      );
    } catch (e) {
      if (e.code === "23505")
        return res.json({
          alert: await one(
            "SELECT * FROM alerts WHERE tourist_id=$1 AND type='PANIC' AND status!='RESOLVED'",
            [t.id],
          ),
          duplicate: true,
        });
      throw e;
    }

    if (d.location)
      await query(
        "UPDATE tourists SET lat=$1,lng=$2,accuracy=$3,location_at=now(),location_source='SOS',region=$5 WHERE id=$4",
        [
          d.location.lat,
          d.location.lng,
          d.location.accuracy ?? null,
          t.id,
          incidentRegion,
        ],
      );

    if (d.location && incidentRegion !== t.region) {
      await query("UPDATE users SET region=$1 WHERE id=$2", [
        incidentRegion,
        t.user_id,
      ]);
      changed(t.region, t.user_id);
      changed(incidentRegion, t.user_id);
    }
    const link = await shareLink(t, 2, true),
      contacts = await query(
        "SELECT * FROM emergency_contacts WHERE tourist_id=$1",
        [t.id],
      ),
      delivery = [];

    for (const c of contacts)
      delivery.push(
        await sendEmail(
          c.email,
          "Tourist safety: emergency alert",
          `${req.user.name} requested assistance. Alert #${alert.id}. Last shared location: ${link.url}. Student prototype: no external emergency service is dispatched automatically.`,
        ),
      );

    await audit(req.user, "SOS_CREATED", alert.id);
    res.status(201).json({ alert, delivery });
  }),
);

api.get(
  "/alerts/:id",
  roles(...operators, "TOURIST"),
  asyncRoute(async (req, res) => {
    const a = await one("SELECT * FROM alerts WHERE id=$1", [
      Number(req.params.id),
    ]);
    if (!a) fail(404, "Alert not found.");
    const t = await getTourist(a.tourist_id);
    authorizeIncident(req.user, a, t);
    res.json({
      alert: a,
      tourist: visibleTourist(t, req.user),
      updates: await query(
        "SELECT a.*,u.name AS author FROM alert_updates a LEFT JOIN users u ON u.id=a.user_id WHERE alert_id=$1 ORDER BY created_at,id",
        [a.id],
      ),
      nearby: a.lat != null ? await nearby(a.lat, a.lng) : { places: [] },
    });
  }),
);

api.patch(
  "/alerts/:id",
  roles(...operators),
  asyncRoute(async (req, res) => {
    const a = await one("SELECT * FROM alerts WHERE id=$1", [
      Number(req.params.id),
    ]);
    if (!a) fail(404, "Alert not found.");
    const t = await getTourist(a.tourist_id);
    authorizeIncident(req.user, a, t);

    const d = z
        .object({
          status: z.enum(["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED"]),
          assigned_to: z.number().int().positive().nullable(),
          note: z.string().min(3).max(2000),
        })
        .parse(req.body),
      transitions = {
        NEW: ["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED"],
        ASSIGNED: ["ASSIGNED", "IN_PROGRESS", "RESOLVED"],
        IN_PROGRESS: ["IN_PROGRESS", "RESOLVED"],
        RESOLVED: ["RESOLVED"],
      };
    if (!transitions[a.status].includes(d.status))
      fail(409, "This status transition is not allowed.");

    if (["ASSIGNED", "IN_PROGRESS"].includes(d.status) && !d.assigned_to)
      fail(400, "Choose a responding officer.");
    if (
      d.assigned_to &&
      !(await one(
        "SELECT id FROM users WHERE id=$1 AND role='POLICE' AND active=true AND region=$2",
        [d.assigned_to, a.region],
      ))
    )
      fail(400, "Choose an active officer assigned to this region.");

    await query(
      "UPDATE alerts SET status=$1,assigned_to=$2,acknowledged_at=CASE WHEN $1!='NEW' THEN COALESCE(acknowledged_at,now()) ELSE acknowledged_at END,resolved_at=CASE WHEN $1='RESOLVED' THEN COALESCE(resolved_at,now()) ELSE resolved_at END WHERE id=$3",
      [d.status, d.assigned_to, a.id],
    );
    await query(
      "INSERT INTO alert_updates(alert_id,user_id,status,note) VALUES($1,$2,$3,$4)",
      [a.id, req.user.id, d.status, d.note],
    );
    await audit(req.user, "UPDATE_ALERT", a.id, { status: d.status });
    if (!a.silent)
      await notify(
        t.user_id,
        "Incident response update",
        `Alert #${a.id}: ${d.status.replaceAll("_", " ")}. ${d.note}`,
        "INFO",
      );
    changed(a.region, t.user_id);
    res.json({ ok: true });
  }),
);

api.post(
  "/zones",
  roles(...managers),
  asyncRoute(async (req, res) => {
    const d = z
        .object({
          name: z.string().min(3).max(100),
          region: z.enum(["Jaipur", "Delhi", "Agra", "Udaipur"]),
          level: z.enum(["SAFE", "CAUTION", "RESTRICTED"]),
          description: z.string().max(1000),
          polygon: z.any(),
        })
        .parse(req.body),
      p = validatePolygon(d.polygon);
    const zone = await one(
      "INSERT INTO risk_zones(name,region,level,description,polygon,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
      [
        d.name,
        d.region,
        d.level,
        d.description,
        JSON.stringify(p),
        req.user.id,
      ],
    );
    await audit(req.user, "CREATE_ZONE", zone.id);
    changed(d.region, req.user.id);
    res.status(201).json(zone);
  }),
);

api.patch(
  "/zones/:id",
  roles(...managers),
  asyncRoute(async (req, res) => {
    const d = z
        .object({
          name: z.string().min(3).max(100),
          level: z.enum(["SAFE", "CAUTION", "RESTRICTED"]),
          description: z.string().max(1000),
          polygon: z.any().optional(),
        })
        .parse(req.body),
      zone = await one("SELECT * FROM risk_zones WHERE id=$1", [
        Number(req.params.id),
      ]);
    if (!zone) fail(404, "Zone not found.");
    await query(
      "UPDATE risk_zones SET name=$1,level=$2,description=$3,polygon=$4,updated_at=now() WHERE id=$5",
      [
        d.name,
        d.level,
        d.description,
        JSON.stringify(d.polygon ? validatePolygon(d.polygon) : zone.polygon),
        zone.id,
      ],
    );
    await audit(req.user, "UPDATE_ZONE", zone.id);
    changed(zone.region, req.user.id);
    res.json({ ok: true });
  }),
);

api.delete(
  "/zones/:id",
  roles(...managers),
  asyncRoute(async (req, res) => {
    const zone = await one(
      "UPDATE risk_zones SET active=false WHERE id=$1 RETURNING *",
      [Number(req.params.id)],
    );
    if (!zone) fail(404, "Zone not found.");
    await audit(req.user, "DELETE_ZONE", zone.id);
    changed(zone.region, req.user.id);
    res.json({ ok: true });
  }),
);

api.post(
  "/cases",
  roles(...operators),
  asyncRoute(async (req, res) => {
    const d = z
        .object({
          tourist_id: z.number().int(),
          officer_id: z.number().int(),
          title: z.string().min(3).max(150),
          description: z.string().min(5).max(3000),
          last_seen_at: z
            .string()
            .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid timestamp"),
          last_location: z.string().min(3).max(300),
        })
        .parse(req.body),
      t = await getTourist(d.tourist_id);
    authorizeTourist(req.user, t);

    if (
      !(await one(
        "SELECT id FROM users WHERE id=$1 AND active=true AND role='POLICE' AND region=$2",
        [d.officer_id, t.region],
      ))
    )
      fail(400, "Select an officer in the tourist region.");
    const c = await one(
      "INSERT INTO missing_person_cases(tourist_id,officer_id,region,title,description,last_seen_at,last_location) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",
      [
        t.id,
        d.officer_id,
        t.region,
        d.title,
        d.description,
        d.last_seen_at,
        d.last_location,
      ],
    );
    await query(
      "INSERT INTO case_updates(case_id,user_id,note,status) VALUES($1,$2,$3,'OPEN')",
      [c.id, req.user.id, "Case opened. " + d.description],
    );
    await audit(req.user, "OPEN_CASE", c.id);
    changed(t.region, t.user_id);
    res.status(201).json(c);
  }),
);

api.get(
  "/cases/:id",
  roles(...operators),
  asyncRoute(async (req, res) => {
    const c = await one("SELECT * FROM missing_person_cases WHERE id=$1", [
      Number(req.params.id),
    ]);
    if (!c) fail(404, "Case not found.");
    authorizeIncident(req.user, c, await getTourist(c.tourist_id));
    res.json({
      case: c,
      updates: await query(
        "SELECT c.*,u.name AS author FROM case_updates c JOIN users u ON u.id=c.user_id WHERE case_id=$1 ORDER BY created_at,id",
        [c.id],
      ),
    });
  }),
);

api.patch(
  "/cases/:id",
  roles(...operators),
  asyncRoute(async (req, res) => {
    const c = await one("SELECT * FROM missing_person_cases WHERE id=$1", [
      Number(req.params.id),
    ]);
    if (!c) fail(404, "Case not found.");
    const t = await getTourist(c.tourist_id);
    authorizeIncident(req.user, c, t);
    const d = z
        .object({
          status: z.enum(["OPEN", "INVESTIGATING", "RESOLVED", "CLOSED"]),
          note: z.string().min(3).max(3000),
        })
        .parse(req.body),
      transitions = {
        OPEN: ["OPEN", "INVESTIGATING", "RESOLVED"],
        INVESTIGATING: ["INVESTIGATING", "RESOLVED"],
        RESOLVED: ["RESOLVED", "CLOSED", "INVESTIGATING"],
        CLOSED: ["CLOSED"],
      };
    if (!transitions[c.status].includes(d.status))
      fail(409, "Invalid case status transition.");
    await query(
      "UPDATE missing_person_cases SET status=$1,updated_at=now() WHERE id=$2",
      [d.status, c.id],
    );
    await query(
      "INSERT INTO case_updates(case_id,user_id,note,status) VALUES($1,$2,$3,$4)",
      [c.id, req.user.id, d.note, d.status],
    );
    await audit(req.user, "UPDATE_CASE", c.id);
    changed(c.region, t.user_id);
    res.json({ ok: true });
  }),
);

api.post(
  "/broadcasts",
  roles(...managers),
  asyncRoute(async (req, res) => {
    const d = z
        .object({
          title: z.string().min(3).max(150),
          message: z.string().min(5).max(2000),
          region: z.enum(["Jaipur", "Delhi", "Agra", "Udaipur"]),
          severity: z.enum(["INFO", "WARNING", "DANGER"]),
        })
        .parse(req.body),
      row = await one(
        "INSERT INTO broadcast_messages(title,message,region,severity,created_by) VALUES($1,$2,$3,$4,$5) RETURNING *",
        [d.title, d.message, d.region, d.severity, req.user.id],
      );
    const recipients = await query(
      "SELECT user_id FROM tourists WHERE region=$1",
      [d.region],
    );
    for (const t of recipients)
      await notify(t.user_id, d.title, d.message, d.severity);
    await audit(req.user, "BROADCAST", row.id, {
      recipients: recipients.length,
    });
    changed(d.region, req.user.id);
    res.json({ count: recipients.length });
  }),
);

api.patch(
  "/notifications/read",
  asyncRoute(async (req, res) => {
    await query(
      "UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL",
      [req.user.id],
    );
    res.json({ ok: true });
  }),
);

api.get(
  "/nearby",
  asyncRoute(async (req, res) => {
    const d = coordinates.parse({
      lat: Number(req.query.lat),
      lng: Number(req.query.lng),
    });
    res.json(await nearby(d.lat, d.lng, req.query.live === "true"));
  }),
);

api.get(
  "/weather",
  asyncRoute(async (req, res) => {
    const d = coordinates.parse({
      lat: Number(req.query.lat),
      lng: Number(req.query.lng),
    });
    res.json(await weather(d.lat, d.lng));
  }),
);

api.get(
  "/users",
  roles(...managers),
  asyncRoute(async (req, res) =>
    res.json(
      await query(
        "SELECT id,name,email,role,region,active,created_at FROM users ORDER BY id",
      ),
    ),
  ),
);

api.post(
  "/users",
  roles("SUPER_ADMIN"),
  asyncRoute(async (req, res) => {
    const d = z
        .object({
          name: z.string().min(2).max(100),
          email: z.email(),
          password: z.string().min(8).max(128),
          role: z.enum(["POLICE", "STAFF", "ADMIN", "SUPER_ADMIN"]),
          region: z.enum(["Jaipur", "Delhi", "Agra", "Udaipur"]),
        })
        .parse(req.body),
      u = await one(
        "INSERT INTO users(name,email,password_hash,role,region) VALUES($1,$2,$3,$4,$5) RETURNING id",
        [
          d.name,
          d.email.toLowerCase(),
          await bcrypt.hash(d.password, 12),
          d.role,
          d.region,
        ],
      );
    await audit(req.user, "CREATE_USER", u.id);
    res.status(201).json(u);
  }),
);

api.patch(
  "/users/:id",
  roles("SUPER_ADMIN"),
  asyncRoute(async (req, res) => {
    const d = z.object({ active: z.boolean() }).parse(req.body);
    if (Number(req.params.id) === req.user.id)
      fail(400, "You cannot disable your own account.");
    const u = await one(
      "UPDATE users SET active=$1,token_version=token_version+1 WHERE id=$2 RETURNING id",
      [d.active, Number(req.params.id)],
    );
    if (!u) fail(404, "User not found.");
    req.app
      .get("io")
      .in("user:" + u.id)
      .disconnectSockets(true);
    await audit(req.user, "USER_STATUS", u.id, d);
    res.json({ ok: true });
  }),
);

api.get(
  "/audit",
  roles(...managers),
  asyncRoute(async (req, res) =>
    res.json(
      await query(
        "SELECT a.*,u.name AS actor FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 250",
      ),
    ),
  ),
);

api.get(
  "/outbox",
  roles(...managers),
  asyncRoute(async (req, res) =>
    res.json(
      (
        await query(
          "SELECT * FROM email_outbox ORDER BY created_at DESC LIMIT 100",
        )
      ).map((row) =>
        /reset|verify your tourist account/i.test(row.subject)
          ? {
              ...row,
              body: "Authentication message content is hidden for account security.",
            }
          : row,
      ),
    ),
  ),
);

api.post(
  "/push-subscription",
  asyncRoute(async (req, res) => {
    const d = z
        .object({
          endpoint: z.url().startsWith("https://"),
          keys: z.object({
            p256dh: z.string().max(300),
            auth: z.string().max(100),
          }),
        })
        .parse(req.body),
      host = new URL(d.endpoint).hostname;
    if (
      ![
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
      ].some((h) => host === h || host.endsWith("." + h))
    )
      fail(400, "Unsupported push service.");
    await query(
      "INSERT INTO push_subscriptions(user_id,endpoint,subscription) VALUES($1,$2,$3) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,subscription=excluded.subscription",
      [req.user.id, d.endpoint, JSON.stringify(d)],
    );
    res.json({ ok: true });
  }),
);

api.post(
  "/demo/scenario",
  roles("TOURIST"),
  asyncRoute(async (req, res) => {
    if (!config.demo) fail(404, "Demo mode is disabled.");
    const t = await ownTourist(req.user),
      { scenario } = z
        .object({
          scenario: z.enum([
            "SAFE",
            "CAUTION",
            "RESTRICTED",
            "WEATHER",
            "CLEAR",
          ]),
        })
        .parse(req.body);
    if (!t.sharing)
      fail(409, "Enable location sharing to run a location demo.");
    const points = {
        SAFE: [26.9255, 75.823],
        CAUTION: [26.9215, 75.827],
        RESTRICTED: [26.9275, 75.832],
        WEATHER: [26.9239, 75.8267],
        CLEAR: [26.9239, 75.8267],
      },
      [lat, lng] = points[scenario];
    await updateLocation(t, { lat, lng, accuracy: 12 }, "DEMO");
    if (["WEATHER", "CLEAR"].includes(scenario)) {
      overrideWeather(lat, lng, scenario === "WEATHER", String(t.id));
      await checkWeather(await getTourist(t.id));
    }
    res.json({ ok: true });
  }),
);

api.get(
  "/reports.csv",
  roles(...operators),
  asyncRoute(async (req, res) => {
    const scope = regionFilter(req.user, "a."),
      rows = await query(
        `SELECT a.id,t.reference,a.type,a.status,a.region,a.created_at,a.acknowledged_at,a.resolved_at FROM alerts a JOIN tourists t ON t.id=a.tourist_id WHERE ${scope.sql} ORDER BY a.created_at DESC`,
        scope.params,
      ),
      fields = [
        "id",
        "reference",
        "type",
        "status",
        "region",
        "created_at",
        "acknowledged_at",
        "resolved_at",
      ];
    const escape = (v) =>
      '"' +
      String(v ?? "")
        .replace(/^[=+@-]/, "'")
        .replaceAll('"', '""') +
      '"';
    await audit(req.user, "EXPORT_ALERTS", "reports");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="tourist-safety-alerts.csv"',
    );
    res
      .type("text/csv")
      .send(
        [
          fields.join(","),
          ...rows.map((r) => fields.map((f) => escape(r[f])).join(",")),
        ].join("\r\n"),
      );
  }),
);
