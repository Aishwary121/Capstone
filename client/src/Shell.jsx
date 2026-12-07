import React, { useEffect, useId, useRef, useState } from "react";
import {
  NavLink,
  Link,
  Outlet,
  useNavigate,
  Navigate,
  useLocation,
} from "react-router-dom";
import {
  LayoutDashboard,
  MapPinned,
  IdCard,
  Route,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  TriangleAlert,
  Users,
  FolderSearch,
  ChartNoAxesCombined,
  Megaphone,
  Map,
  UserPlus,
  ClipboardList,
  FileText,
  LifeBuoy,
  Search,
  ArrowUpRight,
  Phone,
  ChevronRight,
  MapPin,
} from "lucide-react";
import { usePortal } from "./context";
import { Brand, Avatar, Button, Loading, Notice } from "./components/ui";
import TravelArt from "./components/TravelArt";
import { SOS } from "./pages/Tourist";

const shared = [
  ["", "Overview", LayoutDashboard],
  ["map", "Live safety map", MapPinned],
  ["alerts", "Incident alerts", TriangleAlert],
  ["tourists", "Tourist registry", IdCard],
  ["cases", "Missing person cases", FolderSearch],
  ["assigned", "My assigned cases", ClipboardList],
];
const tourist = [
  ["", "My overview", LayoutDashboard],
  ["map", "Safety map", MapPinned],
  ["id", "My digital ID", IdCard],
  ["itinerary", "Trip itinerary", Route],
  ["notifications", "Notifications", Bell],
  ["settings#emergency-contacts", "Emergency contacts", Phone],
  ["settings", "Privacy & settings", Settings],
];
const staff = [
  ["", "Overview", LayoutDashboard],
  ["register", "Register a tourist", UserPlus],
  ["tourists", "My issued IDs", IdCard],
  ["notifications", "Notifications", Bell],
];
const pathTo = (path) => "/app" + (path ? "/" + path : "");

function WorkspaceSearch({ pages }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  const wrapper = useRef(null);
  const input = useRef(null);
  const listId = useId();
  const navigate = useNavigate();
  const location = useLocation();
  const results = pages.filter(([, title]) =>
    title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const choose = (path) => {
    navigate(pathTo(path));
    setOpen(false);
    setQuery("");
    input.current?.blur();
  };
  useEffect(() => {
    setOpen(false);
    setQuery("");
  }, [location.pathname, location.hash]);
  useEffect(() => {
    const dismiss = (event) => {
      if (!wrapper.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  return (
    <div
      className="workspace-search"
      ref={wrapper}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Search size={18} aria-hidden="true" />
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-label="Search workspace pages"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={
          open && results[selected] ? `${listId}-${selected}` : undefined
        }
        autoComplete="off"
        placeholder="Search pages, safety tools..."
        value={query}
        onFocus={() => {
          setOpen(true);
          setSelected(0);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setSelected(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            event.stopPropagation();
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            if (results.length)
              setSelected(
                (value) =>
                  (value +
                    (event.key === "ArrowDown" ? 1 : -1) +
                    results.length) %
                  results.length,
              );
          }
          if (event.key === "Enter" && open && results[selected]) {
            event.preventDefault();
            choose(results[selected][0]);
          }
        }}
      />
      <span className="search-hint" aria-hidden="true">
        Search
      </span>
      {open && (
        <div className="workspace-search-panel">
          <span className="search-caption">
            {query.trim() ? "Matching pages" : "Quick navigation"}
          </span>
          <div id={listId} role="listbox" aria-label="Workspace pages">
            {results.map(([path, title, Icon], index) => (
              <button
                type="button"
                key={path}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === selected}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setSelected(index)}
                onClick={() => choose(path)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{title}</span>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            ))}
          </div>
          {!results.length && (
            <p className="search-empty" role="status">
              No matching pages. Try “map” or “overview”.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function Shell() {
  const { user, data, loading, error, logout, online, refresh } = usePortal();
  const [menu, setMenu] = useState(false);
  const [sos, setSos] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [accountError, setAccountError] = useState("");
  const sidebarRef = useRef(null);
  const menuButtonRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isTourist = user?.role === "TOURIST";
  const isStaff = user?.role === "STAFF";
  const isOperations = ["STAFF", "POLICE", "ADMIN", "SUPER_ADMIN"].includes(
    user?.role,
  );
  const canSendSos = isTourist && Boolean(data?.my);
  useEffect(() => setMenu(false), [location.pathname, location.hash]);
  useEffect(() => {
    const openSos = () => {
      if (canSendSos) setSos(true);
    };
    window.addEventListener("tourist:open-sos", openSos);
    return () => window.removeEventListener("tourist:open-sos", openSos);
  }, [canSendSos]);
  useEffect(() => {
    if (!menu) return;
    const previouslyFocused = document.activeElement;
    const close = () => {
      setMenu(false);
      menuButtonRef.current?.focus();
    };
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
      if (
        event.key === "Tab" &&
        window.matchMedia("(max-width: 900px)").matches
      ) {
        const focusable = sidebarRef.current?.querySelectorAll(
          "a[href], button:not([disabled])",
        );
        if (!focusable?.length) return;
        const first = focusable[0],
          last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    sidebarRef.current?.querySelector("a[href]")?.focus();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (sidebarRef.current?.contains(document.activeElement))
        previouslyFocused?.focus();
    };
  }, [menu]);
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (!data)
    return (
      <div className="about">
        <Notice type="danger">{error || "Unable to load workspace."}</Notice>
        <Button onClick={() => refresh().catch(() => {})}>Try again</Button>
      </div>
    );
  const isManager = ["ADMIN", "SUPER_ADMIN"].includes(user.role);
  let nav = isTourist ? tourist : user.role === "STAFF" ? staff : shared;
  if (isManager)
    nav = [
      ...shared.filter((item) => item[0] !== "assigned"),
      ["analytics", "Analytics", ChartNoAxesCombined],
      ["zones", "Risk zone management", Map],
      ["broadcasts", "Broadcast advisories", Megaphone],
      ["users", "User management", Users],
      ["reports", "Reports & audit", FileText],
    ];
  if (user.role === "POLICE")
    nav = [...shared, ["notifications", "Notifications & advisories", Bell]];
  const unread = data.notifications.filter(
    (notification) => !notification.read_at,
  ).length;
  const newAlerts = data.alerts.filter(
    (alert) => alert.status === "NEW",
  ).length;
  const searchPages = nav.some(([path]) => path === "notifications")
    ? nav
    : [...nav, ["notifications", "Notifications", Bell]];
  const navActive = (path, isActive) => {
    if (path === "settings#emergency-contacts")
      return (
        location.pathname === "/app/settings" &&
        location.hash === "#emergency-contacts"
      );
    if (path === "settings")
      return isActive && location.hash !== "#emergency-contacts";
    return isActive;
  };
  return (
    <div
      className={`portal refreshed-portal ${isTourist ? "tourist-portal" : ""} ${isOperations ? "operations-portal" : ""} ${isStaff ? "staff-portal" : ""}`}
    >
      <aside
        ref={sidebarRef}
        id="workspace-navigation"
        className={`sidebar ${menu ? "sidebar-open" : ""}`}
        aria-label="Workspace navigation"
      >
        <div className="sidebar-brand-row">
          <Link
            to="/app"
            className="sidebar-brand-link"
            aria-label="Tourist Safety home"
          >
            <Brand compact />
            <span className="brand-tagline">Travel safe · Explore more</span>
          </Link>
          <button
            className="icon-button drawer-close"
            type="button"
            aria-label="Close navigation"
            onClick={() => setMenu(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="workspace-label">
          {isTourist
            ? "YOUR TRAVEL COMPANION"
            : user.role === "STAFF"
              ? "ENTRY POINT OPERATIONS"
              : "OPERATIONS WORKSPACE"}
        </div>
        <nav aria-label="Main navigation">
          {nav.map(([path, title, Icon]) => (
            <NavLink
              end={path === ""}
              key={path}
              to={pathTo(path)}
              className={({ isActive }) =>
                [
                  navActive(path, isActive) ? "active" : "",
                  isOperations &&
                  ((user.role === "POLICE" && path === "notifications") ||
                    (isManager && path === "analytics"))
                    ? "operations-nav-secondary"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")
              }
              aria-current={
                path.startsWith("settings")
                  ? navActive(path, location.pathname === "/app/settings")
                    ? "page"
                    : false
                  : undefined
              }
            >
              <Icon size={19} aria-hidden="true" />
              <span>{title}</span>
              {path === "alerts" && newAlerts > 0 && (
                <b className="nav-count">{newAlerts}</b>
              )}
              {path === "notifications" && unread > 0 && (
                <b className="nav-count">{unread}</b>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {isTourist ? (
            <div className="sidebar-travel-card">
              <TravelArt kind="city" className="sidebar-travel-art" />
              <span className="sidebar-travel-shield">
                <ShieldCheck size={15} /> A little care. A better journey.
              </span>
              <strong>Explore with confidence</strong>
              <p>Your safety companion, wherever you go.</p>
            </div>
          ) : isOperations ? (
            <div className="operations-region-card">
              <div className="operations-region-art">
                <TravelArt kind="palace" />
              </div>
              <div className="operations-region-caption">
                <MapPin size={18} aria-hidden="true" />
                <div>
                  <strong>
                    {user.role === "POLICE"
                      ? `${user.region || "Assigned"} region`
                      : isStaff
                        ? (user.region || "Visitor") + " entry desk"
                        : "Tourism safety network"}
                  </strong>
                  <small>
                    {isStaff
                      ? "Visitor registration & identity"
                      : user.role === "POLICE"
                        ? "Regional response workspace"
                        : "Coordination across all regions"}
                  </small>
                </div>
              </div>
              <span
                className={`operations-system-status ${online ? "is-online" : ""}`}
              >
                <i aria-hidden="true" />
                {online
                  ? "Live updates connected"
                  : "Reconnecting to live updates"}
              </span>
            </div>
          ) : (
            <div className="system-note">
              <ShieldCheck size={24} />
              <div>
                <strong>Tourist Safety Network</strong>
                <small>Coordinated care, every day</small>
              </div>
            </div>
          )}
          <Link to="/about">
            About this platform <ArrowUpRight size={13} />
          </Link>
          {data.demo && (
            <span className="sidebar-demo-note">Academic demonstration</span>
          )}
        </div>
      </aside>
      {menu && (
        <button
          aria-label="Close navigation overlay"
          className="sidebar-overlay"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="portal-main">
        <header className="topbar">
          <button
            ref={menuButtonRef}
            className="icon-button menu-toggle"
            aria-label={menu ? "Close navigation" : "Open navigation"}
            aria-expanded={menu}
            aria-controls="workspace-navigation"
            onClick={() => setMenu(!menu)}
          >
            <Menu size={22} />
          </button>
          <WorkspaceSearch pages={searchPages} />
          <div className="topbar-right">
            <div
              className={`connection ${online ? "connected" : ""}`}
              aria-live="polite"
            >
              <i />
              <div>
                <strong>{online ? "Connected" : "Reconnecting"}</strong>
                <small>
                  {online
                    ? isOperations
                      ? "Live data updating"
                      : "Workspace updates active"
                    : "Trying to reconnect"}
                </small>
              </div>
            </div>
            <Link
              to="/app/notifications"
              className="icon-button notification-button"
              aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
            >
              <Bell size={20} />
              {unread > 0 && (
                <b aria-hidden="true">
                  {isOperations ? (unread > 99 ? "99+" : unread) : null}
                </b>
              )}
            </Link>
            <div className="account">
              <Avatar name={user.name} />
              <div>
                <strong>{user.name}</strong>
                <small>
                  {user.role === "POLICE"
                    ? `${user.region || "Assigned"} region`
                    : user.role.replaceAll("_", " ").toLowerCase()}
                </small>
              </div>
            </div>
            <button
              className="icon-button sign-out-button"
              aria-label="Sign out"
              title="Sign out"
              disabled={signingOut}
              onClick={async () => {
                setSigningOut(true);
                setAccountError("");
                try {
                  await logout();
                  navigate("/login");
                } catch (problem) {
                  setAccountError(
                    problem.message || "Unable to sign out. Please try again.",
                  );
                } finally {
                  setSigningOut(false);
                }
              }}
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        {data.demo && (
          <div className="demo-ribbon">
            <span>
              <ShieldCheck size={12} /> Capstone demo workspace
            </span>
            <span>Sample identities · Simulations are labeled</span>
          </div>
        )}
        <main className="page-content">
          {(error || accountError) && (
            <Notice type="danger">{accountError || error}</Notice>
          )}
          <Outlet />
        </main>
        <footer className="portal-footer">
          <span>Tourist Safety · Travel with peace of mind</span>
          <span>Consent. Awareness. Coordinated response.</span>
        </footer>
      </div>
      {canSendSos && (
        <button className="sos-fab" onClick={() => setSos(true)}>
          <LifeBuoy size={21} /> Emergency SOS
        </button>
      )}
      {sos && <SOS onClose={() => setSos(false)} />}
      {isTourist && (
        <nav className="bottom-nav" aria-label="Mobile navigation">
          {[
            ["", "Home", LayoutDashboard],
            ["map", "Map", MapPinned],
            ["id", "My ID", IdCard],
            ["settings", "Settings", Settings],
          ].map(([path, title, Icon]) => (
            <NavLink end={path === ""} to={pathTo(path)} key={path}>
              <Icon size={21} />
              <span>{title}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
