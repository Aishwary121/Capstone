import bcrypt from "bcryptjs";
import { encrypt, hash, randomToken } from "./config.js";
import { query, one } from "./db.js";
import { issueIdentity } from "./blockchain.js";
const day = (n) =>
  new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
export async function seed() {
  if (await one("SELECT key FROM app_meta WHERE key='seeded'")) return;
  const password = await bcrypt.hash("Capstone@123", 12);
  const accounts = [
    ["Aarav Sharma", "tourist@demo.in", "TOURIST", "Jaipur"],
    ["Inspector Meera Singh", "police@demo.in", "POLICE", "Jaipur"],
    ["Ananya Rao", "admin@demo.in", "ADMIN", "Jaipur"],
    ["Vikram Joshi", "staff@demo.in", "STAFF", "Jaipur"],
    ["System Administrator", "super@demo.in", "SUPER_ADMIN", "Jaipur"],
    ["Inspector Kabir Verma", "police.delhi@demo.in", "POLICE", "Delhi"],
  ];
  for (const [name, email, role, region] of accounts)
    await query(
      "INSERT INTO users(name,email,password_hash,role,region) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO NOTHING",
      [name, email, password, role, region],
    );
  const staff = await one("SELECT id FROM users WHERE email='staff@demo.in'");
  const people = [
    ["Aarav Sharma", "tourist@demo.in", 26.9239, 75.8267],
    ["Priya Nair", "priya@demo.in", 26.9198, 75.8221],
    ["Rohan Kapoor", "rohan@demo.in", 26.9272, 75.829],
    ["Emma Wilson", "emma@demo.in", 26.9174, 75.8128],
    ["Aditya Menon", "aditya@demo.in", 26.9325, 75.8279],
    ["Sara Khan", "sara@demo.in", 26.9155, 75.8205],
    ["Daniel Lee", "daniel@demo.in", 26.922, 75.819],
    ["Neha Patel", "neha@demo.in", 26.929, 75.823],
  ];
  for (let i = 0; i < people.length; i++) {
    const [name, email, lat, lng] = people[i];
    let user = await one("SELECT * FROM users WHERE email=$1", [email]);
    if (!user)
      user = await one(
        "INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'TOURIST') RETURNING *",
        [name, email, password],
      );
    const salt = randomToken(),
      mock = `DEMO-PASSPORT-${1000 + i}`;
    const digest = hash(JSON.stringify({ name, document: mock, salt }));
    let tourist = await one("SELECT * FROM tourists WHERE user_id=$1", [
      user.id,
    ]);
    if (!tourist)
      tourist = await one(
        "INSERT INTO tourists(user_id,issued_by,reference,phone,nationality,kyc_cipher,kyc_hash,kyc_salt,trip_start,trip_end,destinations,sharing,lat,lng,accuracy,location_at,location_source) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true,$12,$13,15,now(),$14) RETURNING *",
        [
          user.id,
          staff.id,
          `TR-${new Date().getFullYear()}-${String(i + 1).padStart(5, "0")}`,
          `+91 90000 1000${i}`,
          i === 3 ? "United Kingdom" : i === 6 ? "Singapore" : "India",
          encrypt(mock),
          digest,
          salt,
          day(-2),
          day(i === 7 ? -1 : 8),
          "Jaipur, Amer Fort, Old City",
          lat,
          lng,
          "DEMO",
        ],
      );
    if (
      !(await one("SELECT id FROM emergency_contacts WHERE tourist_id=$1", [
        tourist.id,
      ]))
    )
      await query(
        "INSERT INTO emergency_contacts(tourist_id,name,phone,email,relation) VALUES($1,$2,$3,$4,$5)",
        [
          tourist.id,
          "Family contact",
          "+91 90000 00000",
          `family${i + 1}@example.test`,
          "Family",
        ],
      );
    await issueIdentity(tourist);
    if (
      !(await one("SELECT id FROM itinerary WHERE tourist_id=$1", [tourist.id]))
    )
      for (let j = 0; j < 3; j++) {
        const place = [
          ["Hawa Mahal", 26.9239, 75.8267],
          ["City Palace", 26.9258, 75.8237],
          ["Amer Fort", 26.9855, 75.8513],
        ][j];
        await query(
          "INSERT INTO itinerary(tourist_id,place,visit_date,lat,lng,notes) VALUES($1,$2,$3,$4,$5,$6)",
          [
            tourist.id,
            place[0],
            day(j),
            place[1],
            place[2],
            j === 0
              ? "Morning visit. Carry drinking water."
              : "Allow time for local travel.",
          ],
        );
      }
    for (let j = 0; j < 6; j++)
      await query(
        "INSERT INTO location_history(tourist_id,lat,lng,accuracy,source,recorded_at) VALUES($1,$2,$3,15,'DEMO',now()-($4 * interval '5 minutes'))",
        [tourist.id, lat - j * 0.0004, lng - j * 0.0003, j],
      );
  }
  const admin = await one("SELECT id FROM users WHERE role='ADMIN' LIMIT 1");
  const square = (x, y, dx, dy) => ({
    type: "Polygon",
    coordinates: [
      [
        [x, y],
        [x + dx, y],
        [x + dx, y + dy],
        [x, y + dy],
        [x, y],
      ],
    ],
  });
  const zones = [
    [
      "City Palace visitor precinct",
      "SAFE",
      "Marked visitor area with a tourist assistance desk.",
      square(75.8215, 26.9245, 0.0035, 0.002),
    ],
    [
      "Old City market corridor",
      "CAUTION",
      "Heavy pedestrian traffic. Keep valuables secure.",
      square(75.8247, 26.9205, 0.005, 0.0022),
    ],
    [
      "Riverfront construction area",
      "RESTRICTED",
      "Construction access is restricted. Return to the marked visitor route.",
      square(75.83, 26.926, 0.004, 0.003),
    ],
  ];
  for (const [name, level, description, polygon] of zones)
    if (!(await one("SELECT id FROM risk_zones WHERE name=$1", [name])))
      await query(
        "INSERT INTO risk_zones(name,region,level,description,polygon,created_by) VALUES($1,$2,$3,$4,$5,$6)",
        [name, "Jaipur", level, description, JSON.stringify(polygon), admin.id],
      );
  const tourists = await query("SELECT * FROM tourists ORDER BY id");
  const officer = await one(
    "SELECT id FROM users WHERE email='police@demo.in'",
  );
  const incidents = [
    [
      "GEOFENCE",
      "MEDIUM",
      "Caution zone entered",
      "Tourist entered Old City market corridor.",
      "NEW",
      1,
    ],
    [
      "PANIC",
      "HIGH",
      "Assistance requested",
      "Tourist reported feeling unwell near the visitor centre.",
      "IN_PROGRESS",
      3,
    ],
    [
      "WEATHER",
      "MEDIUM",
      "High wind advisory",
      "Earlier weather advisory; conditions have improved.",
      "RESOLVED",
      4,
    ],
    [
      "GEOFENCE",
      "HIGH",
      "Restricted zone entered",
      "Tourist redirected from construction access.",
      "RESOLVED",
      2,
    ],
    [
      "PANIC",
      "HIGH",
      "Lost travel group",
      "Tourist reunited with their group.",
      "RESOLVED",
      5,
    ],
  ];
  for (let i = 0; i < incidents.length; i++) {
    const [type, severity, title, message, status, index] = incidents[i];
    const t = tourists[index];
    if (await one("SELECT id FROM alerts WHERE title=$1", [title])) continue;
    const a = await one(
      "INSERT INTO alerts(tourist_id,type,severity,title,message,region,lat,lng,accuracy,location_at,status,assigned_to,created_at,acknowledged_at,resolved_at) VALUES($1,$2,$3,$4,$5,'Jaipur',$6,$7,15,now(),$8,$9,now()-($10 * interval '1 hour'),$11,$12) RETURNING *",
      [
        t.id,
        type,
        severity,
        title,
        message,
        t.lat,
        t.lng,
        status,
        status === "NEW" ? null : officer.id,
        i + 1,
        status === "NEW"
          ? null
          : new Date(Date.now() - (i + 1) * 3600000 + 240000),
        status === "RESOLVED" ? new Date(Date.now() - i * 3600000) : null,
      ],
    );
    await query(
      "INSERT INTO alert_updates(alert_id,user_id,status,note,created_at) VALUES($1,$2,$3,$4,$5)",
      [a.id, officer.id, status, message, a.created_at],
    );
  }
  const c = await one(
    "INSERT INTO missing_person_cases(tourist_id,officer_id,region,title,description,last_seen_at,last_location,status) VALUES($1,$2,'Jaipur','Travel group separation','Family reported losing contact during a crowded market visit.',now()-interval '2 hours','Bapu Bazaar, Jaipur','INVESTIGATING') RETURNING id",
    [tourists[6].id, officer.id],
  );
  await query(
    "INSERT INTO case_updates(case_id,user_id,note,status) VALUES($1,$2,'Contacted the hotel desk and checked the last shared route.','INVESTIGATING')",
    [c.id, officer.id],
  );
  await query(
    "INSERT INTO broadcast_messages(title,message,region,severity,created_by) VALUES('Welcome to Jaipur','Keep your digital ID accessible and use marked visitor routes.','Jaipur','INFO',$1)",
    [admin.id],
  );
  for (const t of tourists)
    await query(
      "INSERT INTO notifications(user_id,title,message,kind) VALUES($1,'Your trip is protected','Your digital tourist ID is ready. Review sharing preferences before your next visit.','INFO')",
      [t.user_id],
    );
  await query("INSERT INTO app_meta(key,value) VALUES('seeded','true')");
}
