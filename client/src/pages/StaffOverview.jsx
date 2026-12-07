import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  ShieldCheck,
  CircleAlert,
  CalendarDays,
  MapPin,
  Plus,
  ScanLine,
  ArrowUpRight,
  ChevronRight,
  IdCard,
  ClipboardCheck,
  UserRoundCheck,
  Megaphone,
  Bell,
} from "lucide-react";
import { usePortal } from "../context";
import { time } from "../api";
import { PageHeading, Panel, Modal, Badge, Empty } from "../components/ui";
import TravelArt from "../components/TravelArt";

function DeskMetric({ icon: Icon, tone, title, value, detail, to }) {
  return (
    <Link className={"command-stat " + tone} to={to}>
      <span className={"command-stat-icon " + tone}>
        <Icon size={23} />
      </span>
      <div className="command-stat-copy">
        <span className="command-stat-label">{title}</span>
        <div className="command-stat-value">
          <strong>{value}</strong>
        </div>
        <span className="command-stat-detail">{detail}</span>
      </div>
      <ArrowUpRight className="command-stat-arrow" size={14} />
    </Link>
  );
}

export default function StaffOverview({ Registry }) {
  const { data, user } = usePortal();
  const [advisories, setAdvisories] = useState(false);
  const now = new Date();
  const active = data.tourists.filter((t) => t.id_status === "ACTIVE").length;
  const pending = data.tourists.filter((t) =>
    ["PENDING", "FAILED"].includes(t.id_status),
  ).length;
  const registeredToday = data.tourists.filter(
    (t) => new Date(t.created_at).toDateString() === now.toDateString(),
  ).length;
  const unread = data.notifications.filter((n) => !n.read_at).length;
  const latest = data.broadcasts[0];
  return (
    <div className="staff-dashboard">
      <PageHeading
        eyebrow="ENTRY POINT OPERATIONS"
        title="Registration overview"
        description="Welcome visitors, issue digital identities and keep every arrival organised."
        actions={
          <div className="command-context">
            <div className="command-region">
              <MapPin size={18} />
              <span>
                <strong>{user.region || "Visitor"} entry desk</strong>
                <small>Staff workspace</small>
              </span>
            </div>
            <div className="command-date">
              <CalendarDays size={18} />
              <span>
                <strong>Today</strong>
                <time>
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
      <section className="staff-welcome">
        <div className="staff-welcome-copy">
          <span className="staff-greeting">
            WELCOME BACK, {user.name.split(" ")[0].toUpperCase()}
          </span>
          <h2>
            A warm welcome.
            <br />A safer journey.
          </h2>
          <p>
            Create a visitor's travel record and help them get ready to explore
            with confidence.
          </p>
          <div className="actions">
            <Link className="btn btn-primary" to="/app/register">
              <Plus size={17} />
              Register a tourist
            </Link>
            <Link className="btn btn-secondary" to="/app/tourists?scan=1">
              <ScanLine size={17} />
              Scan a digital ID
            </Link>
          </div>
        </div>
        <div className="staff-welcome-art" aria-hidden="true">
          <TravelArt kind="palace" />
        </div>
        <div className="staff-welcome-seal">
          <ShieldCheck size={17} />A thoughtful start to every visit
        </div>
      </section>
      <div className="command-stats staff-stats">
        <DeskMetric
          icon={Users}
          tone="blue"
          title="IDs issued"
          value={data.tourists.length}
          detail="Tourists registered by you"
          to="/app/tourists"
        />
        <DeskMetric
          icon={ShieldCheck}
          tone="green"
          title="Active identities"
          value={active}
          detail="Within their trip validity"
          to="/app/tourists?status=ACTIVE"
        />
        <DeskMetric
          icon={CircleAlert}
          tone="red"
          title="Needs attention"
          value={pending}
          detail="Pending or failed issuance"
          to="/app/tourists?status=ATTENTION"
        />
        <DeskMetric
          icon={CalendarDays}
          tone="violet"
          title="Registered today"
          value={registeredToday}
          detail="New arrivals recorded today"
          to="/app/tourists?period=TODAY"
        />
      </div>
      <div className="staff-workspace">
        <div className="staff-records">
          <Registry embedded />{" "}
          <Panel
            className="staff-checklist"
            title={
              <>
                <ClipboardCheck size={18} />
                At the entry desk
              </>
            }
          >
            <ol>
              <li>
                <span>01</span>
                <div>
                  <strong>Record the visit</strong>
                  <p>
                    Add visitor details, trip dates and an emergency contact.
                  </p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <strong>Confirm the details</strong>
                  <p>
                    Review the information with the visitor and obtain consent.
                  </p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <strong>Hand over the digital ID</strong>
                  <p>
                    Help the visitor sign in and find their QR identity card.
                  </p>
                </div>
              </li>
            </ol>
          </Panel>
        </div>
        <aside className="staff-desk-side">
          <Panel
            className="staff-verification"
            title={
              <>
                <ScanLine size={18} />
                Digital ID verification
              </>
            }
          >
            <div className="staff-scan-symbol" aria-hidden="true">
              <IdCard size={36} strokeWidth={1.5} />
            </div>
            <h3>One scan. A clear record.</h3>
            <p>
              Use a camera, upload a QR image or enter a tourist reference to
              open an ID you issued.
            </p>
            <Link className="btn btn-primary" to="/app/tourists?scan=1">
              <ScanLine size={16} />
              Open QR scanner
            </Link>
            <span className="staff-card-footnote">
              <ShieldCheck size={13} />
              Verify integrity from the tourist record
            </span>
          </Panel>
          <Panel
            className="staff-advisory"
            title={
              <>
                <Megaphone size={18} />
                Regional advisory
              </>
            }
            action={
              <button
                className="command-text-link"
                type="button"
                onClick={() => setAdvisories(true)}
              >
                View all
              </button>
            }
          >
            {latest ? (
              <button
                className="staff-advisory-button"
                onClick={() => setAdvisories(true)}
              >
                <strong>{latest.title}</strong>
                <p>{latest.message}</p>
                <small>{time(latest.created_at)}</small>
                <ChevronRight size={16} />
              </button>
            ) : (
              <p className="staff-no-advisory">
                No regional advisories have been published.
              </p>
            )}
          </Panel>
          <Link className="staff-notification-link" to="/app/notifications">
            <Bell size={18} />
            <span>
              <strong>
                {unread ? unread + " unread updates" : "You're all caught up"}
              </strong>
              <small>Open notification center</small>
            </span>
            <ChevronRight size={16} />
          </Link>
        </aside>
      </div>
      <div className="staff-scope-note">
        <UserRoundCheck size={15} />
        <p>This workspace shows the visitor records issued by your account.</p>
      </div>
      {advisories && (
        <Modal title="Regional advisories" onClose={() => setAdvisories(false)}>
          {data.broadcasts.length ? (
            <div className="command-advisory-list">
              {data.broadcasts.map((item) => (
                <article key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <Badge value={item.severity} />
                  </div>
                  <p>{item.message}</p>
                  <small>
                    {item.region}
                    {" \u00b7 "}
                    {time(item.created_at)}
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
