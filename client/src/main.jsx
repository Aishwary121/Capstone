import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { PortalProvider, usePortal } from "./context";
import Shell from "./Shell";
import { Landing, About, AuthPage, SharedLocation } from "./pages/Public";
import {
  TouristHome,
  DigitalID,
  Itinerary,
  SafetyMapPage,
  Notifications,
} from "./pages/Tourist";
import Registration from "./pages/Registration";
import Settings from "./pages/Settings";
import {
  Overview,
  Alerts,
  TouristRegistry,
  Cases,
  Analytics,
} from "./pages/Operations";
import {
  Zones,
  Broadcasts,
  UserManagement,
  Reports,
} from "./pages/Administration";
import { Notice } from "./components/ui";
import "./styles.css";
import "./redesign.css";
import "./shell-redesign.css";
import "./operations.css";
import "./operations-map.css";
import "./operations-shell.css";
import "./staff.css";
import "./registration.css";
import "./portal-consistency.css";
const managers = ["ADMIN", "SUPER_ADMIN"],
  operators = ["POLICE", ...managers];
function Gate({ roles, children }) {
  const { user } = usePortal();
  return roles.includes(user?.role) ? (
    children
  ) : (
    <Notice type="danger">This page is not available for your account.</Notice>
  );
}
function Home() {
  const { user } = usePortal();
  return user?.role === "TOURIST" ? <TouristHome /> : <Overview />;
}
class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    return this.state.error ? (
      <div className="about">
        <h1>This page could not be displayed</h1>
        <p>{this.state.error.message}</p>
        <button className="btn btn-primary" onClick={() => location.reload()}>
          Reload the application
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <PortalProvider>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/about" element={<About />} />
            <Route path="/login" element={<AuthPage />} />
            <Route path="/signup" element={<AuthPage mode="signup" />} />
            <Route
              path="/forgot-password"
              element={<AuthPage mode="forgot" />}
            />
            <Route path="/reset-password" element={<AuthPage mode="reset" />} />
            <Route path="/share/:token" element={<SharedLocation />} />
            <Route path="/app" element={<Shell />}>
              <Route index element={<Home />} />
              <Route
                path="map"
                element={
                  <Gate roles={["TOURIST", ...operators]}>
                    <SafetyMapPage />
                  </Gate>
                }
              />
              <Route
                path="id"
                element={
                  <Gate roles={["TOURIST"]}>
                    <DigitalID />
                  </Gate>
                }
              />
              <Route
                path="itinerary"
                element={
                  <Gate roles={["TOURIST"]}>
                    <Itinerary />
                  </Gate>
                }
              />
              <Route
                path="settings"
                element={
                  <Gate roles={["TOURIST"]}>
                    <Settings />
                  </Gate>
                }
              />
              <Route
                path="register"
                element={
                  <Gate roles={["TOURIST", "STAFF", ...managers]}>
                    <Registration />
                  </Gate>
                }
              />
              <Route
                path="alerts"
                element={
                  <Gate roles={["TOURIST", ...operators]}>
                    <Alerts />
                  </Gate>
                }
              />
              <Route
                path="tourists"
                element={
                  <Gate roles={["STAFF", ...operators]}>
                    <TouristRegistry />
                  </Gate>
                }
              />
              <Route
                path="cases"
                element={
                  <Gate roles={operators}>
                    <Cases />
                  </Gate>
                }
              />
              <Route
                path="assigned"
                element={
                  <Gate roles={operators}>
                    <Cases assigned />
                  </Gate>
                }
              />
              <Route
                path="analytics"
                element={
                  <Gate roles={managers}>
                    <Analytics />
                  </Gate>
                }
              />
              <Route
                path="zones"
                element={
                  <Gate roles={managers}>
                    <Zones />
                  </Gate>
                }
              />
              <Route
                path="broadcasts"
                element={
                  <Gate roles={managers}>
                    <Broadcasts />
                  </Gate>
                }
              />
              <Route
                path="users"
                element={
                  <Gate roles={managers}>
                    <UserManagement />
                  </Gate>
                }
              />
              <Route
                path="reports"
                element={
                  <Gate roles={managers}>
                    <Reports />
                  </Gate>
                }
              />
              <Route path="notifications" element={<Notifications />} />
              <Route
                path="*"
                element={
                  <Notice>
                    Page not found. Use the navigation to continue.
                  </Notice>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </PortalProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
createRoot(document.getElementById("root")).render(<App />);
