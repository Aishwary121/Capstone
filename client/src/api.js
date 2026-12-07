export async function api(path, options = {}) {
  const response = await fetch("/api" + path, {
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await response
    .json()
    .catch(() => ({ error: "Server returned an unexpected response." }));
  if (!response.ok)
    throw Object.assign(new Error(data.error || "Request failed"), {
      status: response.status,
    });
  return data;
}
export const date = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Not available";
export const time = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Not available";
export const relative = (value) => {
  if (!value) return "No location";
  const mins = Math.floor((Date.now() - new Date(value)) / 60000);
  return mins < 1
    ? "Just now"
    : mins < 60
      ? `${mins} min ago`
      : mins < 1440
        ? `${Math.floor(mins / 60)} hr ago`
        : date(value);
};
export const label = (value) =>
  String(value || "")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
export const initials = (name) =>
  String(name || "")
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("");
export const today = () => new Date().toISOString().slice(0, 10);
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(new Error("Location is not supported in this browser."));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
        }),
      (e) =>
        reject(
          new Error(
            e.code === 1
              ? "Location permission was denied. Enable it in your browser settings."
              : "Current GPS location is unavailable.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
    );
  });
}
