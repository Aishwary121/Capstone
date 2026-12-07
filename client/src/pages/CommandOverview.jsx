import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  TriangleAlert,
  ShieldCheck,
  Timer,
  MapPinned,
  MapPin,
  CalendarDays,
  ChevronRight,
  Maximize2,
  ClipboardList,
  FolderSearch,
  CloudSun,
  Megaphone,
  Search,
  ArrowUpRight,
  X,
  Radio,
} from "lucide-react";
import { usePortal } from "../context";
import { label, time } from "../api";
import { PageHeading, Panel, Badge, Modal, Empty } from "../components/ui";
import SafetyMap from "../components/SafetyMap";

const incidentId = (value) => "INC-" + String(value).padStart(4, "0");
const observed = (zone) =>
  ["OPEN_METEO", "OPENWEATHER", "DEMO"].includes(zone.weather?.source);
const hasCoordinates = (point) =>
  point.lat != null &&
  point.lng != null &&
  Number.isFinite(Number(point.lat)) &&
  Number.isFinite(Number(point.lng)) &&
  Math.abs(Number(point.lat)) <= 90 &&
  Math.abs(Number(point.lng)) <= 180;
const sameDay = (value, day) =>
  new Date(value).toDateString() === day.toDateString();

function regionalViewport(zones, tourists) {
  const points = [];
  const walk = (coords) => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      if (hasCoordinates({ lat: coords[1], lng: coords[0] }))
        points.push([coords[1], coords[0]]);
    } else coords.forEach(walk);
  };
  zones.forEach((zone) =>
    walk((zone.polygon?.geometry || zone.polygon)?.coordinates),
  );
  // Start at the monitored boundaries; the map's recenter control includes all shared positions.
  if (!points.length)
    tourists
      .filter(hasCoordinates)
      .forEach((t) => points.push([Number(t.lat), Number(t.lng)]));
  if (!points.length) return { center: [22.8, 79], zoom: 4 };
  const latitudes = points.map((p) => p[0]),
    longitudes = points.map((p) => p[1]);
  const south = Math.min(...latitudes),
    north = Math.max(...latitudes);
  const west = Math.min(...longitudes),
    east = Math.max(...longitudes);
  const span = Math.max((north - south) * 1.7, east - west, 0.02);
  return {
    center: [(south + north) / 2, (west + east) / 2],
    zoom: Math.max(3, Math.min(14, Math.floor(Math.log2(360 / span)))),
  };
}

function Metric({
  icon: Icon,
  tone,
  title,
  value,
  detail,
  note,
  onClick,
  href,
}) {
  const content = (
    <>
      <span className={"command-stat-icon " + tone}>
        <Icon size={24} strokeWidth={1.9} />
      </span>
      <div className="command-stat-copy">
        <span className="command-stat-label">{title}</span>
        <div className="command-stat-value">
          <strong>{value}</strong>
        </div>
        <span className="command-stat-detail">{detail}</span>
        {note && <small>{note}</small>}
      </div>
      {(href || onClick) && (
        <ArrowUpRight className="command-stat-arrow" size={14} />
      )}
    </>
  );
  if (href)
    return (
      <Link className={"command-stat " + tone} to={href}>
        {content}
      </Link>
    );
  if (onClick)
    return (
      <button
        className={"command-stat " + tone}
        type="button"
        onClick={onClick}
      >
        {content}
      </button>
    );
  return <div className={"command-stat " + tone}>{content}</div>;
}

export default function CommandOverview({ IncidentTable }) {
  const { data, user } = usePortal();
  const [selection, setSelection] = useState("ALL");
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [period, setPeriod] = useState("ALL");
  const [dialog, setDialog] = useState(null);
  const queueRef = useRef(null);
  const region = user.role === "POLICE" ? user.region : selection;
  const regions = [
    ...new Set(
      [
        user.region,
        ...data.tourists.map((t) => t.region),
        ...data.zones.map((z) => z.region),
        ...data.alerts.map((a) => a.region),
        ...data.cases.map((c) => c.region),
        ...data.broadcasts.map((b) => b.region),
      ].filter(Boolean),
    ),
  ].sort();
  const inRegion = (record) => region === "ALL" || record.region === region;
  const tourists = data.tourists.filter(inRegion);
  const alerts = data.alerts.filter(inRegion);
  const zones = data.zones.filter(inRegion);
  const cases = data.cases.filter(inRegion);
  const advisories = data.broadcasts
    .filter(inRegion)
    .slice()
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const active = alerts.filter((a) => a.status !== "RESOLVED");
  const urgent = active.filter((a) => a.severity === "HIGH");
  const waiting = active.filter((a) => a.status === "NEW");
  const openCases = cases.filter(
    (c) => !["RESOLVED", "CLOSED"].includes(c.status),
  );
  const positions = tourists.filter((t) => t.sharing && hasCoordinates(t));
  const availableWeather = zones.filter(observed);
  const riskyWeather = availableWeather.filter(
    (z) => z.weather.reasons?.length,
  );
  const ackTimes = alerts
    .filter((a) => a.acknowledged_at)
    .map((a) => (new Date(a.acknowledged_at) - new Date(a.created_at)) / 60000)
    .filter((minutes) => Number.isFinite(minutes) && minutes >= 0);
  const response = ackTimes.length
    ? Math.round(ackTimes.reduce((a, b) => a + b, 0) / ackTimes.length)
    : null;
  const weatherTitle = !zones.length
    ? "No monitored zones"
    : riskyWeather.length
      ? riskyWeather.length + " zones with weather risk"
      : !availableWeather.length
        ? "Zone weather unavailable"
        : availableWeather.length < zones.length
          ? "Weather coverage is partial"
          : "No detected zone weather risk";
  const now = new Date();
  const weekStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 6,
  );
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  );
  const term = search.trim().toLowerCase();
  const filtered = alerts.filter((a) => {
    const created = new Date(a.created_at);
    return (
      (priority === "ALL" || a.severity === priority) &&
      (status === "ALL" ||
        (status === "OPEN" ? a.status !== "RESOLVED" : a.status === status)) &&
      (period === "ALL" ||
        (period === "TODAY"
          ? sameDay(a.created_at, now)
          : created >= weekStart && created < tomorrow)) &&
      (!term ||
        [
          incidentId(a.id),
          a.title,
          a.type,
          label(a.type),
          a.tourist_name,
          a.reference,
          a.officer_name || "Unassigned",
        ]
          .join(" ")
          .toLowerCase()
          .includes(term))
    );
  });
  const hasFilters = Boolean(
    search || priority !== "ALL" || status !== "ALL" || period !== "ALL",
  );
  const resetFilters = () => {
    setSearch("");
    setPriority("ALL");
    setStatus("ALL");
    setPeriod("ALL");
  };
  const showQueue = (highOnly = false) => {
    setSearch("");
    setPeriod("ALL");
    setPriority(highOnly ? "HIGH" : "ALL");
    setStatus("OPEN");
    queueRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    queueRef.current?.focus({ preventScroll: true });
  };
  const viewport = regionalViewport(zones, positions);
  const latest = advisories[0];

  return (
    <div className="command-dashboard">
      <PageHeading
        eyebrow="TOURISM SAFETY OPERATIONS"
        title="Regional command overview"
        description="Monitor visitor safety and coordinate timely incident response."
        actions={
          <div className="command-context">
            <label className="command-region">
              <MapPin size={18} />
              <span>
                {user.role === "POLICE" ? (
                  <strong>{user.region} region</strong>
                ) : (
                  <select
                    aria-label="Dashboard region"
                    value={selection}
                    onChange={(e) => {
                      setSelection(e.target.value);
                      resetFilters();
                    }}
                  >
                    <option value="ALL">All managed regions</option>
                    {regions.map((name) => (
                      <option key={name} value={name}>
                        {name} region
                      </option>
                    ))}
                  </select>
                )}
                <small>
                  {user.role === "POLICE"
                    ? "Assigned jurisdiction"
                    : "Regional workspace"}
                </small>
              </span>
            </label>
            <div className="command-date">
              <CalendarDays size={18} />
              <span>
                <strong>Today</strong>
                <time dateTime={now.toISOString()}>
                  {now.toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </time>
              </span>
            </div>
          </div>
        }
      />
      <div className="command-stats">
        <Metric
          icon={Users}
          tone="blue"
          title="Registered tourists"
          value={tourists.length}
          detail={
            tourists.filter((t) => t.id_status === "ACTIVE").length +
            " active travel identities"
          }
          note={
            region === "ALL" ? "Across managed regions" : region + " registry"
          }
          href="/app/tourists"
        />
        <Metric
          icon={TriangleAlert}
          tone="red"
          title="Open incidents"
          value={active.length}
          detail={waiting.length + " awaiting acknowledgement"}
          note={urgent.length + " high priority"}
          onClick={() => showQueue()}
        />
        <Metric
          icon={ShieldCheck}
          tone="green"
          title="Monitored zones"
          value={zones.length}
          detail={
            zones.filter((z) => z.level === "RESTRICTED").length +
            " restricted areas"
          }
          note="Active geographic boundaries"
          href="/app/map"
        />
        <Metric
          icon={Timer}
          tone="violet"
          title="Avg. acknowledgement"
          value={response == null ? "\u2014" : response + " min"}
          detail="Time from alert to first response"
          note={
            ackTimes.length
              ? "From " + ackTimes.length + " acknowledged alerts"
              : "Awaiting a first response"
          }
        />
      </div>

      <div className="command-workspace">
        <Panel
          className="command-map"
          title={
            <>
              <MapPinned size={18} />
              Regional safety map
            </>
          }
          description={
            positions.length +
            " opted-in positions \u00b7 Last recorded locations"
          }
          action={
            <Link className="command-small-button" to="/app/map">
              <Maximize2 size={13} />
              View full map
            </Link>
          }
        >
          <SafetyMap
            zones={zones}
            tourists={positions}
            height={328}
            center={viewport.center}
            zoom={viewport.zoom}
            showRecenter
            showLocationLegend
          />
          {!positions.length && (
            <div className="command-map-note">
              No shared positions in this region. Locations appear when visitors
              enable GPS sharing.
            </div>
          )}
        </Panel>
        <div className="command-side">
          <Panel
            className="command-brief"
            title={
              <>
                <ClipboardList size={18} />
                Operations brief
              </>
            }
            action={
              <Link className="command-text-link" to="/app/alerts">
                View all
              </Link>
            }
          >
            <button
              type="button"
              className="command-brief-row"
              onClick={() => showQueue(true)}
            >
              <span className="command-brief-icon red">
                <TriangleAlert size={21} />
              </span>
              <span>
                <strong>{urgent.length} priority incidents</strong>
                <small>Review incidents requiring active response</small>
              </span>
              <ChevronRight size={15} />
            </button>
            <Link className="command-brief-row" to="/app/cases">
              <span className="command-brief-icon blue">
                <FolderSearch size={21} />
              </span>
              <span>
                <strong>{openCases.length} open missing-person cases</strong>
                <small>Review recent case updates</small>
              </span>
              <ChevronRight size={15} />
            </Link>
            <button
              type="button"
              className="command-brief-row"
              onClick={() => setDialog("weather")}
            >
              <span
                className={
                  "command-brief-icon " +
                  (riskyWeather.length ? "amber" : "blue")
                }
              >
                <CloudSun size={22} />
              </span>
              <span>
                <strong>{weatherTitle}</strong>
                <small>
                  {zones.length
                    ? "Weather available for " +
                      availableWeather.length +
                      " of " +
                      zones.length +
                      " zones"
                    : "No weather observations for this region"}
                </small>
              </span>
              <ChevronRight size={15} />
            </button>
          </Panel>
          <Panel
            className="command-advisory"
            title={
              <>
                <Megaphone size={18} />
                Latest regional advisory
              </>
            }
            action={
              <button
                type="button"
                className="command-text-link"
                onClick={() => setDialog("advisories")}
              >
                View all
              </button>
            }
          >
            {latest ? (
              <button
                className="command-advisory-content"
                type="button"
                onClick={() => setDialog("advisories")}
              >
                <span>
                  <strong>{latest.title}</strong>
                  <p>{latest.message}</p>
                  <time>{time(latest.created_at)}</time>
                </span>
                <ChevronRight size={17} />
              </button>
            ) : (
              <div className="command-advisory-empty">
                <Radio size={20} />
                <strong>No regional advisories</strong>
                <p>Published guidance will appear here.</p>
              </div>
            )}
          </Panel>
        </div>
      </div>

      <section
        className="panel command-queue"
        ref={queueRef}
        tabIndex={-1}
        aria-label="Recent incident queue"
      >
        <div className="command-queue-head">
          <h2>
            <ClipboardList size={18} />
            Recent incident queue
          </h2>
          <div className="command-filters">
            <label className="command-search">
              <Search size={14} />
              <input
                aria-label="Search incidents"
                placeholder="Search incidents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select
              aria-label="Incident priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="ALL">All priorities</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <select
              aria-label="Incident status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="OPEN">Open incidents</option>
              {["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED"].map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
            <label className="command-period">
              <CalendarDays size={13} />
              <select
                aria-label="Incident date range"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="ALL">All dates</option>
                <option value="TODAY">Today</option>
                <option value="WEEK">Last 7 days</option>
              </select>
            </label>
            <Link className="command-primary-link" to="/app/alerts">
              View all incidents
            </Link>
          </div>
        </div>
        {hasFilters && (
          <div className="command-filter-summary" aria-live="polite">
            <span>
              {filtered.length} matching incident
              {filtered.length === 1 ? "" : "s"}
            </span>
            <button type="button" onClick={resetFilters}>
              <X size={12} />
              Clear filters
            </button>
          </div>
        )}
        <IncidentTable
          key={[region, search, priority, status, period].join("|")}
          rows={filtered}
          compact
          command
        />
      </section>
      <p className="command-data-note">
        Counts reflect accessible records. Map positions may be stale; open a
        marker to check its status.
      </p>

      {dialog === "weather" && (
        <Modal title="Regional zone weather" onClose={() => setDialog(null)}>
          <p className="command-dialog-intro">
            Weather is checked at each zone's coordinates. Dashed map boundaries
            indicate a detected weather risk.
          </p>
          {zones.length ? (
            <div className="command-weather-list">
              {zones.map((zone) => (
                <article key={zone.id}>
                  <div>
                    <strong>{zone.name}</strong>
                    <Badge
                      value={
                        observed(zone)
                          ? zone.weather.reasons?.length
                            ? "warning"
                            : "info"
                          : "warning"
                      }
                    >
                      {zone.weather?.source === "DEMO"
                        ? "Simulated"
                        : observed(zone)
                          ? "Available"
                          : "Unavailable"}
                    </Badge>
                  </div>
                  <p>
                    {observed(zone)
                      ? zone.weather.reasons?.length
                        ? zone.weather.reasons.join(", ")
                        : "No weather risk detected for this zone."
                      : "A current observation is unavailable. Risk cannot be assessed."}
                  </p>
                  <small>
                    {zone.region}
                    {zone.weather?.checkedAt
                      ? " \u00b7 Checked " + time(zone.weather.checkedAt)
                      : ""}
                  </small>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="No monitored zones in this region" />
          )}
        </Modal>
      )}
      {dialog === "advisories" && (
        <Modal title="Regional advisories" onClose={() => setDialog(null)}>
          {advisories.length ? (
            <div className="command-advisory-list">
              {advisories.map((advisory) => (
                <article key={advisory.id}>
                  <div>
                    <strong>{advisory.title}</strong>
                    <Badge value={advisory.severity} />
                  </div>
                  <p>{advisory.message}</p>
                  <small>
                    {advisory.region}
                    {" \u00b7 "}
                    {time(advisory.created_at)}
                  </small>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="No regional advisories yet" />
          )}
        </Modal>
      )}
    </div>
  );
}
