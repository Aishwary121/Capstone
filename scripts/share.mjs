import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import dotenv from "dotenv";

const root = fileURLToPath(new URL("../", import.meta.url));
dotenv.config({ path: path.join(root, ".env"), quiet: true });
const dataDir = path.resolve(root, process.env.DATA_DIR || "server/data");
const statePath = path.join(dataDir, ".public-tunnel.json");
const sessionId = randomUUID();
const tempPath = statePath + "." + sessionId + ".tmp";
const leaseMs = 45_000;
const originPattern =
  /^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com$/;
const port = Number(process.env.PORT || 4100);
const localUrl = `http://127.0.0.1:${port}`;
let child;
let publicOrigin;
let heartbeat;
let startupTimeout;
let stopped = false;
let log;
let outputBuffer = "";
let unhealthyChecks = 0;
let checkingHealth = false;

function readState() {
  try {
    return JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    return null;
  }
}

function writeLease() {
  const existing = readState();
  if (
    existing &&
    existing.sessionId !== sessionId &&
    existing.expiresAt > Date.now()
  ) {
    throw new Error(
      "Another sharing session became active. This tunnel will stop.",
    );
  }
  const state = {
    origin: publicOrigin,
    expiresAt: Date.now() + leaseMs,
    sessionId,
  };
  fs.writeFileSync(tempPath, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(tempPath, statePath);
}

function cleanup() {
  clearInterval(heartbeat);
  clearTimeout(startupTimeout);
  if (readState()?.sessionId === sessionId) {
    try {
      fs.unlinkSync(statePath);
    } catch {
      /* An expired lease is harmless. */
    }
  }
  try {
    fs.unlinkSync(tempPath);
  } catch {
    /* The atomic rename normally removed it. */
  }
  if (child && child.exitCode === null && !child.killed) child.kill();
}

function stop(code = 0, message) {
  if (stopped) return;
  stopped = true;
  cleanup();
  if (message) (code ? console.error : console.log)(message);
  process.exitCode = code;
  if (log) log.end();
}

async function readLocal(route) {
  const response = await fetch(localUrl + route, {
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok)
    throw new Error(`Local API returned HTTP ${response.status}.`);
  return response.json();
}

async function refreshLease() {
  if (stopped || checkingHealth) return;
  checkingHealth = true;
  try {
    let healthy = false;
    try {
      healthy = (await readLocal("/api/health")).ok === true;
    } catch {
      /* Retry briefly during a dev-server restart. */
    }
    if (stopped) return;
    if (!healthy) {
      unhealthyChecks += 1;
      if (unhealthyChecks >= 3)
        stop(
          1,
          "Local API stopped responding. Public sharing has stopped; start the app and run npm.cmd run share again.",
        );
      return;
    }
    unhealthyChecks = 0;
    writeLease();
  } catch (error) {
    stop(1, error.message);
  } finally {
    checkingHealth = false;
  }
}

function onOutput(chunk) {
  const text = chunk.toString();
  log?.write(text);
  if (stopped || publicOrigin) return;
  outputBuffer = (outputBuffer + text).slice(-16_384);
  const matches =
    outputBuffer.match(
      /https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com(?=[\s|"']|$)/g,
    ) || [];
  const origin = matches.find((value) => originPattern.test(value));
  if (!origin) return;
  publicOrigin = origin;
  try {
    writeLease();
    clearTimeout(startupTimeout);
    heartbeat = setInterval(refreshLease, 10_000);
    console.log(`\nPublic demo link: ${publicOrigin}`);
    console.log("Cloudflare may take a few seconds to connect the first time.");
    console.log(
      "Keep this terminal, your local app, and the internet connection running.",
    );
    console.log(
      "The link shares your editable demonstration and its demo accounts.",
    );
    console.log(
      "Press Ctrl+C here to stop sharing. Your local app will keep running.\n",
    );
  } catch (error) {
    stop(1, error.message);
  }
}

async function main() {
  if (process.env.DEMO_MODE === "false")
    throw new Error("Temporary sharing is available only with DEMO_MODE=true.");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT must be a valid local port.");
  if (!fs.existsSync(path.join(root, "client/dist/index.html")))
    throw new Error("Build the website first: npm.cmd run build");
  let health;
  let settings;
  try {
    [health, settings] = await Promise.all([
      readLocal("/api/health"),
      readLocal("/api/config"),
    ]);
  } catch {
    throw new Error(
      `Start your Capstone app first with npm.cmd run dev. Its API must respond at ${localUrl}.`,
    );
  }
  if (health.ok !== true || settings.demo !== true)
    throw new Error(
      "The local server must be the Capstone app in demonstration mode.",
    );
  const existing = readState();
  if (
    existing?.expiresAt > Date.now() &&
    originPattern.test(existing.origin || "")
  ) {
    console.log(`Sharing is already active: ${existing.origin}`);
    console.log(
      "Keep its original sharing terminal open; use Ctrl+C there to stop it.",
    );
    return;
  }
  fs.mkdirSync(dataDir, { recursive: true });
  const toolsDir = path.join(root, ".tools");
  fs.mkdirSync(toolsDir, { recursive: true });
  const bundledBinary = path.join(
    toolsDir,
    process.platform === "win32" ? "cloudflared.exe" : "cloudflared",
  );
  const executable =
    process.env.CLOUDFLARED_PATH ||
    (fs.existsSync(bundledBinary) ? bundledBinary : "cloudflared");
  log = fs.createWriteStream(path.join(toolsDir, "share.log"), { flags: "a" });
  log.on("error", (error) =>
    stop(1, `Cannot write the tunnel log: ${error.message}`),
  );
  log.write(`\nSharing session ${sessionId} at ${new Date().toISOString()}\n`);
  console.log(`Opening a temporary HTTPS tunnel to ${localUrl} ...`);
  child = spawn(
    executable,
    ["--no-autoupdate", "tunnel", "--url", localUrl, "--protocol", "http2"],
    {
      cwd: root,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout.on("data", onOutput);
  child.stderr.on("data", onOutput);
  child.on("error", (error) =>
    stop(
      1,
      error.code === "ENOENT"
        ? "cloudflared was not found. Put the official binary in .tools/cloudflared.exe or set CLOUDFLARED_PATH."
        : `Could not start cloudflared: ${error.message}`,
    ),
  );
  child.on("exit", (code, signal) => {
    if (!stopped)
      stop(
        code === 0 ? 0 : 1,
        `Public sharing stopped (cloudflared ${signal || `exit ${code}`}). Check .tools/share.log if this was unexpected.`,
      );
  });
  startupTimeout = setTimeout(
    () =>
      stop(
        1,
        "Cloudflare did not return a public URL within 60 seconds. Check your internet connection and .tools/share.log, then try again.",
      ),
    60_000,
  );
}

process.on("SIGINT", () =>
  stop(0, "\nPublic sharing stopped. Your local app is still running."),
);
process.on("SIGTERM", () => stop(0));
process.on("exit", cleanup);
process.on("uncaughtException", (error) => stop(1, error.message));
process.on("unhandledRejection", (error) =>
  stop(1, error?.message || String(error)),
);
main().catch((error) => stop(1, error.message));
