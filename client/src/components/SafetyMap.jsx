import { useEffect, useMemo, useRef, useState } from "react";
import { LocateFixed } from "lucide-react";
import L from "leaflet";
import { createBaseMapLayer } from "./MapTiles";
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
window.L = L;
const plugins = Promise.all([
  import("leaflet-draw"),
  import("leaflet.markercluster"),
  import("leaflet.heat"),
]);
const colors = { SAFE: "#25846a", CAUTION: "#c18a22", RESTRICTED: "#bc414b" };
export default function SafetyMap({
  zones = [],
  tourists = [],
  places = [],
  history = [],
  height = 380,
  draw = false,
  onDraw,
  onPick,
  heat = false,
  center,
  zoom = 14,
  showRecenter = false,
  showLocationLegend = false,
}) {
  const container = useRef(),
    mapRef = useRef(),
    tilesRef = useRef(),
    layers = useRef(),
    callbacks = useRef({ onDraw, onPick });
  const [ready, setReady] = useState(false),
    [offline, setOffline] = useState(false),
    [tilesLoading, setTilesLoading] = useState(false);
  callbacks.current = { onDraw, onPick };
  const mappedBounds = useMemo(() => {
    if (!showRecenter) return null;
    const bounds = L.latLngBounds([]);
    const validPosition = (lat, lng) =>
      Number.isFinite(lat) &&
      Math.abs(lat) <= 90 &&
      Number.isFinite(lng) &&
      Math.abs(lng) <= 180;
    tourists.forEach(({ lat, lng }) => {
      if (validPosition(lat, lng)) bounds.extend([lat, lng]);
    });
    zones.forEach((zone) => {
      // Bounds use only existing mapped records; unavailable/private positions stay absent.
      try {
        const zoneBounds = L.geoJSON(zone.polygon).getBounds();
        if (!zoneBounds.isValid()) return;
        const southWest = zoneBounds.getSouthWest();
        const northEast = zoneBounds.getNorthEast();
        if (
          validPosition(southWest.lat, southWest.lng) &&
          validPosition(northEast.lat, northEast.lng)
        )
          bounds.extend(zoneBounds);
      } catch {
        // An unusable geometry must not make the navigation control fail.
      }
    });
    return bounds.isValid() ? bounds : null;
  }, [showRecenter, tourists, zones]);
  useEffect(() => {
    let disposed = false;
    let map;
    plugins.then(() => {
      if (disposed) return;
      map = L.map(container.current, {
        zoomControl: true,
        scrollWheelZoom: false,
      }).setView(center || [26.924, 75.825], zoom);
      mapRef.current = map;
      const tiles = createBaseMapLayer();
      tilesRef.current = tiles;
      setOffline(false);
      tiles.on("loading", () => {
        if (!disposed) setTilesLoading(true);
      });
      tiles.on("load", () => {
        if (!disposed) setTilesLoading(false);
      });
      // Keep failures visible even if some other tiles load successfully.
      tiles.on("tileerror", () => {
        if (!disposed) setOffline(true);
      });
      tiles.addTo(map);
      layers.current = L.layerGroup().addTo(map);
      if (draw) {
        map.addControl(
          new L.Control.Draw({
            draw: {
              polygon: { allowIntersection: false, showArea: true },
              rectangle: false,
              polyline: false,
              circle: false,
              circlemarker: false,
              marker: false,
            },
            edit: false,
          }),
        );
        map.on(L.Draw.Event.CREATED, (e) => {
          callbacks.current.onDraw?.(e.layer.toGeoJSON().geometry);
        });
      }
      map.on("click", (e) =>
        callbacks.current.onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }),
      );
      setReady(true);
      setTimeout(() => {
        if (!disposed) map.invalidateSize();
      }, 100);
    });
    return () => {
      disposed = true;
      map?.remove();
      tilesRef.current = null;
    };
  }, [draw]);
  useEffect(() => {
    if (!ready || !layers.current) return;
    const group = layers.current;
    group.clearLayers();
    zones.forEach((z) => {
      const polygon = L.geoJSON(z.polygon, {
        style: {
          color: colors[z.level] || "#758399",
          weight: z.weather?.reasons?.length ? 3 : 1.5,
          dashArray: z.weather?.reasons?.length ? "6 4" : null,
          fillOpacity: 0.14,
        },
      });
      const text = document.createElement("div");
      text.textContent = `${z.name} · ${z.level}${z.weather?.reasons?.length ? " · Weather: " + z.weather.reasons.join(", ") : ""}`;
      polygon.bindPopup(text).addTo(group);
    });
    const cluster = L.markerClusterGroup({
      maxClusterRadius: 40,
      disableClusteringAtZoom: 16,
    });
    tourists
      .filter((t) => t.lat != null && t.lng != null)
      .forEach((t) => {
        const stale =
          t.location_at && Date.now() - new Date(t.location_at) > 300000;
        const icon = L.divIcon({
          className: "",
          html: `<span class="map-marker ${stale ? "map-marker-stale" : ""}"></span>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
        const marker = L.marker([t.lat, t.lng], { icon });
        const text = document.createElement("div");
        text.textContent = `${t.name || "Shared location"}${t.reference ? " · " + t.reference : ""}${stale ? " · Stale location" : ""}${t.location_source === "DEMO" ? " · Simulated GPS" : ""}`;
        marker.bindPopup(text);
        cluster.addLayer(marker);
      });
    group.addLayer(cluster);
    places.forEach((p) => {
      const mark = L.circleMarker([p.lat, p.lng], {
        radius: 7,
        color: p.category === "hospital" ? "#25846a" : "#596f8c",
        fillOpacity: 0.9,
        weight: 2,
        fillColor: "#fff",
      });
      const text = document.createElement("div");
      text.textContent = `${p.name} · ${p.category}`;
      mark.bindPopup(text).addTo(group);
    });
    if (history.length > 1)
      L.polyline(
        [...history].reverse().map((p) => [p.lat, p.lng]),
        { color: "#2778a3", weight: 3, dashArray: "5 6" },
      ).addTo(group);
    if (heat && tourists.length)
      L.heatLayer(
        tourists.filter((t) => t.lat != null).map((t) => [t.lat, t.lng, 0.7]),
        {
          radius: 30,
          blur: 25,
          gradient: { 0.3: "#6189a5", 0.6: "#d4ac50", 1: "#ba4b4b" },
        },
      ).addTo(group);
  }, [ready, zones, tourists, places, history, heat]);
  const lat = center?.[0],
    lng = center?.[1];
  useEffect(() => {
    if (ready && lat != null) mapRef.current.setView([lat, lng], zoom);
  }, [lat, lng, ready, zoom]);
  return (
    <div className="map-wrap" style={{ height }}>
      <div ref={container} className="map-canvas" />
      {showRecenter && (
        <button
          type="button"
          className="map-recenter"
          aria-label="Show all mapped locations"
          title="Show all mapped locations"
          disabled={!ready || !mappedBounds}
          onPointerDown={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            if (!ready || !mappedBounds || !mapRef.current) return;
            mapRef.current.fitBounds(mappedBounds, {
              paddingTopLeft: [36, 36],
              paddingBottomRight: [36, 64],
              maxZoom: 14,
              animate: false,
            });
          }}
        >
          <LocateFixed size={18} aria-hidden="true" />
        </button>
      )}
      {offline && (
        <div className="map-offline" role="status">
          <span>
            Some map images could not load. Check your connection. Location
            markers and zone boundaries are still visible.
          </span>
          <button
            type="button"
            disabled={tilesLoading}
            onClick={() => {
              setOffline(false);
              tilesRef.current?.redraw();
            }}
          >
            {tilesLoading ? "Loading map..." : "Retry map"}
          </button>
        </div>
      )}
      <div className="map-legend">
        <span>
          <i style={{ background: colors.SAFE }} />
          Safe
        </span>
        <span>
          <i style={{ background: colors.CAUTION }} />
          Caution
        </span>
        <span>
          <i style={{ background: colors.RESTRICTED }} />
          Restricted
        </span>
        {showLocationLegend && (
          <>
            <span>
              <i className="map-legend-recorded" />
              Recorded location
            </span>
            <span>
              <i className="map-legend-stale" />
              Stale &gt; 5 min
            </span>
          </>
        )}
      </div>
    </div>
  );
}
