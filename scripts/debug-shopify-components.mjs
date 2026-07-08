/**
 * Debug script: verify Shopify CLI detects the web app component.
 * Run: node scripts/debug-shopify-components.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const ENDPOINT =
  "http://127.0.0.1:7832/ingest/2db2e625-9e78-4557-a83e-75948a945395";
const SESSION = "b94a18";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOG_FILE = path.resolve(ROOT, "..", "debug-b94a18.log");

function log(hypothesisId, location, message, data) {
  const entry = {
    sessionId: SESSION,
    runId: "component-check",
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
  fs.appendFileSync(LOG_FILE, `${JSON.stringify(entry)}\n`);
}

const hasWebToml = fs.existsSync(path.join(ROOT, "shopify.web.toml"));
const hasWebTomlLiquid = fs.existsSync(path.join(ROOT, "shopify.web.toml.liquid"));
const manifestPath = path.join(ROOT, ".shopify", "dev-bundle", "manifest.json");

let manifestModules = [];
let appHomeUrl = null;
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifestModules = manifest.modules?.map((m) => m.type) ?? [];
  const appHome = manifest.modules?.find((m) => m.type === "app_home");
  appHomeUrl = appHome?.config?.app_url ?? null;
}

let appInfoHasWeb = false;
let appInfoSnippet = "";
try {
  const out = execSync("shopify app info", {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
  appInfoHasWeb = /web|react router|frontend/i.test(out);
  const lines = out.split("\n").filter((l) => /COMPONENT|theme|web|React/i.test(l));
  appInfoSnippet = lines.slice(0, 8).join(" | ");
} catch (e) {
  appInfoSnippet = e instanceof Error ? e.message.slice(0, 200) : "shopify app info failed";
}

// #region agent log
log("E", "debug-shopify-components.mjs", "shopify component detection", {
  hasWebToml,
  hasWebTomlLiquid,
  manifestModules,
  appHomeUrl,
  appInfoHasWeb,
  appInfoSnippet,
});
// #endregion

console.log({
  hasWebToml,
  hasWebTomlLiquid,
  manifestModules,
  appHomeUrl,
  appInfoHasWeb,
});
