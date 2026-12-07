import L from "leaflet";

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const EMPTY_TILE = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";

// Check HTTP status before showing an image: a 403 can itself contain a PNG.
// Browser caching is preserved; only tiles needed by the visible map are loaded.
const MapTiles = L.GridLayer.extend({
  createTile(coords, done) {
    const tile = document.createElement("img");
    tile.alt = "";
    tile.setAttribute("role", "presentation");
    const controller = new AbortController();
    let disposed = false;
    let objectUrl;
    const releaseImage = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = undefined;
    };
    const timeout = setTimeout(() => controller.abort(), 15000);
    tile.releaseMapTile = () => {
      disposed = true;
      clearTimeout(timeout);
      controller.abort();
      tile.onload = null;
      tile.onerror = null;
      releaseImage();
    };
    const fail = (error) => {
      if (disposed) return;
      tile.onload = null;
      tile.onerror = null;
      tile.dataset.failed = "true";
      tile.src = EMPTY_TILE;
      releaseImage();
      done(error, tile);
    };
    fetch(L.Util.template(TILE_URL, coords), {
      signal: controller.signal,
      referrerPolicy: "strict-origin-when-cross-origin",
      credentials: "omit",
      cache: "default",
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`Map image request failed (${response.status}).`);
        const body = await response.blob();
        if (disposed) return;
        objectUrl = URL.createObjectURL(body);
        tile.onload = () => {
          if (disposed) return;
          releaseImage();
          done(null, tile);
        };
        tile.onerror = () =>
          fail(new Error("Map image could not be displayed."));
        tile.src = objectUrl;
      })
      .catch(fail)
      .finally(() => clearTimeout(timeout));
    return tile;
  },
});

export function createBaseMapLayer() {
  const layer = new MapTiles({
    maxZoom: 19,
    keepBuffer: 1,
    updateWhenIdle: true,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
  });
  layer.on("tileunload", ({ tile }) => tile.releaseMapTile?.());
  return layer;
}
