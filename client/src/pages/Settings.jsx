import { useState, useEffect } from "react";
import {
  Copy,
  Link2,
  Trash2,
  Plus,
  LocateFixed,
  Bell,
  ShieldCheck,
} from "lucide-react";
import { usePortal } from "../context";
import { useLocation } from "react-router-dom";
import { api, time, getPosition } from "../api";
import {
  PageHeading,
  Panel,
  Button,
  Field,
  SubmitForm,
  Modal,
  Notice,
  Badge,
  Table,
} from "../components/ui";
export default function Settings() {
  const { data, mutate, message, tracking, setTracking } = usePortal(),
    [error, setError] = useState(""),
    [links, setLinks] = useState([]),
    [newLink, setNewLink] = useState(""),
    [contact, setContact] = useState(false);
  const t = data.my;
  const location = useLocation();
  useEffect(() => {
    if (location.hash === "#emergency-contacts")
      requestAnimationFrame(() =>
        document
          .getElementById("emergency-contacts")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  }, [location.hash, Boolean(t)]);
  const load = () =>
    api("/share-links")
      .then(setLinks)
      .catch(() => {});
  useEffect(() => {
    if (t) load();
  }, [t?.id]);
  if (!t)
    return (
      <Notice>
        Complete your tourist registration to manage sharing and contacts.
      </Notice>
    );
  async function setting(key, value) {
    try {
      await mutate(
        "/settings",
        {
          sharing: t.sharing,
          notifications_enabled: t.notifications_enabled,
          [key]: value,
        },
        "PATCH",
        "Preferences updated",
      );
      if (key === "sharing" && !value) setTracking(false);
      load();
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="YOU CONTROL YOUR DATA"
        title="Privacy & settings"
        description="Manage location sharing, trusted contacts and notifications."
      />
      {error && <Notice type="danger">{error}</Notice>}
      <div className="grid-two">
        <div>
          <Panel title="Location sharing">
            <div className="setting-row">
              <div>
                <h3>Share my location</h3>
                <p>
                  Allow authorized officers in your region to see your last
                  shared position.
                </p>
              </div>
              <button
                role="switch"
                aria-label="Share my location"
                aria-checked={t.sharing}
                className={`switch ${t.sharing ? "on" : ""}`}
                onClick={() => setting("sharing", !t.sharing)}
              >
                <span />
              </button>
            </div>
            <Notice>
              Turning sharing off stops new location updates and revokes all
              existing family links.
            </Notice>
            <div className="setting-row">
              <div>
                <h3>Device GPS updates</h3>
                <p>
                  {tracking
                    ? "Updating every 30 seconds while this browser remains active."
                    : "Start GPS to send actual device positions. Demo positions remain labeled."}
                </p>
              </div>
              <Badge value={tracking ? "active" : "info"}>
                {tracking ? "Running" : "Stopped"}
              </Badge>
            </div>
            <Button
              variant="secondary"
              disabled={!t.sharing}
              onClick={async () => {
                try {
                  if (tracking) {
                    setTracking(false);
                    return;
                  }
                  const position = await getPosition();
                  await mutate("/location", position);
                  setTracking(true);
                } catch (e) {
                  setError(e.message);
                }
              }}
            >
              <LocateFixed size={17} />
              {tracking ? "Stop device GPS" : "Start device GPS"}
            </Button>
            <p className="small muted mt-3">
              Background tabs and locked phones may pause browser GPS. Always
              check the last updated time.
            </p>
          </Panel>
          <Panel title="Notifications">
            <div className="setting-row">
              <div>
                <h3>Safety notifications</h3>
                <p>
                  Show incoming advisories and response updates. Your
                  notification history remains available.
                </p>
              </div>
              <button
                role="switch"
                aria-label="Safety notifications"
                aria-checked={t.notifications_enabled}
                className={`switch ${t.notifications_enabled ? "on" : ""}`}
                onClick={() =>
                  setting("notifications_enabled", !t.notifications_enabled)
                }
              >
                <span />
              </button>
            </div>
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  if (!("Notification" in window))
                    throw Error("Browser notifications are not supported.");
                  const permission = await Notification.requestPermission();
                  if (permission !== "granted")
                    throw Error(
                      "Browser notification permission was not granted.",
                    );
                  const c = await api("/config");
                  if (c.vapidPublicKey && "serviceWorker" in navigator) {
                    const registration =
                      await navigator.serviceWorker.register("/sw.js");
                    await navigator.serviceWorker.ready;
                    const raw = atob(
                      c.vapidPublicKey
                        .replaceAll("-", "+")
                        .replaceAll("_", "/"),
                    );
                    const key = Uint8Array.from(raw, (c) => c.charCodeAt(0));
                    const subscription =
                      await registration.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: key,
                      });
                    await api("/push-subscription", {
                      method: "POST",
                      body: subscription.toJSON(),
                    });
                  }
                  message("Browser notifications enabled");
                } catch (e) {
                  setError(e.message);
                }
              }}
            >
              <Bell size={17} />
              Enable browser notifications
            </Button>
          </Panel>
        </div>
        <div>
          <Panel
            title="Family location links"
            description="Links expire automatically and require active sharing."
          >
            <SubmitForm
              submit="Create private link"
              onSubmit={async (f) => {
                const r = await api("/share", {
                  method: "POST",
                  body: { hours: Number(f.get("hours")) },
                });
                setNewLink(r.url);
                load();
              }}
            >
              <Field label="Link validity">
                <select name="hours">
                  <option value="1">1 hour</option>
                  <option value="2">2 hours</option>
                  <option value="8">8 hours</option>
                  <option value="24">24 hours</option>
                </select>
              </Field>
            </SubmitForm>
            {newLink && (
              <div className="copy-box">
                <a href={newLink} target="_blank" rel="noreferrer">
                  {newLink}
                </a>
                <button
                  className="icon-button"
                  aria-label="Copy location link"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(newLink)
                      .then(() => message("Link copied"))
                      .catch(() =>
                        setError("Copy the link manually from the field."),
                      )
                  }
                >
                  <Copy size={18} />
                </button>
              </div>
            )}
            <div className="link-list">
              {links.map((l) => (
                <div key={l.id}>
                  <div>
                    <strong>
                      {l.emergency ? "Emergency link" : "Family link"} #{l.id}
                    </strong>
                    <small>Expires {time(l.expires_at)}</small>
                  </div>
                  {l.revoked_at ? (
                    <Badge value="revoked">Revoked</Badge>
                  ) : new Date(l.expires_at) < new Date() ? (
                    <Badge value="expired">Expired</Badge>
                  ) : (
                    <button
                      className="text-link text-danger"
                      onClick={async () => {
                        await api("/share-links/" + l.id, { method: "DELETE" });
                        load();
                      }}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Panel>
          <div id="emergency-contacts" className="contacts-anchor" />
          <Panel
            title="Emergency contacts"
            action={
              <Button variant="ghost" onClick={() => setContact(true)}>
                <Plus size={16} />
                Add
              </Button>
            }
          >
            {data.contacts.map((c) => (
              <div key={c.id} className="contact-row">
                <div>
                  <strong>{c.name}</strong>
                  <small>
                    {c.relation} · {c.phone}
                  </small>
                  <small>{c.email}</small>
                </div>
                <button
                  className="icon-button text-danger"
                  aria-label={"Remove " + c.name}
                  onClick={() => {
                    if (confirm("Remove this emergency contact?"))
                      mutate("/contacts/" + c.id, undefined, "DELETE").catch(
                        (e) => setError(e.message),
                      );
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </Panel>
        </div>
      </div>
      {contact && (
        <Modal title="Add emergency contact" onClose={() => setContact(false)}>
          <SubmitForm
            onCancel={() => setContact(false)}
            onSubmit={async (f) => {
              await mutate(
                "/contacts",
                Object.fromEntries(f),
                "POST",
                "Contact added",
              );
              setContact(false);
            }}
          >
            <Field label="Full name" name="name" minLength={2} required />
            <Field label="Relationship" name="relation" required />
            <Field
              label="Phone"
              name="phone"
              type="tel"
              minLength={7}
              required
            />
            <Field label="Email" name="email" type="email" required />
          </SubmitForm>
        </Modal>
      )}
    </>
  );
}
