import { describe, expect, it } from "vitest";
import { runComplianceAudit } from "./compliance.server";

describe("runComplianceAudit", () => {
  it("reports GDPR webhooks as registered", () => {
    const audit = runComplianceAudit();
    const gdpr = audit.checks.filter((c) => c.id.startsWith("webhook_customers"));
    expect(gdpr.every((c) => c.status === "pass")).toBe(true);
    expect(
      audit.checks.find((c) => c.id === "webhook_shop_redact")?.status,
    ).toBe("pass");
  });

  it("includes payment handoff check", () => {
    const audit = runComplianceAudit();
    expect(audit.checks.find((c) => c.id === "payment_handoff")?.status).toBe(
      "pass",
    );
  });
});
