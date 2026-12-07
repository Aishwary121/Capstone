import { useState, useEffect } from "react";
import {
  Plus,
  Trash2,
  Pencil,
  Megaphone,
  Download,
  ShieldCheck,
  Mail,
  FileText,
  Users,
  MapPinned,
} from "lucide-react";
import { usePortal } from "../context";
import { api, time, label } from "../api";
import {
  PageHeading,
  Panel,
  Button,
  Badge,
  Field,
  Select,
  SubmitForm,
  Modal,
  Notice,
  Table,
  Empty,
} from "../components/ui";
import SafetyMap from "../components/SafetyMap";
const regions = ["Jaipur", "Delhi", "Agra", "Udaipur"];
export function Zones() {
  const { data, mutate } = usePortal(),
    [editing, setEditing] = useState(null),
    [polygon, setPolygon] = useState(null),
    [error, setError] = useState("");
  const begin = (z) => {
    setEditing(z);
    setPolygon(z.polygon || null);
    setError("");
  };
  return (
    <>
      <PageHeading
        eyebrow="GEOGRAPHIC SAFETY CONTROLS"
        title="Risk zone management"
        description="Define visitor safety boundaries and issue location-based guidance."
        actions={
          <Button onClick={() => begin({})}>
            <Plus size={17} />
            Create a zone
          </Button>
        }
      />
      <Panel>
        <SafetyMap zones={data.zones} height={380} />
      </Panel>
      <Panel title="Active zone register">
        <Table
          rows={data.zones}
          columns={[
            {
              key: "name",
              title: "Zone name",
              render: (z) => (
                <div className="cell-stack">
                  <strong>{z.name}</strong>
                  <small>{z.description}</small>
                </div>
              ),
            },
            { key: "region", title: "Region" },
            {
              key: "level",
              title: "Classification",
              render: (z) => <Badge value={z.level} />,
            },
            {
              key: "updated_at",
              title: "Updated",
              render: (z) => time(z.updated_at),
            },
            {
              key: "action",
              title: "Actions",
              sortable: false,
              render: (z) => (
                <div className="actions">
                  <Button variant="ghost" onClick={() => begin(z)}>
                    <Pencil size={15} />
                    Edit
                  </Button>
                  <button
                    className="icon-button text-danger"
                    aria-label={"Delete " + z.name}
                    onClick={() => {
                      if (confirm("Deactivate this risk zone?"))
                        mutate(
                          "/zones/" + z.id,
                          undefined,
                          "DELETE",
                          "Zone deactivated",
                        ).catch((e) => setError(e.message));
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ),
            },
          ]}
        />
        {error && <Notice type="danger">{error}</Notice>}
      </Panel>
      {editing && (
        <Modal
          wide
          title={editing.id ? "Edit risk zone" : "Create risk zone"}
          onClose={() => setEditing(null)}
        >
          <SubmitForm
            onCancel={() => setEditing(null)}
            submit="Save zone"
            onSubmit={async (f) => {
              if (!polygon) throw Error("Draw a polygon on the map first.");
              const d = { ...Object.fromEntries(f), polygon };
              await mutate(
                "/zones" + (editing.id ? "/" + editing.id : ""),
                d,
                editing.id ? "PATCH" : "POST",
                "Zone saved",
              );
              setEditing(null);
            }}
          >
            <div className="form-grid">
              <Field
                label="Zone name"
                name="name"
                defaultValue={editing.name}
                required
                minLength={3}
              />
              <Select
                label="Classification"
                name="level"
                defaultValue={editing.level || "CAUTION"}
                options={["SAFE", "CAUTION", "RESTRICTED"]}
              />
              {!editing.id && (
                <Select label="Region" name="region" options={regions} />
              )}
              <Field label="Visitor guidance">
                <textarea
                  name="description"
                  defaultValue={editing.description}
                  maxLength={1000}
                />
              </Field>
            </div>
            <Notice>
              Use the polygon tool on the left of the map. Click points, then
              click the first point to finish. Drawing again replaces the
              boundary.
            </Notice>
            <SafetyMap
              draw
              zones={
                polygon
                  ? [
                      {
                        name: "Selected boundary",
                        level: editing.level || "CAUTION",
                        polygon,
                      },
                    ]
                  : []
              }
              height={340}
              onDraw={setPolygon}
            />
            <p className="small muted">
              {polygon
                ? `${polygon.coordinates[0].length - 1} boundary points selected`
                : "No boundary selected yet"}
            </p>
          </SubmitForm>
        </Modal>
      )}
    </>
  );
}
export function Broadcasts() {
  const { data, mutate } = usePortal(),
    [result, setResult] = useState(null);
  return (
    <>
      <PageHeading
        eyebrow="REGIONAL COMMUNICATIONS"
        title="Broadcast advisories"
        description="Send a clear safety message to tourists registered in a selected region."
      />
      <div className="grid-two">
        <Panel title="Compose an advisory">
          <SubmitForm
            submit="Publish advisory"
            onSubmit={async (f) => {
              const r = await mutate(
                "/broadcasts",
                Object.fromEntries(f),
                "POST",
              );
              setResult(
                `Advisory delivered to ${r.count} tourist notification inboxes.`,
              );
            }}
          >
            <Field
              label="Advisory title"
              name="title"
              required
              minLength={3}
              maxLength={150}
            />
            <div className="form-grid">
              <Select label="Target region" name="region" options={regions} />
              <Select
                label="Priority"
                name="severity"
                options={["INFO", "WARNING", "DANGER"]}
              />
            </div>
            <Field label="Message">
              <textarea
                name="message"
                required
                minLength={5}
                maxLength={2000}
                rows={6}
                placeholder="State the situation and what visitors should do."
              />
            </Field>
            <Notice>
              Recipients are selected by registered trip region. A delivery
              count confirms inbox creation, not that every visitor has read the
              message.
            </Notice>
          </SubmitForm>
          {result && <Notice type="success">{result}</Notice>}
        </Panel>
        <Panel title="Published advisories">
          {data.broadcasts.length ? (
            data.broadcasts.map((b) => (
              <article key={b.id} className="advisory-item">
                <div className="spread">
                  <Badge value={b.severity} />
                  <small>{time(b.created_at)}</small>
                </div>
                <h3>{b.title}</h3>
                <p>{b.message}</p>
                <span className="small muted">{b.region} region</span>
              </article>
            ))
          ) : (
            <Empty title="No advisories published" />
          )}
        </Panel>
      </div>
    </>
  );
}
export function UserManagement() {
  const { user, mutate } = usePortal(),
    [users, setUsers] = useState([]),
    [create, setCreate] = useState(false),
    [error, setError] = useState("");
  const load = () =>
    api("/users")
      .then(setUsers)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  return (
    <>
      <PageHeading
        eyebrow="ACCESS ADMINISTRATION"
        title="User management"
        description="Review account roles, regional assignments and access status."
        actions={
          user.role === "SUPER_ADMIN" && (
            <Button onClick={() => setCreate(true)}>
              <Plus size={17} />
              Add department user
            </Button>
          )
        }
      />
      {user.role !== "SUPER_ADMIN" && (
        <Notice>
          Tourism administrators can review accounts. A Super Admin manages
          privileged account creation and access.
        </Notice>
      )}
      {error && <Notice type="danger">{error}</Notice>}
      <Panel>
        <Table
          rows={users}
          columns={[
            {
              key: "name",
              title: "Name",
              render: (u) => (
                <div className="cell-stack">
                  <strong>{u.name}</strong>
                  <small>{u.email}</small>
                </div>
              ),
            },
            { key: "role", title: "Role", render: (u) => label(u.role) },
            { key: "region", title: "Assigned region" },
            {
              key: "active",
              title: "Access",
              render: (u) => (
                <Badge value={u.active ? "active" : "revoked"}>
                  {u.active ? "Enabled" : "Disabled"}
                </Badge>
              ),
            },
            {
              key: "action",
              title: "",
              sortable: false,
              render: (u) =>
                user.role === "SUPER_ADMIN" && u.id !== user.id ? (
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      if (
                        confirm(
                          `${u.active ? "Disable" : "Enable"} this account?`,
                        )
                      )
                        try {
                          await mutate(
                            "/users/" + u.id,
                            { active: !u.active },
                            "PATCH",
                          );
                          load();
                        } catch (e) {
                          setError(e.message);
                        }
                    }}
                  >
                    {u.active ? "Disable access" : "Enable access"}
                  </Button>
                ) : null,
            },
          ]}
        />
      </Panel>
      {create && (
        <Modal title="Add department user" onClose={() => setCreate(false)}>
          <SubmitForm
            onCancel={() => setCreate(false)}
            submit="Create account"
            onSubmit={async (f) => {
              await mutate(
                "/users",
                Object.fromEntries(f),
                "POST",
                "User account created",
              );
              setCreate(false);
              load();
            }}
          >
            <Field label="Full name" name="name" required minLength={2} />
            <Field label="Email address" name="email" type="email" required />
            <Field
              label="Temporary password"
              name="password"
              type="password"
              minLength={8}
              required
            />
            <Select
              label="Role"
              name="role"
              options={["POLICE", "STAFF", "ADMIN", "SUPER_ADMIN"]}
            />
            <Select label="Assigned region" name="region" options={regions} />
          </SubmitForm>
        </Modal>
      )}
    </>
  );
}
export function Reports() {
  const { data } = usePortal(),
    [tab, setTab] = useState("audit"),
    [audit, setAudit] = useState([]),
    [outbox, setOutbox] = useState([]),
    [error, setError] = useState(""),
    [mail, setMail] = useState(null);
  useEffect(() => {
    Promise.all([api("/audit"), api("/outbox")])
      .then(([a, o]) => {
        setAudit(a);
        setOutbox(o);
      })
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <PageHeading
        eyebrow="ACCOUNTABILITY & RECORDS"
        title="Reports & audit"
        description="Review system access, exported incident records and notification delivery."
        actions={
          <a href="/api/reports.csv" className="btn btn-secondary">
            <Download size={16} />
            Download incident report
          </a>
        }
      />
      <div className="report-summary">
        <div>
          <FileText />
          <h3>Incident register</h3>
          <p>
            CSV export with incident type, region, status and response
            timestamps.
          </p>
        </div>
        <div>
          <ShieldCheck />
          <h3>Access accountability</h3>
          <p>
            Identity lookups, verification, case actions and administrative
            changes are recorded.
          </p>
        </div>
        <div>
          <Mail />
          <h3>Notification delivery</h3>
          <p>
            Inspect delivery status. Demo emails are stored locally and not sent
            externally.
          </p>
        </div>
      </div>
      <div className="tabs">
        <button
          className={tab === "audit" ? "active" : ""}
          onClick={() => setTab("audit")}
        >
          Audit trail
        </button>
        <button
          className={tab === "mail" ? "active" : ""}
          onClick={() => setTab("mail")}
        >
          Email outbox
        </button>
        <button
          className={tab === "system" ? "active" : ""}
          onClick={() => setTab("system")}
        >
          System information
        </button>
      </div>
      {error && <Notice type="danger">{error}</Notice>}
      <Panel>
        {tab === "audit" ? (
          <Table
            rows={audit}
            columns={[
              {
                key: "created_at",
                title: "Timestamp",
                render: (a) => time(a.created_at),
              },
              {
                key: "actor",
                title: "Actor",
                render: (a) => a.actor || "System",
              },
              {
                key: "action",
                title: "Action",
                render: (a) => label(a.action),
              },
              { key: "resource", title: "Resource" },
              {
                key: "details",
                title: "Details",
                render: (a) =>
                  Object.keys(a.details).length
                    ? JSON.stringify(a.details)
                    : "—",
              },
            ]}
          />
        ) : tab === "mail" ? (
          <Table
            rows={outbox}
            columns={[
              { key: "recipient", title: "Recipient" },
              { key: "subject", title: "Subject" },
              {
                key: "status",
                title: "Delivery",
                render: (m) => <Badge value={m.status} />,
              },
              {
                key: "created_at",
                title: "Created",
                render: (m) => time(m.created_at),
              },
              {
                key: "action",
                title: "",
                sortable: false,
                render: (m) => (
                  <Button variant="ghost" onClick={() => setMail(m)}>
                    View message
                  </Button>
                ),
              },
            ]}
          />
        ) : (
          <dl className="detail-list">
            <div>
              <dt>Structured data</dt>
              <dd>{data.storage.database}</dd>
            </div>
            <div>
              <dt>Location & weather logs</dt>
              <dd>{data.storage.logs}</dd>
            </div>
            <div>
              <dt>Identity network</dt>
              <dd>{data.storage.blockchain}</dd>
            </div>
            <div>
              <dt>Environment</dt>
              <dd>
                {data.demo ? "Demonstration mode" : "Configured integrations"}
              </dd>
            </div>
            <div>
              <dt>Location retention</dt>
              <dd>30 days for local history; MongoDB TTL when configured</dd>
            </div>
          </dl>
        )}
      </Panel>
      {mail && (
        <Modal title={mail.subject} onClose={() => setMail(null)}>
          <p>
            <strong>To:</strong> {mail.recipient}
          </p>
          <Badge value={mail.status} />
          <pre className="mail-body">{mail.body}</pre>
          {mail.error && <Notice type="danger">{mail.error}</Notice>}
        </Modal>
      )}
    </>
  );
}
