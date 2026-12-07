import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Users,
  TriangleAlert,
  ShieldCheck,
  Timer,
  MapPinned,
  Plus,
  Download,
  Eye,
  Search,
  ScanLine,
  FolderSearch,
  Radio,
  CloudSun,
  ClipboardList,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { usePortal } from "../context";
import { api, date, time, relative, label } from "../api";
import {
  PageHeading,
  Panel,
  Button,
  Badge,
  Avatar,
  Stat,
  Table,
  Modal,
  Field,
  Select,
  SubmitForm,
  Notice,
  Timeline,
  Empty,
  Loading,
} from "../components/ui";
import SafetyMap from "../components/SafetyMap";
import QRScanner from "../components/QRScanner";
import { IdentityCard } from "./Tourist";
import CommandOverview from "./CommandOverview";
import StaffOverview from "./StaffOverview";
const responseMinutes = (alerts) => {
  const ack = alerts.filter((a) => a.acknowledged_at);
  return ack.length
    ? Math.round(
        ack.reduce(
          (s, a) =>
            s + (new Date(a.acknowledged_at) - new Date(a.created_at)) / 60000,
          0,
        ) / ack.length,
      )
    : null;
};
export function Overview() {
  const { data, user } = usePortal();
  if (user.role === "STAFF")
    return <StaffOverview Registry={TouristRegistry} />;
  return <CommandOverview IncidentTable={AlertTable} />;
}
export function AlertTable({ rows, compact = false, command = false }) {
  const [selected, setSelected] = useState(null);
  return (
    <>
      <Table
        rows={rows}
        searchable={!compact}
        pageSize={compact ? 5 : 8}
        columns={[
          {
            key: "id",
            title: command ? "Incident ID" : "Incident",
            render: (a) => (
              <div className="cell-stack">
                <strong>INC-{String(a.id).padStart(4, "0")}</strong>
                {!command && <small>{label(a.type)}</small>}
              </div>
            ),
          },
          ...(command
            ? [
                {
                  key: "type",
                  title: "Type",
                  render: (a) => (
                    <span
                      className={
                        "command-incident-type type-" + a.type.toLowerCase()
                      }
                    >
                      {a.type === "WEATHER" ? (
                        <CloudSun size={14} />
                      ) : a.type === "PANIC" ? (
                        <TriangleAlert size={14} />
                      ) : (
                        <MapPinned size={14} />
                      )}
                      {label(a.type)}
                    </span>
                  ),
                },
              ]
            : []),
          {
            key: "tourist_name",
            title: "Tourist",
            render: (a) => (
              <div className="cell-stack">
                <strong>{a.tourist_name}</strong>
                <small>{a.reference}</small>
              </div>
            ),
          },
          {
            key: "severity",
            title: "Priority",
            render: (a) => <Badge value={a.severity} />,
          },
          {
            key: "status",
            title: "Status",
            render: (a) => <Badge value={a.status} />,
          },
          {
            key: "created_at",
            title: "Received",
            render: (a) => <span>{time(a.created_at)}</span>,
          },
          {
            key: "assigned_to",
            title: "Assigned officer",
            render: (a) => a.officer_name || "Unassigned",
          },
          {
            key: "action",
            title: command ? "Actions" : "",
            sortable: false,
            render: (a) => (
              <Button
                variant="ghost"
                aria-label={
                  command
                    ? "View incident INC-" + String(a.id).padStart(4, "0")
                    : undefined
                }
                onClick={() => setSelected(a.id)}
              >
                {command ? "View" : "View incident"}
              </Button>
            ),
          },
        ]}
      />
      {selected && (
        <AlertDetail id={selected} onClose={() => setSelected(null)} />
      )}
    </>
  );
}
export function Alerts() {
  const { data, user } = usePortal(),
    [status, setStatus] = useState("ALL"),
    [type, setType] = useState("ALL"),
    [from, setFrom] = useState("");
  const rows = data.alerts.filter(
    (a) =>
      (status === "ALL" || a.status === status) &&
      (type === "ALL" || a.type === type) &&
      (!from || a.created_at.slice(0, 10) >= from),
  );
  return (
    <>
      <PageHeading
        eyebrow="INCIDENT RESPONSE"
        title={
          user.role === "TOURIST" ? "My incident updates" : "Incident alerts"
        }
        description="Review alerts, track acknowledgement and maintain an accountable response."
        actions={
          user.role !== "TOURIST" && (
            <a className="btn btn-secondary" href="/api/reports.csv">
              <Download size={16} />
              Export CSV
            </a>
          )
        }
      />
      <Panel>
        <div className="filter-bar">
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={["ALL", "NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED"]}
          />
          <Select
            label="Alert type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            options={["ALL", "PANIC", "GEOFENCE", "WEATHER"]}
          />
          <Field
            label="From date"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <AlertTable rows={rows} />
      </Panel>
    </>
  );
}
function AlertDetail({ id, onClose }) {
  const { data, user, mutate } = usePortal(),
    [detail, setDetail] = useState(null),
    [error, setError] = useState("");
  const load = () =>
    api("/alerts/" + id)
      .then(setDetail)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [id]);
  const a = detail?.alert;
  return (
    <Modal
      title={`Incident INC-${String(id).padStart(4, "0")}`}
      wide
      onClose={onClose}
    >
      {error && <Notice type="danger">{error}</Notice>}
      {!detail ? (
        <Loading />
      ) : (
        <>
          <div className="spread mb-4">
            <div>
              <h3>{a.title}</h3>
              <p>
                {detail.tourist.name} · {detail.tourist.reference}
              </p>
            </div>
            <Badge value={a.status} />
          </div>
          <div className="grid-two">
            <div>
              <SafetyMap
                height={245}
                center={a.lat != null ? [a.lat, a.lng] : undefined}
                tourists={
                  a.lat != null ? [{ ...a, name: detail.tourist.name }] : []
                }
              />
              <p className="small muted">
                Location recorded {time(a.location_at)} · Accuracy{" "}
                {a.accuracy ? Math.round(a.accuracy) + " m" : "unknown"}
              </p>
              {a.lat == null && (
                <Notice type="warning">
                  No location was available when this incident was created.
                </Notice>
              )}
              <h3 className="mt-4">Nearby response suggestions</h3>
              {detail.nearby.places
                .filter((p) => p.category === "police")
                .slice(0, 2)
                .map((p) => (
                  <p key={p.id}>
                    <strong>{p.name}</strong>
                    <br />
                    {p.distance.toFixed(1)} km ·{" "}
                    {detail.nearby.source === "DEMO"
                      ? "Sample station"
                      : "OSM listing"}
                  </p>
                ))}
              <small>
                A station listing does not indicate officer availability.
              </small>
            </div>
            <div>
              <Timeline
                items={detail.updates.map((u) => ({
                  ...u,
                  time: time(u.created_at),
                }))}
              />
              {user.role !== "TOURIST" && (
                <SubmitForm
                  submit="Save response update"
                  onSubmit={async (f) => {
                    await mutate(
                      "/alerts/" + id,
                      {
                        status: f.get("status"),
                        assigned_to: f.get("assigned_to")
                          ? Number(f.get("assigned_to"))
                          : null,
                        note: f.get("note"),
                      },
                      "PATCH",
                      "Incident updated",
                    );
                    await load();
                  }}
                >
                  <Select
                    label="Response status"
                    name="status"
                    key={a.status}
                    defaultValue={a.status}
                    options={["NEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED"]}
                  />
                  <Select
                    label="Responding officer"
                    name="assigned_to"
                    key={a.assigned_to}
                    defaultValue={a.assigned_to || ""}
                    options={[
                      { value: "", label: "Select officer" },
                      ...data.officers
                        .filter((o) => o.region === a.region)
                        .map((o) => ({ value: o.id, label: o.name })),
                    ]}
                  />
                  <Field label="Response note">
                    <textarea
                      name="note"
                      required
                      minLength={3}
                      placeholder="Record the action taken or current situation."
                    />
                  </Field>
                </SubmitForm>
              )}
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
export function TouristRegistry({ embedded = false }) {
  const { data, user, mutate } = usePortal(),
    [selected, setSelected] = useState(null),
    [detail, setDetail] = useState(null),
    [detailError, setDetailError] = useState(""),
    [detailAttempt, setDetailAttempt] = useState(0),
    [verify, setVerify] = useState(null),
    [scan, setScan] = useState(false),
    [lookup, setLookup] = useState(""),
    [error, setError] = useState("");
  const managers = ["ADMIN", "SUPER_ADMIN"].includes(user.role);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    setDetail(null);
    setVerify(null);
    setDetailError("");
    api("/tourists/" + selected)
      .then((result) => {
        if (active) setDetail(result);
      })
      .catch((e) => {
        if (active) setDetailError(e.message);
      });
    return () => {
      active = false;
    };
  }, [selected, detailAttempt]);
  const [params, setParams] = useSearchParams();
  const [identityStatus, setIdentityStatus] = useState("ALL");
  const [period, setPeriod] = useState("ALL");
  const statusQuery = params.get("status");
  const periodQuery = params.get("period");
  const scanQuery = params.get("scan");
  useEffect(() => {
    if (embedded) return;
    setIdentityStatus(
      [
        "ACTIVE",
        "EXPIRED",
        "NOT_YET_VALID",
        "REVOKED",
        "PENDING",
        "FAILED",
        "ATTENTION",
      ].includes(statusQuery)
        ? statusQuery
        : "ALL",
    );
    setPeriod(["TODAY", "WEEK"].includes(periodQuery) ? periodQuery : "ALL");
  }, [embedded, statusQuery, periodQuery]);
  useEffect(() => {
    if (embedded || scanQuery !== "1") return;
    setScan(true);
    const next = new URLSearchParams(params);
    next.delete("scan");
    setParams(next, { replace: true });
  }, [embedded, scanQuery, params, setParams]);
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
  const rows = data.tourists.filter((t) => {
    const created = new Date(t.created_at);
    return (
      (!lookup ||
        [t.reference, t.name, t.phone].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(lookup.trim().toLowerCase()),
        )) &&
      (identityStatus === "ALL" ||
        (identityStatus === "ATTENTION"
          ? ["PENDING", "FAILED"].includes(t.id_status)
          : t.id_status === identityStatus)) &&
      (period === "ALL" ||
        (period === "TODAY"
          ? created.toDateString() === now.toDateString()
          : created >= weekStart && created < tomorrow))
    );
  });
  const filtered = lookup || identityStatus !== "ALL" || period !== "ALL";
  return (
    <div className={"registry-page" + (embedded ? " registry-embedded" : "")}>
      {!embedded && (
        <PageHeading
          eyebrow="DIGITAL IDENTITY REGISTRY"
          title={
            user.role === "STAFF" ? "My issued identities" : "Tourist registry"
          }
          description={
            user.role === "STAFF"
              ? "Manage the visitor records you issued and verify their digital identities."
              : "Find a visitor, review trip records and verify identity integrity."
          }
          actions={
            <>
              <Button variant="secondary" onClick={() => setScan(true)}>
                <ScanLine size={17} />
                Scan QR code
              </Button>
              {(user.role === "STAFF" || managers) && (
                <Link className="btn btn-primary" to="/app/register">
                  <Plus size={17} />
                  Register tourist
                </Link>
              )}
            </>
          }
        />
      )}
      <Panel
        className="registry-panel"
        title={
          <>
            <Users size={18} />
            {embedded
              ? "Recently issued identities"
              : "Issued identity register"}
          </>
        }
        description={
          user.role === "STAFF"
            ? "Visitor records issued by your account"
            : "Accessible visitor records"
        }
        action={
          embedded ? (
            <Link className="command-small-button" to="/app/tourists">
              View all records
            </Link>
          ) : (
            <span className="registry-total">
              {data.tourists.length} identities
            </span>
          )
        }
      >
        <div className="registry-toolbar">
          <div className="search-input registry-search">
            <Search size={17} />
            <input
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              placeholder="Search ID, name or phone..."
              aria-label="Search tourist registry"
            />
          </div>
          <select
            aria-label="Identity status"
            value={identityStatus}
            onChange={(e) => setIdentityStatus(e.target.value)}
          >
            <option value="ALL">All statuses</option>
            {[
              "ACTIVE",
              "EXPIRED",
              "NOT_YET_VALID",
              "REVOKED",
              "PENDING",
              "FAILED",
              "ATTENTION",
            ].map((value) => (
              <option key={value} value={value}>
                {value === "ATTENTION" ? "Needs attention" : label(value)}
              </option>
            ))}
          </select>
          <select
            aria-label="Registration date"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="ALL">All registrations</option>
            <option value="TODAY">Today</option>
            <option value="WEEK">Last 7 days</option>
          </select>
          {filtered && (
            <button
              type="button"
              className="command-text-link registry-clear"
              onClick={() => {
                setLookup("");
                setIdentityStatus("ALL");
                setPeriod("ALL");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        {error && <Notice type="danger">{error}</Notice>}
        <Table
          key={[lookup, identityStatus, period].join("|")}
          rows={rows}
          searchable={false}
          pageSize={embedded ? 5 : 8}
          columns={[
            {
              key: "name",
              title: "Tourist",
              render: (t) => (
                <div className="person-cell">
                  <Avatar name={t.name} photo={t.photo} />
                  <div>
                    <strong>{t.name}</strong>
                    <small>{t.nationality}</small>
                  </div>
                </div>
              ),
            },
            {
              key: "reference",
              title: "Tourist ID",
              render: (t) => <code>{t.reference}</code>,
            },
            { key: "region", title: "Region" },
            {
              key: "trip_end",
              title: "Valid until",
              render: (t) => date(t.trip_end),
            },
            {
              key: "id_status",
              title: "ID status",
              render: (t) => <Badge value={t.id_status} />,
            },
            {
              key: "action",
              title: "Actions",
              sortable: false,
              render: (t) => (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setError("");
                    setSelected(t.id);
                  }}
                >
                  View profile
                </Button>
              ),
            },
          ]}
        />
      </Panel>
      {scan && (
        <QRScanner
          onClose={() => setScan(false)}
          onResult={(value) => {
            const tourist = data.tourists.find(
              (item) => item.reference.toUpperCase() === value,
            );
            if (!tourist) {
              throw new Error(
                "No accessible tourist record matches this reference. Check the ID and use an account authorized for this tourist.",
              );
            }
            setError("");
            setDetail(null);
            setVerify(null);
            setLookup(value);
            setIdentityStatus("ALL");
            setPeriod("ALL");
            setSelected(tourist.id);
            setScan(false);
          }}
        />
      )}
      {selected && (
        <Modal title="Tourist record" wide onClose={() => setSelected(null)}>
          {!detail ? (
            detailError ? (
              <div>
                <div role="alert">
                  <Notice type="danger">{detailError}</Notice>
                </div>
                <Button
                  className="mt-4"
                  onClick={() => setDetailAttempt((value) => value + 1)}
                >
                  Retry loading
                </Button>
              </div>
            ) : (
              <Loading />
            )
          ) : (
            <>
              <IdentityCard tourist={detail.tourist} />
              <div className="actions mt-4">
                <Button
                  onClick={async () => {
                    try {
                      setVerify(
                        await api(`/tourists/${selected}/verify`, {
                          method: "POST",
                        }),
                      );
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                >
                  <ShieldCheck size={17} />
                  Verify identity
                </Button>
                {["FAILED", "PENDING"].includes(detail.tourist.id_status) && (
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await mutate(
                          `/tourists/${selected}/issue`,
                          {},
                          "POST",
                          "Identity issued",
                        );
                        setDetail(await api("/tourists/" + selected));
                      } catch (e) {
                        setError(e.message);
                      }
                    }}
                  >
                    Retry issuance
                  </Button>
                )}
                {managers && detail.tourist.id_status !== "REVOKED" && (
                  <Button
                    variant="danger"
                    onClick={async () => {
                      if (
                        confirm(
                          "Revoke this tourist ID? This blockchain action cannot be undone.",
                        )
                      )
                        try {
                          await mutate(
                            `/tourists/${selected}/revoke`,
                            {},
                            "POST",
                            "Identity revoked",
                          );
                          setDetail(await api("/tourists/" + selected));
                        } catch (e) {
                          setError(e.message);
                        }
                    }}
                  >
                    Revoke ID
                  </Button>
                )}
              </div>
              {error && <Notice type="danger">{error}</Notice>}
              {verify && (
                <Notice type={verify.valid ? "success" : "warning"}>
                  Blockchain record{" "}
                  {verify.valid
                    ? "verified and valid"
                    : "is not currently valid"}
                  . Integrity: {verify.hashMatches ? "matches" : "mismatch"}.{" "}
                  {verify.revoked ? "ID revoked." : ""} Network:{" "}
                  {verify.network}.
                </Notice>
              )}
              <div className="grid-two mt-5">
                <Panel title="Visitor details">
                  <dl className="detail-list">
                    <div>
                      <dt>Email</dt>
                      <dd>{detail.tourist.email}</dd>
                    </div>
                    <div>
                      <dt>Phone</dt>
                      <dd>{detail.tourist.phone}</dd>
                    </div>
                    <div>
                      <dt>Mock identity number</dt>
                      <dd>{detail.document}</dd>
                    </div>
                    <div>
                      <dt>Destinations</dt>
                      <dd>{detail.tourist.destinations}</dd>
                    </div>
                  </dl>
                  <h3 className="mt-4">Emergency contacts</h3>
                  {detail.contacts.map((c) => (
                    <p key={c.id}>
                      {c.name} · {c.relation}
                      <br />
                      {c.phone}
                      <br />
                      {c.email}
                    </p>
                  ))}
                </Panel>
                <Panel
                  title={
                    user.role === "STAFF" ? "Travel record" : "Recorded route"
                  }
                  description={
                    user.role === "STAFF"
                      ? "Visit details associated with this identity."
                      : "Historical positions; current tracking depends on consent."
                  }
                >
                  {user.role === "STAFF" ? (
                    <dl className="detail-list">
                      <div>
                        <dt>Primary region</dt>
                        <dd>{detail.tourist.region}</dd>
                      </div>
                      <div>
                        <dt>Trip starts</dt>
                        <dd>{date(detail.tourist.trip_start)}</dd>
                      </div>
                      <div>
                        <dt>Trip ends</dt>
                        <dd>{date(detail.tourist.trip_end)}</dd>
                      </div>
                      <div>
                        <dt>Identity status</dt>
                        <dd>
                          <Badge value={detail.tourist.id_status} />
                        </dd>
                      </div>
                    </dl>
                  ) : detail.history.length ? (
                    <SafetyMap
                      height={290}
                      history={detail.history}
                      tourists={[detail.tourist]}
                    />
                  ) : (
                    <Empty title="No accessible route history" />
                  )}
                </Panel>
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
export function Cases({ assigned = false }) {
  const { data, user, mutate } = usePortal(),
    [status, setStatus] = useState("ALL"),
    [create, setCreate] = useState(false),
    [selected, setSelected] = useState(null),
    [detail, setDetail] = useState(null),
    [error, setError] = useState("");
  const load = (id) =>
    api("/cases/" + id)
      .then(setDetail)
      .catch((e) => setError(e.message));
  useEffect(() => {
    if (selected) {
      setDetail(null);
      load(selected);
    }
  }, [selected]);
  const rows = data.cases.filter(
    (c) =>
      (!assigned || c.officer_id === user.id) &&
      (status === "ALL" || c.status === status),
  );
  return (
    <>
      <PageHeading
        eyebrow="MISSING PERSON SUPPORT"
        title={assigned ? "My assigned cases" : "Missing person cases"}
        description="Maintain a clear case record, investigation notes and resolution history."
        actions={
          <Button onClick={() => setCreate(true)}>
            <Plus size={17} />
            Open a case
          </Button>
        }
      />
      <Panel>
        <div className="filter-bar">
          <Select
            label="Case status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={["ALL", "OPEN", "INVESTIGATING", "RESOLVED", "CLOSED"]}
          />
        </div>
        <Table
          rows={rows}
          columns={[
            {
              key: "id",
              title: "Case",
              render: (c) => (
                <div className="cell-stack">
                  <strong>CASE-{String(c.id).padStart(4, "0")}</strong>
                  <small>{c.title}</small>
                </div>
              ),
            },
            {
              key: "tourist_name",
              title: "Tourist",
              render: (c) => (
                <div className="cell-stack">
                  <strong>{c.tourist_name}</strong>
                  <small>{c.reference}</small>
                </div>
              ),
            },
            {
              key: "status",
              title: "Status",
              render: (c) => <Badge value={c.status} />,
            },
            { key: "officer_name", title: "Investigating officer" },
            {
              key: "updated_at",
              title: "Updated",
              render: (c) => time(c.updated_at),
            },
            {
              key: "action",
              title: "",
              sortable: false,
              render: (c) => (
                <Button variant="ghost" onClick={() => setSelected(c.id)}>
                  Open case
                </Button>
              ),
            },
          ]}
        />
      </Panel>
      {create && (
        <Modal
          title="Open a missing person case"
          onClose={() => setCreate(false)}
        >
          <SubmitForm
            onCancel={() => setCreate(false)}
            submit="Create case record"
            onSubmit={async (f) => {
              const d = Object.fromEntries(f);
              d.tourist_id = Number(d.tourist_id);
              d.officer_id = Number(d.officer_id);
              d.last_seen_at = new Date(d.last_seen_at).toISOString();
              await mutate("/cases", d, "POST", "Case opened");
              setCreate(false);
            }}
          >
            <Select
              label="Tourist"
              name="tourist_id"
              options={data.tourists.map((t) => ({
                value: t.id,
                label: t.name + " · " + t.reference,
              }))}
            />
            <Select
              label="Investigating officer"
              name="officer_id"
              options={data.officers.map((o) => ({
                value: o.id,
                label: o.name + " · " + o.region,
              }))}
            />
            <Field label="Case title" name="title" minLength={3} required />
            <div className="form-grid">
              <Field
                label="Last seen at"
                name="last_seen_at"
                type="datetime-local"
                required
              />
              <Field
                label="Last known location"
                name="last_location"
                required
                minLength={3}
              />
            </div>
            <Field label="Description">
              <textarea name="description" minLength={5} required />
            </Field>
            <Notice>
              This creates an internal tracking record, not an official FIR.
            </Notice>
          </SubmitForm>
        </Modal>
      )}
      {selected && (
        <Modal
          title={`Case CASE-${String(selected).padStart(4, "0")}`}
          wide
          onClose={() => setSelected(null)}
        >
          {error && <Notice type="danger">{error}</Notice>}
          {!detail ? (
            <Loading />
          ) : (
            <>
              <div className="spread">
                <h3>{detail.case.title}</h3>
                <Badge value={detail.case.status} />
              </div>
              <p>{detail.case.description}</p>
              <Notice>
                Last seen: {time(detail.case.last_seen_at)} ·{" "}
                {detail.case.last_location}
              </Notice>
              <div className="grid-two">
                <Panel title="Investigation timeline">
                  <Timeline
                    items={detail.updates.map((u) => ({
                      ...u,
                      time: time(u.created_at),
                    }))}
                  />
                </Panel>
                <div>
                  <SubmitForm
                    submit="Add case update"
                    onSubmit={async (f) => {
                      await mutate(
                        "/cases/" + selected,
                        Object.fromEntries(f),
                        "PATCH",
                        "Case updated",
                      );
                      await load(selected);
                    }}
                  >
                    <Select
                      label="Case status"
                      name="status"
                      key={detail.case.status}
                      defaultValue={detail.case.status}
                      options={["OPEN", "INVESTIGATING", "RESOLVED", "CLOSED"]}
                    />
                    <Field label="Investigation note">
                      <textarea
                        name="note"
                        required
                        minLength={3}
                        placeholder="Record a lead, action taken or resolution details."
                      />
                    </Field>
                  </SubmitForm>
                </div>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
export function Analytics() {
  const { data } = usePortal();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    const key = d.toISOString().slice(0, 10);
    return {
      day: d.toLocaleDateString("en-IN", { weekday: "short" }),
      alerts: data.alerts.filter((a) => a.created_at.slice(0, 10) === key)
        .length,
      resolved: data.alerts.filter((a) => a.resolved_at?.slice(0, 10) === key)
        .length,
    };
  });
  const types = ["PANIC", "GEOFENCE", "WEATHER"].map((type) => ({
      name: label(type),
      value: data.alerts.filter((a) => a.type === type).length,
    })),
    regions = ["Jaipur", "Delhi", "Agra", "Udaipur"].map((region) => ({
      name: region,
      alerts: data.alerts.filter((a) => a.region === region).length,
    }));
  return (
    <>
      <PageHeading
        eyebrow="OPERATIONAL INSIGHTS"
        title="Safety analytics"
        description="Metrics calculated from registered visitors and recorded incidents."
        actions={
          <a href="/api/reports.csv" className="btn btn-secondary">
            <Download size={16} />
            Export incident data
          </a>
        }
      />
      <div className="stats-grid">
        <Stat
          label="Registered visitors"
          value={data.tourists.length}
          detail="All accessible tourist records"
          icon={Users}
        />
        <Stat
          label="Incidents recorded"
          value={data.alerts.length}
          detail="Across panic, geofence and weather"
          icon={TriangleAlert}
        />
        <Stat
          label="Resolution rate"
          value={
            data.alerts.length
              ? Math.round(
                  (data.alerts.filter((a) => a.status === "RESOLVED").length /
                    data.alerts.length) *
                    100,
                ) + "%"
              : "—"
          }
          detail="Resolved / total incidents"
          icon={ShieldCheck}
        />
        <Stat
          label="Avg. first response"
          value={
            responseMinutes(data.alerts) == null
              ? "—"
              : responseMinutes(data.alerts) + " min"
          }
          detail="Acknowledged incidents only"
          icon={Timer}
        />
      </div>
      <div className="grid-two">
        <Panel title="Incident activity" description="Last 7 days">
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={days}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8ef"
                />
                <XAxis dataKey="day" axisLine={false} tickLine={false} />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="alerts"
                  name="New incidents"
                  stroke="#245b89"
                  fill="#dbe9f2"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="resolved"
                  name="Resolved"
                  stroke="#2f8069"
                  fill="transparent"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Incidents by category">
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={types}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip />
                <Bar
                  dataKey="value"
                  name="Incidents"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={55}
                >
                  {types.map((t, i) => (
                    <Cell
                      key={t.name}
                      fill={["#b94b54", "#c4973c", "#4b789b"][i]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Regional incident distribution">
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={regions} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={70}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip />
                <Bar
                  dataKey="alerts"
                  name="Incidents"
                  fill="#476f91"
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Identity & case summary">
          <div className="metric-list">
            {[
              [
                "Active travel identities",
                data.tourists.filter((t) => t.id_status === "ACTIVE").length,
              ],
              [
                "Expired identities",
                data.tourists.filter((t) => t.id_status === "EXPIRED").length,
              ],
              [
                "Location sharing enabled",
                data.tourists.filter((t) => t.sharing).length,
              ],
              [
                "Open investigations",
                data.cases.filter((c) =>
                  ["OPEN", "INVESTIGATING"].includes(c.status),
                ).length,
              ],
              [
                "Weather-related incidents",
                data.alerts.filter((a) => a.type === "WEATHER").length,
              ],
              [
                "Active risk zones",
                data.zones.filter((z) => z.level !== "SAFE").length,
              ],
            ].map(([name, value]) => (
              <div key={name}>
                <span>{name}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
