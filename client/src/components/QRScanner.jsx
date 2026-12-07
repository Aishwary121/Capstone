import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  ImageUp,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { Button, Field, Modal, Notice } from "./ui";

let decoderPromise;
function loadDecoder() {
  decoderPromise ??= import("jsqr")
    .then((module) => module.default)
    .catch((error) => {
      decoderPromise = undefined;
      throw error;
    });
  return decoderPromise;
}

function cameraError(error) {
  switch (error.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "Camera permission was blocked. Allow camera access in your browser's site settings, then select Start camera again. You can also upload a QR image.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No camera was found. Connect a webcam or choose a QR image from your device.";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "The camera could not start. Close other apps using it, check your device's camera privacy settings, then try again.";
    case "OverconstrainedError":
      return "That camera is no longer available. Choose another camera or select Automatic camera.";
    default:
      return "The camera could not start. Check browser camera permissions and try again, or upload a QR image.";
  }
}

// Capture stays in this browser. Only a decoded tourist reference leaves this component.
export default function QRScanner({ onClose, onResult }) {
  const [mode, setMode] = useState("camera");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [message, setMessage] = useState(
    "Choose a method to read a tourist's digital ID.",
  );
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState("");
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const [reference, setReference] = useState("");
  const video = useRef(null);
  const fileInput = useRef(null);
  const stream = useRef(null);
  const cameraActive = useRef(false);
  const timer = useRef(null);
  const operation = useRef(0);
  const mounted = useRef(true);
  const previewUrl = useRef("");
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const busy = status === "reading" || status === "opening";
  const current = (token) => mounted.current && operation.current === token;

  function stopCamera() {
    cameraActive.current = false;
    operation.current += 1;
    clearTimeout(timer.current);
    const previous = stream.current;
    stream.current = null;
    previous?.getTracks().forEach((track) => track.stop());
    if (video.current) {
      video.current.pause();
      video.current.srcObject = null;
    }
  }
  function clearPreview() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = "";
    setPreview("");
    setFileName("");
  }
  useEffect(() => {
    mounted.current = true;
    const pauseWhenHidden = () => {
      if (document.hidden && cameraActive.current) {
        stopCamera();
        setStatus("idle");
        setMessage(
          "Camera paused because you left this tab. Select Start camera to continue.",
        );
      }
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => {
      mounted.current = false;
      stopCamera();
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
    };
  }, []);

  async function acceptResult(value, token) {
    if (!current(token)) return;
    stopCamera();
    const resultToken = operation.current;
    setStatus("opening");
    setError("");
    try {
      const normalized = String(value).trim().toUpperCase();
      if (!/^TR-\d{4}-\d{5,}$/.test(normalized)) {
        throw new Error(
          "This QR is not a tourist ID. Scan the QR on a Digital Tourist Identity card.",
        );
      }
      setMessage("QR read successfully. Opening the tourist record...");
      await onResultRef.current(normalized);
    } catch (err) {
      if (current(resultToken)) {
        setError(
          err.message || "The tourist record could not be opened. Try again.",
        );
        setMessage(
          "Choose another image, restart the camera, or enter the reference below.",
        );
      }
    } finally {
      if (current(resultToken)) setStatus("idle");
    }
  }

  async function startCamera(id = deviceId) {
    stopCamera();
    clearPreview();
    const token = operation.current;
    setMode("camera");
    setError("");
    setStatus("starting");
    setMessage(
      "Allow camera access when your browser asks. You can cancel or choose an image at any time.",
    );
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus("idle");
      setError(
        !window.isSecureContext
          ? `Live camera needs HTTPS or localhost. On this computer, open http://localhost${window.location.port ? ":" + window.location.port : ""}. For a phone using a network address, use HTTPS or choose a QR image instead.`
          : "This browser does not support camera access. Open this page in a current Chrome, Edge, Firefox or Safari browser, or upload a QR image.",
      );
      return;
    }
    cameraActive.current = true;
    let acquired;
    try {
      const decode = await loadDecoder();
      if (!current(token)) return;
      acquired = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(id
            ? { deviceId: { exact: id } }
            : { facingMode: { ideal: "environment" } }),
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (!current(token)) {
        acquired.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = acquired;
      video.current.srcObject = acquired;
      await video.current.play();
      if (!current(token)) {
        acquired.getTracks().forEach((track) => track.stop());
        return;
      }
      setStatus("scanning");
      setMessage(
        "Camera is live. Hold the whole QR code steady inside the preview.",
      );
      const track = acquired.getVideoTracks()[0];
      const selectedId = track?.getSettings().deviceId;
      if (selectedId) setDeviceId(selectedId);
      track?.addEventListener(
        "ended",
        () => {
          if (!current(token)) return;
          stopCamera();
          setStatus("idle");
          setError(
            "Camera disconnected or access was removed. Reconnect it and select Start camera, or upload an image.",
          );
        },
        { once: true },
      );
      navigator.mediaDevices
        .enumerateDevices?.()
        .then((list) => {
          if (current(token))
            setDevices(
              list.filter(
                (item) => item.kind === "videoinput" && item.deviceId,
              ),
            );
        })
        .catch(() => {});
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Canvas is unavailable");
      let frames = 0;
      const tick = () => {
        if (!current(token)) return;
        const player = video.current;
        try {
          if (
            player?.readyState >= 2 &&
            player.videoWidth &&
            player.videoHeight
          ) {
            const scale = Math.min(
              1,
              960 / Math.max(player.videoWidth, player.videoHeight),
            );
            canvas.width = Math.round(player.videoWidth * scale);
            canvas.height = Math.round(player.videoHeight * scale);
            context.drawImage(player, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(
              0,
              0,
              canvas.width,
              canvas.height,
            );
            const code = decode(pixels.data, pixels.width, pixels.height, {
              inversionAttempts:
                ++frames % 8 === 0 ? "attemptBoth" : "dontInvert",
            });
            if (code) {
              void acceptResult(code.data, token);
              return;
            }
          }
        } catch {
          stopCamera();
          setStatus("idle");
          setError(
            "The camera preview could not be read. Restart the camera or choose a QR image.",
          );
          return;
        }
        timer.current = setTimeout(tick, 140);
      };
      tick();
    } catch (err) {
      acquired?.getTracks().forEach((track) => track.stop());
      if (current(token)) {
        stopCamera();
        setStatus("idle");
        setError(cameraError(err));
        setMessage("You can retry the camera or choose an image.");
      }
    }
  }

  function chooseImageMode() {
    stopCamera();
    setMode("image");
    setStatus("idle");
    setError("");
    setMessage(
      "Choose a clear photo or screenshot with the complete QR code visible.",
    );
  }
  async function readImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    stopCamera();
    clearPreview();
    const token = operation.current;
    setMode("image");
    setError("");
    setStatus("reading");
    setMessage("Reading the QR image...");
    let value;
    try {
      if (!file.type.startsWith("image/"))
        throw new Error("Choose an image file, such as PNG, JPG or WebP.");
      if (file.size > 10 * 1024 * 1024)
        throw new Error(
          "This image is too large. Choose an image smaller than 10 MB.",
        );
      const decode = await loadDecoder();
      if (!current(token)) return;
      const url = URL.createObjectURL(file);
      previewUrl.current = url;
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
      } catch {
        throw new Error(
          "This image could not be opened. Save it as PNG or JPG and try again.",
        );
      }
      if (!current(token)) return;
      setPreview(url);
      setFileName(file.name);
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context)
        throw new Error(
          "This browser cannot read images. Try a different browser.",
        );
      for (const maxSize of [2048, 1024]) {
        const scale = Math.min(
          1,
          maxSize / Math.max(image.naturalWidth, image.naturalHeight),
        );
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const result = decode(pixels.data, pixels.width, pixels.height, {
          inversionAttempts: "attemptBoth",
        });
        if (result) {
          value = result.data;
          break;
        }
      }
      if (!value)
        throw new Error(
          "No readable QR code was found. Try a sharper image or crop around the QR, keeping its white border.",
        );
    } catch (err) {
      if (current(token)) {
        setStatus("idle");
        setError(
          err.message || "The image could not be read. Try another QR image.",
        );
        setMessage("Choose another image or use the camera.");
      }
      return;
    }
    await acceptResult(value, token);
  }

  function close() {
    stopCamera();
    onClose();
  }

  return (
    <Modal title="Scan a tourist ID" onClose={close}>
      <div className="qr-scanner">
        <p className="muted">
          Read a Digital Tourist Identity QR to open the visitor's record and
          verify it.
        </p>
        <div className="qr-methods" aria-label="Scanning method">
          <button
            type="button"
            className={`qr-method ${mode === "camera" ? "active" : ""}`}
            aria-pressed={mode === "camera"}
            onClick={() => startCamera()}
            disabled={busy}
          >
            <Camera size={23} />
            <span>
              <strong>Use camera</strong>
              <small>Live scan from your device</small>
            </span>
          </button>
          <button
            type="button"
            className={`qr-method ${mode === "image" ? "active" : ""}`}
            aria-pressed={mode === "image"}
            onClick={chooseImageMode}
            disabled={busy}
          >
            <ImageUp size={23} />
            <span>
              <strong>Upload image</strong>
              <small>Photo or saved screenshot</small>
            </span>
          </button>
        </div>
        <div className="qr-camera-view" hidden={mode !== "camera"}>
          <video
            ref={video}
            muted
            playsInline
            autoPlay
            aria-label="Live camera preview"
          />
          {status !== "scanning" && (
            <div className="qr-view-placeholder">
              <ScanLine size={46} />
              <strong>
                {status === "starting"
                  ? "Waiting for camera access..."
                  : "Ready to scan"}
              </strong>
              <span>
                {status === "starting"
                  ? "Select Allow in your browser's camera prompt."
                  : "Select Start camera and show a tourist's QR code."}
              </span>
            </div>
          )}
          {status === "scanning" && (
            <span className="qr-live">
              <span /> Camera live
            </span>
          )}
        </div>
        {mode === "camera" && (
          <>
            {devices.length > 0 && (
              <Field label="Camera device">
                <select
                  value={deviceId}
                  disabled={busy || status === "starting"}
                  onChange={(event) => {
                    setDeviceId(event.target.value);
                    void startCamera(event.target.value);
                  }}
                >
                  <option value="">Automatic camera</option>
                  {devices.map((device, index) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label || `Camera ${index + 1}`}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <div className="actions">
              {status === "scanning" || status === "starting" ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    stopCamera();
                    setStatus("idle");
                    setMessage(
                      "Camera stopped. Restart it whenever you are ready.",
                    );
                  }}
                >
                  <CameraOff size={17} />
                  {status === "starting" ? "Cancel camera" : "Stop camera"}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => startCamera()}
                  disabled={busy}
                >
                  <Camera size={17} />
                  Start camera
                </Button>
              )}
            </div>
          </>
        )}
        {mode === "image" && (
          <div className="qr-upload">
            {preview ? (
              <img src={preview} alt="Selected QR image" />
            ) : (
              <ImageUp size={38} />
            )}
            <strong>{fileName || "Choose a QR photo or screenshot"}</strong>
            <span>PNG, JPG, WebP or another supported image. Up to 10 MB.</span>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              aria-label="QR image file"
              hidden
              onChange={readImage}
            />
            <Button
              type="button"
              onClick={() => fileInput.current?.click()}
              busy={status === "reading"}
              disabled={busy}
            >
              <ImageUp size={17} />
              Choose QR image
            </Button>
          </div>
        )}
        <p role="status" aria-live="polite" className="qr-status">
          {message}
        </p>
        {error && (
          <div role="alert">
            <Notice type="danger">{error}</Notice>
          </div>
        )}
        <form
          className="qr-manual"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void acceptResult(reference, operation.current);
          }}
        >
          <Field
            label="Tourist reference"
            hint="You can also enter the reference printed on the identity card."
            placeholder="TR-2026-00005"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            autoComplete="off"
            maxLength={40}
            required
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={busy || !reference.trim()}
          >
            Find tourist
          </Button>
        </form>
        <p className="qr-privacy">
          <ShieldCheck size={15} />
          Camera frames and QR images are processed on your device.
        </p>
      </div>
    </Modal>
  );
}
