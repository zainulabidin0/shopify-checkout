/**
 * Debug script: diagnose DATABASE_URL loading and Neon connectivity.
 * Run: node scripts/debug-db-connect.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";

const ENDPOINT =
  "http://127.0.0.1:7832/ingest/2db2e625-9e78-4557-a83e-75948a945395";
const SESSION = "b94a18";
const LOG_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "debug-b94a18.log",
);

function log(hypothesisId, location, message, data) {
  const entry = {
    sessionId: SESSION,
    runId: "pre-fix",
    hypothesisId,
    location,
    message,
    data,
    timestamp: Date.now(),
  };
  // #region agent log
  fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": SESSION,
    },
    body: JSON.stringify(entry),
  }).catch(() => {});
  // #endregion
  try {
    fs.appendFileSync(LOG_FILE, `${JSON.stringify(entry)}\n`);
  } catch {
    /* ignore */
  }
}

function parseDbUrl(raw) {
  try {
    const u = new URL(raw);
    return {
      protocol: u.protocol,
      host: u.hostname,
      port: u.port || "5432",
      database: u.pathname.replace(/^\//, ""),
      hasSslMode: u.searchParams.has("sslmode"),
      sslMode: u.searchParams.get("sslmode"),
      hasChannelBinding: u.searchParams.has("channel_binding"),
      channelBinding: u.searchParams.get("channel_binding"),
      isPooler: u.hostname.includes("-pooler"),
      userPresent: Boolean(u.username),
      passwordPresent: Boolean(u.password),
    };
  } catch (e) {
    return { parseError: String(e) };
  }
}

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    out[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
  }
  return out;
}

function tcpProbe(host, port, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port: Number(port) });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => done({ reachable: true }));
    socket.on("timeout", () => done({ reachable: false, error: "timeout" }));
    socket.on("error", (err) =>
      done({ reachable: false, error: err.code || err.message }),
    );
  });
}

const cwd = process.cwd();
const envPath = path.join(cwd, ".env");
const fileEnv = loadEnvFile(envPath);
const processUrl = process.env.DATABASE_URL;
const fileUrl = fileEnv.DATABASE_URL;

// #region agent log
log("B", "debug-db-connect.mjs:env", "env sources", {
  cwd,
  envPathExists: fs.existsSync(envPath),
  processHasDatabaseUrl: Boolean(processUrl),
  fileHasDatabaseUrl: Boolean(fileUrl),
  sameValue:
    processUrl && fileUrl ? processUrl === fileUrl : !processUrl && !fileUrl,
});
// #endregion

const activeUrl = processUrl || fileUrl;
if (!activeUrl) {
  // #region agent log
  log("A", "debug-db-connect.mjs:missing", "DATABASE_URL missing", {});
  // #endregion
  console.error("DATABASE_URL missing in process.env and .env");
  process.exit(1);
}

const parsed = parseDbUrl(activeUrl);
// #region agent log
log("A", "debug-db-connect.mjs:parse", "parsed DATABASE_URL (sanitized)", parsed);
// #endregion

if (parsed.host) {
  const probe = await tcpProbe(parsed.host, parsed.port);
  // #region agent log
  log("D", "debug-db-connect.mjs:tcp", "tcp probe result", {
    host: parsed.host,
    port: parsed.port,
    ...probe,
  });
  // #endregion
  console.log("TCP probe:", probe);
}

// Test Prisma connectivity if possible
try {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  await prisma.$queryRaw`SELECT 1 as ok`;
  // #region agent log
  log("C", "debug-db-connect.mjs:prisma", "prisma query succeeded", { ok: true });
  // #endregion
  console.log("Prisma: connected");
  await prisma.$disconnect();
} catch (e) {
  const msg = e instanceof Error ? e.message : String(e);
  // #region agent log
  log("C", "debug-db-connect.mjs:prisma", "prisma query failed", {
    error: msg.slice(0, 300),
    code: e && typeof e === "object" && "code" in e ? e.code : undefined,
  });
  // #endregion
  console.error("Prisma failed:", msg);
}

console.log("Parsed (sanitized):", parsed);
