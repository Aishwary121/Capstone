import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";

import { io } from "socket.io-client";

import { api, getPosition } from "./api";

const Context = createContext(null);

export const usePortal = () => useContext(Context);

export function PortalProvider({ children }) {
  const [user, setUser] = useState(null),
    [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [toast, setToast] = useState(null),
    [online, setOnline] = useState(false);

  const [tracking, setTracking] = useState(false);

  const refreshRequest = useRef(0);
  const timeout = useRef(),
    toastTimer = useRef();

  const message = useCallback((text, type = "success") => {
    setToast({ text, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  const refresh = useCallback(async () => {
    const request = ++refreshRequest.current;
    try {
      const result = await api("/bootstrap");
      if (request !== refreshRequest.current) return result;
      setData(result);
      setUser(result.user);
      setError("");
      return result;
    } catch (e) {
      if (request !== refreshRequest.current) throw e;
      if (e.status === 401) {
        setUser(null);
        setData(null);
      } else setError(e.message);
      throw e;
    }
  }, []);

  useEffect(() => {
    api("/auth/me")
      .then(async (r) => {
        setUser(r.user);
        await refresh();
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const socket = io({ withCredentials: true });
    socket.on("connect", () => setOnline(true));
    socket.on("disconnect", () => setOnline(false));
    const reload = () => {
      clearTimeout(timeout.current);
      timeout.current = setTimeout(() => refresh().catch(() => {}), 250);
    };
    socket.on("refresh", reload);
    socket.on("notification", (n) => {
      message(
        n.title + ": " + n.message,
        n.kind === "DANGER" ? "danger" : "info",
      );
      if (
        "Notification" in window &&
        Notification.permission === "granted" &&
        document.hidden
      )
        new Notification(n.title, { body: n.message, icon: "/favicon.svg" });
      reload();
    });
    const timer = setInterval(() => refresh().catch(() => {}), 30000);
    return () => {
      socket.disconnect();
      clearInterval(timer);
      clearTimeout(timeout.current);
    };
  }, [user?.id, refresh, message]);

  useEffect(() => {
    if (!tracking || !data?.my?.sharing || !user) {
      if (tracking) setTracking(false);
      return;
    }
    let stopped = false;
    const tick = async () => {
      try {
        const p = await getPosition();
        if (!stopped) {
          await api("/location", { method: "POST", body: p });
          await refresh();
        }
      } catch (e) {
        if (!stopped) {
          message(e.message, "info");
          setTracking(false);
        }
      }
    };
    const interval = setInterval(tick, 30000);
    return () => {
      stopped = true;
      clearInterval(interval);
    };
  }, [tracking, data?.my?.sharing, user?.id, refresh, message]);

  const login = async (email, password) => {
    const r = await api("/auth/login", {
      method: "POST",
      body: { email, password },
    });
    setUser(r.user);
    await refresh();
  };

  const logout = async () => {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
    setData(null);
  };

  const mutate = async (path, body, method = "POST", success) => {
    const r = await api(path, { method, body });
    await refresh().catch(() =>
      message("Saved. Refresh the page to load the latest data.", "info"),
    );
    if (success) message(success);
    return r;
  };

  return (
    <Context.Provider
      value={{
        user,
        setUser,
        data,
        loading,
        error,
        refresh,
        login,
        logout,
        mutate,
        message,
        online,
        tracking,
        setTracking,
      }}
    >
      {children}
      {toast && (
        <div className={`toast toast-${toast.type}`} role="status">
          <span>{toast.text}</span>
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
