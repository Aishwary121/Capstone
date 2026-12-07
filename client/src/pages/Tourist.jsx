import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  ShieldCheck,
  MapPin,
  CalendarDays,
  CloudSun,
  Wind,
  Droplets,
  IdCard,
  Navigation,
  Plus,
  Trash2,
  Pencil,
  Check,
  Copy,
  LifeBuoy,
  VolumeX,
  Clock3,
  Radio,
  LocateFixed,
  ExternalLink,
  ArrowUpRight,
  ArrowRight,
  Phone,
  Download,
  Siren,
  Route,
  Megaphone,
  CheckCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { usePortal } from "../context";
import { api, date, time, relative, today, getPosition, label } from "../api";
import {
  PageHeading,
  Panel,
  Button,
  Badge,
  Avatar,
  Field,
  Select,
  SubmitForm,
  Modal,
  Notice,
  Empty,
  Timeline,
} from "../components/ui";
import SafetyMap from "../components/SafetyMap";
import TravelArt from "../components/TravelArt";
export function IdentityCard({ tourist, compact = false }) {
  if (!tourist) return null;
  return (
    <div className={`identity-card ${compact ? "identity-compact" : ""}`}>
      <div className="identity-head">
        <ShieldCheck size={24} />
        <div>
          <strong>DIGITAL TOURIST IDENTITY</strong>
          <small>Tourism Safety Network</small>
        </div>
        <Badge value={tourist.id_status} />
      </div>
      <div className="identity-body">
        <Avatar name={tourist.name} photo={tourist.photo} size="large" />
        <div className="identity-person">
          <small>NAME OF VISITOR</small>
          <h3>{tourist.name}</h3>
          <code>{tourist.reference}</code>
          <span>
            {tourist.nationality} · {tourist.region}
          </span>
        </div>
        {!compact && (
          <div className="qr-code">
            <QRCodeSVG value={tourist.reference} size={110} level="M" />
            <small>Scan to verify</small>
          </div>
        )}
      </div>
      <div className="identity-foot">
        <div>
          <small>VALID FROM</small>
          <strong>{date(tourist.trip_start)}</strong>
        </div>
        <div>
          <small>VALID UNTIL</small>
          <strong>{date(tourist.trip_end)}</strong>
        </div>
        <div className="identity-seal">
          <ShieldCheck size={22} />
          <span>
            Integrity
            <br />
            registered
          </span>
        </div>
      </div>
    </div>
  );
}
export function WeatherCard() {
  const { data, mutate, setTracking, tracking } = usePortal();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const w = data.weather,
    t = data.my;
  const hasWeather = ["DEMO", "OPEN_METEO", "OPENWEATHER"].includes(w.source);
  return (
    <Panel
      className="weather-card"
      title={
        <span className="card-title">
          <CloudSun />
          Local weather
        </span>
      }
      action={
        <Badge value="info">
          {w.source === "DEMO"
            ? "Sample weather"
            : w.source === "LOCATION_REQUIRED"
              ? "GPS needed"
              : w.source === "UNAVAILABLE"
                ? "Unavailable"
                : "Current weather"}
        </Badge>
      }
    >
      <div
        className={"weather-overview " + (hasWeather ? "" : "weather-empty")}
      >
        <div className="weather-main">
          {hasWeather && [0, 800].includes(w.code) ? (
            <Sun size={40} />
          ) : (
            <CloudSun size={35} />
          )}
          <div>
            <strong>
              {w.temp == null ? "\u2014" : Math.round(w.temp) + "\u00b0C"}
            </strong>
            <span>{w.condition}</span>
          </div>
        </div>
        {hasWeather && (
          <div className="weather-metrics">
            <span>
              <Droplets size={13} />
              <span>
                Humidity <b>{w.humidity}%</b>
              </span>
            </span>
            <span>
              <Wind size={13} />
              <span>
                Wind <b>{w.wind} m/s</b>
              </span>
            </span>
          </div>
        )}
      </div>
      {w.coordinates && (
        <p className="weather-location">
          <MapPin size={13} />
          <span>
            {w.place ||
              (w.locationStale ? "Last shared location" : "GPS location")}
            <small>
              {w.coordinates.lat.toFixed(4)}, {w.coordinates.lng.toFixed(4)}
            </small>
          </span>
        </p>
      )}
      {w.locationStale && (
        <Notice type="warning">
          Weather is for your last shared position. Update GPS to confirm where
          you are now.
        </Notice>
      )}
      {w.reasons?.length > 0 && (
        <Notice type="warning">{w.reasons.join(" \u00b7 ")}</Notice>
      )}
      {t &&
        (t.sharing ? (
          <Button
            variant="secondary"
            className="full-width weather-gps"
            busy={busy}
            onClick={async () => {
              setError("");
              setBusy(true);
              try {
                const position = await getPosition();
                await mutate("/location", position);
                setTracking(true);
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <LocateFixed size={15} />
            {tracking ? "Update my GPS" : "Use my GPS for weather"}
          </Button>
        ) : (
          <Link className="text-link weather-settings" to="/app/settings">
            Enable location sharing
            <ArrowRight size={14} />
          </Link>
        ))}
      {["OPEN_METEO", "OPENWEATHER"].includes(w.source) && (
        <small className="weather-provider">
          Weather data by{" "}
          <a
            href={
              w.source === "OPEN_METEO"
                ? "https://open-meteo.com/"
                : "https://openweathermap.org/"
            }
            target="_blank"
            rel="noreferrer"
          >
            {w.source === "OPEN_METEO" ? "Open-Meteo" : "OpenWeather"}
          </a>
        </small>
      )}
      <details className="weather-details">
        <summary>
          <Clock3 size={12} />
          {hasWeather
            ? "Weather as of " + time(w.observedAt || w.checkedAt)
            : "Location & update details"}
        </summary>
        <p>
          {tracking
            ? "GPS updates every 30 seconds while this browser is active. Weather refreshes every 15 minutes for the same area."
            : "The GPS button uses your device location and starts updates. Stop them in Privacy & settings."}
        </p>
        {w.source === "OPEN_METEO" && (
          <p>
            Current conditions from weather models.{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Weather data by Open-Meteo
            </a>
            .
          </p>
        )}
        {w.source === "OPENWEATHER" && (
          <p>
            <a
              href="https://openweathermap.org/"
              target="_blank"
              rel="noreferrer"
            >
              Weather data by OpenWeather
            </a>
            .
          </p>
        )}
      </details>
      {error && <Notice type="danger">{error}</Notice>}
    </Panel>
  );
}

function DashboardIdentity({ tourist: t }) {
  return (
    <div className="travel-id">
      <div className="travel-id-top">
        <span>
          <ShieldCheck size={14} />
          DIGITAL TOURIST IDENTITY
        </span>
        <Badge value={t.id_status} />
      </div>
      <div className="travel-id-main">
        <Link
          to="/app/id"
          className="travel-qr"
          aria-label="Open my digital tourist ID"
        >
          <QRCodeSVG value={t.reference} size={96} level="M" marginSize={1} />
        </Link>
        <div>
          <small>NAME OF VISITOR</small>
          <strong>{t.name}</strong>
          <small>TOURIST REFERENCE</small>
          <code>{t.reference}</code>
        </div>
      </div>
      <div className="travel-id-dates">
        <span>
          <small>VALID FROM</small>
          {date(t.trip_start)}
        </span>
        <span>
          <small>VALID UNTIL</small>
          {date(t.trip_end)}
        </span>
      </div>
      <Link to="/app/id" className="travel-id-link">
        View & verify identity
        <ArrowUpRight size={14} />
      </Link>
    </div>
  );
}

function downloadTravelNotes(data) {
  const t = data.my;
  const content = [
    "TOURIST SAFETY | TRAVEL NOTES",
    "Saved: " + new Date().toLocaleString(),
    "",
    "Visitor: " + t.name,
    "Tourist reference: " + t.reference,
    "Identity status at download: " + label(t.id_status),
    "Registered region: " + t.region,
    "Trip: " + date(t.trip_start) + " to " + date(t.trip_end),
    "",
    "EMERGENCY CONTACTS",
    ...(data.contacts.length
      ? data.contacts.map(
          (c) =>
            c.name + " (" + c.relation + ") | " + c.phone + " | " + c.email,
        )
      : ["No contacts added."]),
    "",
    "ITINERARY",
    ...(data.itinerary.length
      ? data.itinerary.map(
          (stop) =>
            date(stop.visit_date) +
            " | " +
            stop.place +
            " | " +
            (stop.completed ? "Visited" : "Planned") +
            (stop.notes ? " | " + stop.notes : ""),
        )
      : ["No visits planned."]),
    "",
    "This is a saved snapshot of your travel information.",
    "Live maps, identity verification, weather and SOS need an active connection.",
    "This academic prototype does not dispatch real emergency services.",
  ].join("\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "travel-notes-" + t.reference + ".txt";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TouristHome() {
  const { data, user, mutate, setTracking, message } = usePortal();
  const [sharingBusy, setSharingBusy] = useState(false);
  const t = data.my,
    s = data.safety;
  if (!t)
    return (
      <div className="traveler-home">
        <div className="travel-hero page-heading">
          <div className="welcome-copy">
            <p className="eyebrow">YOUR TRAVEL COMPANION</p>
            <h1>Welcome, {user.name.split(" ")[0]}</h1>
            <p>A safer journey starts with your digital tourist identity.</p>
          </div>
          <TravelArt className="welcome-art" />
        </div>
        <Panel title="Let's get your journey ready">
          <p>
            Add your trip details and an emergency contact to activate your
            safety workspace.
          </p>
          <Link className="btn btn-primary mt-4" to="/app/register">
            Register my visit
            <ArrowRight size={16} />
          </Link>
        </Panel>
      </div>
    );
  const active = data.alerts.filter((a) => a.status !== "RESOLVED");
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const completed = data.itinerary.filter((stop) => stop.completed).length;
  const planned = data.itinerary.filter((stop) => !stop.completed);
  const visits = (planned.length ? planned : data.itinerary).slice(0, 3);
  const risk =
    s.score == null
      ? "unknown"
      : s.score < 40
        ? "danger"
        : s.score <= 70
          ? "warning"
          : "safe";
  return (
    <div className="traveler-home">
      <section className="travel-hero page-heading">
        <div className="welcome-copy">
          <p className="eyebrow">
            <Sparkles size={13} />A LITTLE CONFIDENCE. EVERY STEP.
          </p>
          <h1>
            {greeting}, {user.name.split(" ")[0]}{" "}
            <span className="greeting-wave" aria-hidden="true">
              {"\u{1F44B}"}
            </span>
          </h1>
          <p>Your journey, safety information and support. All in one place.</p>
        </div>
        <TravelArt className="welcome-art" />
        <div className="travel-meta">
          <div>
            <MapPin size={19} />
            <span>
              <small>Registered region</small>
              <strong>{t.region}</strong>
            </span>
          </div>
          <div>
            <CalendarDays size={19} />
            <span>
              <small>Trip dates</small>
              <strong>
                {date(t.trip_start)} <span className="date-divider">/</span>{" "}
                {date(t.trip_end)}
              </strong>
            </span>
          </div>
        </div>
      </section>
      <section
        className={"travel-health health-" + risk}
        aria-label="Your safety overview"
      >
        <div className="health-status">
          <div
            className={"score-ring " + (risk === "safe" ? "" : risk)}
            style={{ "--score": s.score ?? 0 }}
          >
            <div>
              <strong>{s.score ?? "\u2014"}</strong>
              <span>/ 100</span>
            </div>
          </div>
          <div>
            <p className="eyebrow">CURRENT SAFETY STATUS</p>
            <h2>
              <ShieldCheck size={19} />
              {s.label}
            </h2>
            <p className="health-reason">{s.reasons[0]}</p>
            <small>
              Rule-based guidance. Updated with your shared location.
            </small>
          </div>
        </div>
        <div className="health-facts">
          <Link to="/app/id" className="health-fact">
            <span className="fact-icon">
              <IdCard size={19} />
            </span>
            <span>
              <small>Digital identity</small>
              <strong className={t.id_status === "ACTIVE" ? "positive" : ""}>
                {label(t.id_status)}
              </strong>
            </span>
          </Link>
          <div className="health-fact">
            <span className="fact-icon">
              <MapPin size={19} />
            </span>
            <span>
              <small>Location sharing</small>
              <button
                role="switch"
                aria-label="Share my location"
                aria-checked={t.sharing}
                disabled={sharingBusy}
                className="sharing-control"
                onClick={async () => {
                  setSharingBusy(true);
                  try {
                    await mutate(
                      "/settings",
                      {
                        sharing: !t.sharing,
                        notifications_enabled: t.notifications_enabled,
                      },
                      "PATCH",
                    );
                    if (t.sharing) setTracking(false);
                  } catch (e) {
                    message(e.message, "danger");
                  } finally {
                    setSharingBusy(false);
                  }
                }}
              >
                <span className={"mini-switch " + (t.sharing ? "on" : "")} />
                <b>{t.sharing ? "On" : "Off"}</b>
              </button>
            </span>
          </div>
          <Link to="/app/settings" className="health-fact">
            <span className="fact-icon">
              <Clock3 size={19} />
            </span>
            <span>
              <small>Last location</small>
              <strong>{relative(t.location_at)}</strong>
              <small>
                {t.location_source === "DEMO"
                  ? "Simulated position"
                  : t.location_at
                    ? "Device location"
                    : "Start device GPS"}
              </small>
            </span>
            <ArrowRight className="fact-arrow" size={15} />
          </Link>
        </div>
      </section>
      {active.length > 0 && (
        <Link to="/app/alerts" className="active-incident-strip">
          <span>
            <span className="incident-dot" />
            {active.length} active incident{active.length > 1 ? "s" : ""} in
            your account
          </span>
          <span>
            View response status
            <ArrowRight size={14} />
          </span>
        </Link>
      )}
      <div className="traveler-layout">
        <div className="dashboard-main">
          <Panel
            className="dashboard-map"
            title={
              <span className="card-title">
                <span className="title-icon">
                  <MapPin size={19} />
                </span>
                Your safety map
              </span>
            }
            description={
              t.location_source === "DEMO"
                ? "Simulated position \u00b7 Demonstration zones"
                : t.lat != null
                  ? "Risk zones near your last shared location"
                  : "Regional zones \u00b7 Start GPS to show your position"
            }
            action={
              <Link to="/app/map" className="map-expand">
                <ArrowUpRight size={15} />
                Open full map
              </Link>
            }
          >
            <SafetyMap
              zones={data.zones}
              tourists={[t]}
              center={t.lat != null ? [t.lat, t.lng] : undefined}
              height={365}
            />
            <div className="map-card-footer">
              <span>
                <i className="location-dot" />
                {t.location_source === "DEMO"
                  ? "Demo location"
                  : t.lat != null
                    ? "Your shared location"
                    : "GPS not started"}
              </span>
              <Link to="/app/map">
                Explore nearby help
                <ArrowRight size={12} />
              </Link>
            </div>
          </Panel>
          <div className="travel-lower-grid">
            <Panel
              className="visits-panel"
              title={
                <span className="card-title">
                  <CalendarDays size={17} />
                  Your planned visits
                </span>
              }
              action={
                <Link to="/app/itinerary" className="text-link">
                  Manage
                  <ArrowRight size={12} />
                </Link>
              }
            >
              {visits.length ? (
                <ol className="destination-list">
                  {visits.map((stop, i) => (
                    <li key={stop.id}>
                      <span className="destination-order">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="destination-art">
                        <TravelArt
                          kind={
                            /fort/i.test(stop.place)
                              ? "fort"
                              : /city/i.test(stop.place)
                                ? "city"
                                : "palace"
                          }
                        />
                      </span>
                      <Link to="/app/itinerary">
                        <strong>{stop.place}</strong>
                        <small>{date(stop.visit_date)}</small>
                        <span>{stop.completed ? "Visited" : "Planned"}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="dashboard-empty">
                  <Route size={28} />
                  <p>Your next adventure starts here.</p>
                  <Link to="/app/itinerary" className="text-link">
                    Plan your first visit
                    <ArrowRight size={13} />
                  </Link>
                </div>
              )}
            </Panel>
            <Panel
              className="contacts-panel"
              title={
                <span className="card-title">
                  <Phone size={17} />
                  Emergency contacts
                </span>
              }
              action={
                <Link
                  to="/app/settings#emergency-contacts"
                  className="text-link"
                >
                  Manage
                  <ArrowRight size={12} />
                </Link>
              }
            >
              {data.contacts.length ? (
                <div className="dashboard-contacts">
                  {data.contacts.slice(0, 3).map((c) => (
                    <div key={c.id}>
                      <Avatar name={c.name} />
                      <div>
                        <strong>{c.name}</strong>
                        <small>{c.relation}</small>
                      </div>
                      <a
                        className="contact-call"
                        href={"tel:" + c.phone.replace(/[^\d+]/g, "")}
                        aria-label={"Call " + c.name}
                      >
                        <Phone size={13} />
                        <span>Call</span>
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="dashboard-empty">
                  <Phone size={26} />
                  <p>Keep someone you trust close.</p>
                  <Link
                    to="/app/settings#emergency-contacts"
                    className="text-link"
                  >
                    Add a contact
                    <ArrowRight size={13} />
                  </Link>
                </div>
              )}
            </Panel>
          </div>
        </div>
        <div className="dashboard-side">
          <Panel
            className="dashboard-identity"
            title={
              <span className="card-title">
                <IdCard size={17} />
                Your digital tourist ID
              </span>
            }
          >
            <DashboardIdentity tourist={t} />
          </Panel>
          <WeatherCard />
          <Panel
            className="travel-kit"
            title={
              <span className="card-title">
                <span className="kit-check">
                  <CheckCheck size={14} />
                </span>
                Travel essentials
              </span>
            }
          >
            <div className="kit-summary">
              <span>
                <Download size={24} />
              </span>
              <p>Your trip details and trusted contacts, ready to save.</p>
            </div>
            <button
              className="btn btn-secondary full-width"
              onClick={() => downloadTravelNotes(data)}
            >
              Download travel notes
              <Download size={14} />
            </button>
            <small>A saved copy you can read offline.</small>
          </Panel>
        </div>
        <aside className="dashboard-rail" aria-label="Travel support">
          <section className="emergency-card">
            <span className="sos-halo">
              <Siren size={31} />
            </span>
            <h2>Emergency SOS</h2>
            <p>Alert the response team and your trusted contacts.</p>
            <button
              onClick={() =>
                window.dispatchEvent(new Event("tourist:open-sos"))
              }
            >
              Send SOS
              <ArrowRight size={15} />
            </button>
            <small>Capstone demonstration</small>
          </section>
          <section className="journey-card">
            <div className="rail-title">
              <Route size={18} />
              <h2>Your journey</h2>
            </div>
            <p>A little planning goes a long way.</p>
            <div className="journey-count">
              <strong>
                {completed}
                <span> / {data.itinerary.length}</span>
              </strong>
              <small>visits completed</small>
            </div>
            <div
              className="journey-progress"
              role="progressbar"
              aria-label="Itinerary completion"
              aria-valuemin={0}
              aria-valuemax={data.itinerary.length || 1}
              aria-valuenow={completed}
            >
              <span
                style={{
                  width:
                    (data.itinerary.length
                      ? (completed / data.itinerary.length) * 100
                      : 0) + "%",
                }}
              />
            </div>
            <Link to="/app/itinerary" className="btn btn-primary full-width">
              View itinerary
              <ArrowRight size={13} />
            </Link>
          </section>
          <section className="advisory-card">
            <div className="rail-title">
              <Megaphone size={18} />
              <h2>Latest advisory</h2>
            </div>
            {data.broadcasts[0] ? (
              <>
                <Badge value={data.broadcasts[0].severity} />
                <h3>{data.broadcasts[0].title}</h3>
                <p>{data.broadcasts[0].message}</p>
                <small>{time(data.broadcasts[0].created_at)}</small>
              </>
            ) : (
              <>
                <span className="advisory-clear">
                  <ShieldCheck size={24} />
                </span>
                <h3>You're up to date</h3>
                <p>No advisories for your registered region.</p>
              </>
            )}
            <Link to="/app/notifications">
              View updates
              <ArrowRight size={13} />
            </Link>
          </section>
        </aside>
      </div>
      <div className="travel-footer-note">
        <ShieldCheck size={14} />
        <span>
          Your location. Your control. Manage sharing anytime in{" "}
          <Link to="/app/settings">Privacy & settings</Link>.
        </span>
      </div>
    </div>
  );
}
export function DigitalID() {
  const { data, mutate } = usePortal(),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const t = data.my;
  if (!t)
    return (
      <>
        <PageHeading title="My digital ID" />
        <Notice>
          <Link to="/app/register">Register your visit</Link> to issue a digital
          tourist ID.
        </Notice>
      </>
    );
  return (
    <>
      <PageHeading
        eyebrow="VERIFIABLE TRAVEL IDENTITY"
        title="My digital ID"
        description="Keep this ID accessible throughout your visit."
      />
      <div className="id-layout">
        <div>
          <IdentityCard tourist={t} />
          <div className="actions mt-5">
            <Button
              busy={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  setResult(
                    await api(`/tourists/${t.id}/verify`, { method: "POST" }),
                  );
                } catch (e) {
                  setError(e.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <ShieldCheck size={17} />
              Verify on blockchain
            </Button>
            {["FAILED", "PENDING"].includes(t.id_status) && (
              <Button
                variant="secondary"
                onClick={() =>
                  mutate(
                    `/tourists/${t.id}/issue`,
                    {},
                    "POST",
                    "ID issued",
                  ).catch((e) => setError(e.message))
                }
              >
                Retry issuance
              </Button>
            )}
            <Button variant="secondary" onClick={() => window.print()}>
              Print ID card
            </Button>
          </div>
          {error && <Notice type="danger">{error}</Notice>}
          {result && (
            <Panel
              title="Blockchain verification result"
              action={
                <Badge value={result.valid ? "active" : "warning"}>
                  {result.valid ? "Verified & valid" : "Not currently valid"}
                </Badge>
              }
            >
              <dl className="detail-list">
                <div>
                  <dt>Record integrity</dt>
                  <dd>
                    {result.hashMatches
                      ? "Hash matches stored identity"
                      : "Hash mismatch"}
                  </dd>
                </div>
                <div>
                  <dt>Network</dt>
                  <dd>{result.network}</dd>
                </div>
                <div>
                  <dt>Revocation status</dt>
                  <dd>{result.revoked ? "Revoked" : "Not revoked"}</dd>
                </div>
                <div>
                  <dt>Block number</dt>
                  <dd>{result.blockNumber}</dd>
                </div>
                <div>
                  <dt>Contract</dt>
                  <dd className="mono wrap-anywhere">{result.contract}</dd>
                </div>
              </dl>
            </Panel>
          )}
        </div>
        <div>
          <Panel title="Travel record">
            <dl className="detail-list">
              <div>
                <dt>Tourist reference</dt>
                <dd>{t.reference}</dd>
              </div>
              <div>
                <dt>Nationality</dt>
                <dd>{t.nationality}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{t.phone}</dd>
              </div>
              <div>
                <dt>Destination</dt>
                <dd>{t.destinations}</dd>
              </div>
              <div>
                <dt>Transaction hash</dt>
                <dd className="mono wrap-anywhere">
                  {t.transaction_hash || "Awaiting issuance"}
                </dd>
              </div>
            </dl>
          </Panel>
          <Notice>
            The QR contains only your tourist reference. Authorized staff can
            verify it. Personal identity details are stored encrypted, outside
            the blockchain.
          </Notice>
          <Notice type="warning">
            This is a student prototype ID and is not a government identity
            document.
          </Notice>
        </div>
      </div>
    </>
  );
}
export function Itinerary() {
  const { data, mutate } = usePortal(),
    [editing, setEditing] = useState(null),
    [error, setError] = useState("");
  if (!data.my) return <Notice>Register your visit first.</Notice>;
  return (
    <>
      <PageHeading
        eyebrow="PLAN YOUR VISIT"
        title="Trip itinerary"
        description="A clear plan for the places you want to explore."
        actions={
          <Button onClick={() => setEditing({})}>
            <Plus size={17} />
            Add a stop
          </Button>
        }
      />
      <div className="grid-two">
        <Panel title="Planned visits">
          {data.itinerary.length ? (
            data.itinerary.map((stop, i) => (
              <div className="itinerary-stop" key={stop.id}>
                <span className="visit-number">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <div className="spread">
                    <h3>{stop.place}</h3>
                    <Badge value={stop.completed ? "resolved" : "info"}>
                      {stop.completed ? "Visited" : "Planned"}
                    </Badge>
                  </div>
                  <small>{date(stop.visit_date)}</small>
                  <p>{stop.notes}</p>
                  <div className="actions">
                    <Button variant="ghost" onClick={() => setEditing(stop)}>
                      <Pencil size={15} />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        mutate(
                          "/itinerary/" + stop.id,
                          {
                            ...stop,
                            visit_date: String(stop.visit_date).slice(0, 10),
                            completed: !stop.completed,
                          },
                          "PATCH",
                        ).catch((e) => setError(e.message))
                      }
                    >
                      <Check size={15} />
                      {stop.completed ? "Mark planned" : "Mark visited"}
                    </Button>
                    <button
                      className="icon-button text-danger"
                      aria-label={"Delete " + stop.place}
                      onClick={() => {
                        if (confirm("Remove this itinerary stop?"))
                          mutate(
                            "/itinerary/" + stop.id,
                            undefined,
                            "DELETE",
                          ).catch((e) => setError(e.message));
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <Empty title="Your itinerary is empty" />
          )}
          {error && <Notice type="danger">{error}</Notice>}
        </Panel>
        <Panel title="Visit locations">
          <SafetyMap
            height={500}
            zones={data.zones}
            tourists={data.itinerary.map((s) => ({ ...s, name: s.place }))}
          />
        </Panel>
      </div>
      {editing && (
        <Modal
          title={editing.id ? "Edit itinerary stop" : "Add an itinerary stop"}
          onClose={() => setEditing(null)}
        >
          <SubmitForm
            onCancel={() => setEditing(null)}
            onSubmit={async (f) => {
              const d = Object.fromEntries(f);
              d.lat = Number(d.lat);
              d.lng = Number(d.lng);
              d.completed = editing.completed || false;
              await mutate(
                "/itinerary" + (editing.id ? "/" + editing.id : ""),
                d,
                editing.id ? "PATCH" : "POST",
                "Itinerary saved",
              );
              setEditing(null);
            }}
          >
            <Field
              label="Place name"
              name="place"
              defaultValue={editing.place}
              required
            />
            <Field
              label="Visit date"
              name="visit_date"
              type="date"
              defaultValue={editing.visit_date?.slice(0, 10) || today()}
              required
            />
            <div className="form-grid">
              <Field
                label="Latitude"
                name="lat"
                type="number"
                step="any"
                min={-90}
                max={90}
                defaultValue={editing.lat ?? 26.9239}
                required
              />
              <Field
                label="Longitude"
                name="lng"
                type="number"
                step="any"
                min={-180}
                max={180}
                defaultValue={editing.lng ?? 75.8267}
                required
              />
            </div>
            <Field label="Notes">
              <textarea
                name="notes"
                defaultValue={editing.notes}
                maxLength={1000}
              />
            </Field>
          </SubmitForm>
        </Modal>
      )}
    </>
  );
}
export function SafetyMapPage() {
  const { data, user, mutate, message } = usePortal(),
    [places, setPlaces] = useState({ places: [], source: "DEMO" }),
    [filter, setFilter] = useState("all"),
    [heat, setHeat] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const t = data.my,
    isTourist = user.role === "TOURIST",
    lat = t?.lat ?? 26.9239,
    lng = t?.lng ?? 75.8267;
  const load = async (live) => {
    setBusy(true);
    try {
      setPlaces(await api(`/nearby?lat=${lat}&lng=${lng}&live=${live}`));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load(false);
  }, [lat, lng]);
  const visible = places.places.filter(
      (p) => filter === "all" || p.category === filter,
    ),
    tourists = isTourist
      ? t
        ? [t]
        : []
      : data.tourists.filter((t) => t.sharing);
  return (
    <>
      <PageHeading
        eyebrow="LOCATION & LOCAL ASSISTANCE"
        title="Live safety map"
        description="Explore safety zones, shared locations and nearby places to find help."
        actions={
          <>
            {!isTourist && (
              <Button variant="secondary" onClick={() => setHeat(!heat)}>
                {heat ? "Hide" : "Show"} heatmap
              </Button>
            )}
            {isTourist && (
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    const p = await getPosition();
                    await mutate(
                      "/location",
                      p,
                      "POST",
                      "GPS location updated",
                    );
                  } catch (e) {
                    setError(e.message);
                  }
                }}
              >
                <LocateFixed size={17} />
                Use my GPS
              </Button>
            )}
          </>
        }
      />
      {error && <Notice type="danger">{error}</Notice>}
      <div className="map-page-layout">
        <div>
          <Panel className="map-panel">
            <SafetyMap
              height={530}
              zones={data.zones}
              tourists={tourists}
              places={visible}
              heat={heat}
              center={isTourist ? [lat, lng] : undefined}
            />
          </Panel>
          <div className="map-status">
            <span>
              <Radio size={16} />
              {isTourist
                ? t?.sharing
                  ? "Sharing enabled"
                  : "Sharing paused"
                : `${tourists.length} shared positions`}
            </span>
            <span>
              {t?.location_source === "DEMO"
                ? "Simulated GPS"
                : "Last recorded positions"}{" "}
              · Accuracy{" "}
              {t?.accuracy ? Math.round(t.accuracy) + " m" : "varies"}
            </span>
          </div>
          {data.demo && isTourist && (
            <Panel
              title="Demonstration scenarios"
              description="Move the sample position to demonstrate geofence and weather rules."
            >
              <div className="scenario-buttons">
                {[
                  ["SAFE", "Safe zone"],
                  ["CAUTION", "Caution zone"],
                  ["RESTRICTED", "Restricted zone"],
                  ["WEATHER", "Severe weather"],
                  ["CLEAR", "Clear weather"],
                ].map(([key, title]) => (
                  <Button
                    variant="secondary"
                    key={key}
                    onClick={() =>
                      mutate(
                        "/demo/scenario",
                        { scenario: key },
                        "POST",
                        title + " scenario applied",
                      ).catch((e) => setError(e.message))
                    }
                  >
                    {title}
                  </Button>
                ))}
              </div>
            </Panel>
          )}
        </div>
        <div>
          <Panel
            title="Find nearby help"
            description="Locations within approximately 5 km"
            action={
              <Badge value="info">
                {places.source === "DEMO"
                  ? "Sample data"
                  : places.source === "OPENSTREETMAP"
                    ? "OpenStreetMap"
                    : "Unavailable"}
              </Badge>
            }
          >
            <div className="chips">
              {[
                ["all", "All"],
                ["police", "Police"],
                ["hospital", "Medical"],
                ["tourism", "Tourism"],
                ["embassy", "Embassy"],
              ].map(([key, text]) => (
                <button
                  className={filter === key ? "selected" : ""}
                  key={key}
                  onClick={() => setFilter(key)}
                >
                  {text}
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              className="full-width"
              busy={busy}
              onClick={() => load(true)}
            >
              Fetch live nearby places
            </Button>
            {places.message && <Notice type="warning">{places.message}</Notice>}
            <div className="nearby-list">
              {visible.length ? (
                visible.slice(0, 15).map((p) => (
                  <article key={p.id}>
                    <div className="spread">
                      <Badge value="info">{label(p.category)}</Badge>
                      <small>{p.distance.toFixed(1)} km</small>
                    </div>
                    <h3>{p.name}</h3>
                    <p>{p.address || "Address not listed"}</p>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Navigation size={14} />
                      Get directions
                    </a>
                  </article>
                ))
              ) : (
                <Empty
                  title="No places in this category"
                  description="Try another category or fetch live places."
                />
              )}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
export function Notifications() {
  const { data, mutate } = usePortal();
  return (
    <>
      <PageHeading
        title="Notification center"
        description="Safety advisories and updates to your incidents."
        actions={
          <Button
            variant="secondary"
            onClick={() => mutate("/notifications/read", {}, "PATCH")}
          >
            Mark all as read
          </Button>
        }
      />
      <Panel>
        {data.notifications.length ? (
          data.notifications.map((n) => (
            <article
              key={n.id}
              className={`notification-row ${!n.read_at ? "unread" : ""}`}
            >
              <div className="notification-symbol">
                <Radio size={20} />
              </div>
              <div>
                <div className="spread">
                  <h3>{n.title}</h3>
                  <small>{time(n.created_at)}</small>
                </div>
                <p>{n.message}</p>
                <Badge value={n.kind} />
              </div>
            </article>
          ))
        ) : (
          <Empty title="You're all caught up" />
        )}
      </Panel>
    </>
  );
}
export function SOS({ onClose }) {
  const { refresh } = usePortal(),
    [stage, setStage] = useState("confirm"),
    [seconds, setSeconds] = useState(4),
    [error, setError] = useState(""),
    [result, setResult] = useState(null);
  const cancelled = useRef(false),
    sending = useRef(false);
  useEffect(
    () => () => {
      cancelled.current = true;
    },
    [],
  );
  async function send(silent = false) {
    if (sending.current) return;
    sending.current = true;
    setStage(silent ? "sending" : "locating");
    try {
      let location = null;
      if (!silent) {
        try {
          location = await getPosition();
        } catch {}
      }
      if (cancelled.current) return;
      setStage("sending");
      const r = await api("/sos", {
        method: "POST",
        body: { silent, location },
      });
      refresh().catch(() => {});
      if (silent) {
        onClose();
        return;
      }
      setResult(r);
      setStage("sent");
    } catch (e) {
      setError(e.message);
      setStage("confirm");
      sending.current = false;
    }
  }
  useEffect(() => {
    if (stage !== "countdown") return;
    const timer = setTimeout(() => {
      if (seconds <= 1) send();
      else setSeconds((s) => s - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [stage, seconds]);
  return (
    <Modal
      title="Emergency assistance"
      onClose={() => {
        cancelled.current = true;
        onClose();
      }}
    >
      <div className="sos-dialog">
        <div className="sos-emblem">
          <LifeBuoy size={36} />
        </div>
        {stage === "sent" ? (
          <>
            <h2>Alert received by the system</h2>
            <p>
              Incident #{result.alert.id} is {label(result.alert.status)}. An
              officer acknowledgement will appear in your incident updates.
            </p>
            <Notice>
              {result.delivery?.includes("DEMO")
                ? "Emergency-contact emails are recorded in the demo outbox."
                : result.delivery?.includes("FAILED")
                  ? "One or more contact emails failed. Your incident is still recorded."
                  : "Your emergency-contact notification was processed."}
            </Notice>
            <Link
              to="/app/alerts"
              onClick={onClose}
              className="btn btn-primary"
            >
              View incident status
            </Link>
          </>
        ) : stage === "countdown" ||
          stage === "locating" ||
          stage === "sending" ? (
          <>
            <h2>
              {stage === "countdown"
                ? `Sending in ${seconds} seconds`
                : stage === "locating"
                  ? "Checking available location..."
                  : "Submitting your alert..."}
            </h2>
            <p>
              {stage === "sending"
                ? "Submission is in progress. Closing this dialog will not cancel a sent incident."
                : "Cancel if this was accidental."}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                cancelled.current = true;
                onClose();
              }}
            >
              {stage === "sending" ? "Close" : "Cancel / close"}
            </Button>
          </>
        ) : (
          <>
            <h2>Request immediate assistance</h2>
            <p>
              Your incident and available location will be sent to the police
              dashboard and your emergency contacts.
            </p>
            <Notice type="warning">
              This capstone prototype does not dispatch real emergency services.
            </Notice>
            <Button
              variant="danger"
              className="full-width"
              onClick={() => {
                cancelled.current = false;
                setSeconds(4);
                setStage("countdown");
              }}
            >
              <LifeBuoy size={18} />
              Start SOS countdown
            </Button>
            <Button
              variant="secondary"
              className="full-width mt-3"
              onClick={() => send(true)}
            >
              <VolumeX size={17} />
              Send silent SOS
            </Button>
            <small>
              Silent SOS uses the last known location and closes this dialog
              after submission.
            </small>
          </>
        )}
        {error && <Notice type="danger">{error}</Notice>}
      </div>
    </Modal>
  );
}
