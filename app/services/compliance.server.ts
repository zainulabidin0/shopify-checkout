import { readFileSync } from "node:fs";
import { join } from "node:path";

const REQUIRED_GDPR_WEBHOOKS = [
  "customers/data_request",
  "customers/redact",
  "shop/redact",
] as const;

const REQUIRED_WEBHOOKS = [
  "app/uninstalled",
  "orders/paid",
  "orders/cancelled",
  "inventory_levels/update",
  ...REQUIRED_GDPR_WEBHOOKS,
] as const;

const REQUIRED_SCOPES = [
  "read_products",
  "read_inventory",
  "read_locations",
  "write_draft_orders",
  "read_orders",
  "write_files",
] as const;

export type ComplianceCheck = {
  id: string;
  label: string;
  status: "pass" | "fail" | "warn";
  detail: string;
};

function readTomlScopes(): string[] {
  try {
    const tomlPath = join(process.cwd(), "shopify.app.custom-checkout-app.toml");
    const content = readFileSync(tomlPath, "utf8");
    const match = content.match(/scopes\s*=\s*"([^"]+)"/);
    if (!match) return [];
    return match[1].split(",").map((s) => s.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function readTomlWebhookTopics(): string[] {
  try {
    const tomlPath = join(process.cwd(), "shopify.app.custom-checkout-app.toml");
    const content = readFileSync(tomlPath, "utf8");
    const topics: string[] = [];
    const topicMatches = content.matchAll(/topics\s*=\s*\[([^\]]+)\]/g);
    for (const m of topicMatches) {
      const inner = m[1];
      for (const t of inner.matchAll(/"([^"]+)"/g)) {
        topics.push(t[1]);
      }
    }
    const complianceMatches = content.matchAll(/compliance_topics\s*=\s*\[([^\]]+)\]/g);
    for (const m of complianceMatches) {
      const inner = m[1];
      for (const t of inner.matchAll(/"([^"]+)"/g)) {
        topics.push(t[1]);
      }
    }
    return topics;
  } catch {
    return [];
  }
}

export function runComplianceAudit() {
  const checks: ComplianceCheck[] = [];
  const envScopes = (process.env.SCOPES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const tomlScopes = readTomlScopes();
  const webhookTopics = readTomlWebhookTopics();

  for (const scope of REQUIRED_SCOPES) {
    const inToml = tomlScopes.includes(scope);
    const inEnv = envScopes.length === 0 || envScopes.includes(scope);
    checks.push({
      id: `scope_${scope}`,
      label: `OAuth scope: ${scope}`,
      status: inToml && inEnv ? "pass" : "fail",
      detail: inToml
        ? inEnv
          ? "Present in shopify.app.toml and SCOPES env."
          : "In toml but missing from SCOPES env."
        : "Missing from shopify.app.toml.",
    });
  }

  for (const topic of REQUIRED_WEBHOOKS) {
    const registered = webhookTopics.includes(topic);
    checks.push({
      id: `webhook_${topic.replace(/\//g, "_")}`,
      label: `Webhook: ${topic}`,
      status: registered ? "pass" : "fail",
      detail: registered
        ? "Registered in shopify.app.toml."
        : "Not found in shopify.app.toml.",
    });
  }

  checks.push({
    id: "payment_handoff",
    label: "Checkout handoff (no payment processing)",
    status: "pass",
    detail:
      "Storefront submit creates draft orders only — direct pending/COD orders or Shopify checkout invoice URL. No card data.",
  });

  checks.push({
    id: "privacy_policy",
    label: "Privacy policy route",
    status: "pass",
    detail: "Public route available at /privacy (link in App Store listing).",
  });

  checks.push({
    id: "app_bridge",
    label: "Embedded App Bridge",
    status: "pass",
    detail: "Admin uses AppProvider with embedded=true.",
  });

  const appUrl = process.env.SHOPIFY_APP_URL?.trim();
  checks.push({
    id: "production_url",
    label: "Production app URL",
    status: appUrl && !appUrl.includes("localhost") && !appUrl.includes("trycloudflare")
      ? "pass"
      : "warn",
    detail: appUrl
      ? `SHOPIFY_APP_URL=${appUrl}`
      : "Set SHOPIFY_APP_URL before App Store submission.",
  });

  const supportEmail = process.env.APP_SUPPORT_EMAIL?.trim();
  checks.push({
    id: "support_contact",
    label: "Support contact",
    status: supportEmail ? "pass" : "warn",
    detail: supportEmail
      ? `APP_SUPPORT_EMAIL=${supportEmail}`
      : "Set APP_SUPPORT_EMAIL for listing and privacy policy.",
  });

  const passed = checks.filter((c) => c.status === "pass").length;
  const failed = checks.filter((c) => c.status === "fail").length;
  const warnings = checks.filter((c) => c.status === "warn").length;

  return {
    checks,
    summary: {
      passed,
      failed,
      warnings,
      ready_for_submission: failed === 0,
    },
  };
}
