# Tourist Safety Capstone

**Smart Tourist Safety Monitoring & Incident Response System using Geo-Fencing and Blockchain-based Digital ID**

A complete local student prototype with five roles, persistent PostgreSQL data, an actual local EVM smart contract, responsive React screens and seeded Jaipur scenarios. The interface uses a restrained navy/white institutional design. It has no government affiliation and does not dispatch external emergency services.

## Start locally

Requires **Node.js 22.12 or newer** and npm. Tested in this workspace with Node 24.14.0 on Windows.

```powershell
cd "C:\Users\aishm\OneDrive\Desktop\Capstone"
npm install
npm run dev
```

Open **http://localhost:5173**. The API runs at **http://localhost:4100**. Keep the terminal running. Stop with **Ctrl+C**. Alternatively, double-click `START-DEMO.bat`.

Dependencies are already installed in the current workspace. The first startup initializes the local database, deploys the Solidity contract and issues the sample IDs; allow approximately 10–30 seconds. Later startups reuse saved data.

**No API keys, Docker, MetaMask, cloud account or payment card is needed for the demo.** Internet is needed for package installation and OpenStreetMap base-map tiles. The application and its zone/position overlays continue to work if map tiles are unavailable.

Do not start two API processes against the same local data directory. If a port is busy, stop the previous project terminal; never kill an unrelated process. Port 4000 is deliberately not used because it was already occupied on this computer.

## Demo accounts

All sample accounts use **`Capstone@123`**.

| Role | Email | Main actions |
| --- | --- | --- |
| Tourist | `tourist@demo.in` | View ID, itinerary, safety map, GPS, SOS, sharing and notifications |
| Police | `police@demo.in` | Jaipur incident queue, officer response, registry and cases |
| Tourism admin | `admin@demo.in` | Analytics, risk zones, advisories, registry and audit |
| Entry staff | `staff@demo.in` | Register tourists, issue IDs and inspect own issued records |
| Super admin | `super@demo.in` | All administrative screens plus department account management |
| Delhi police | `police.delhi@demo.in` | Demonstrate regional access restrictions |

The sign-in page has demo-account shortcuts. Use a normal browser window for the tourist and an **InPrivate/incognito window** for police so their sessions do not overwrite each other. Tabs in the same browser profile share the login cookie.

## Implemented features

- Email/password authentication, mock OTP signup, password reset, HTTP-only JWT cookies, server-side role/region checks and session invalidation.
- Tourist/staff registration, optional photo, encrypted mock identity field, trip dates and emergency contacts.
- Solidity `issueID`, `verifyID`, `getIDDetails`, `revokeID`; persisted local Ganache blockchain; real transaction receipts; QR generation, camera preview/device selection, QR image upload and manual-reference lookup; expiry and future-validity handling.
- Tourist dashboard, explainable rule-based safety indicator, itinerary create/edit/delete and visited states.
- Leaflet map, OpenStreetMap tiles, polygon risk zones, admin polygon drawing/editing/deactivation, marker clustering, heatmap and historical routes.
- Opt-in GPS updates every 30 seconds while browser execution is active; timestamp/accuracy/source labels; geofence alerts with a 10-minute duplicate cooldown.
- SOS countdown/cancel, silent SOS, duplicate prevention, location fallback, emergency-contact email recording/delivery and officer acknowledgement/assignment/resolution timeline.
- Expiring/revocable family links with no login, consent checks and minimal location payloads.
- Nearby help categories, distances and external directions; sample data by default and a live Overpass fetch action.
- GPS-based Open-Meteo current weather (optional OpenWeather), cached readings, weather risk thresholds, zone weather indicators and isolated simulated severe-weather scenarios.
- Police/admin incident tables with search, sorting, status/type/date filters, CSV export and response statistics.
- Missing-person cases with investigation notes, permitted status transitions and authored timelines.
- Regional advisory broadcasts and persistent notification inboxes; Socket.io updates; browser notifications and optional Web Push.
- User access controls, audit trail and email outbox with authentication-message contents redacted.

## What is live, local, or simulated?

| Capability | Default local behavior | Optional integration |
| --- | --- | --- |
| Structured database | Persistent **PostgreSQL via PGlite** in `server/data/postgres` | `DATABASE_URL` uses a PostgreSQL/Supabase database |
| Location/weather logs | PostgreSQL fallback tables | `MONGODB_URI` uses MongoDB collections with TTL indexes |
| Blockchain | Actual local Ganache EVM, chain ID 1337; persistent chain and contract | No public testnet required or configured |
| GPS | Real browser coordinates when you explicitly start GPS | Browser permission and secure context required |
| Demo movement | Explicitly labeled Jaipur sample positions | Scenario buttons on Safety map |
| Weather | Open-Meteo for GPS coordinates; labeled samples for explicit demo positions | Optional `OPENWEATHER_API_KEY` for current weather, not One Call |
| Nearby places | Labeled fictional sample assistance locations | “Fetch live nearby places” uses Overpass/OSM |
| Email | Local outbox only; nothing externally sent | SMTP settings enable Nodemailer delivery |
| OTP | Demo code shown in UI | Email transport when demo mode is disabled |
| Browser alerts | In-app Socket.io and optional browser notifications | VAPID keys enable push service subscription |

Free service limits and availability depend on the provider. There is no automatic subscription or paid account creation. GPS weather requires internet but no API key. Optional OpenWeather, SMTP, hosted PostgreSQL/MongoDB and push require your own configuration; external credentials were not used in testing.

## Configuration

The application runs without `.env`. To customize it:

```powershell
Copy-Item .env.example .env
```

Edit only the settings you need. Never commit `.env`, local data, private keys or real personal information. Random JWT and AES-GCM secrets are generated once in `server/data/secrets.json`; keep this file with database backups or encrypted identity values cannot be decrypted.

- GPS weather uses [Open-Meteo](https://open-meteo.com/en/docs) current model conditions without an API key (internet required; free API for this noncommercial educational demo). Weather follows shared device coordinates, never the registration region. The card shows coordinates, source and weather timestamp. Start device GPS in Settings or use the weather card button; positions update every 30 seconds while the browser is active. Same-area weather is cached for 15 minutes per 0.01-degree cell; changing area fetches that area. Missing GPS/provider failures are labeled, with no sample fallback. City names are displayed only when supplied by a provider.
- `OPENWEATHER_API_KEY`: optional alternative provider using `/data/2.5/weather`. Explicit simulated tourist positions/scenarios retain labeled sample weather in a separate per-tourist cache; switching to GPS always uses the live provider.
- `SMTP_*`: set your SMTP host, username/password and sender. Gmail requires an appropriate app password/account setup. Delivery failure does not discard the incident.
- `DATABASE_URL`: use a direct PostgreSQL or supported Supabase connection string. The SQL schema initializes automatically. Authentication remains owned by Express, not Supabase Auth.
- `MONGODB_URI`: optional. Collections are `LocationHistory` and `WeatherLogs` in database `tourist_safety`.
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`: generate with `npx web-push generate-vapid-keys`, then enable browser notifications from Settings.
- `APP_URL`: the browser-visible origin, used for secure cookies, origin validation and share/reset links. If opening from a phone, set it to your actual preview origin and restart. Real phone GPS generally requires HTTPS; ordinary LAN HTTP is insufficient. Desktop localhost works.
- `DEMO_MODE=false`: hides demo shortcuts/OTP/scenario endpoints and skips sample seeding. Configure identity provisioning and SMTP before using an empty non-demo database. This is a capstone prototype, not a certified emergency system.

## Production-style local build

```powershell
npm run build
npm start
```

Open **http://localhost:4100**. Express serves the built SPA and API together. If `.env` explicitly sets `APP_URL`, set it to `http://localhost:4100` for this mode. Rebuild after frontend edits.

## Verification

```powershell
npm test
# With npm run dev active in another terminal:
npm run test:ui
npm run test:qr
npm run test:realtime
```

`npm test` starts an isolated API/database/blockchain on port 4101 and tests access boundaries, registration, blockchain integrity, SOS deduplication, location consent, weather/geofence logic, cases, broadcasts and revocation. Test data is stored in a uniquely named OS temporary directory, not your demonstration database.

Browser checks use installed Microsoft Edge on Windows. Else install Chromium with `npx playwright install chromium`, or set `BROWSER_PATH` to an available browser executable. Screenshots are written to `docs/screenshots`.

See `docs/VERIFICATION.md` for the executed checks and integration limits. Ganache may print a uWS native-addon compatibility warning on Node 24; it uses its tested JavaScript fallback.

## Refresh sample data for a later presentation

Stop both servers first, then run:

```powershell
npm run demo:reset
npm run dev
```

The reset command **moves the entire old local data directory into `server/backups`** before creating fresh demo data. It preserves old databases, keys and blockchain data rather than deleting them. It refuses to run with external database configuration or while the local API is listening. New IDs receive fresh dates. Old links and sessions belong to the archived dataset.

## Project guide

- `client/src/pages/`: public/auth, tourist, staff registration, operations, settings and administration screens.
- `client/src/components/`: reusable forms/tables/dialogs and Leaflet map.
- `client/src/context.jsx`: authenticated state, realtime updates and active GPS loop.
- `server/src/auth.js`: authentication, role middleware and ownership checks.
- `server/src/routes.js`: validated business endpoints and data access scopes.
- `server/src/safety.js`: geofence transitions, deduplication, scoring and incident creation.
- `server/src/weather.js`: coordinate-based providers, live/demo cache separation and weather risk rules.
- `server/src/services.js`: weather wiring, nearby help, notifications, sharing and email.
- `server/src/blockchain.js`: Solidity compilation, deployment, issue/verify/revoke operations.
- `database/schema.sql`: complete relational schema, keys, checks and indexes.
- `contracts/TouristIdentity.sol`: identity integrity registry.
- `docs/DEMO-GUIDE.md`: presentation walkthrough.
- `docs/ARCHITECTURE.md`: data model and design decisions.

## Practical limits

GPS can pause when a phone locks or a browser suspends a tab. The UI shows last-known timestamps rather than promising continuous background tracking. The safety indicator is a rule-based aid, not a guarantee. Nearby stations are suggestions, not unit-availability data. Broadcasts target the stored monitoring region; zone entry can update that region, but the prototype has no nationwide administrative-boundary dataset. KYC is mocked; blockchain integrity does not prove a person's real-world identity. The local issuer key is intentionally a demo Ganache account. A public deployment needs separate operational security, key management, delivery monitoring, provider configuration and independent review.

### QR scanner

In **Tourist registry > Scan QR code**, choose **Use camera** to request camera permission and start a live preview. Select a camera after permission is granted, or use **Upload image > Choose QR image** (up to 10 MB). A valid, accessible tourist reference opens the record; **Verify identity** performs the blockchain check. Invalid images and inaccessible references stay in the scanner with an explanation. Manual reference entry is also available. Camera/image decoding uses jsQR locally in the browser; no camera frames or uploaded QR images are sent to the server.

Camera access requires localhost or HTTPS and browser permission. Image upload/manual entry remain available without live camera access. See [the QR demo walkthrough](docs/DEMO-GUIDE.md#scan-a-tourist-qr). `npm run test:qr` exercises genuine QR decoding with uploaded images and a simulated camera stream, plus camera switching, permission failures and cleanup.

# Capstone
