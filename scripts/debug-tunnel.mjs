/**
 * Diagnose Shopify CLI tunnel connectivity. Run: node scripts/debug-tunnel.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dns from "node:dns/promises";

const ENDPOINT =
  "http://127.0.0.1:7832/ingest/2db2e625-9e78-4557-a83e-75948a945395";
const SESSION = "b94a18";
const LOG = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "debug-b94a18.log",
);

function log(hypothesisId, message, data) {
  const entry = {
    sessionId: SESSION,
    runId: "tunnel-check",
    hypothesisId,
    location: "debug-tunnel.mjs",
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
  fs.appendFileSync(LOG, `${JSON.stringify(entry)}\n`);
}

const host = "api.trycloudflare.com";

let dnsResult: string[] = [];
try {
  dnsResult = await dns.resolve4(host);
  // #region agent log
  log("B", "dns resolve ok", { host, addresses: dnsResult });
  // #endregion
} catch (e) {
  // #region agent log
  log("B", "dns resolve failed", { host, error: String(e) });
  // #endregion
}

const start = Date.now();
try {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const res = await fetch(`https://${host}/tunnel`, {
    method: "POST",
    signal: controller.signal,
  });
  clearTimeout(timer);
  // #region agent log
  log("A", "trycloudflare POST result", {
    status: res.status,
    elapsedMs: Date.now() - start,
  });
  // #endregion
  console.log("POST /tunnel:", res.status, `${Date.now() - start}ms`);
} catch (e) {
  // #region agent log
  log("A", "trycloudflare POST failed", {
    error: e instanceof Error ? e.message : String(e),
    elapsedMs: Date.now() - start,
  });
  // #endregion
  console.error("POST /tunnel failed:", e);
}

// #region agent log
log("C", "network context", {
  dnsServerHint: "corporate DNS may filter trycloudflare",
  recommendation: "use shopify app dev --use-localhost",
});
// #endregion

console.log("Done. See debug-b94a18.log");
