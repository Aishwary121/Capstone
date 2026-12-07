import { useState, useEffect } from "react";
import {
  Link,
  useNavigate,
  useSearchParams,
  useParams,
} from "react-router-dom";
import {
  ShieldCheck,
  MapPinned,
  Radio,
  LockKeyhole,
  ScanLine,
  ArrowRight,
  Users,
  CloudSun,
} from "lucide-react";
import { usePortal } from "../context";
import { api, time } from "../api";
import {
  Brand,
  Button,
  Field,
  Notice,
  SubmitForm,
  Badge,
  Panel,
  Loading,
} from "../components/ui";
import SafetyMap from "../components/SafetyMap";
export function PublicHeader() {
  return (
    <>
      <div className="public-ribbon">
        TOURISM SAFETY INITIATIVE{" "}
        <span>Academic prototype · Demonstration environment</span>
      </div>
      <header className="public-header">
        <Link to="/">
          <Brand />
        </Link>
        <nav>
          <Link to="/about">About the system</Link>
          <Link className="btn btn-secondary" to="/login?portal=department">
            Department sign in
          </Link>
        </nav>
      </header>
    </>
  );
}
export function Landing() {
  const { user } = usePortal();
  return (
    <div className="public-page">
      <PublicHeader />
      <main className="landing">
        <div className="landing-copy">
          <p className="eyebrow">TRAVEL WITH CONFIDENCE</p>
          <h1>
            A safer journey.
            <br />A coordinated response.
          </h1>
          <p className="lead">
            Your digital tourist identity, local safety information and
            emergency assistance, together in one secure portal.
          </p>
          <div className="actions">
            <Link className="btn btn-primary" to={user ? "/app" : "/login"}>
              {user ? "Open your dashboard" : "Tourist sign in"}
            </Link>
            <Link className="btn btn-secondary" to="/signup">
              Register your visit
            </Link>
          </div>
          <div className="trust-line">
            <ShieldCheck size={17} /> Consent-based location sharing{" "}
            <span>·</span> Verifiable digital identity
          </div>
        </div>
        <div className="landing-brief">
          <div className="brief-head">
            <ShieldCheck size={24} />
            <strong>TOURIST ASSISTANCE NETWORK</strong>
            <Badge value="active">Demo available</Badge>
          </div>
          <div className="brief-map">
            <SafetyMap
              height={270}
              zones={[]}
              tourists={[
                { lat: 26.925, lng: 75.823, name: "Jaipur visitor precinct" },
              ]}
            />
          </div>
          <div className="brief-bottom">
            <div>
              <small>DEMONSTRATION REGION</small>
              <h3>Jaipur, Rajasthan</h3>
            </div>
            <span className="seal">
              <ShieldCheck size={28} />
            </span>
          </div>
        </div>
      </main>
      <section className="landing-features">
        {[
          [
            ScanLine,
            "Verified travel identity",
            "A QR-linked digital ID with blockchain integrity checks.",
          ],
          [
            MapPinned,
            "Local safety awareness",
            "Risk zones, nearby help and weather information.",
          ],
          [
            Radio,
            "Coordinated assistance",
            "SOS alerts, officer assignment and response tracking.",
          ],
        ].map(([Icon, title, text]) => (
          <article key={title}>
            <Icon size={24} />
            <h2>{title}</h2>
            <p>{text}</p>
          </article>
        ))}
      </section>
      <footer className="public-footer">
        <span>Tourist Safety Monitoring & Incident Response System</span>
        <span>Student capstone · No government affiliation</span>
      </footer>
    </div>
  );
}
export function About() {
  return (
    <div className="public-page">
      <PublicHeader />
      <main className="about">
        <p className="eyebrow">ABOUT THE INITIATIVE</p>
        <h1>Connected safety throughout a tourist's journey.</h1>
        <p className="lead">
          A student prototype exploring digital identity, location-based safety
          monitoring and accountable incident response.
        </p>
        <div className="grid-two">
          <Panel title="How it works">
            <ol className="number-list">
              <li>
                Register a trip and receive a QR-linked digital tourist ID.
              </li>
              <li>
                Choose whether to share your location and view local risk zones.
              </li>
              <li>Send an SOS when assistance is needed.</li>
              <li>
                An officer acknowledges the incident, assigns a response and
                records resolution.
              </li>
            </ol>
          </Panel>
          <Panel title="Privacy and transparency">
            <p>
              Personal identity fields are encrypted in the database. The
              blockchain holds a salted integrity hash and validity dates.
              Family location links expire and can be revoked.
            </p>
            <p>
              Demo weather, sample help locations and simulated movement are
              clearly marked. This prototype does not contact real emergency
              services automatically.
            </p>
          </Panel>
        </div>
        <Link to="/login" className="btn btn-primary">
          Open the portal
        </Link>
      </main>
    </div>
  );
}
export function AuthPage({ mode = "login" }) {
  const { login, setUser, refresh } = usePortal(),
    navigate = useNavigate(),
    [params] = useSearchParams();
  const department = params.get("portal") === "department";
  const [challenge, setChallenge] = useState(null),
    [demoCode, setDemoCode] = useState(""),
    [resetToken, setResetToken] = useState(""),
    [done, setDone] = useState(false),
    [demo, setDemo] = useState(false);
  useEffect(() => {
    api("/config").then((r) => setDemo(r.demo));
  }, []);
  const title =
    mode === "signup"
      ? "Create your tourist account"
      : mode === "forgot"
        ? "Reset your password"
        : mode === "reset"
          ? "Choose a new password"
          : department
            ? "Department sign in"
            : "Welcome back";
  return (
    <div className="auth-page">
      <div className="auth-aside">
        <Link to="/">
          <Brand dark />
        </Link>
        <div>
          <p className="eyebrow">TOURIST SAFETY PORTAL</p>
          <h1>
            Every journey
            <br />
            deserves a<br />
            safer tomorrow.
          </h1>
          <p>
            A shared platform for travelers and the teams looking out for them.
          </p>
          <div className="auth-points">
            <span>
              <ShieldCheck size={20} /> Verified digital tourist identity
            </span>
            <span>
              <MapPinned size={20} /> Location-aware safety information
            </span>
            <span>
              <Radio size={20} /> Coordinated incident response
            </span>
          </div>
        </div>
        <small>Academic prototype · No government affiliation</small>
      </div>
      <main className="auth-main">
        <div className="auth-form">
          <Link className="mobile-brand" to="/">
            <Brand />
          </Link>
          <p className="eyebrow">
            {department ? "AUTHORIZED PERSONNEL" : "TRAVELER ACCESS"}
          </p>
          <h1>{challenge ? "Verify your email" : title}</h1>
          <p className="muted">
            {mode === "login"
              ? "Sign in to access your safety workspace."
              : mode === "signup"
                ? "Use mock identity information for this demonstration."
                : "Follow the steps below to restore account access."}
          </p>
          {done ? (
            <Notice>
              Password updated.{" "}
              <Link to="/login">Sign in with your new password.</Link>
            </Notice>
          ) : challenge ? (
            <SubmitForm
              submit="Verify and continue"
              onSubmit={async (f) => {
                const r = await api("/auth/verify-otp", {
                  method: "POST",
                  body: { challenge, code: f.get("code") },
                });
                setUser(r.user);
                await refresh();
                navigate("/app/register");
              }}
            >
              {demoCode && (
                <Notice>
                  Simulated OTP: <strong>{demoCode}</strong>
                </Notice>
              )}
              <Field
                label="Verification code"
                name="code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoComplete="one-time-code"
              />
            </SubmitForm>
          ) : (
            <SubmitForm
              submit={
                mode === "login"
                  ? "Sign in securely"
                  : mode === "signup"
                    ? "Create account"
                    : mode === "forgot"
                      ? "Prepare reset link"
                      : "Update password"
              }
              onSubmit={async (f) => {
                if (mode === "login") {
                  await login(f.get("email"), f.get("password"));
                  navigate("/app");
                } else if (mode === "signup") {
                  const r = await api("/auth/signup", {
                    method: "POST",
                    body: Object.fromEntries(f),
                  });
                  setChallenge(r.challenge);
                  setDemoCode(r.demoCode || "");
                } else if (mode === "forgot") {
                  const r = await api("/auth/forgot-password", {
                    method: "POST",
                    body: { email: f.get("email") },
                  });
                  setResetToken(r.demoToken || "sent");
                } else {
                  await api("/auth/reset-password", {
                    method: "POST",
                    body: {
                      token: params.get("token") || "",
                      password: f.get("password"),
                    },
                  });
                  setDone(true);
                }
              }}
            >
              {mode === "signup" && (
                <Field
                  label="Full name"
                  name="name"
                  required
                  minLength={2}
                  autoComplete="name"
                />
              )}
              {mode !== "reset" && (
                <Field
                  label="Email address"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                />
              )}
              {["login", "signup", "reset"].includes(mode) && (
                <Field
                  label="Password"
                  name="password"
                  type="password"
                  minLength={mode === "login" ? 1 : 8}
                  required
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  hint={
                    mode !== "login" ? "Use at least 8 characters." : undefined
                  }
                />
              )}
              {mode === "login" && (
                <div className="align-right">
                  <Link to="/forgot-password">Forgot password?</Link>
                </div>
              )}
            </SubmitForm>
          )}
          {resetToken && (
            <Notice>
              {resetToken === "sent" ? (
                "If this email is registered, a reset link has been prepared."
              ) : (
                <>
                  Demo reset link:{" "}
                  <Link to={"/reset-password?token=" + resetToken}>
                    Set new password
                  </Link>
                </>
              )}
            </Notice>
          )}
          {mode === "login" && (
            <p className="auth-switch">
              New visitor? <Link to="/signup">Register an account</Link>
            </p>
          )}
          {mode !== "login" && (
            <p className="auth-switch">
              <Link to="/login">Return to sign in</Link>
            </p>
          )}
          {demo && mode === "login" && (
            <div className="demo-login">
              <div className="spread">
                <strong>Explore the demonstration</strong>
                <Badge value="info">Sample accounts</Badge>
              </div>
              <p>
                All demo accounts use <code>Capstone@123</code>
              </p>
              <div className="demo-account-grid">
                {[
                  ["Tourist", "tourist"],
                  ["Police", "police"],
                  ["Tourism admin", "admin"],
                  ["Entry staff", "staff"],
                  ["Super admin", "super"],
                ].map(([caption, key]) => (
                  <button
                    key={key}
                    onClick={async () => {
                      try {
                        await login(key + "@demo.in", "Capstone@123");
                        navigate("/app");
                      } catch (e) {
                        alert(e.message);
                      }
                    }}
                  >
                    {caption}
                    <small>{key}@demo.in</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="auth-security">
            <LockKeyhole size={14} /> Your session is protected by role-based
            access controls.
          </p>
        </div>
      </main>
    </div>
  );
}
export function SharedLocation() {
  const { token } = useParams();
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    const load = () =>
      api("/share/" + token)
        .then((d) => {
          setData(d);
          setError("");
        })
        .catch((e) => {
          setData(null);
          setError(e.message);
        });
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [token]);
  return (
    <div className="public-page">
      <PublicHeader />
      <main className="about">
        <p className="eyebrow">PRIVATE LOCATION LINK</p>
        <h1>{data ? `${data.name}'s shared location` : "Shared location"}</h1>
        {error ? (
          <Notice type="danger">{error}</Notice>
        ) : !data ? (
          <Loading />
        ) : (
          <>
            <Notice>
              This link expires {time(data.expires_at)}.{" "}
              {data.source === "DEMO"
                ? "Location shown is simulated for the demonstration."
                : ""}
            </Notice>
            <Panel
              title="Last shared position"
              description={`Updated ${time(data.location_at)} · Accuracy ${data.accuracy ? Math.round(data.accuracy) + " m" : "unknown"}`}
            >
              <SafetyMap
                height={450}
                center={data.lat != null ? [data.lat, data.lng] : undefined}
                tourists={
                  data.lat != null
                    ? [{ ...data, location_source: data.source }]
                    : []
                }
              />
            </Panel>
            {(!data.location_at ||
              Date.now() - new Date(data.location_at) > 300000) && (
              <Notice type="warning">
                This position is stale. A live connection is not currently
                confirmed.
              </Notice>
            )}
          </>
        )}
      </main>
    </div>
  );
}
